-- Each event gets its own page (events.html?event=slug) with a full write-up and photos,
-- and can point to a separate event website (for example a gala site of its own).
alter table public.events add column if not exists body text not null default '' check (char_length(body) <= 100000);
alter table public.events add column if not exists gallery text[] not null default '{}' check (cardinality(gallery) <= 24);
alter table public.events add column if not exists event_site_url text check (event_site_url is null or event_site_url ~ '^https://');
comment on column public.events.body is 'Full write-up shown on the event page, as cleaned HTML from the admin editor.';
comment on column public.events.gallery is 'Photo addresses shown in the gallery on the event page (up to 24).';
comment on column public.events.event_site_url is 'A separate website for this event, if it has one. The event page and card link to it.';
