-- Event cards show a photo; this describes it for people who cannot see it.
alter table public.events add column if not exists image_alt text not null default '' check (char_length(image_alt) <= 300);
comment on column public.events.image_alt is 'Short description of the event photo, read out by screen readers.';
