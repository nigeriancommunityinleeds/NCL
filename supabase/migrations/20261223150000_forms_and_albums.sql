-- Forms made in the admin area (like Google Forms), their responses, and photo albums for the Gallery.

-- ---------------------------------------------------------------------------
-- Forms
-- ---------------------------------------------------------------------------
-- fields is a list of questions: { id, type, label, help, required, options: [{ value, label }], width, maps_to, locked }
-- type: short, paragraph, email, phone, number, date, choice (one answer), checkboxes, dropdown, consent, heading, plan
-- maps_to is only used by the membership form: it names the members column an answer fills in.
create table public.forms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 2 and 200),
  description text not null default '' check (char_length(description) <= 4000),
  fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 80),
  submit_label text not null default 'Send' check (char_length(submit_label) between 1 and 40),
  success_message text not null default 'Thank you. Your answers have been sent.' check (char_length(success_message) <= 600),
  kind text not null default 'custom' check (kind in ('custom', 'membership')),
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index forms_one_membership on public.forms (kind) where kind = 'membership';
comment on table public.forms is 'Forms built in the admin area. Published forms show at form.html?f=slug; the membership form shows on membership.html.';

create trigger forms_touch before update on public.forms
  for each row execute function public.touch_updated_at();

alter table public.forms enable row level security;

create policy "Anyone can read open forms"
  on public.forms for select to anon, authenticated
  using (status in ('published', 'closed'));

-- Editors build ordinary forms; only admins change the membership form.
create policy "Staff manage forms"
  on public.forms for all to authenticated
  using ((select public.is_staff(array['admin'])) or ((select public.is_staff(array['editor'])) and kind = 'custom'))
  with check ((select public.is_staff(array['admin'])) or ((select public.is_staff(array['editor'])) and kind = 'custom'));

create table public.form_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms (id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  status text not null default 'new' check (status in ('new', 'read', 'archived')),
  member_id uuid references public.members (id) on delete set null,
  notes text not null default '' check (char_length(notes) <= 4000),
  created_at timestamptz not null default now()
);
create index form_responses_form_idx on public.form_responses (form_id, created_at desc);
comment on table public.form_responses is 'Answers sent through a form. Written only by submit_form().';

alter table public.form_responses enable row level security;

-- Membership answers hold personal details, so only admins see them (as with the Members list).
create policy "Staff read responses"
  on public.form_responses for select to authenticated
  using ((select public.is_staff(array['admin']))
    or ((select public.is_staff(array['editor'])) and exists (select 1 from public.forms f where f.id = form_id and f.kind = 'custom')));
create policy "Staff update responses"
  on public.form_responses for update to authenticated
  using ((select public.is_staff(array['admin']))
    or ((select public.is_staff(array['editor'])) and exists (select 1 from public.forms f where f.id = form_id and f.kind = 'custom')))
  with check ((select public.is_staff(array['admin']))
    or ((select public.is_staff(array['editor'])) and exists (select 1 from public.forms f where f.id = form_id and f.kind = 'custom')));
create policy "Staff delete responses"
  on public.form_responses for delete to authenticated
  using ((select public.is_staff(array['admin']))
    or ((select public.is_staff(array['editor'])) and exists (select 1 from public.forms f where f.id = form_id and f.kind = 'custom')));

-- Extra questions added to the membership form are kept with the member, keyed by the question.
alter table public.members add column if not exists extra_answers jsonb not null default '{}'::jsonb
  check (jsonb_typeof(extra_answers) = 'object');

-- Checks every answer against the form's questions, keeps only known questions, and saves a response.
-- The membership form also registers the member (through register_member, so the same rules apply).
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
    if v_member_id is not null and v_extra <> '{}'::jsonb then
      update public.members set extra_answers = v_extra where id = v_member_id;
    end if;
  end if;

  insert into public.form_responses (form_id, answers, member_id) values (v_form.id, v_clean, v_member_id);
end;
$$;
revoke all on function public.submit_form(text, jsonb) from public;
grant execute on function public.submit_form(text, jsonb) to anon, authenticated;

-- The membership form, with the questions the registration page has today.
insert into public.forms (slug, title, description, kind, status, submit_label, success_message, fields) values (
  'membership', 'Membership Registration',
  'After you register we email you a link to confirm your address and open My membership, where you can pay your dues. Required fields are marked *',
  'membership', 'published', 'Register', 'Thank you for registering.',
  '[
    {"id":"first_name","type":"short","label":"First name","required":true,"width":"half","maps_to":"first_name","locked":true,"autocomplete":"given-name"},
    {"id":"last_name","type":"short","label":"Last name","required":true,"width":"half","maps_to":"last_name","locked":true,"autocomplete":"family-name"},
    {"id":"email","type":"email","label":"Email","required":true,"width":"half","maps_to":"email","locked":true,"autocomplete":"email"},
    {"id":"phone","type":"phone","label":"Phone","required":false,"width":"half","maps_to":"phone","locked":true,"autocomplete":"tel"},
    {"id":"gender","type":"dropdown","label":"Gender","required":true,"width":"half","maps_to":"gender","locked":true,"options":[{"value":"female","label":"Female"},{"value":"male","label":"Male"},{"value":"prefer_not_to_say","label":"Prefer not to say"}]},
    {"id":"age_range","type":"dropdown","label":"Age range","required":true,"width":"half","maps_to":"age_range","locked":true,"options":[{"value":"18-24","label":"18 to 24"},{"value":"25-34","label":"25 to 34"},{"value":"35-44","label":"35 to 44"},{"value":"45-54","label":"45 to 54"},{"value":"55-64","label":"55 to 64"},{"value":"65+","label":"65 or over"}]},
    {"id":"occupation","type":"short","label":"Occupation","required":false,"width":"full","maps_to":"occupation","locked":true,"autocomplete":"organization-title"},
    {"id":"address_line1","type":"short","label":"Address","required":true,"width":"full","maps_to":"address_line1","locked":true,"autocomplete":"address-line1"},
    {"id":"address_line2","type":"short","label":"Address line 2","required":false,"width":"full","maps_to":"address_line2","locked":true,"autocomplete":"address-line2"},
    {"id":"city","type":"short","label":"Town or city","required":true,"width":"half","maps_to":"city","locked":true,"autocomplete":"address-level2","default":"Leeds"},
    {"id":"postcode","type":"short","label":"Postcode","required":true,"width":"half","maps_to":"postcode","locked":true,"autocomplete":"postal-code"},
    {"id":"plan_id","type":"plan","label":"Membership type","required":true,"width":"half","maps_to":"plan_id","locked":true},
    {"id":"connection","type":"dropdown","label":"Connection to Nigeria","required":true,"width":"half","maps_to":"connection","locked":true,"options":[{"value":"birth","label":"Nigerian by birth"},{"value":"ancestry","label":"Nigerian by ancestry and descent"},{"value":"marriage","label":"By marriage"},{"value":"naturalisation","label":"By naturalisation"},{"value":"adoption","label":"By adoption"}]},
    {"id":"consent_updates","type":"consent","label":"Send me NCL news and updates by email. You can stop these at any time.","required":false,"width":"full","maps_to":"consent_updates","locked":true},
    {"id":"privacy","type":"consent","label":"I agree to NCL keeping my details to manage my membership, as set out in the privacy policy.","required":true,"width":"full","maps_to":"privacy","locked":true}
  ]'::jsonb
) on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Photo albums: the Gallery shows them by year. An album can belong to one event.
-- ---------------------------------------------------------------------------
create table public.albums (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title text not null check (char_length(title) between 2 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  album_date date not null default current_date,
  cover_url text check (cover_url is null or cover_url ~ '^https://'),
  photos text[] not null default '{}' check (cardinality(photos) <= 500),
  event_id uuid unique references public.events (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index albums_date_idx on public.albums (album_date desc) where status = 'published';
comment on table public.albums is 'Photo albums. The Gallery groups published albums by the year of album_date.';

create trigger albums_touch before update on public.albums
  for each row execute function public.touch_updated_at();

alter table public.albums enable row level security;

create policy "Anyone can read published albums"
  on public.albums for select to anon, authenticated
  using (status = 'published');

create policy "Editors manage albums"
  on public.albums for all to authenticated
  using ((select public.is_staff(array['admin', 'editor'])))
  with check ((select public.is_staff(array['admin', 'editor'])));
