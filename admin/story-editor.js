// Rich-text story writing for news, plus the cover photo picker. The story is kept as clean HTML
// (paragraphs, headings, lists, quotes, links and captioned photos) and cleaned again before saving
// and again when the site shows it.
import { h } from '../assets/js/ncl-core.js';
import { cleanStory, fixStoryNesting, isPlainStory, plainToStoryHtml } from '../assets/js/ncl-cms-core.js?v=7';
import { uploadPhoto } from '../assets/js/ncl-upload.js';

const ICONS = {
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
  italic: '<path d="M14 5h-4M14 19h-4M14 5l-4 14"/><path d="M18 5h-4M10 19H6"/>',
  bullets: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  numbers: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 4.5h1.5V9M4 9h3M4 14.5h3l-3 4h3"/>',
  quote: '<path d="M5 11h4v6H4v-4c0-3 1-5 4-6M15 11h4v6h-5v-4c0-3 1-5 4-6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  unlink: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/><path d="M4 4l16 16"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-8 8"/>',
  clear: '<path d="M6 5h12M12 5l-3 14M4 20l16-16"/>',
};
const icon = (name) => {
  const span = document.createElement('span');
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span.firstChild;
};

const BLOCKS = { p: 'Paragraph', h2: 'Heading', h3: 'Subheading' };
const LINK_OK = /^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:\+?[\d\s()-]{6,}|\/?[a-z0-9][a-z0-9-]*(\.html)?([?#][^\s]*)?)$/i;
const escapeAttr = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const wordsIn = (node) => (node.textContent.trim().match(/\S+/g) || []).length;

export function storyEditor({ value = '', db, label = 'Story', folder = 'news', placeholder = 'Write the story here. Use the buttons above for headings, lists, quotes, links and photos.' }) {
  const labelId = `story-label-${Math.random().toString(36).slice(2, 8)}`;
  const store = h('textarea', { name: 'body', hidden: true, tabindex: '-1', 'aria-hidden': 'true' });
  const area = h('div', {
    class: 'story-editor__area', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true',
    'aria-labelledby': labelId, spellcheck: 'true', 'data-placeholder': placeholder,
  });
  const blockSelect = h('select', { class: 'story-editor__block', 'aria-label': 'Text style' },
    Object.entries(BLOCKS).map(([key, name]) => h('option', { value: key }, name)));
  const button = (name, title, extra = {}) => {
    const b = h('button', { type: 'button', class: 'story-editor__btn', title, 'aria-label': title, 'data-cmd': name, ...extra });
    b.append(icon(name));
    return b;
  };
  const pressable = { 'aria-pressed': 'false' };
  const photoPicker = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const counter = h('span', { class: 'story-editor__count', 'aria-live': 'polite' });
  const note = h('span', { class: 'story-editor__note', role: 'status' });

  const toolbar = h('div', { class: 'story-editor__toolbar', role: 'toolbar', 'aria-label': 'Story formatting' },
    blockSelect,
    h('span', { class: 'story-editor__sep' }),
    button('bold', 'Bold (Ctrl+B)', pressable), button('italic', 'Italic (Ctrl+I)', pressable),
    h('span', { class: 'story-editor__sep' }),
    button('bullets', 'Bulleted list', pressable), button('numbers', 'Numbered list', pressable), button('quote', 'Quote', pressable),
    h('span', { class: 'story-editor__sep' }),
    button('link', 'Add a link (Ctrl+K)'), button('unlink', 'Remove link'), button('photo', 'Add a photo'),
    h('span', { class: 'story-editor__sep' }),
    button('clear', 'Clear formatting'));

  const element = h('div', { class: 'field-row wide story-editor' },
    h('span', { class: 'story-editor__label', id: labelId }, label),
    h('div', { class: 'story-editor__frame' }, toolbar, area),
    h('div', { class: 'story-editor__foot' }, counter, note),
    store, photoPicker);

  // Older stories were plain text with blank lines between paragraphs.
  const start = isPlainStory(value) ? plainToStoryHtml(value) : value;
  cleanStory(start).then((html) => { area.innerHTML = html || '<p><br></p>'; sync(); });

  // Keeps the caret in place while fixing blocks pasted inside a heading or paragraph.
  function untangle() {
    if (!area.querySelector(':is(h2, h3, p) :is(p, h2, h3, ul, ol, blockquote, figure)')) return;
    const sel = getSelection();
    const marker = document.createElement('span');
    if (sel.rangeCount && area.contains(sel.anchorNode)) sel.getRangeAt(0).insertNode(marker);
    fixStoryNesting(area);
    if (marker.parentNode) {
      const range = document.createRange();
      range.setStartBefore(marker);
      range.collapse(true);
      marker.remove();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  function sync() {
    const empty = !area.textContent.trim() && !area.querySelector('img');
    store.value = empty ? '' : area.innerHTML;
    area.classList.toggle('is-empty', empty);
    const words = wordsIn(area);
    counter.textContent = words ? `${words} word${words === 1 ? '' : 's'} · about ${Math.max(1, Math.round(words / 200))} min read` : '';
  }
  const say = (text) => { note.textContent = text; if (text) setTimeout(() => { if (note.textContent === text) note.textContent = ''; }, 4000); };

  let saved = null;
  const keepSelection = () => {
    const sel = getSelection();
    if (sel.rangeCount && area.contains(sel.anchorNode)) saved = sel.getRangeAt(0).cloneRange();
  };
  const restoreSelection = () => {
    area.focus();
    if (saved) { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(saved); }
  };
  const exec = (command, arg = null) => { restoreSelection(); document.execCommand(command, false, arg); sync(); updateState(); };
  const currentBlock = () => {
    let node = getSelection().anchorNode;
    while (node && node !== area) {
      if (node.nodeType === 1 && /^(P|H2|H3|BLOCKQUOTE|LI|FIGURE)$/.test(node.nodeName)) return node;
      node = node.parentNode;
    }
    return null;
  };
  const inside = (tag) => {
    let node = getSelection().anchorNode;
    while (node && node !== area) { if (node.nodeName === tag) return node; node = node.parentNode; }
    return null;
  };

  function updateState() {
    if (!area.contains(getSelection().anchorNode)) return;
    keepSelection();
    const block = currentBlock();
    blockSelect.value = block && BLOCKS[block.nodeName.toLowerCase()] ? block.nodeName.toLowerCase() : 'p';
    const states = {
      bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'),
      bullets: Boolean(inside('UL')), numbers: Boolean(inside('OL')), quote: Boolean(inside('BLOCKQUOTE')),
    };
    for (const [cmd, on] of Object.entries(states)) toolbar.querySelector(`[data-cmd="${cmd}"]`).setAttribute('aria-pressed', String(on));
  }

  function addLink() {
    restoreSelection();
    const existing = inside('A');
    const address = prompt('Link to which web address? For example https://example.org, an email like mailto:name@example.org, or a page on this site like contact', existing?.getAttribute('href') || 'https://');
    if (address === null) return;
    const href = address.trim();
    if (!LINK_OK.test(href) || href === 'https://') { alert('That does not look like a web address. Start it with https://, mailto: or tel:, or use a page name like contact.'); return; }
    restoreSelection();
    if (getSelection().isCollapsed && !existing) document.execCommand('insertHTML', false, `<a href="${escapeAttr(href)}">${escapeText(href.replace(/^mailto:|^tel:/, ''))}</a>`);
    else if (existing && getSelection().isCollapsed) existing.setAttribute('href', href);
    else document.execCommand('createLink', false, href);
    sync();
  }

  async function addPhoto(fileObj) {
    if (!fileObj) return;
    say('Uploading the photo…');
    try {
      const url = await uploadPhoto(db, fileObj, folder);
      const alt = prompt('Describe the photo in a few words for people who cannot see it (optional).', '') || '';
      restoreSelection();
      document.execCommand('insertHTML', false, `<figure><img src="${escapeAttr(url)}" alt="${escapeAttr(alt.trim())}"><figcaption>Write a caption, or delete this line</figcaption></figure><p><br></p>`);
      sync();
      say('Photo added. Click the caption to change it.');
    } catch (error) {
      say(error.message || 'The photo could not be uploaded.');
    }
  }

  toolbar.addEventListener('mousedown', (event) => { if (event.target.closest('button')) event.preventDefault(); });
  toolbar.addEventListener('click', (event) => {
    const cmd = event.target.closest('[data-cmd]')?.dataset.cmd;
    if (!cmd) return;
    if (cmd === 'bold' || cmd === 'italic') exec(cmd);
    else if (cmd === 'bullets') exec('insertUnorderedList');
    else if (cmd === 'numbers') exec('insertOrderedList');
    else if (cmd === 'quote') {
      if (inside('BLOCKQUOTE')) { exec('formatBlock', '<p>'); return; }
      exec('formatBlock', '<blockquote>');
      const quote = inside('BLOCKQUOTE');
      const who = quote && !quote.querySelector('cite') ? prompt('Who said it? Leave empty if you do not want a name under the quote.', '') : '';
      if (quote && who && who.trim()) { quote.append(h('cite', {}, '– ' + who.trim())); sync(); }
    }
    else if (cmd === 'link') addLink();
    else if (cmd === 'unlink') exec('unlink');
    else if (cmd === 'photo') { keepSelection(); photoPicker.click(); }
    else if (cmd === 'clear') { exec('removeFormat'); exec('unlink'); if (inside('UL') || inside('OL')) exec(inside('UL') ? 'insertUnorderedList' : 'insertOrderedList'); exec('formatBlock', '<p>'); }
  });
  blockSelect.addEventListener('change', () => exec('formatBlock', `<${blockSelect.value}>`));
  photoPicker.addEventListener('change', () => { addPhoto(photoPicker.files[0]); photoPicker.value = ''; });

  area.addEventListener('focus', () => document.execCommand('defaultParagraphSeparator', false, 'p'));
  area.addEventListener('input', () => { untangle(); sync(); });
  area.addEventListener('keyup', updateState);
  area.addEventListener('mouseup', updateState);
  area.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); keepSelection(); addLink(); }
  });
  area.addEventListener('paste', async (event) => {
    event.preventDefault();
    keepSelection();
    const html = event.clipboardData.getData('text/html');
    const text = event.clipboardData.getData('text/plain');
    const clean = html ? await cleanStory(html) : plainToStoryHtml(text);
    restoreSelection();
    document.execCommand('insertHTML', false, clean);
    untangle();
    sync();
  });
  area.addEventListener('drop', (event) => {
    const fileObj = [...(event.dataTransfer?.files || [])].find((f) => f.type.startsWith('image/'));
    if (!fileObj) { event.preventDefault(); return; }
    event.preventDefault();
    const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
    if (range) saved = range;
    addPhoto(fileObj);
  });

  return { element, sync, words: () => wordsIn(area) };
}

export function coverPhoto({ url = '', alt = '', db, label = 'Cover photo', folder = 'news', hint = 'Shown on the news card and at the top of the story. The description is read out to people who cannot see the photo.' }) {
  const urlInput = h('input', { name: 'image_url', type: 'url', value: url || '', placeholder: 'https://', 'aria-label': 'Cover photo web address' });
  const altInput = h('input', { name: 'image_alt', value: alt || '', maxlength: 300, placeholder: 'For example: Volunteers packing food boxes at the community hall' });
  const preview = h('img', { class: 'cover-photo__img', alt: '' });
  const empty = h('span', { class: 'cover-photo__empty' }, 'No cover photo yet');
  const picker = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const upload = h('button', { class: 'btn btn--small', type: 'button' }, url ? 'Replace photo' : 'Upload a photo');
  const remove = h('button', { class: 'btn btn--small', type: 'button' }, 'Remove');
  const note = h('small', { class: 'cover-photo__note', role: 'status' });
  const altId = `cover-alt-${Math.random().toString(36).slice(2, 8)}`;
  altInput.id = altId;

  const show = () => {
    const value = urlInput.value.trim();
    preview.hidden = !value;
    empty.hidden = Boolean(value);
    remove.hidden = !value;
    upload.textContent = value ? 'Replace photo' : 'Upload a photo';
    if (value) preview.src = value; else preview.removeAttribute('src');
  };
  upload.addEventListener('click', () => picker.click());
  remove.addEventListener('click', () => { urlInput.value = ''; show(); });
  urlInput.addEventListener('change', show);
  picker.addEventListener('change', async () => {
    const fileObj = picker.files[0];
    picker.value = '';
    if (!fileObj) return;
    note.textContent = 'Uploading…';
    upload.disabled = true;
    try {
      urlInput.value = await uploadPhoto(db, fileObj, folder);
      note.textContent = 'Uploaded. Describe the photo below.';
      show();
      altInput.focus();
    } catch (error) {
      note.textContent = error.message || 'The photo could not be uploaded.';
    } finally {
      upload.disabled = false;
    }
  });
  show();

  return h('div', { class: 'field-row wide cover-photo' },
    h('span', { class: 'story-editor__label' }, label),
    h('div', { class: 'cover-photo__box' },
      h('div', { class: 'cover-photo__frame' }, preview, empty),
      h('div', { class: 'cover-photo__side' },
        h('div', { class: 'cover-photo__actions' }, upload, remove),
        note,
        h('details', { class: 'cover-photo__url' }, h('summary', {}, 'Or use a web address'), urlInput))),
    h('label', { for: altId, class: 'cover-photo__alt-label' }, 'Describe the photo'),
    altInput,
    h('small', {}, hint),
    picker);
}

// Small clean-ups before saving: no empty paragraphs, no untouched caption placeholder,
// and no bold inside headings (they are already bold).
export function tidyStory(html) {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.querySelectorAll('figcaption').forEach((cap) => { if (!cap.textContent.trim() || cap.textContent.trim() === 'Write a caption, or delete this line') cap.remove(); });
  box.querySelectorAll('h2 b, h2 strong, h3 b, h3 strong').forEach((el) => el.replaceWith(...el.childNodes));
  box.querySelectorAll('p, li, blockquote, h2, h3').forEach((el) => { if (!el.textContent.trim() && !el.querySelector('img')) el.remove(); });
  box.querySelectorAll('figure').forEach((fig) => { if (!fig.querySelector('img')) fig.remove(); });
  box.querySelectorAll('ul, ol').forEach((list) => { if (!list.children.length) list.remove(); });
  return box.innerHTML;
}

// A set of photos (for an event gallery): upload several at once, remove any, drag to reorder.
// The addresses are kept one per line in a hidden field named "gallery".
export function galleryField({ urls = [], db, folder = 'events', max = 24, label = 'Gallery', hint = '' }) {
  let list = [...urls];
  const store = h('textarea', { name: 'gallery', hidden: true, tabindex: '-1', 'aria-hidden': 'true' });
  const grid = h('ul', { class: 'gallery-field__grid' });
  const picker = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const add = h('button', { class: 'btn btn--small', type: 'button' }, 'Add photos');
  const note = h('small', { class: 'cover-photo__note', role: 'status' });
  let dragged = null;

  function draw() {
    store.value = list.join('\n');
    add.disabled = list.length >= max;
    grid.replaceChildren(...list.map((url, index) => {
      const remove = h('button', { class: 'gallery-field__remove', type: 'button', 'aria-label': `Remove photo ${index + 1}` }, '×');
      remove.addEventListener('click', () => { list.splice(index, 1); draw(); });
      const item = h('li', { class: 'gallery-field__item', draggable: 'true' }, h('img', { src: url, alt: '' }), remove);
      item.addEventListener('dragstart', () => { dragged = index; });
      item.addEventListener('dragover', (event) => event.preventDefault());
      item.addEventListener('drop', (event) => {
        event.preventDefault();
        if (dragged === null || dragged === index) return;
        const [moved] = list.splice(dragged, 1);
        list.splice(index, 0, moved);
        dragged = null;
        draw();
      });
      return item;
    }));
  }
  add.addEventListener('click', () => picker.click());
  picker.addEventListener('change', async () => {
    const files = [...picker.files].slice(0, max - list.length);
    picker.value = '';
    add.disabled = true;
    try {
      for (const [i, fileObj] of files.entries()) {
        note.textContent = `Uploading photo ${i + 1} of ${files.length}…`;
        list.push(await uploadPhoto(db, fileObj, folder));
        draw();
      }
      note.textContent = files.length ? 'Photos added. Drag them to change the order.' : '';
    } catch (error) {
      note.textContent = error.message || 'A photo could not be uploaded.';
    } finally {
      draw();
    }
  });
  draw();

  return h('div', { class: 'field-row wide gallery-field' },
    h('span', { class: 'story-editor__label' }, label),
    grid,
    h('div', { class: 'cover-photo__actions' }, add, note),
    h('small', {}, hint || `Up to ${max} photos, shown under the write-up on the event page. Drag to reorder.`),
    store, picker);
}
