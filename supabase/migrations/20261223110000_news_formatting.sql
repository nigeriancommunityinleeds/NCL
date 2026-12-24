-- News stories with formatting: the body is now HTML from the admin area's story editor (headings,
-- bold, lists, quotes, links and photos). Older plain-text stories still show, as paragraphs.
-- The site cleans the HTML before showing it. image_alt describes the cover photo.

alter table public.news drop constraint if exists news_body_check;
alter table public.news add constraint news_body_check check (char_length(body) <= 100000);
alter table public.news add column if not exists image_alt text not null default '' check (char_length(image_alt) <= 300);

comment on table public.news is 'News and announcements. Body is HTML from the story editor (or older plain text, where blank lines separate paragraphs).';
comment on column public.news.image_alt is 'Description of the cover photo, for people who cannot see it.';
