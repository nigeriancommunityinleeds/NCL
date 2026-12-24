-- Website editor: staff edit every page on the site itself (click text to type, click a photo to
-- replace it, add and arrange sections), save a draft, then publish. Older published versions are
-- kept so a change can be undone.
--
--   site_pages     what visitors see. One row per page (file name without .html, e.g. "about"),
--                  plus "_layout" for the parts on every page (top bar, header, menu, footer).
--                  Pages added by staff have is_custom = true and are shown at page.html?p=<path>.
--   site_drafts    unpublished changes, staff only.
--   site_versions  every publish, staff only, the last 30 per page.
--
-- regions is a JSON object of HTML strings keyed by region name ("main", "topbar", "header",
-- "menu", "footer"). The editor cleans the HTML before saving and the site cleans it again
-- before showing it.

create table public.site_pages (
  path text primary key check (path ~ '^(_layout|[a-z0-9]+(-[a-z0-9]+)*)$' and char_length(path) <= 80),
  is_custom boolean not null default false,
  title text not null default '' check (char_length(title) <= 120),
  description text not null default '' check (char_length(description) <= 320),
  regions jsonb not null default '{}'::jsonb check (jsonb_typeof(regions) = 'object' and pg_column_size(regions) < 1500000),
  published_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null
);
comment on table public.site_pages is 'Published website content edited in the website editor. Public.';

create table public.site_drafts (
  path text primary key check (path ~ '^(_layout|[a-z0-9]+(-[a-z0-9]+)*)$' and char_length(path) <= 80),
  is_custom boolean not null default false,
  title text not null default '' check (char_length(title) <= 120),
  description text not null default '' check (char_length(description) <= 320),
  regions jsonb not null default '{}'::jsonb check (jsonb_typeof(regions) = 'object' and pg_column_size(regions) < 1500000),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null
);
comment on table public.site_drafts is 'Unpublished changes from the website editor. Staff only.';

create table public.site_versions (
  id uuid primary key default gen_random_uuid(),
  path text not null,
  is_custom boolean not null default false,
  title text not null default '',
  description text not null default '',
  regions jsonb not null,
  published_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null
);
create index site_versions_path_idx on public.site_versions (path, published_at desc);
comment on table public.site_versions is 'Earlier published versions, for undoing a publish. Staff only.';

alter table public.site_pages enable row level security;
alter table public.site_drafts enable row level security;
alter table public.site_versions enable row level security;

create policy "Anyone can read the published website"
  on public.site_pages for select to anon, authenticated
  using (true);

create policy "Editors work on drafts"
  on public.site_drafts for all to authenticated
  using ((select public.is_staff(array['admin', 'editor'])))
  with check ((select public.is_staff(array['admin', 'editor'])));

create policy "Editors read earlier versions"
  on public.site_versions for select to authenticated
  using ((select public.is_staff(array['admin', 'editor'])));

revoke insert, update, delete on public.site_pages from anon, authenticated;
revoke all on public.site_drafts from anon;
revoke all on public.site_versions from anon;
revoke insert, update, delete on public.site_versions from authenticated;
grant select on public.site_pages to anon, authenticated;
grant select, insert, update, delete on public.site_drafts to authenticated;
grant select on public.site_versions to authenticated;

-- Publish a page's draft: it becomes what visitors see, and the publish is kept as a version.
create or replace function public.publish_site_page(p_path text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  d public.site_drafts;
  stamp timestamptz := now();
begin
  if not public.is_staff(array['admin', 'editor']) then
    raise exception 'Only editors and admins can publish the website.' using errcode = '42501';
  end if;
  select * into d from public.site_drafts where path = p_path;
  if not found then
    raise exception 'There are no changes to publish on this page.' using errcode = 'P0002';
  end if;

  insert into public.site_pages (path, is_custom, title, description, regions, published_at, published_by)
  values (d.path, d.is_custom, d.title, d.description, d.regions, stamp, auth.uid())
  on conflict (path) do update
    set title = excluded.title, description = excluded.description, regions = excluded.regions,
        published_at = excluded.published_at, published_by = excluded.published_by;

  insert into public.site_versions (path, is_custom, title, description, regions, published_at, published_by)
  values (d.path, d.is_custom, d.title, d.description, d.regions, stamp, auth.uid());

  delete from public.site_versions
  where path = p_path and id not in (
    select id from public.site_versions where path = p_path order by published_at desc limit 30
  );

  delete from public.site_drafts where path = p_path;
  return stamp;
end;
$$;

-- Put an earlier version back as the draft, so it can be checked and then published.
create or replace function public.restore_site_version(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.site_versions;
begin
  if not public.is_staff(array['admin', 'editor']) then
    raise exception 'Only editors and admins can change the website.' using errcode = '42501';
  end if;
  select * into v from public.site_versions where id = p_id;
  if not found then
    raise exception 'That version no longer exists.' using errcode = 'P0002';
  end if;
  insert into public.site_drafts (path, is_custom, title, description, regions, updated_at, updated_by)
  values (v.path, v.is_custom, v.title, v.description, v.regions, now(), auth.uid())
  on conflict (path) do update
    set title = excluded.title, description = excluded.description, regions = excluded.regions,
        updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end;
$$;

-- Remove a page that staff added (built-in pages cannot be removed here). Its versions are kept.
create or replace function public.delete_site_page(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff(array['admin', 'editor']) then
    raise exception 'Only editors and admins can change the website.' using errcode = '42501';
  end if;
  if exists (select 1 from public.site_pages where path = p_path and not is_custom)
     or exists (select 1 from public.site_drafts where path = p_path and not is_custom) then
    raise exception 'Built-in pages cannot be deleted.' using errcode = '42501';
  end if;
  delete from public.site_pages where path = p_path and is_custom;
  delete from public.site_drafts where path = p_path and is_custom;
end;
$$;

revoke execute on function public.publish_site_page(text) from public, anon;
revoke execute on function public.restore_site_version(uuid) from public, anon;
revoke execute on function public.delete_site_page(text) from public, anon;
grant execute on function public.publish_site_page(text) to authenticated;
grant execute on function public.restore_site_version(uuid) to authenticated;
grant execute on function public.delete_site_page(text) to authenticated;

-- Photos uploaded in the editor. Public to view; only editors and admins can add or remove them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/gif'])
on conflict (id) do nothing;

create policy "Editors upload website photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and (select public.is_staff(array['admin', 'editor'])));

create policy "Editors replace website photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and (select public.is_staff(array['admin', 'editor'])));

create policy "Editors delete website photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and (select public.is_staff(array['admin', 'editor'])));
