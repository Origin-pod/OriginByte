/** Path and file shaping for the sealed editor. No network, no secrets. */

export const LAB_PATH = 'src/data/lab.json';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KNOWN_FRONTMATTER = new Set(['title', 'description', 'date', 'private']);
const ICONS = new Set([
  'brain', 'lines', 'shield', 'art', 'nodes', 'chart', 'wave', 'bloom',
  'plus', 'dash', 'bookmark', 'die', 'cube', 'book',
]);
const SWATCHES = new Set(['verm', 'sand', 'moss', 'blue', 'black', 'lilac', 'cream', 'rose']);
const GROUPS = new Set(['here', 'ou', 'sq']);

export function writingFilePath(slug) {
  if (typeof slug !== 'string') return null;
  if (slug.length < 1 || slug.length > 80) return null;
  if (!SLUG.test(slug)) return null;
  return `src/content/blog/${slug}.md`;
}

export function isAllowedWritePath(path) {
  if (path === LAB_PATH) return true;
  return /^src\/content\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(path);
}

function unquote(value) {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    try {
      const parsed = JSON.parse(value);
      return typeof parsed === 'string' ? parsed : value;
    } catch {
      return value.slice(1, -1);
    }
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1);
  return value;
}

export function parseWriting(text) {
  const source = String(text ?? '').replace(/\r\n/g, '\n');
  const match = source.match(/^---\n([\s\S]*?)\n---\n?/);
  const raw = match ? match[1] : '';
  let body = match ? source.slice(match[0].length) : source;
  if (body.startsWith('\n')) body = body.slice(1);
  /** @type {Record<string, string>} */
  const data = {};
  /** @type {string[]} */
  const extra = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    const found = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!found) continue;
    if (KNOWN_FRONTMATTER.has(found[1])) data[found[1]] = unquote(found[2].trim());
    else extra.push(line.trim());
  }
  return {
    title: data.title || '',
    date: data.date || '',
    description: data.description || '',
    private: data.private === 'true',
    body,
    extra,
  };
}

function cleanLine(value, max) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .trim();
  if (text.length > max) return null;
  return text;
}

function validDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function buildWritingMarkdown(input) {
  if (!input || typeof input !== 'object') return { error: 'Missing writing.' };
  const title = cleanLine(input.title, 180);
  if (title === null) return { error: 'Keep the title under 180 characters.' };
  if (!title) return { error: 'Add a title.' };
  const date = String(input.date ?? '').trim();
  if (!validDate(date)) return { error: 'Date must be YYYY-MM-DD.' };
  const description = cleanLine(input.description ?? '', 400);
  if (description === null) return { error: 'Keep the description under 400 characters.' };
  if (input.private !== true && input.private !== false && input.private != null) {
    return { error: 'Visibility must be public or private.' };
  }
  let body = String(input.body ?? '').replace(/\r\n/g, '\n');
  if (body.includes('\0')) return { error: 'The writing contains an unsupported character.' };
  if (body.length > 200_000) return { error: 'That writing is too long.' };
  if (!body.endsWith('\n')) body += '\n';

  const lines = ['---', `title: ${JSON.stringify(title)}`, `date: ${JSON.stringify(date)}`];
  if (description) lines.push(`description: ${JSON.stringify(description)}`);
  if (input.private === true) lines.push('private: true');
  if (Array.isArray(input.extra)) {
    for (const line of input.extra) {
      if (typeof line !== 'string' || line.length > 200 || /[\r\n]/.test(line)) continue;
      if (!/^[A-Za-z0-9_-]+:\s+\S.*$/.test(line)) continue;
      const key = line.slice(0, line.indexOf(':'));
      if (KNOWN_FRONTMATTER.has(key)) continue;
      lines.push(line);
    }
  }
  lines.push('---', '', body);
  return { text: lines.join('\n') };
}

function cleanHref(value) {
  const href = String(value ?? '').trim();
  if (!href || href.length > 400) return '';
  if (/[\u0000-\u001f\u007f\s]/.test(href)) return '';
  if (href.startsWith('/') && !href.startsWith('//') && !href.includes('\\') && !href.includes('..') && !href.includes(':')) {
    return href;
  }
  if (!/^https?:\/\//i.test(href)) return '';
  let url;
  try {
    url = new URL(href);
  } catch {
    return '';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
  if (url.username || url.password) return '';
  return href;
}

export function sanitizeLabEntries(input) {
  if (!Array.isArray(input)) return { error: 'Links must be a list.' };
  if (input.length > 80) return { error: 'That is too many links.' };
  const entries = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') return { error: 'Each link needs a title and a URL.' };
    const title = cleanLine(item.title, 120);
    if (title === null) return { error: 'Keep each title under 120 characters.' };
    if (!title) return { error: 'Each link needs a title.' };
    const blurb = cleanLine(item.blurb ?? '', 400);
    if (blurb === null) return { error: 'Keep each description under 400 characters.' };
    const href = cleanHref(item.href);
    if (!href) return { error: `"${title}" needs an http(s) URL or a site path.` };
    const external = /^https?:\/\//i.test(href);
    const group = GROUPS.has(item.group) ? item.group : external ? 'sq' : 'here';
    const swatch = SWATCHES.has(item.swatch) ? item.swatch : 'sand';
    const icon = ICONS.has(item.icon) ? item.icon : 'plus';
    /** @type {Record<string, string | boolean>} */
    const entry = { title, blurb };
    if (item.blurbPlaceholder === true) entry.blurbPlaceholder = true;
    entry.href = href;
    entry.external = external;
    entry.group = group;
    entry.swatch = swatch;
    entry.icon = icon;
    entries.push(entry);
  }
  return { entries };
}

export function formatLab(entries) {
  return `${JSON.stringify(entries, null, 2)}\n`;
}
