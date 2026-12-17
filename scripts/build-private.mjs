/**
 * Render sealed read views into the void edge function, not into dist/.
 * Public pages stay in the static site. Private pages are omitted from dist/ and Pagefind.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { marked } from 'marked';
import {
  FOLDER_LABELS,
  NOTE_FOLDERS,
  NOTE_FRONTMATTER,
  VISIBILITY_PATH,
  WRITINGS_FOLDER,
  folderIsPrivate,
  markdownWithoutDuplicateTitle,
  pageFilePath,
  parseFolderVisibility,
  parseWriting,
  resolvePrivate,
  writingFilePath,
} from '../netlify/edge-shared/admin-files.js';
import { headingTexts, renderReadPage, renderSealedIndex } from './sealed-desk.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOTES = join(ROOT, 'src/content/docs/notes');
const BLOG = join(ROOT, 'src/content/blog');
const LAB = join(ROOT, 'src/data/lab.json');
const OUT = join(ROOT, 'netlify/edge-functions/void.js');
const CLIENT = join(ROOT, 'scripts/sealed-desk-client.js');

marked.use({ gfm: true });

const visibilityFile = await readFile(join(ROOT, VISIBILITY_PATH), 'utf8');
const visibility = parseFolderVisibility(visibilityFile);
if (visibility.error) throw new Error(visibility.error);
const config = visibility.config;

const privateHrefs = [];
const publicExceptions = [];
const privatePrefixes = [];
const files = {};
const read = {};

function noteHref(folder, slug) {
  const rel = slug === 'index' ? folder : `${folder}/${slug}`;
  return `/notes/${rel}/`;
}

function assertSingleTitle(html, title) {
  const key = String(title || 'Note').trim().toLowerCase();
  const hits = headingTexts(html).filter((text) => text.toLowerCase() === key);
  if (hits.length > 1) throw new Error(`Heading rendered ${hits.length} times: ${title}`);
}

function articleHtml(page) {
  const source = markdownWithoutDuplicateTitle(page.title, page.body || '');
  const html = renderReadPage({
    ...page,
    html: marked.parse(source),
  });
  assertSingleTitle(html, page.title || 'Note');
  return html;
}

for (const folder of NOTE_FOLDERS) {
  if (folderIsPrivate(folder, config)) privatePrefixes.push(`/notes/${folder}`);
}

async function notePages(folder) {
  const dir = join(NOTES, folder);
  const entries = (await readdir(dir, { withFileTypes: true })).filter((entry) => entry.isFile() && /\.mdx?$/.test(entry.name));
  const notes = [];
  const inherited = folderIsPrivate(folder, config);
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const ext = entry.name.endsWith('.mdx') ? 'mdx' : 'md';
    const slug = entry.name.slice(0, -(ext.length + 1));
    const path = pageFilePath(folder, slug, ext);
    if (!path) throw new Error(`Note filename is not editable: ${folder}/${entry.name}`);
    const parsed = parseWriting(await readFile(join(dir, entry.name), 'utf8'), NOTE_FRONTMATTER);
    const sealed = resolvePrivate(parsed.private, inherited);
    const href = noteHref(folder, slug);
    const page = {
      folder,
      folderLabel: FOLDER_LABELS[folder],
      slug,
      ext,
      path,
      href,
      title: parsed.title || slug,
      date: '',
      description: parsed.description,
      private: sealed,
      explicit: parsed.private,
      body: parsed.body,
      extra: parsed.extra,
    };
    read[href] = articleHtml(page);
    files[path] = href;
    if (sealed) privateHrefs.push(href);
    else if (inherited) publicExceptions.push(href);
    notes.push(page);
  }
  notes.sort((a, b) => a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug));
  return notes;
}

const writingNames = (await readdir(BLOG)).filter((name) => !name.startsWith('.')).sort();
const writingsPrivate = folderIsPrivate(WRITINGS_FOLDER, config);
const writings = [];
for (const name of writingNames) {
  if (!name.endsWith('.md')) throw new Error(`Unexpected file in src/content/blog: ${name}`);
  const slug = name.slice(0, -3);
  const path = writingFilePath(slug);
  if (!path) throw new Error(`Blog filename is not a safe slug: ${name}`);
  const parsed = parseWriting(await readFile(join(BLOG, name), 'utf8'));
  const sealed = resolvePrivate(parsed.private, writingsPrivate);
  const href = `/blog/${slug}/`;
  const page = {
    folder: WRITINGS_FOLDER,
    folderLabel: FOLDER_LABELS[WRITINGS_FOLDER],
    slug,
    ext: 'md',
    path,
    href,
    title: parsed.title || slug,
    date: parsed.date,
    description: parsed.description,
    private: sealed,
    body: parsed.body,
    extra: parsed.extra,
  };
  read[href] = articleHtml(page);
  files[path] = href;
  if (sealed) privateHrefs.push(href);
  writings.push(page);
}
writings.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.slug.localeCompare(a.slug));

const folders = [
  {
    id: WRITINGS_FOLDER,
    label: FOLDER_LABELS[WRITINGS_FOLDER],
    private: writingsPrivate,
    pages: writings,
  },
];
for (const folder of NOTE_FOLDERS) {
  if (!FOLDER_LABELS[folder]) throw new Error(`Missing folder label: ${folder}`);
  folders.push({
    id: folder,
    label: FOLDER_LABELS[folder],
    private: folderIsPrivate(folder, config),
    pages: await notePages(folder),
  });
}

const lab = JSON.parse(await readFile(LAB, 'utf8'));
if (!Array.isArray(lab)) throw new Error('src/data/lab.json must be a list');

read['/api/void'] = await renderSealedIndex({ folders, lab });
const indexHeadings = headingTexts(read['/api/void']);
const seen = new Map();
for (const text of indexHeadings) {
  const key = text.toLowerCase();
  seen.set(key, (seen.get(key) || 0) + 1);
  if (seen.get(key) > 1) throw new Error(`Sealed shelves heading rendered twice: ${text}`);
}

function replaceMarker(source, startToken, endToken, value) {
  const start = source.indexOf(startToken);
  const end = source.lastIndexOf(endToken);
  if (start < 0 || end < start) throw new Error(`void.js is missing ${startToken}`);
  return `${source.slice(0, start)}${startToken} ${value} ${endToken}${source.slice(end + endToken.length)}`;
}

// Netlify's edge bundler fails on a multi-megabyte source line. Keep every
// emitted line short, and gzip each page so a request inflates only that page.
const CHUNK = 2000;
const MAX_LINE = 8000;

function chunkString(value) {
  const chunks = [];
  for (let i = 0; i < value.length; i += CHUNK) chunks.push(value.slice(i, i + CHUNK));
  return chunks;
}

function packBytes(bytes) {
  return chunkString(gzipSync(bytes).toString('base64'));
}

function emitArray(chunks, indent) {
  if (!chunks.length) return '[]';
  const pad = `${indent}  `;
  return `[\n${chunks.map((chunk) => `${pad}${JSON.stringify(chunk)}`).join(',\n')}\n${indent}]`;
}

function emitCatalog(meta, pages) {
  const lines = ['{'];
  lines.push(`  "meta": ${emitArray(packBytes(Buffer.from(JSON.stringify(meta), 'utf8')), '  ')},`);
  lines.push('  "read": {');
  const entries = Object.entries(pages);
  entries.forEach(([key, html], index) => {
    const packed = packBytes(Buffer.from(html, 'utf8'));
    const back = gunzipSync(Buffer.from(packed.join(''), 'base64')).toString('utf8');
    if (back !== html) throw new Error(`Sealed page did not round-trip: ${key}`);
    const comma = index === entries.length - 1 ? '' : ',';
    lines.push(`    ${JSON.stringify(key)}: ${emitArray(packed, '    ')}${comma}`);
  });
  lines.push('  }');
  lines.push('}');
  return lines.join('\n');
}

function assertShortLines(label, source) {
  const longest = source.split('\n').reduce((max, line) => Math.max(max, line.length), 0);
  if (longest > MAX_LINE) throw new Error(`${label} has a ${longest}-character line; the edge bundler rejects it`);
}

async function treeHas(dir, needle) {
  if (!existsSync(dir)) return false;
  const bytes = Buffer.from(needle);
  const walk = async (folder) => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const full = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (await walk(full)) return true;
      } else if ((await readFile(full)).includes(bytes)) return true;
    }
    return false;
  };
  return walk(dir);
}

function distFile(href) {
  const rel = href.replace(/^\//, '').replace(/\/$/, '');
  return join(ROOT, 'dist', rel, 'index.html');
}

const distRoot = join(ROOT, 'dist');
if (existsSync(distRoot)) {
  const pagefind = join(distRoot, 'pagefind');
  if (!existsSync(pagefind)) throw new Error('Pagefind index is missing from dist/');
  const pages = folders.flatMap((folder) => folder.pages);
  for (const page of pages) {
    const published = existsSync(distFile(page.href));
    if (page.private && published) throw new Error(`Private page leaked into dist: ${page.href}`);
    if (!page.private && !published) throw new Error(`Public page missing from dist: ${page.href}`);
    if (page.private && (await treeHas(pagefind, page.href.replace(/\/$/, '')))) {
      throw new Error(`Private page leaked into Pagefind: ${page.href}`);
    }
  }
  const notesIndex = join(distRoot, 'notes/index.html');
  if (existsSync(notesIndex)) {
    const index = await readFile(notesIndex, 'utf8');
    for (const page of pages) {
      if (!page.href.startsWith('/notes/')) continue;
      if (page.private && index.includes(page.href)) {
        throw new Error(`Private note linked from the public notes index: ${page.href}`);
      }
    }
  }
  const blogIndexPath = join(distRoot, 'blog/index.html');
  if (existsSync(blogIndexPath)) {
    const index = await readFile(blogIndexPath, 'utf8');
    for (const page of writings) {
      if (page.private && index.includes(page.slug)) {
        throw new Error(`Private writing linked from the public blog index: ${page.slug}`);
      }
    }
  }
  if (await treeHas(distRoot, '/api/void-admin')) throw new Error('Admin API path leaked into dist/');
  if (await treeHas(distRoot, 'id="desk-data"')) throw new Error('Sealed editor leaked into dist/');
  if (await treeHas(distRoot, 'OB_EDITOR')) throw new Error('Sealed editor marker leaked into dist/');
}

const editor = await readFile(CLIENT, 'utf8');
if (editor.includes('</script>')) throw new Error('sealed desk client cannot contain a closing script tag');
const emitted = emitCatalog(
  { private: privateHrefs, publicExceptions, privatePrefixes, files },
  read,
);
const emittedEditor = emitArray(chunkString(editor), '');
assertShortLines('sealed catalog', emitted);
assertShortLines('sealed editor', emittedEditor);
let source = await readFile(OUT, 'utf8');
source = replaceMarker(source, '/* BEGIN_PAGES */', '/* END_PAGES */', emitted);
source = replaceMarker(source, '/* BEGIN_EDITOR */', '/* END_EDITOR */', emittedEditor);
assertShortLines('void.js', source);
await writeFile(OUT, source);
console.log(`private pages: ${privateHrefs.length} (read views: ${Object.keys(read).length - 1})`);
