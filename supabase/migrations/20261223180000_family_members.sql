-- Family membership: registering asks for the other people in the family.
-- A membership type marked covers_family needs at least one family member (name, relationship, age group).

alter table public.membership_plans add column if not exists covers_family boolean not null default false;
comment on column public.membership_plans.covers_family is 'When true, registering for this type asks for the other people in the family.';
update public.membership_plans set covers_family = true where id = 'family';

alter table public.members add column if not exists family_members jsonb not null default '[]'::jsonb
  check (jsonb_typeof(family_members) = 'array' and jsonb_array_length(family_members) <= 10);
comment on column public.members.family_members is 'Other people in a family membership: [{name, relationship, age_range}].';

create or replace function public.submit_form(p_slug text, p_answers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_form public.forms;
  v_field jsonb;
  v_id text;
  v_type text;
  v_label text;
  v_required boolean;
  v_value jsonb;
  v_text text;
  v_clean jsonb := '{}'::jsonb;
  v_member jsonb := '{}'::jsonb;
  v_extra jsonb := '{}'::jsonb;
  v_member_id uuid;
  v_family jsonb := '[]'::jsonb;
  v_person jsonb;
  v_name text;
begin
  select * into v_form from public.forms where slug = p_slug;
  if not found or v_form.status = 'draft' then
    raise exception 'This form could not be found.' using errcode = '22023';
  end if;
  if v_form.status = 'closed' then
    raise exception 'This form is closed and is not taking answers.' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 200000 then
    raise exception 'The answers could not be read.' using errcode = '22023';
  end if;

  for v_field in select value from jsonb_array_elements(v_form.fields) loop
    v_type := v_field->>'type';
    v_id := v_field->>'id';
    v_label := coalesce(nullif(v_field->>'label', ''), 'a question');
    v_required := coalesce((v_field->>'required')::boolean, false);
    continue when v_type = 'heading' or v_id is null;

    if v_type = 'checkboxes' then
      select coalesce(jsonb_agg(picked), '[]'::jsonb) into v_value
        from jsonb_array_elements_text(case when jsonb_typeof(p_answers->v_id) = 'array' then p_answers->v_id else '[]'::jsonb end) as picked
       where exists (select 1 from jsonb_array_elements(coalesce(v_field->'options', '[]'::jsonb)) o where o->>'value' = picked);
      if v_required and jsonb_array_length(v_value) = 0 then
        raise exception 'Please answer: %', v_label using errcode = '22023';
      end if;
    elsif v_type = 'consent' then
      v_value := to_jsonb(coalesce(p_answers->>v_id, '') = 'true');
      if v_required and not (v_value::text)::boolean then
        raise exception 'Please tick: %', v_label using errcode = '22023';
      end if;
    else
      v_text := left(trim(coalesce(p_answers->>v_id, '')), case when v_type = 'paragraph' then 5000 else 500 end);
      if v_required and v_text = '' then
        raise exception 'Please answer: %', v_label using errcode = '22023';
      end if;
      if v_text <> '' then
        if v_type = 'email' and v_text !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
          raise exception 'Please check the email address in: %', v_label using errcode = '22023';
        elsif v_type = 'number' and v_text !~ '^-?\d+(\.\d+)?$' then
          raise exception 'Please give a number for: %', v_label using errcode = '22023';
        elsif v_type = 'date' and v_text !~ '^\d{4}-\d{2}-\d{2}$' then
          raise exception 'Please give a date for: %', v_label using errcode = '22023';
        elsif v_type in ('choice', 'dropdown')
          and not exists (select 1 from jsonb_array_elements(coalesce(v_field->'options', '[]'::jsonb)) o where o->>'value' = v_text) then
          raise exception 'Please choose an answer for: %', v_label using errcode = '22023';
        elsif v_type = 'plan' and not exists (select 1 from public.membership_plans where id = v_text and is_active) then
          raise exception 'Please choose a membership type.' using errcode = '22023';
        end if;
      end if;
      v_value := to_jsonb(v_text);
    end if;

    v_clean := v_clean || jsonb_build_object(v_id, v_value);
    if v_form.kind = 'membership' and coalesce(v_field->>'maps_to', '') <> '' then
      v_member := v_member || jsonb_build_object(v_field->>'maps_to', v_value);
    elsif v_form.kind = 'membership' then
      v_extra := v_extra || jsonb_build_object(v_label, v_value);
    end if;
  end loop;

  -- A membership type that covers a family needs the other people in it: name, relationship and age group.
  if v_form.kind = 'membership'
     and exists (select 1 from public.membership_plans where id = v_member->>'plan_id' and covers_family) then
    if coalesce(jsonb_typeof(p_answers->'family_members'), '') <> 'array' or jsonb_array_length(p_answers->'family_members') = 0 then
      raise exception 'Please add the other people in your family.' using errcode = '22023';
    end if;
    if jsonb_array_length(p_answers->'family_members') > 10 then
      raise exception 'Please add no more than 10 family members.' using errcode = '22023';
    end if;
    for v_person in select value from jsonb_array_elements(p_answers->'family_members') loop
      if jsonb_typeof(v_person) <> 'object' then
        raise exception 'The family members could not be read.' using errcode = '22023';
      end if;
      v_name := left(trim(coalesce(v_person->>'name', '')), 120);
      if v_name = '' then
        raise exception 'Please give the name of each family member.' using errcode = '22023';
      end if;
      if coalesce(v_person->>'relationship', '') not in ('partner', 'child', 'parent', 'sibling', 'other') then
        raise exception 'Please choose how % is related to you.', v_name using errcode = '22023';
      end if;
      if coalesce(v_person->>'age_range', '') not in ('under-5', '5-11', '12-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+') then
        raise exception 'Please choose the age group of %.', v_name using errcode = '22023';
      end if;
      v_family := v_family || jsonb_build_array(jsonb_build_object(
        'name', v_name, 'relationship', v_person->>'relationship', 'age_range', v_person->>'age_range'));
    end loop;
    v_clean := v_clean || jsonb_build_object('family_members', v_family);
  end if;

  if v_form.kind = 'membership' then
    perform public.register_member(
      v_member->>'first_name', v_member->>'last_name', v_member->>'email', v_member->>'phone',
      v_member->>'gender', v_member->>'age_range', v_member->>'occupation',
      v_member->>'address_line1', v_member->>'address_line2', v_member->>'city', v_member->>'postcode',
      v_member->>'plan_id', v_member->>'connection',
      coalesce(v_member->>'consent_updates', '') = 'true', coalesce(v_member->>'privacy', '') = 'true');
    -- Only a record made by this registration (now() is the start of this transaction) gets the extra answers,
    -- so the form cannot change an existing member's record.
    select id into v_member_id from public.members
     where lower(email) = lower(trim(v_member->>'email')) and created_at = now();
    if v_member_id is not null and (v_extra <> '{}'::jsonb or v_family <> '[]'::jsonb) then
      update public.members set extra_answers = v_extra, family_members = v_family where id = v_member_id;
    end if;
  end if;

  insert into public.form_responses (form_id, answers, member_id) values (v_form.id, v_clean, v_member_id);
end;
$$;
