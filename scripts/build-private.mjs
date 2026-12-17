/**
 * Render the private shelves into an edge-function module, not into dist/.
 * The public build marks these pages as drafts, so they are not in the static site.
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOTES = join(ROOT, 'src/content/docs/notes');
const BLOG = join(ROOT, 'src/content/blog');
const OUT = join(ROOT, 'netlify/edge-functions/void.js');
const SHELVES = ['theoretical-physics', 'quantum-computing', 'handbooks'];

marked.use({ gfm: true });

function frontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  const body = match ? text.slice(match[0].length) : text;
  const title = match?.[1].match(/^title:\s*["']?(.+?)["']?\s*$/m)?.[1] ?? 'Note';
  return { title, body };
}

function page(title, inner) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font: 15px/1.55 ui-sans-serif, system-ui, sans-serif; background: #fbfbfa; color: #6b6b69; }
  @media (prefers-color-scheme: dark) {
    body { background: #0f0f0e; color: #9b9a95; }
    h1, h2, a { color: #f3f2ee; }
    li { border-color: rgba(255,255,255,.08); }
  }
  main { max-width: 640px; margin: 0 auto; padding: 72px 24px 96px; }
  a { color: #0d0d0d; text-decoration: none; }
  a:hover { color: #d63c00; }
  h1 { margin: 0 0 8px; font: 400 44px/1.05 Georgia, "Iowan Old Style", serif; letter-spacing: -0.025em; color: #0d0d0d; }
  h2 { margin: 36px 0 0; font: 500 14px/1.4 ui-sans-serif, system-ui, sans-serif; color: #0d0d0d; }
  ul { list-style: none; margin: 8px 0 0; padding: 0; }
  li { border-top: 1px solid rgba(0,0,0,.075); }
  li:last-child { border-bottom: 1px solid rgba(0,0,0,.075); }
  li a { display: block; padding: 10px 0; }
  .nav { margin: 0 0 28px; font-size: 13px; }
  .nav a { color: #6b6b69; }
  pre { overflow: auto; padding: 12px 14px; background: #151515; color: #eee; }
  code { font-family: ui-monospace, monospace; font-size: 0.9em; }
  p { margin: 0 0 16px; }
</style>
</head>
<body>
<main>
${inner}
</main>
</body>
</html>`;
}

function escape(value) {
  return value.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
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
    const { title, body } = frontmatter(raw);
    const rel = relative(NOTES, file).replace(/\.mdx?$/, '').replace(/\\/g, '/');
    const href = `/notes/${rel.endsWith('/index') || rel === 'index' ? rel.replace(/\/?index$/, '') : rel}/`.replace(/\/{2,}/g, '/');
    const html = page(
      escape(title),
      `<p class="nav"><a href="/api/void">Sealed shelves</a></p><h1>${escape(title)}</h1>${marked.parse(body)}`,
    );
    pages[href] = html;
    notes.push({ href, title });
  }
  byShelf.set(shelf, notes);
}

const indexItems = SHELVES.map((shelf) => {
  const notes = byShelf.get(shelf) ?? [];
  const links = notes.map((note) => `<li><a href="${note.href}">${escape(note.title)}</a></li>`).join('');
  return `<h2>${escape(shelf.replace(/-/g, ' '))}</h2><ul>${links}</ul>`;
}).join('');

const writingFiles = (await readdir(BLOG)).filter((name) => /\.mdx?$/.test(name)).sort().reverse();
const writings = [];
for (const name of writingFiles) {
  const raw = await readFile(join(BLOG, name), 'utf8');
  const { title } = frontmatter(raw);
  const slug = name.replace(/\.mdx?$/, '');
  writings.push({ href: `/blog/${slug}/`, title });
}
const writingItems = `<h2>writings</h2><ul>${writings
  .map((post) => `<li><a href="${post.href}">${escape(post.title)}</a></li>`)
  .join('')}</ul>`;

pages['/api/void'] = page(
  'Sealed',
  `<p class="nav"><a href="/">← index</a></p><h1>Sealed shelves</h1>${indexItems}${writingItems}`,
);

const marker = /\/\* BEGIN_PAGES \*\/[\s\S]*?\/\* END_PAGES \*\//;
const current = await readFile(OUT, 'utf8');
if (!marker.test(current)) throw new Error('void.js is missing the pages marker');
const next = current.replace(marker, `/* BEGIN_PAGES */ ${JSON.stringify(pages)} /* END_PAGES */`);
await writeFile(OUT, next);
console.log(`private pages: ${Object.keys(pages).length}`);
