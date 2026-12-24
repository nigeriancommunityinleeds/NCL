// Shared helpers for the public site: database reads and writes over the REST API, and a safe DOM builder.
// No side effects, so any page script can import it.
import { SUPABASE_KEY, SUPABASE_URL } from './ncl-config.js';

const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };

export async function rest(path, { method = 'GET', body, prefer } = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: prefer ? { ...headers, Prefer: prefer } : headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(data?.message || data?.msg || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

// Small DOM builder: text is always set as text, never as HTML.
export function h(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value; // only for fixed markup or HTML already cleaned with DOMPurify
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false || child === '') continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

let settingsPromise;
export function settings() {
  settingsPromise ??= rest('/rest/v1/settings?select=key,value').then((rows) => Object.fromEntries(rows.map((row) => [row.key, row.value])));
  return settingsPromise;
}
