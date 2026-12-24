-- The About Developer page was deleted, but the shared layout still had a phone menu link to it
-- and an empty dropdown (with its arrow) under About. Take both out of the published layout and any draft of it.

create or replace function pg_temp.tidy_layout(regions jsonb) returns jsonb
language plpgsql as $$
declare
  name text;
  html text;
begin
  for name in select jsonb_object_keys(regions) loop
    html := regions->>name;
    continue when html is null;
    -- Links to the deleted page
    html := regexp_replace(html, '<li>\s*<a href="/?about-developer(\.html)?">[^<]*</a>\s*</li>', '', 'g');
    -- A dropdown with no links left: a plain menu item again, without its arrow
    html := regexp_replace(html,
      '<li class="has-submenu">\s*(<a\s[^>]*>)([^<]*?)\s*<svg\s[^>]*>.*?</svg>\s*</a>\s*<ul class="submenu">\s*</ul>\s*</li>',
      '<li>\1\2</a></li>', 'g');
    regions := jsonb_set(regions, array[name], to_jsonb(html));
  end loop;
  return regions;
end;
$$;

update public.site_pages set regions = pg_temp.tidy_layout(regions) where path = '_layout';
update public.site_drafts set regions = pg_temp.tidy_layout(regions) where path = '_layout';
