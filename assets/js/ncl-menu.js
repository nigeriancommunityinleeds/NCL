// Adding and removing menu links for pages added in the website editor.
// Works on the live header and phone menu elements (in the editor) or on parsed copies (in the admin area).
// Desktop menu: header nav .site-nav__list, with dropdowns as li.has-submenu > ul.submenu.
// Phone menu: dialog .menu__list, one flat list.

const CHEVRON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
const hrefOf = (link) => (link?.getAttribute('href') || '').split('#')[0];
const labelOf = (link) => [...link.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();

// Where a new page can go: the main menu, or under one of its top-level items.
export function menuPlaces(header) {
  const list = header?.querySelector('.site-nav__list');
  if (!list) return [];
  return [...list.children].map((li) => li.querySelector(':scope > a')).filter(Boolean)
    .map((link) => ({ href: hrefOf(link), label: labelOf(link) }))
    .filter((place) => place.href && place.href !== 'index.html');
}

function linkItem(doc, href, label) {
  const li = doc.createElement('li');
  const a = doc.createElement('a');
  a.setAttribute('href', href);
  a.textContent = label;
  li.append(a);
  return li;
}

// parentHref '' puts the link at the end of the main menu; otherwise in that item's dropdown.
export function addMenuLink({ header, menu }, { href, label, parentHref = '' }) {
  const doc = (header || menu).ownerDocument;
  const list = header?.querySelector('.site-nav__list');
  if (list) {
    const parent = parentHref && [...list.children].find((li) => hrefOf(li.querySelector(':scope > a')) === parentHref);
    if (parent) {
      let sub = parent.querySelector(':scope > ul.submenu');
      if (!sub) {
        parent.classList.add('has-submenu');
        parent.querySelector(':scope > a').insertAdjacentHTML('beforeend', `\n            ${CHEVRON}\n          `);
        sub = doc.createElement('ul');
        sub.className = 'submenu';
        parent.append(sub);
      }
      sub.append(linkItem(doc, href, label));
    } else {
      list.append(linkItem(doc, href, label));
    }
  }
  const phone = menu?.querySelector('.menu__list');
  if (phone) {
    const after = parentHref && [...phone.children].filter((li) => hrefOf(li.querySelector('a')) === parentHref).pop();
    if (after) after.after(linkItem(doc, href, label)); else phone.append(linkItem(doc, href, label));
  }
}

// Every way a page added in the editor can be linked to.
export const pageHrefs = (slug) => [slug, `/${slug}`, `${slug}.html`, `page.html?p=${slug}`];

// Removes list items that only link to the page. Returns true if anything changed.
export function removeMenuLinks(roots, slug) {
  const hrefs = pageHrefs(slug);
  let changed = false;
  for (const root of Object.values(roots).filter(Boolean)) {
    root.querySelectorAll('a[href]').forEach((link) => {
      if (!hrefs.includes(hrefOf(link)) && !hrefs.includes(link.getAttribute('href'))) return;
      const li = link.closest('li');
      if (li && li.querySelectorAll('a').length === 1) li.remove(); else link.replaceWith(...link.childNodes);
      changed = true;
    });
    // A dropdown left empty goes back to a plain menu item.
    root.querySelectorAll('ul.submenu').forEach((sub) => {
      if (sub.children.length) return;
      const li = sub.parentElement;
      sub.remove();
      li.classList.remove('has-submenu');
      if (!li.getAttribute('class')) li.removeAttribute('class');
      li.querySelector(':scope > a > svg')?.remove();
    });
  }
  return changed;
}
