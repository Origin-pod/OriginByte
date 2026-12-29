/** Path and file shaping for the sealed editor. No network, no secrets. */

export const LAB_PATH = 'src/data/lab.json';
export const VISIBILITY_PATH = 'src/data/folder-visibility.json';
export const WRITINGS_FOLDER = 'writings';

/**
 * Note directories the admin may read or write, relative to src/content/docs/notes/.
 * Each segment is a slug. This is an exact allowlist, not a pattern over user paths.
 */
export const NOTE_FOLDERS = Object.freeze([
  'theoretical-physics',
  'quantum-computing',
  'handbooks',
  'frontend',
  'browser',
  'backend',
  'databases',
  'system-programming',
  'os',
  'dev-tooling',
  'conference-talks',
  'research-papers',
  'thinking-patterns',
  'learning-resources/book-notes',
  'learning-resources/courses',
  'learning-resources/to-read',
  'projects',
  'projects/hacks',
  'projects/handsfree',
  'projects/luminajs',
  'projects/prompt-library',
  'random-explorations',
]);

/** Shelves that stay off the public site. Must match src/data/private.ts. */
export const PRIVATE_NOTE_FOLDERS = Object.freeze([
  'theoretical-physics',
  'quantum-computing',
  'handbooks',
]);

export const FOLDER_LABELS = Object.freeze({
  writings: 'Writings',
  'theoretical-physics': 'Physics',
  'quantum-computing': 'Quantum computing',
  handbooks: 'Handbooks',
  frontend: 'Frontend',
  browser: 'Browser',
  backend: 'Backend',
  databases: 'Databases',
  'system-programming': 'Systems programming',
  os: 'Operating systems',
  'dev-tooling': 'Dev tooling',
  'conference-talks': 'Conference talks',
  'research-papers': 'Research papers',
  'thinking-patterns': 'Thinking patterns',
  'learning-resources/book-notes': 'Learning resources / Book notes',
  'learning-resources/courses': 'Learning resources / Courses',
  'learning-resources/to-read': 'Learning resources / To read',
  projects: 'Projects',
  'projects/hacks': 'Projects / Hacks',
  'projects/handsfree': 'Projects / Handsfree',
  'projects/luminajs': 'Projects / LuminaJS',
  'projects/prompt-library': 'Projects / Prompt library',
  'random-explorations': 'Random explorations',
});

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KNOWN_FRONTMATTER = new Set(['title', 'description', 'date', 'private']);
export const NOTE_FRONTMATTER = new Set(['title', 'description', 'private']);
const ICONS = new Set([
  'brain', 'lines', 'shield', 'art', 'nodes', 'chart', 'wave', 'bloom',
  'plus', 'dash', 'bookmark', 'die', 'cube', 'book',
]);
const SWATCHES = new Set(['verm', 'sand', 'moss', 'blue', 'black', 'lilac', 'cream', 'rose']);
/** Legacy lab.json group values, mapped to freeform categories. */
const LEGACY_GROUPS = Object.freeze({ here: 'Projects', ou: 'Projects', sq: 'Projects' });
export const DEFAULT_LINK_CATEGORY = 'Resources';
export const MAX_LAB_LINKS = 200;
export const MAX_CATEGORY_LENGTH = 40;

function isSlug(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 80 && SLUG.test(value);
}

function isAllowlistedFolder(folder) {
  if (folder === WRITINGS_FOLDER) return true;
  if (!NOTE_FOLDERS.includes(folder)) return false;
  return folder.split('/').every((part) => SLUG.test(part));
}

/** Built-in default before folder-visibility.json overrides it. */
export function defaultFolderPrivate(folder) {
  if (folder === WRITINGS_FOLDER) return false;
  const root = String(folder ?? '').split('/')[0];
  return PRIVATE_NOTE_FOLDERS.includes(folder) || PRIVATE_NOTE_FOLDERS.includes(root);
}

export function folderIsPrivate(folder, config) {
  const override = config && config.folders ? config.folders[folder] : undefined;
  if (override === true || override === false) return override;
  return defaultFolderPrivate(folder);
}

/** true / false are explicit. null means the file inherits the folder. */
export function resolvePrivate(explicit, folderPrivate) {
  if (explicit === true) return true;
  if (explicit === false) return false;
  return folderPrivate === true;
}

function visibilityLine(chosen, folderPrivate) {
  if (chosen !== true && chosen !== false) return null;
  if (chosen === (folderPrivate === true)) return null;
  return chosen ? 'private: true' : 'private: false';
}

export function sanitizeFolderVisibility(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Folder visibility needs a folders object.' };
  }
  const map = input.folders;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    return { error: 'Folder visibility needs a folders object.' };
  }
  /** @type {Record<string, boolean>} */
  const folders = {};
  for (const [key, value] of Object.entries(map)) {
    if (!isAllowlistedFolder(key)) return { error: 'That folder is not editable.' };
    if (value !== true && value !== false) return { error: 'Visibility must be public or private.' };
    if (value !== defaultFolderPrivate(key)) folders[key] = value;
  }
  return { config: { folders } };
}

export function parseFolderVisibility(text) {
  try {
    return sanitizeFolderVisibility(JSON.parse(String(text ?? '')));
  } catch {
    return { error: 'folder-visibility.json is not valid JSON.' };
  }
}

export function setFolderVisibility(config, folder, isPrivate) {
  if (!isAllowlistedFolder(folder)) return { error: 'That folder is not editable.' };
  if (isPrivate !== true && isPrivate !== false) return { error: 'Visibility must be public or private.' };
  const folders = { ...(config && config.folders ? config.folders : {}) };
  if (isPrivate === defaultFolderPrivate(folder)) delete folders[folder];
  else folders[folder] = isPrivate;
  return sanitizeFolderVisibility({ folders });
}

export function formatFolderVisibility(config) {
  const cleaned = sanitizeFolderVisibility(config || { folders: {} });
  const folders = cleaned.config ? cleaned.config.folders : {};
  /** @type {Record<string, boolean>} */
  const ordered = {};
  for (const key of Object.keys(folders).sort()) ordered[key] = folders[key];
  return `${JSON.stringify({ folders: ordered }, null, 2)}\n`;
}

export function writingFilePath(slug) {
  return pageFilePath(WRITINGS_FOLDER, slug, 'md');
}

/**
 * Map a folder id + slug to a repo path, or null when it is not on the allowlist.
 * Folders are exact ids. Slugs are a single path segment. `..` never resolves.
 */
export function pageFilePath(folder, slug, extension = 'md') {
  if (typeof folder !== 'string' || typeof slug !== 'string') return null;
  if (folder !== folder.trim() || slug !== slug.trim()) return null;
  if (folder.includes('..') || folder.includes('\\') || folder.includes('\0') || folder.includes('%')) return null;
  if (slug.includes('..') || slug.includes('/') || slug.includes('\\') || slug.includes('%') || slug.includes('\0')) return null;
  if (extension !== 'md' && extension !== 'mdx') return null;
  if (!isSlug(slug) || !isAllowlistedFolder(folder)) return null;
  if (folder === WRITINGS_FOLDER) {
    if (extension !== 'md') return null;
    return `src/content/blog/${slug}.md`;
  }
  return `src/content/docs/notes/${folder}/${slug}.${extension}`;
}

export function isAllowedWritePath(path) {
  if (path === LAB_PATH || path === VISIBILITY_PATH) return true;
  if (typeof path !== 'string') return false;
  if (path.includes('..') || path.includes('\\') || path.includes('\0') || path.includes('//') || path.includes('%')) {
    return false;
  }
  const blog = /^src\/content\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/.exec(path);
  if (blog) return pageFilePath(WRITINGS_FOLDER, blog[1], 'md') === path;
  const note = /^src\/content\/docs\/notes\/(.+)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.(md|mdx)$/.exec(path);
  if (!note) return false;
  return pageFilePath(note[1], note[2], note[3]) === path;
}

/**
 * A Markdown page the on-site editor may open. Lab and folder-visibility JSON
 * stay on their own routes. Returns null for anything off the allowlist.
 */
export function contentFileRef(path) {
  if (typeof path !== 'string' || path !== path.trim()) return null;
  if (path === LAB_PATH || path === VISIBILITY_PATH) return null;
  if (!isAllowedWritePath(path)) return null;
  const blog = /^src\/content\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/.exec(path);
  if (blog) return { folder: WRITINGS_FOLDER, slug: blog[1], ext: 'md', path };
  const note = /^src\/content\/docs\/notes\/(.+)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.(md|mdx)$/.exec(path);
  if (!note || pageFilePath(note[1], note[2], note[3]) !== path) return null;
  return { folder: note[1], slug: note[2], ext: note[3], path };
}

/**
 * Where the calm editor's Back control may go. Shelves, or a public note/writing.
 * Anything else, including the admin API, is dropped.
 */
export function safeEditorReturn(value) {
  if (typeof value !== 'string') return '';
  const path = value.trim();
  if (path.length < 2 || path.length > 300) return '';
  if (!path.startsWith('/') || path.startsWith('//')) return '';
  if (path.includes('\\') || path.includes('..') || path.includes('://') || path.includes('?') || path.includes('#') || path.includes('%')) {
    return '';
  }
  if (/[\u0000-\u001f\s]/.test(path)) return '';
  if (path === '/api/void' || path === '/api/void/') return '/api/void';
  if (path === '/notes/' || path === '/blog/') return path;
  if (/^\/(?:notes|blog)\/(?:[a-z0-9-]+\/)+$/.test(path)) return path;
  return '';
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

export function parseWriting(text, known = KNOWN_FRONTMATTER) {
  const source = String(text ?? '').replace(/\r\n/g, '\n');
  const match = source.match(/^---\n([\s\S]*?)\n---\n?/);
  const raw = match ? match[1] : '';
  let body = match ? source.slice(match[0].length) : source;
  if (body.startsWith('\n')) body = body.slice(1);
  /** @type {Record<string, string>} */
  const data = {};
  /** @type {string[]} */
  const extra = [];
  let keepBlock = false;
  for (const line of raw.split('\n')) {
    if (!line.trim()) {
      keepBlock = false;
      continue;
    }
    const top = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (top) {
      if (known.has(top[1])) {
        data[top[1]] = unquote(top[2].trim());
        keepBlock = false;
      } else {
        extra.push(line.trimEnd());
        keepBlock = true;
      }
      continue;
    }
    if (keepBlock && /^[ \t]/.test(line)) extra.push(line.trimEnd());
    else keepBlock = false;
  }
  return {
    title: data.title || '',
    date: data.date || '',
    description: data.description || '',
    private: data.private === 'true' ? true : data.private === 'false' ? false : null,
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

export function buildWritingMarkdown(input, folderPrivate = false) {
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
  const visibility = visibilityLine(input.private, folderPrivate);
  if (visibility) lines.push(visibility);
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

function extraLines(input, known) {
  if (!Array.isArray(input.extra)) return [];
  /** @type {string[]} */
  const lines = [];
  for (const line of input.extra) {
    if (typeof line !== 'string' || line.length > 400 || /[\r\n\0]/.test(line)) continue;
    const top = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (top) {
      if (known.has(top[1])) continue;
      lines.push(line.trimEnd());
      continue;
    }
    if (lines.length && /^[ \t]+\S/.test(line)) lines.push(line.trimEnd());
  }
  return lines;
}

export function buildNoteMarkdown(input, folderPrivate = false) {
  if (!input || typeof input !== 'object') return { error: 'Missing page.' };
  const title = cleanLine(input.title, 180);
  if (title === null) return { error: 'Keep the title under 180 characters.' };
  if (!title) return { error: 'Add a title.' };
  const description = cleanLine(input.description ?? '', 400);
  if (description === null) return { error: 'Keep the description under 400 characters.' };
  if (input.private !== true && input.private !== false && input.private != null) {
    return { error: 'Visibility must be public or private.' };
  }
  let body = String(input.body ?? '').replace(/\r\n/g, '\n');
  if (body.includes('\0')) return { error: 'The page contains an unsupported character.' };
  if (body.length > 200_000) return { error: 'That page is too long.' };
  if (body.length && !body.endsWith('\n')) body += '\n';

  const lines = ['---', `title: ${JSON.stringify(title)}`];
  if (description) lines.push(`description: ${JSON.stringify(description)}`);
  const visibility = visibilityLine(input.private, folderPrivate);
  if (visibility) lines.push(visibility);
  lines.push(...extraLines(input, NOTE_FRONTMATTER));
  lines.push('---', '', body);
  return { text: lines.join('\n') };
}

export function parsePage(text, folder) {
  const known = folder === WRITINGS_FOLDER ? KNOWN_FRONTMATTER : NOTE_FRONTMATTER;
  return parseWriting(text, known);
}

export function buildPageMarkdown(folder, input, folderPrivate) {
  const inherited = folderPrivate === true || folderPrivate === false ? folderPrivate : defaultFolderPrivate(folder);
  if (folder === WRITINGS_FOLDER) return buildWritingMarkdown(input, inherited);
  return buildNoteMarkdown(input, inherited);
}

function normalizeHeading(value) {
  return String(value ?? '')
    .replace(/[ \t]+#+\s*$/, '')
    .replace(/\\([\\`*_{}[\]()#+.!-])/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Drop Markdown h1 lines that repeat the page title. The sealed page already
 * renders that title once. Fenced code is left untouched.
 */
export function markdownWithoutDuplicateTitle(title, markdown) {
  const source = String(markdown ?? '').replace(/\r\n/g, '\n');
  const pageTitle = normalizeHeading(title);
  if (!pageTitle) return source;
  const parts = source.split(/(```[\s\S]*?```)/g);
  const next = parts
    .map((part, index) => {
      if (index % 2 === 1) return part;
      return part.replace(/^[ \t]{0,3}#(?!#)[ \t]+([^\n]+)$/gm, (line, text) =>
        normalizeHeading(text) === pageTitle ? '' : line,
      );
    })
    .join('')
    .replace(/^\n+/, '')
    .replace(/\n{3,}/g, '\n\n');
  return next;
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

/** Stable filter key for a freeform category label. */
export function categoryKey(category) {
  return String(category ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function cleanCategory(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!text) return '';
  if (text.length > MAX_CATEGORY_LENGTH) return null;
  if (/[\u0000-\u001f\u007f<>{}[\]\\`]/.test(text)) return null;
  return text;
}

function resolveCategory(item) {
  if (Object.prototype.hasOwnProperty.call(item, 'category')) {
    return cleanCategory(item.category);
  }
  const legacy = LEGACY_GROUPS[item.group];
  if (legacy) return legacy;
  return '';
}

function resolveVisibility(item) {
  if (item.visibility === 'private' || item.private === true) return 'private';
  if (item.visibility === 'public' || item.private === false) return 'public';
  if (item.visibility == null && item.private == null) return 'public';
  return null;
}

function resolveLabFlag(item) {
  if (item.lab === true) return true;
  if (item.lab === false) return false;
  if (item.lab == null) return Object.prototype.hasOwnProperty.call(LEGACY_GROUPS, item.group);
  return null;
}

/** Public build helper: private links never leave the sealed shelves. */
export function isPublicLabEntry(entry) {
  return Boolean(entry && entry.visibility !== 'private');
}

export function sanitizeLabEntries(input) {
  if (!Array.isArray(input)) return { error: 'Links must be a list.' };
  if (input.length > MAX_LAB_LINKS) return { error: 'That is too many links.' };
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
    const category = resolveCategory(item);
    if (category === null) {
      return { error: `Keep each category under ${MAX_CATEGORY_LENGTH} characters, without markup.` };
    }
    const visibility = resolveVisibility(item);
    if (visibility === null) return { error: 'Visibility must be public or private.' };
    const lab = resolveLabFlag(item);
    if (lab === null) return { error: 'Lab must be on or off.' };
    const external = /^https?:\/\//i.test(href);
    const swatch = SWATCHES.has(item.swatch) ? item.swatch : 'sand';
    const icon = ICONS.has(item.icon) ? item.icon : 'plus';
    /** @type {Record<string, string | boolean>} */
    const entry = { title, blurb };
    if (item.blurbPlaceholder === true) entry.blurbPlaceholder = true;
    entry.href = href;
    entry.external = external;
    entry.category = category;
    entry.visibility = visibility;
    entry.lab = lab;
    entry.swatch = swatch;
    entry.icon = icon;
    entries.push(entry);
  }
  return { entries };
}

export function formatLab(entries) {
  return `${JSON.stringify(entries, null, 2)}\n`;
}
