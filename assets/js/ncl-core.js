// Shared helpers for the public site: database reads and writes over the REST API, and a safe DOM builder.
// No side effects, so any page script can import it.
import { LIVE_SUPABASE_KEY, LIVE_SUPABASE_URL, SUPABASE_KEY, SUPABASE_URL } from './ncl-config.js?v=2';

async function request(baseUrl, key, path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  const response = await fetch(`${baseUrl}${path}`, {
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

// Reads on localhost use the local Supabase when it is running; if it is not
// (connection refused), they fall back to the live public database so news,
// events and the calendar still show on the local preview. Writes never fall back.
export async function rest(path, options = {}) {
  try {
    return await request(SUPABASE_URL, SUPABASE_KEY, path, options);
  } catch (error) {
    const offline = error instanceof TypeError;
    if ((options.method || 'GET') === 'GET' && offline && SUPABASE_URL !== LIVE_SUPABASE_URL) {
      return request(LIVE_SUPABASE_URL, LIVE_SUPABASE_KEY, path, options);
    }
    throw error;
  }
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
