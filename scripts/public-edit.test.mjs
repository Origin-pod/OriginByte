import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeEditorReturn } from '../netlify/edge-shared/admin-files.js';
import { noteRepoPath, writingRepoPath } from '../src/data/content-path.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function sliceFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, name);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`unclosed ${name}`);
}

async function textFiles(dir, hits = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await textFiles(full, hits);
    else if (/\.(astro|css|js|mjs|md|ts|json|toml|html)$/.test(entry.name) && !entry.name.endsWith('.test.mjs')) {
      hits.push(full);
    }
  }
  return hits;
}

test('public pages resolve to the repo file the editor opens', () => {
  assert.equal(noteRepoPath('notes/backend/rest-and-api-design'), 'src/content/docs/notes/backend/rest-and-api-design.md');
  assert.equal(noteRepoPath('notes/databases/b-trees-vs-lsm'), 'src/content/docs/notes/databases/b-trees-vs-lsm.mdx');
  assert.equal(noteRepoPath('notes/handbooks'), 'src/content/docs/notes/handbooks/index.md');
  assert.equal(noteRepoPath('notes/projects/hacks/workflow'), 'src/content/docs/notes/projects/hacks/workflow.md');
  assert.equal(writingRepoPath('2025-07-02-from-html-to-pixel'), 'src/content/blog/2025-07-02-from-html-to-pixel.md');
  assert.equal(noteRepoPath('notes/../etc/passwd'), null);
  assert.equal(noteRepoPath('notes/not-a-real-note'), null);
  assert.equal(writingRepoPath('../secret'), null);
});

test('the public edit control and the calm editor share the return allowlist', async () => {
  const samples = [
    '/api/void',
    '/api/void/',
    '/notes/',
    '/blog/',
    '/notes/backend/rest-and-api-design/',
    '/blog/2025-07-02-from-html-to-pixel/',
    '/api/void-admin/file',
    '/api/void/edit',
    'https://github.com/Origin-pod/OriginByte/edit/master/README.md',
    '//evil.example/notes/',
    '/notes/../secret/',
  ];
  const site = await readFile(join(root, 'src/scripts/site.js'), 'utf8');
  const client = await readFile(join(root, 'scripts/sealed-desk-client.js'), 'utf8');
  const siteReturn = new Function(`${sliceFunction(site, 'safeReturn')}; return safeReturn;`)();
  const clientReturn = new Function(`${sliceFunction(client, 'safeReturn')}; return safeReturn;`)();
  for (const sample of samples) {
    assert.equal(siteReturn(sample), safeEditorReturn(sample), sample);
    assert.equal(clientReturn(sample), safeEditorReturn(sample), sample);
  }
  assert.match(site, /fetch\('\/api\/void\?check=1', \{ credentials: 'same-origin'/);
  assert.match(site, /\/api\/void\/edit\?path=/);
  assert.doesNotMatch(site, /github\.com\/Origin-pod\/OriginByte\/edit/);
  assert.match(client, /fetch\('\/api\/void-admin\/file'/);
  assert.doesNotMatch(client, /github\.com\/Origin-pod\/OriginByte\/edit/);
});

test('private notes are marked draft before the content store saves them', async () => {
  const source = await readFile(join(root, 'src/content.config.ts'), 'utf8');
  const loader = sliceFunction(source, 'privateDocsLoader');
  assert.match(loader, /parseData: async \(entry\)/);
  assert.match(loader, /return \{ \.\.\.data, draft: true \}/);
  assert.doesNotMatch(loader, /entry\.data\.draft/);
});

test('surprise me and the github edit link are gone', async () => {
  const files = await textFiles(root);
  const hits = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    if (/surprise/i.test(text) || text.includes('github.com/Origin-pod/OriginByte/edit')) {
      hits.push(file.slice(root.length + 1));
    }
  }
  assert.deepEqual(hits, []);

  const config = await readFile(join(root, 'astro.config.mjs'), 'utf8');
  assert.doesNotMatch(config, /editLink/);
  const column = await readFile(join(root, 'src/components/starlight/TwoColumnContent.astro'), 'utf8');
  assert.doesNotMatch(column, /editUrl/);
  const voidFn = await readFile(join(root, 'netlify/edge-functions/void.js'), 'utf8');
  assert.match(voidFn, /searchParams\.get\('check'\) === '1'/);
  assert.match(voidFn, /pathname === '\/api\/void\/edit'/);
  assert.match(voidFn, /searchParams\.has\('edit'\)/);
  assert.match(voidFn, /cdn-cache-control': 'no-store'/);
  assert.match(voidFn, /if \(!hidden\) return context\.next\(\)/);
  const admin = await readFile(join(root, 'netlify/edge-functions/void-admin.js'), 'utf8');
  assert.match(admin, /\/api\/void-admin\/file/);
  assert.match(admin, /function putFile/);
  assert.match(admin, /function getFile/);
});
