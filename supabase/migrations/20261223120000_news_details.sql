-- News cards and stories show a category, an author line and tags, like a blog.
alter table public.news add column if not exists category text not null default '' check (char_length(category) <= 60);
alter table public.news add column if not exists author text not null default '' check (char_length(author) <= 80);
alter table public.news add column if not exists tags text[] not null default '{}' check (cardinality(tags) <= 10);
comment on column public.news.category is 'One short category shown on the card, for example Community or Welfare. Empty for none.';
comment on column public.news.author is 'Name shown as "By ..." on the story. Empty shows NCL.';
comment on column public.news.tags is 'Up to 10 short tags shown under the story.';
