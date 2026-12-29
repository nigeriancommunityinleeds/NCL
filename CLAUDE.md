# Nigerian Community Leeds website

Static site for the charity Nigerian Community Leeds (NCL). Hand-coded HTML, CSS and vanilla JS, no framework.
Repo: https://github.com/nigeriancommunityinleeds/NCL (commit author must be `nigeriancommunityinleeds` only, no co-author lines).

## How it is built
- Edit `src/layout.html` (shared head, header, menu, footer) and `src/pages/*.html` (page content). Never edit the root `*.html` files; they are generated.
- Run `node build.js` after any change in `src`. It also writes `sitemap.xml`, `robots.txt` and `404.html`, folds in what staff published in the website editor, and writes pages added there as `<name>.html` (listed in `.cms-pages.json`).
- Each page starts with a one-line `<!--meta {...} -->` JSON comment (title, description, keywords, nav, name).
- `SITE_URL` and `GA_MEASUREMENT_ID` are set at the top of `build.js`.
- Preview: `php -S localhost:4173 router.php` in this folder (the router serves `/name` from `name.html` and unknown addresses from `404.html`, like the host will).
- Run `npm install` once: the build uses DOMPurify (with jsdom) to clean website editor content before writing it into pages.
- Website editor: staff open any page with `?edit` (`assets/js/ncl-editor.js`). Published edits live in the Supabase `site_pages` table and replace the built `main` and the `[data-region]` parts (topbar, header, menu, footer) when the page loads (`assets/js/ncl-cms.js`). Once a page has been published from the editor, changes to its file in `src/pages` stop showing unless the editor version is deleted. Pages added in the editor live at `/<name>` (`404.html` shows them until the next build writes `<name>.html`; `page.html?p=<name>` also works). New pages can be scheduled to publish later (a pg_cron job publishes due drafts every minute). Add section > A form places a form from Admin > Forms on a page as `<section data-form-embed="slug">`; `ncl-site.js` draws it on the live page. Empty menu dropdowns are dropped (with their arrow) at build, on page load and when the editor saves.

- Events calendar: `calendar.html` with `assets/js/ncl-calendar.js` (month grid and agenda, category filters, add to Outlook, Google or .ics). It reads the same `events` table as the Events page. Events with no fixed day show under their month when `date_label` names it, for example "June 2027, date to be confirmed". The 2027 programme was added by migration, with covers in the `site-media` bucket under `events/2027`.
- Groups: `youth.html` (NYCL) and `womens-group.html`. The Professionals Welfare Support Team is a section of `welfare.html` (`#professionals`). Trustee photos are in `assets/img/trustees`.
- Hosting for now: Cloudflare Pages project `nigerialeeds` (https://nigerialeeds.pages.dev) on NCL's own Cloudflare account, uploaded by hand: copy the root `*.html`, `robots.txt`, `sitemap.xml`, `llms.txt`, `assets/` and `admin/` into a folder and run `wrangler pages deploy <folder> --project-name nigerialeeds --branch main`. It is not linked to GitHub yet, so a push does not deploy.

## Design
- Every page uses the redesign: the original BigHearts section layout dressed in the YCIE / YCD style, light by default with a dark mode switch (saved in localStorage `ncl-theme`). The owner sends screenshots and wants each section matched closely, including on phones.
- Styles: `assets/css/main.css` (base layout), `assets/css/v2.css` (the redesign, scoped under `body.v2`, colour tokens at its top) then `assets/css/theme.css` (the site theme layer: deep green `#122f2b`, teal green `#00705d`, and Union Jack red `#c8102e` for CTAs and accent text; Poppins headings, Work Sans labels; 80px header with dropdown menu, 650px hero animation, 400px inner banners; loaded last so it wins the cascade, light and dark tokens both defined there). `assets/js/v2.js` holds the theme switch and the scroll reveal. Bump the `?v=` numbers in `src/layout.html` after changing a stylesheet.
- Fonts: Poppins (headings and wordmark), Work Sans (menu, buttons and labels), Open Sans (body and submenus), loaded from Google Fonts in `src/layout.html`. The old Fraunces / Nunito Sans / Mrs Saint Delafield stack is no longer loaded.
- All text comes from the current NCL site (https://nigerialeeds.org.uk). Do not invent figures, dates or claims.
- Colour rule (owner's instruction): only the CTA / accent red uses the Union Jack red `#c8102e`. Keep deep green `#122f2b` and teal green `#00705d` everywhere else (backgrounds, links, tags, progress, hovers). Use the light red tint `--on-deep-accent` for accent text sitting on deep green.

## Open items
- Photos are hotlinked from nigerialeeds.org.uk (`www.` does not resolve; use the bare domain). They should be copied into the project and converted to WebP.
- Membership, LACoN registration, food box and appointment forms still link to the old site; the contact form opens the visitor's email app. All need a backend.
- Planned: an admin dashboard (Velzon HTML template suggested) with Supabase for members, events and admin login.
- No social media links, event dates, current fundraising figures or Google Analytics ID yet. The trustee list is the 2023 to 2025 board.
- Some leftover unused CSS from the first design (`.section`, `.text-link`, `.tag`, `.card` era rules) can be removed.
- To confirm with NCL: the old privacy policy named a personal Gmail as its contact (the new page uses admin@); the address is 25 Compton Road here but 27 on the Vercel mock-up; the old site's 2023 Independence Day venue was Bridlington.
