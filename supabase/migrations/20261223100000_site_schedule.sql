-- Website editor: scheduled publishing.
-- A draft can carry a publish_at time. A job runs every minute and publishes drafts whose time
-- has come, as if the person who last changed the draft had pressed Publish. Changes made to the
-- draft before that time go live with it.

create extension if not exists pg_cron;

alter table public.site_drafts add column publish_at timestamptz;
comment on column public.site_drafts.publish_at is 'When set, the draft is published automatically at this time.';

-- The publishing itself, without the permission check. Only the two functions below call it.
create or replace function public.publish_site_page_as(p_path text, p_by uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  d public.site_drafts;
  stamp timestamptz := now();
begin
  select * into d from public.site_drafts where path = p_path for update;
  if not found then
    raise exception 'There are no changes to publish on this page.' using errcode = 'P0002';
  end if;

  insert into public.site_pages (path, is_custom, title, description, regions, published_at, published_by)
  values (d.path, d.is_custom, d.title, d.description, d.regions, stamp, p_by)
  on conflict (path) do update
    set is_custom = excluded.is_custom, title = excluded.title, description = excluded.description,
        regions = excluded.regions, published_at = excluded.published_at, published_by = excluded.published_by;

  insert into public.site_versions (path, is_custom, title, description, regions, published_at, published_by)
  values (d.path, d.is_custom, d.title, d.description, d.regions, stamp, p_by);

  delete from public.site_versions
  where path = p_path and id not in (
    select id from public.site_versions where path = p_path order by published_at desc limit 30
  );

  delete from public.site_drafts where path = p_path;
  return stamp;
end;
$$;
revoke execute on function public.publish_site_page_as(text, uuid) from public, anon, authenticated;

-- Publish now (editors and admins).
create or replace function public.publish_site_page(p_path text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff(array['admin', 'editor']) then
    raise exception 'Only editors and admins can publish the website.' using errcode = '42501';
  end if;
  return public.publish_site_page_as(p_path, auth.uid());
end;
$$;

-- Run by the scheduler.
create or replace function public.publish_due_site_pages() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  due record;
  done integer := 0;
begin
  for due in select path, updated_by from public.site_drafts where publish_at is not null and publish_at <= now() loop
    perform public.publish_site_page_as(due.path, due.updated_by);
    done := done + 1;
  end loop;
  return done;
end;
$$;
revoke execute on function public.publish_due_site_pages() from public, anon, authenticated;

select cron.schedule('publish-scheduled-website-pages', '* * * * *', 'select public.publish_due_site_pages()');
