/**
 * Render the private shelves and private writings into an edge-function module, not into dist/.
 * The public build omits those pages, so they are not in the static site or the Pagefind index.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import {
  FOLDER_LABELS,
  NOTE_FOLDERS,
  NOTE_FRONTMATTER,
  PRIVATE_NOTE_FOLDERS,
  WRITINGS_FOLDER,
  markdownWithoutDuplicateTitle,
  pageFilePath,
  parseWriting,
  writingFilePath,
} from '../netlify/edge-shared/admin-files.js';
import { headingTexts, renderArticle, renderSealedIndex } from './sealed-desk.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOTES = join(ROOT, 'src/content/docs/notes');
const BLOG = join(ROOT, 'src/content/blog');
const LAB = join(ROOT, 'src/data/lab.json');
const OUT = join(ROOT, 'netlify/edge-functions/void.js');

marked.use({ gfm: true });

function escape(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
}

const pages = {};

function noteHref(folder, slug) {
  const rel = slug === 'index' ? folder : `${folder}/${slug}`;
  return `/notes/${rel}/`;
}

function articleHtml(title, kicker, body) {
  const source = markdownWithoutDuplicateTitle(title, body);
  const label = title || 'Note';
  const flag = kicker ? `<p class="kicker">${escape(kicker)}</p>` : '';
  return renderArticle(
    label,
    `<p class="nav"><a href="/api/void">Sealed shelves</a></p>${flag}<h1>${escape(label)}</h1>${marked.parse(source)}`,
  );
}

function assertSingleTitle(html, title) {
  const key = String(title || 'Note').trim().toLowerCase();
  const hits = headingTexts(html).filter((text) => text.toLowerCase() === key);
  if (hits.length > 1) throw new Error(`Heading rendered ${hits.length} times: ${title}`);
}

for (const shelf of PRIVATE_NOTE_FOLDERS) {
  const files = [];
  const walk = async (folder) => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const full = join(folder, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (/\.mdx?$/.test(entry.name)) files.push(full);
    }
  };
  await walk(join(NOTES, shelf));
  for (const file of files.sort()) {
    const parsed = parseWriting(await readFile(file, 'utf8'), NOTE_FRONTMATTER);
    const rel = relative(NOTES, file).replace(/\.mdx?$/, '').replace(/\\/g, '/');
    const href = `/notes/${rel.endsWith('/index') || rel === 'index' ? rel.replace(/\/?index$/, '') : rel}/`.replace(/\/{2,}/g, '/');
    const html = articleHtml(parsed.title || 'Note', '', parsed.body);
    assertSingleTitle(html, parsed.title || 'Note');
    pages[href] = html;
  }
}

const writingNames = (await readdir(BLOG)).filter((name) => !name.startsWith('.')).sort();
const writings = [];
for (const name of writingNames) {
  if (!name.endsWith('.md')) throw new Error(`Unexpected file in src/content/blog: ${name}`);
  const slug = name.slice(0, -3);
  if (!writingFilePath(slug)) throw new Error(`Blog filename is not a safe slug: ${name}`);
  const parsed = parseWriting(await readFile(join(BLOG, name), 'utf8'));
  writings.push({
    slug,
    href: `/blog/${slug}/`,
    title: parsed.title || slug,
    date: parsed.date,
    description: parsed.description,
    private: parsed.private,
    body: parsed.body,
    extra: parsed.extra,
  });
}
writings.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.slug.localeCompare(a.slug));

for (const post of writings) {
  if (!post.private) continue;
  const html = articleHtml(post.title, 'Private', post.body);
  assertSingleTitle(html, post.title);
  pages[post.href] = html;
}

async function notePages(folder) {
  const dir = join(NOTES, folder);
  const entries = (await readdir(dir, { withFileTypes: true })).filter((entry) => entry.isFile() && /\.mdx?$/.test(entry.name));
  const notes = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const ext = entry.name.endsWith('.mdx') ? 'mdx' : 'md';
    const slug = entry.name.slice(0, -(ext.length + 1));
    if (!pageFilePath(folder, slug, ext)) throw new Error(`Note filename is not editable: ${folder}/${entry.name}`);
    const parsed = parseWriting(await readFile(join(dir, entry.name), 'utf8'), NOTE_FRONTMATTER);
    notes.push({
      slug,
      ext,
      href: noteHref(folder, slug),
      title: parsed.title || slug,
      description: parsed.description,
      body: parsed.body,
      extra: parsed.extra,
    });
  }
  notes.sort((a, b) => a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug));
  return notes;
}

const folders = [
  {
    id: WRITINGS_FOLDER,
    label: FOLDER_LABELS[WRITINGS_FOLDER],
    private: false,
    pages: writings.map((post) => ({
      slug: post.slug,
      ext: 'md',
      href: post.href,
      title: post.title,
      date: post.date,
      description: post.description,
      private: post.private,
      body: post.body,
      extra: post.extra,
    })),
  },
];
for (const folder of NOTE_FOLDERS) {
  if (!FOLDER_LABELS[folder]) throw new Error(`Missing folder label: ${folder}`);
  folders.push({
    id: folder,
    label: FOLDER_LABELS[folder],
    private: PRIVATE_NOTE_FOLDERS.includes(folder),
    pages: await notePages(folder),
  });
}

const lab = JSON.parse(await readFile(LAB, 'utf8'));
if (!Array.isArray(lab)) throw new Error('src/data/lab.json must be a list');

pages['/api/void'] = await renderSealedIndex({ folders, lab });
const indexHeadings = headingTexts(pages['/api/void']);
const seen = new Map();
for (const text of indexHeadings) {
  const key = text.toLowerCase();
  seen.set(key, (seen.get(key) || 0) + 1);
  if (seen.get(key) > 1) throw new Error(`Sealed shelves heading rendered twice: ${text}`);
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

const distBlog = join(ROOT, 'dist/blog');
if (existsSync(distBlog)) {
  const pagefind = join(ROOT, 'dist/pagefind');
  if (!existsSync(pagefind)) throw new Error('Pagefind index is missing from dist/');
  for (const post of writings) {
    const file = join(distBlog, post.slug, 'index.html');
    const published = existsSync(file);
    if (post.private && published) throw new Error(`Private writing leaked into dist: ${post.slug}`);
    if (!post.private && !published) throw new Error(`Public writing missing from dist: ${post.slug}`);
    if (post.private && (await treeHas(pagefind, `/blog/${post.slug}`))) {
      throw new Error(`Private writing leaked into Pagefind: ${post.slug}`);
    }
  }
  const index = await readFile(join(distBlog, 'index.html'), 'utf8');
  for (const post of writings) {
    if (post.private && index.includes(post.slug)) {
      throw new Error(`Private writing linked from the public blog index: ${post.slug}`);
    }
  }
  const dist = join(ROOT, 'dist');
  if (await treeHas(dist, '/api/void-admin')) throw new Error('Admin API path leaked into dist/');
  if (await treeHas(dist, 'id="desk-data"')) throw new Error('Sealed editor leaked into dist/');
}

const current = await readFile(OUT, 'utf8');
const markerStart = current.indexOf('/* BEGIN_PAGES */');
const markerEnd = current.lastIndexOf('/* END_PAGES */');
if (markerStart < 0 || markerEnd < markerStart) throw new Error('void.js is missing the pages marker');
const next = `${current.slice(0, markerStart)}/* BEGIN_PAGES */ ${JSON.stringify(pages)} /* END_PAGES */${current.slice(markerEnd + '/* END_PAGES */'.length)}`;
await writeFile(OUT, next);
const privateCount = writings.filter((post) => post.private).length;
console.log(`private pages: ${Object.keys(pages).length} (${privateCount} private writings)`);
