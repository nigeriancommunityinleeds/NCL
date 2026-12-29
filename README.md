# Nigerian Community Leeds website

Static site for Nigerian Community Leeds (NCL): plain HTML, CSS and JavaScript, no framework.

## Structure

- `src/layout.html` – shared head, header, menu and footer
- `src/pages/*.html` – the content of each page
- `assets/css/main.css`, `assets/js/main.js` - base styles and behaviour
- `assets/css/v2.css`, `assets/js/v2.js` - redesign layer, dark mode and scroll reveal
- `assets/css/theme.css` - site theme layer (header, hero, type, colours), loaded last
- `*.html` in the root – the built pages (generated, do not edit by hand)

## Build

After changing anything in `src`, regenerate the pages (requires Node.js):

```bash
node build.js
```

`build.js` also writes `sitemap.xml` and `robots.txt`. The site address and the optional
Google Analytics ID are set at the top of `build.js`.

## Preview

Serve the folder with any static server, for example:

```bash
php -S localhost:4173
```
