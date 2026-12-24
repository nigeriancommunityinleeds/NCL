-- Nigerian Community Leeds: database for the website and admin area.
-- Staff roles, published content (news, events, settings, membership plans),
-- members and their payments, and the welfare and contact enquiries.
--
-- Access rules, enforced by row level security on every table:
--   * The public can read published news and events, active membership plans and public settings,
--     and can submit welfare enquiries, contact messages and membership registrations. They can never read them back.
--   * A member who has signed in with an email link can read their own record and payments,
--     and change their own contact details through update_my_details().
--   * Staff act only after two-step sign-in (MFA, "aal2"):
--       admin    everything
--       editor   news, events
--       welfare  welfare enquiries
--     Welfare enquiries are readable by welfare staff and admins only (NFR-04).

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------

create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text not null default '' check (char_length(email) <= 254),
  role text not null check (role in ('admin', 'editor', 'welfare')),
  created_at timestamptz not null default now()
);
comment on table public.staff is 'People who can use the admin area, and what they can do there.';

alter table public.staff enable row level security;

-- The signed-in person's staff role, but only once they have completed two-step sign-in.
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select s.role
  from public.staff s
  where s.user_id = (select auth.uid())
    and coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
$$;

create or replace function public.is_staff(roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.staff_role() = any (roles), false)
$$;

revoke execute on function public.staff_role() from public, anon;
revoke execute on function public.is_staff(text[]) from public, anon;
grant execute on function public.staff_role() to authenticated;
grant execute on function public.is_staff(text[]) to authenticated;

create policy "Staff can see their own staff record"
  on public.staff for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Admins manage staff"
  on public.staff for all to authenticated
  using ((select public.is_staff(array['admin'])))
  with check ((select public.is_staff(array['admin'])));

-- ---------------------------------------------------------------------------
-- Settings: bank details, social links and other values staff can change
-- ---------------------------------------------------------------------------

create table public.settings (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  value text not null default '' check (char_length(value) <= 2000),
  label text not null default '',
  is_public boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
comment on table public.settings is 'Site values editable in the admin area. Public rows are readable by anyone.';

alter table public.settings enable row level security;

create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

create policy "Anyone can read public settings"
  on public.settings for select to anon, authenticated
  using (is_public);

create policy "Admins manage settings"
  on public.settings for all to authenticated
  using ((select public.is_staff(array['admin'])))
  with check ((select public.is_staff(array['admin'])));

-- ---------------------------------------------------------------------------
-- Membership plans: what membership costs
-- ---------------------------------------------------------------------------

create table public.membership_plans (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  name text not null check (char_length(name) between 2 and 60),
  description text not null default '' check (char_length(description) <= 300),
  amount_pence integer not null default 0 check (amount_pence >= 0),
  period_months integer not null default 12 check (period_months between 1 and 60),
  is_active boolean not null default true,
  sort_order integer not null default 0
);
comment on column public.membership_plans.amount_pence is 'Dues in pence. 0 means the amount has not been set yet, and card payment is not offered.';

alter table public.membership_plans enable row level security;

create policy "Anyone can read active plans"
  on public.membership_plans for select to anon, authenticated
  using (is_active);

create policy "Admins manage plans"
  on public.membership_plans for all to authenticated
  using ((select public.is_staff(array['admin'])))
  with check ((select public.is_staff(array['admin'])));

-- ---------------------------------------------------------------------------
-- News
-- ---------------------------------------------------------------------------

create table public.news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  summary text not null default '' check (char_length(summary) <= 400),
  body text not null default '' check (char_length(body) <= 30000),
  image_url text check (image_url is null or image_url ~ '^https?://'),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.news is 'News and announcements. Body is plain text; blank lines separate paragraphs.';

create index news_published_idx on public.news (published_at desc) where status = 'published';

alter table public.news enable row level security;

create or replace function public.stamp_published_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger news_publish before insert or update on public.news
  for each row execute function public.stamp_published_at();
create trigger news_touch before update on public.news
  for each row execute function public.touch_updated_at();

create policy "Anyone can read published news"
  on public.news for select to anon, authenticated
  using (status = 'published' and published_at <= now());

create policy "Editors manage news"
  on public.news for all to authenticated
  using ((select public.is_staff(array['admin', 'editor'])))
  with check ((select public.is_staff(array['admin', 'editor'])));

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  category text not null default '' check (char_length(category) <= 60),
  starts_at timestamptz,
  ends_at timestamptz,
  date_label text not null default '' check (char_length(date_label) <= 60),
  time_label text not null default '' check (char_length(time_label) <= 80),
  is_ongoing boolean not null default false,
  venue text not null default '' check (char_length(venue) <= 200),
  summary text not null default '' check (char_length(summary) <= 600),
  price_text text not null default '' check (char_length(price_text) <= 80),
  booking_url text check (booking_url is null or booking_url ~ '^(https?://|mailto:|[a-z0-9-]+\.html(#[a-z0-9-]+)?$)'),
  booking_label text not null default '' check (char_length(booking_label) <= 40),
  more_url text check (more_url is null or more_url ~ '^(https?://|mailto:|[a-z0-9-]+\.html(#[a-z0-9-]+)?$)'),
  more_label text not null default '' check (char_length(more_label) <= 40),
  image_url text check (image_url is null or image_url ~ '^https?://'),
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
comment on column public.events.date_label is 'Shown instead of a date when the event has none fixed, for example "Date to be announced" or "Saturdays".';
comment on column public.events.is_ongoing is 'Regular activities (such as the Saturday school) that are always listed as upcoming.';

alter table public.events enable row level security;

create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

create policy "Anyone can read published events"
  on public.events for select to anon, authenticated
  using (status = 'published');

create policy "Editors manage events"
  on public.events for all to authenticated
  using ((select public.is_staff(array['admin', 'editor'])))
  with check ((select public.is_staff(array['admin', 'editor'])));

-- ---------------------------------------------------------------------------
-- Members
-- ---------------------------------------------------------------------------

create table public.members (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('NCL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  user_id uuid unique references auth.users (id) on delete set null,
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null check (char_length(last_name) between 1 and 80),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  phone text not null default '' check (char_length(phone) <= 30),
  gender text not null check (gender in ('female', 'male', 'prefer_not_to_say')),
  age_range text not null check (age_range in ('18-24', '25-34', '35-44', '45-54', '55-64', '65+')),
  occupation text not null default '' check (char_length(occupation) <= 120),
  address_line1 text not null check (char_length(address_line1) between 2 and 160),
  address_line2 text not null default '' check (char_length(address_line2) <= 160),
  city text not null default 'Leeds' check (char_length(city) between 2 and 80),
  postcode text not null check (char_length(postcode) between 5 and 10),
  plan_id text not null references public.membership_plans (id),
  connection text not null check (connection in ('birth', 'ancestry', 'marriage', 'naturalisation', 'adoption')),
  consent_updates boolean not null default false,
  privacy_accepted_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'active', 'lapsed', 'cancelled')),
  joined_on date,
  expires_on date,
  admin_notes text not null default '' check (char_length(admin_notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.members is 'Membership register. Filled by register_member(); members see their own row once signed in.';
comment on column public.members.consent_updates is 'Opted in to news and updates (optional, can be withdrawn on the My membership page).';

create unique index members_email_key on public.members (lower(email));

alter table public.members enable row level security;
revoke all on public.members from anon;

create trigger members_touch before update on public.members
  for each row execute function public.touch_updated_at();

create policy "Members can read their own record"
  on public.members for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Admins manage members"
  on public.members for all to authenticated
  using ((select public.is_staff(array['admin'])))
  with check ((select public.is_staff(array['admin'])));

-- Registration from the public form. Runs with the owner's rights so the public never needs read access.
-- A repeat registration for an email already on the register changes nothing and reports nothing,
-- so the form cannot be used to find out who is a member: the sign-in email takes them to their record.
create or replace function public.register_member(
  p_first_name text,
  p_last_name text,
  p_email text,
  p_phone text,
  p_gender text,
  p_age_range text,
  p_occupation text,
  p_address_line1 text,
  p_address_line2 text,
  p_city text,
  p_postcode text,
  p_plan_id text,
  p_connection text,
  p_consent_updates boolean,
  p_privacy_accepted boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(p_privacy_accepted, false) then
    raise exception 'Please agree to the privacy notice.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.membership_plans where id = p_plan_id and is_active) then
    raise exception 'Please choose a membership type.' using errcode = '22023';
  end if;

  insert into public.members (
    first_name, last_name, email, phone, gender, age_range, occupation,
    address_line1, address_line2, city, postcode, plan_id, connection, consent_updates
  ) values (
    trim(p_first_name), trim(p_last_name), lower(trim(p_email)), trim(coalesce(p_phone, '')),
    p_gender, p_age_range, trim(coalesce(p_occupation, '')),
    trim(p_address_line1), trim(coalesce(p_address_line2, '')), trim(coalesce(nullif(trim(p_city), ''), 'Leeds')),
    upper(trim(p_postcode)), p_plan_id, p_connection, coalesce(p_consent_updates, false)
  )
  on conflict ((lower(email))) do nothing;
end;
$$;

-- After signing in with the email link, connect the signed-in account to the matching member record.
create or replace function public.claim_membership() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
begin
  select lower(u.email) into v_email
  from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;

  if v_email is null then
    return;
  end if;

  update public.members
     set user_id = (select auth.uid())
   where lower(email) = v_email and user_id is null;
end;
$$;

-- A member changes their own contact details. Name, membership type and status are changed by an admin.
create or replace function public.update_my_details(
  p_phone text,
  p_occupation text,
  p_address_line1 text,
  p_address_line2 text,
  p_city text,
  p_postcode text,
  p_consent_updates boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.members
     set phone = trim(coalesce(p_phone, '')),
         occupation = trim(coalesce(p_occupation, '')),
         address_line1 = trim(p_address_line1),
         address_line2 = trim(coalesce(p_address_line2, '')),
         city = trim(coalesce(nullif(trim(p_city), ''), 'Leeds')),
         postcode = upper(trim(p_postcode)),
         consent_updates = coalesce(p_consent_updates, false)
   where user_id = (select auth.uid());

  if not found then
    raise exception 'No membership is linked to this sign-in.' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  plan_id text references public.membership_plans (id),
  amount_pence integer not null check (amount_pence >= 0),
  method text not null check (method in ('bank_transfer', 'standing_order', 'card', 'cash', 'other')),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'failed', 'refunded')),
  paid_on date,
  reference text not null default '' check (char_length(reference) <= 120),
  note text not null default '' check (char_length(note) <= 1000),
  stripe_session_id text unique,
  stripe_payment_intent text,
  period_start date,
  period_end date,
  recorded_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.payments is 'Membership dues. Bank payments are confirmed by an admin; card payments by the Stripe webhook.';

create index payments_member_idx on public.payments (member_id, created_at desc);

alter table public.payments enable row level security;
revoke all on public.payments from anon;

create policy "Members can read their own payments"
  on public.payments for select to authenticated
  using (member_id in (select m.id from public.members m where m.user_id = (select auth.uid())));

create policy "Admins manage payments"
  on public.payments for all to authenticated
  using ((select public.is_staff(array['admin'])))
  with check ((select public.is_staff(array['admin'])));

-- When a payment is confirmed, make the member active and extend their membership by the plan's period.
create or replace function public.apply_confirmed_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.members%rowtype;
  v_months integer;
  v_start date;
begin
  if new.status <> 'confirmed' or (tg_op = 'UPDATE' and old.status = 'confirmed') then
    return new;
  end if;

  select * into v_member from public.members where id = new.member_id for update;
  select coalesce(p.period_months, 12) into v_months
    from public.membership_plans p where p.id = coalesce(new.plan_id, v_member.plan_id);

  -- A new or lapsed membership runs from the day they paid; an early renewal carries on from the current expiry date.
  new.paid_on := coalesce(new.paid_on, current_date);
  v_start := greatest(coalesce(v_member.expires_on, new.paid_on), new.paid_on);
  new.period_start := coalesce(new.period_start, v_start);
  new.period_end := coalesce(new.period_end, (new.period_start + make_interval(months => coalesce(v_months, 12)))::date);
  new.confirmed_at := now();

  update public.members
     set status = 'active',
         joined_on = coalesce(joined_on, new.paid_on),
         expires_on = greatest(coalesce(expires_on, new.period_end), new.period_end)
   where id = new.member_id;

  return new;
end;
$$;

create trigger payments_confirm before insert or update of status on public.payments
  for each row execute function public.apply_confirmed_payment();

-- A signed-in member tells NCL they have paid by bank transfer or set up a standing order.
-- It is recorded as pending until an admin matches it to the bank statement.
create or replace function public.report_bank_payment(p_method text, p_paid_on date, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.members%rowtype;
  v_amount integer;
begin
  if p_method not in ('bank_transfer', 'standing_order') then
    raise exception 'Choose bank transfer or standing order.' using errcode = '22023';
  end if;

  select * into v_member from public.members where user_id = (select auth.uid());
  if not found then
    raise exception 'No membership is linked to this sign-in.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.payments where member_id = v_member.id and status = 'pending' and method in ('bank_transfer', 'standing_order')) then
    raise exception 'We already have a payment from you waiting to be checked.' using errcode = '23505';
  end if;

  select amount_pence into v_amount from public.membership_plans where id = v_member.plan_id;

  insert into public.payments (member_id, plan_id, amount_pence, method, status, paid_on, reference, note)
  values (v_member.id, v_member.plan_id, coalesce(v_amount, 0), p_method, 'pending',
          coalesce(p_paid_on, current_date), v_member.reference, left(coalesce(p_note, ''), 1000));
end;
$$;

revoke execute on function public.claim_membership() from public, anon;
revoke execute on function public.update_my_details(text, text, text, text, text, text, boolean) from public, anon;
revoke execute on function public.report_bank_payment(text, date, text) from public, anon;
revoke execute on function public.apply_confirmed_payment() from public, anon, authenticated;
grant execute on function public.claim_membership() to authenticated;
grant execute on function public.update_my_details(text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.report_bank_payment(text, date, text) to authenticated;
grant execute on function public.register_member(text, text, text, text, text, text, text, text, text, text, text, text, text, boolean, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Welfare enquiries (private: welfare staff and admins only)
-- ---------------------------------------------------------------------------

create table public.welfare_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null default '' check (email = '' or (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254)),
  phone text not null default '' check (char_length(phone) <= 30),
  preferred_contact text not null default 'email' check (preferred_contact in ('email', 'phone', 'text')),
  topic text not null check (topic in ('services_employment', 'family', 'women', 'men', 'pensioners', 'food_box', 'other')),
  message text not null check (char_length(message) between 10 and 4000),
  consent boolean not null check (consent),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  assigned_to uuid references auth.users (id) on delete set null,
  staff_notes text not null default '' check (char_length(staff_notes) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email <> '' or phone <> '')
);
comment on table public.welfare_enquiries is 'Requests for welfare support. Visible to welfare staff and admins only.';

alter table public.welfare_enquiries enable row level security;
revoke select, update, delete on public.welfare_enquiries from anon;

create trigger welfare_touch before update on public.welfare_enquiries
  for each row execute function public.touch_updated_at();

create policy "Anyone can send a welfare enquiry"
  on public.welfare_enquiries for insert to anon, authenticated
  with check (status = 'new' and assigned_to is null and staff_notes = '');

create policy "Welfare staff read enquiries"
  on public.welfare_enquiries for select to authenticated
  using ((select public.is_staff(array['admin', 'welfare'])));

create policy "Welfare staff update enquiries"
  on public.welfare_enquiries for update to authenticated
  using ((select public.is_staff(array['admin', 'welfare'])))
  with check ((select public.is_staff(array['admin', 'welfare'])));

create policy "Admins delete enquiries"
  on public.welfare_enquiries for delete to authenticated
  using ((select public.is_staff(array['admin'])));

-- ---------------------------------------------------------------------------
-- Contact messages
-- ---------------------------------------------------------------------------

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  subject text not null default '' check (char_length(subject) <= 200),
  message text not null check (char_length(message) between 2 and 4000),
  status text not null default 'new' check (status in ('new', 'replied', 'closed')),
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;
revoke select, update, delete on public.contact_messages from anon;

create policy "Anyone can send a message"
  on public.contact_messages for insert to anon, authenticated
  with check (status = 'new');

create policy "Admins manage messages"
  on public.contact_messages for all to authenticated
  using ((select public.is_staff(array['admin'])))
  with check ((select public.is_staff(array['admin'])));
