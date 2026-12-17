/**
 * Render the private shelves and private writings into an edge-function module, not into dist/.
 * The public build omits those pages, so they are not in the static site or the Pagefind index.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { parseWriting, writingFilePath } from '../netlify/edge-functions/admin-files.js';
import { renderArticle, renderSealedIndex } from './sealed-desk.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOTES = join(ROOT, 'src/content/docs/notes');
const BLOG = join(ROOT, 'src/content/blog');
const LAB = join(ROOT, 'src/data/lab.json');
const OUT = join(ROOT, 'netlify/edge-functions/void.js');
const SHELVES = ['theoretical-physics', 'quantum-computing', 'handbooks'];

marked.use({ gfm: true });

function escape(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
}

const pages = {};
const byShelf = new Map();

for (const shelf of SHELVES) {
  const files = [];
  const walk = async (folder) => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const full = join(folder, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (/\.mdx?$/.test(entry.name)) files.push(full);
    }
  };
  await walk(join(NOTES, shelf));
  const notes = [];
  for (const file of files.sort()) {
    const raw = await readFile(file, 'utf8');
    const parsed = parseWriting(raw);
    const rel = relative(NOTES, file).replace(/\.mdx?$/, '').replace(/\\/g, '/');
    const href = `/notes/${rel.endsWith('/index') || rel === 'index' ? rel.replace(/\/?index$/, '') : rel}/`.replace(/\/{2,}/g, '/');
    const html = renderArticle(
      parsed.title || 'Note',
      `<p class="nav"><a href="/api/void">Sealed shelves</a></p><h1>${escape(parsed.title || 'Note')}</h1>${marked.parse(parsed.body)}`,
    );
    pages[href] = html;
    notes.push({ href, title: parsed.title || 'Note' });
  }
  byShelf.set(shelf, notes);
}

const shelfHtml = SHELVES.map((shelf) => {
  const notes = byShelf.get(shelf) ?? [];
  const links = notes.map((note) => `<li><a href="${note.href}">${escape(note.title)}</a></li>`).join('');
  return `<h2>${escape(shelf.replace(/-/g, ' '))}</h2><ul class="notes">${links}</ul>`;
}).join('');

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
  pages[post.href] = renderArticle(
    post.title,
    `<p class="nav"><a href="/api/void">Sealed shelves</a></p><p class="kicker">Private</p><h1>${escape(post.title)}</h1>${marked.parse(post.body)}`,
  );
}

const lab = JSON.parse(await readFile(LAB, 'utf8'));
if (!Array.isArray(lab)) throw new Error('src/data/lab.json must be a list');

pages['/api/void'] = await renderSealedIndex({ shelfHtml, writings, lab });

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
}

const current = await readFile(OUT, 'utf8');
const markerStart = current.indexOf('/* BEGIN_PAGES */');
const markerEnd = current.lastIndexOf('/* END_PAGES */');
if (markerStart < 0 || markerEnd < markerStart) throw new Error('void.js is missing the pages marker');
const next = `${current.slice(0, markerStart)}/* BEGIN_PAGES */ ${JSON.stringify(pages)} /* END_PAGES */${current.slice(markerEnd + '/* END_PAGES */'.length)}`;
await writeFile(OUT, next);
const privateCount = writings.filter((post) => post.private).length;
console.log(`private pages: ${Object.keys(pages).length} (${privateCount} private writings)`);
