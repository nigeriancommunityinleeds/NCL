-- Starting content, taken from the current website (nigerialeeds.org.uk).
-- Dues and bank details are left empty: NCL fills them in from the admin area (Settings).

insert into public.membership_plans (id, name, description, amount_pence, period_months, sort_order) values
  ('individual', 'Individual', 'For one adult.', 0, 12, 1),
  ('family', 'Family', 'For a household.', 0, 12, 2),
  ('student', 'Student', 'For students.', 0, 12, 3);

insert into public.settings (key, value, label, is_public) values
  ('bank_account_name', '', 'Bank account name', true),
  ('bank_name', '', 'Bank', true),
  ('bank_sort_code', '', 'Sort code', true),
  ('bank_account_number', '', 'Account number', true),
  ('card_payments_enabled', 'false', 'Offer card payments through Stripe (true or false)', true),
  ('whatsapp_number', '', 'WhatsApp number, international format without + (for example 447786967385)', true),
  ('whatsapp_group_url', '', 'WhatsApp community or channel link', true),
  ('facebook_url', '', 'Facebook page link', true),
  ('instagram_url', '', 'Instagram link', true),
  ('x_url', '', 'X (Twitter) link', true),
  ('youtube_url', '', 'YouTube link', true),
  ('tiktok_url', '', 'TikTok link', true),
  ('linkedin_url', '', 'LinkedIn link', true),
  ('welfare_email', 'welfare@nigerialeeds.org.uk', 'Welfare email address', true),
  ('announcement', '', 'Short notice shown at the top of every page (leave empty for none)', true);

insert into public.events
  (slug, title, category, starts_at, ends_at, date_label, time_label, is_ongoing, venue, summary, price_text,
   booking_url, booking_label, more_url, more_label, status, sort_order)
values
  ('excel-ncl-saturday-school', 'Excel@NCL Supplementary School', 'Education', null, null,
   'Saturdays', '12 to 2pm, term time', true,
   'Richmond Hill Community Centre, Long Close Lane, Leeds LS9 8NP',
   'Peer support for children new to education in the UK, help with SATs and GCSE in Maths, English and Science, and mother tongue, music, dance and storytelling.',
   '', 'programmes.html#excel', 'Find out more', null, '', 'published', 1),

  ('festive-food-box', 'Festive Food Box', 'Welfare', null, null,
   'Festive season', 'Book a week ahead', true, '',
   'An annual food donation scheme for members who are in need or vulnerable at this time. Each box holds gari, vegetable oil, pounded yam, rice and food seasoning.',
   '', 'https://nigerialeeds.org.uk/reservations/', 'Book a food box', null, '', 'published', 2),

  ('lacon', 'Leeds African Cup of Nations', 'Sport · since 2007', null, null,
   'Date to be announced', 'Once a year', false, '',
   'A one-day annual football tournament coordinated by Nigerian Community Leeds. Come dressed in your national colours to cheer on your team. 2025 winners: Nigeria.',
   'Team entry £100',
   'https://nigerialeeds.org.uk/lacon-team-registration-form/', 'Register a team',
   'https://nigerialeeds.org.uk/programme-of-events/lacon-event/junior-lacon-registration-form/', 'Junior LACoN',
   'published', 3),

  ('fundraising-gala-2026', 'Nigeria House Leeds Fundraising Gala 2026', 'Fundraising for Nigeria House Leeds', null, null,
   'Date to be announced', 'Once a year', false, '',
   'A celebration of culture, community and change, raising essential funds for the Nigeria House Leeds project.',
   'Last held 17 May 2025, tickets £50',
   'https://buytickets.at/nigeriancommunityleeds/2094586', 'Buy ticket',
   'https://nigerialeeds.org.uk/wp-content/uploads/2025/03/NCL-Gala-Sponsorship-Brochure.pdf', 'Sponsorship (PDF)',
   'published', 4),

  ('annual-gala-fundraising-2025', 'Annual Gala Fundraising', 'Fundraising', '2025-05-17 16:00 Europe/London', null,
   '', '4pm', false, '',
   'Raising funds for Nigeria House Leeds.', 'Tickets £50', null, '', null, '', 'published', 0),

  ('nigeria-independence-day-2023', 'Nigeria Independence Day', 'Celebration', '2023-10-14 17:00 Europe/London', '2023-10-14 23:00 Europe/London',
   '', '5 to 11pm', false, '',
   'Celebrating Nigeria and its green and white flag.', 'Tickets £25', null, '', null, '', 'published', 0),

  ('black-history-month-2023', 'Black History Month', 'Heritage', '2023-10-01 00:00 Europe/London', '2023-10-31 23:59 Europe/London',
   '', 'All month', false, '',
   'A month of events, free to attend.', 'Free', null, '', null, '', 'published', 0);

insert into public.news (slug, title, summary, body, image_url, status, published_at, created_by) values
  ('fundraising-gala-2026-tickets', 'Tickets on sale for the Nigeria House Leeds Fundraising Gala 2026',
   'Join us for a celebration of culture, community and change, raising essential funds for the Nigeria House Leeds project.',
   E'Tickets are on sale for the Nigeria House Leeds Fundraising Gala 2026.\n\nThe gala is a celebration of culture, community and change, dedicated to raising essential funds for the Nigeria House Leeds project. This is more than just a building: it is a legacy project, a beacon of hope, and a hub for cultural exchange, social action and economic empowerment.\n\nBusinesses can support the gala through sponsorship, which brings visibility across our community networks and public events. Our sponsorship brochure has the details.',
   'https://nigerialeeds.org.uk/wp-content/uploads/2026/03/gala2026-e1774992062331.jpeg',
   'published', now(), null);
