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

## Design
- Every page uses the redesign: the original BigHearts section layout dressed in the YCIE / YCD style, light by default with a dark mode switch (saved in localStorage `ncl-theme`). The owner sends screenshots and wants each section matched closely, including on phones.
- Styles: `assets/css/main.css` (base layout) then `assets/css/v2.css` (the redesign, scoped under `body.v2`, colour tokens at its top). `assets/js/v2.js` holds the theme switch and the scroll reveal. Bump the `?v=` numbers in `src/layout.html` after changing either file.
- Fonts: Fraunces (headings and wordmark), Nunito Sans (body and labels, sentence case, no uppercase tracked labels), Mrs Saint Delafield (chairman's signature).
- All text comes from the current NCL site (https://nigerialeeds.org.uk). Do not invent figures, dates or claims.

## Open items
- Photos are hotlinked from nigerialeeds.org.uk (`www.` does not resolve; use the bare domain). They should be copied into the project and converted to WebP.
- Membership, LACoN registration, food box and appointment forms still link to the old site; the contact form opens the visitor's email app. All need a backend.
- Planned: an admin dashboard (Velzon HTML template suggested) with Supabase for members, events and admin login.
- No social media links, event dates, current fundraising figures or Google Analytics ID yet. The trustee list is the 2023 to 2025 board.
- Some leftover unused CSS from the first design (`.section`, `.text-link`, `.tag`, `.card` era rules) can be removed.
- To confirm with NCL: the old privacy policy named a personal Gmail as its contact (the new page uses admin@); the address is 25 Compton Road here but 27 on the Vercel mock-up; the old site's 2023 Independence Day venue was Bridlington.
