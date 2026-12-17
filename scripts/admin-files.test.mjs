import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir } from 'node:fs/promises';
import {
  FOLDER_LABELS,
  LAB_PATH,
  NOTE_FOLDERS,
  NOTE_FRONTMATTER,
  PRIVATE_NOTE_FOLDERS,
  WRITINGS_FOLDER,
  buildNoteMarkdown,
  buildPageMarkdown,
  buildWritingMarkdown,
  formatLab,
  isAllowedWritePath,
  markdownWithoutDuplicateTitle,
  pageFilePath,
  parsePage,
  parseWriting,
  sanitizeLabEntries,
  writingFilePath,
} from '../netlify/edge-shared/admin-files.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

async function foldersWithPages(dir, prefix = '') {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  const hasPage = entries.some((entry) => entry.isFile() && /\.mdx?$/.test(entry.name));
  if (hasPage && prefix) found.push(prefix);
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const next = prefix ? `${prefix}/${entry.name}` : entry.name;
    found.push(...(await foldersWithPages(join(dir, entry.name), next)));
  }
  return found;
}

test('writing paths stay inside the blog directory', () => {
  assert.equal(writingFilePath('from-html-to-pixel'), 'src/content/blog/from-html-to-pixel.md');
  assert.equal(writingFilePath('2025-10-21-hosting-domain-deploy'), 'src/content/blog/2025-10-21-hosting-domain-deploy.md');
  for (const slug of ['../etc/passwd', '/etc/passwd', 'a/b', 'a.md', 'Hello', '-a', 'a-', 'a--b', '..', '.', 'a b', 'src/data/apps.ts', '']) {
    assert.equal(writingFilePath(slug), null, slug);
  }
  assert.equal(writingFilePath('a'.repeat(81)), null);
  assert.equal(isAllowedWritePath(LAB_PATH), true);
  assert.equal(isAllowedWritePath('src/content/blog/ok-note.md'), true);
  assert.equal(isAllowedWritePath('src/content/blog/../apps.ts'), false);
  assert.equal(isAllowedWritePath('src/data/apps.ts'), false);
  assert.equal(isAllowedWritePath('src/content/blog/Ok.md'), false);
});

test('page paths allow only the note folders and writings', async () => {
  assert.equal(pageFilePath(WRITINGS_FOLDER, 'from-html-to-pixel', 'md'), 'src/content/blog/from-html-to-pixel.md');
  assert.equal(pageFilePath('backend', 'rest-and-api-design', 'md'), 'src/content/docs/notes/backend/rest-and-api-design.md');
  assert.equal(pageFilePath('projects/hacks', 'workflow', 'md'), 'src/content/docs/notes/projects/hacks/workflow.md');
  assert.equal(pageFilePath('learning-resources/to-read', 'toread', 'md'), 'src/content/docs/notes/learning-resources/to-read/toread.md');
  assert.equal(pageFilePath('databases', 'b-trees-vs-lsm', 'mdx'), 'src/content/docs/notes/databases/b-trees-vs-lsm.mdx');
  assert.equal(pageFilePath(WRITINGS_FOLDER, 'note', 'mdx'), null);
  assert.equal(isAllowedWritePath('src/content/docs/notes/theoretical-physics/definitions.md'), true);
  assert.equal(isAllowedWritePath('src/content/docs/notes/projects/hacks/workflow.md'), true);
  assert.equal(isAllowedWritePath('src/content/docs/notes/projects/luminajs/v0.md'), true);

  const rejected = [
    ['../etc', 'passwd', 'md'],
    ['theoretical-physics/../../etc', 'passwd', 'md'],
    ['projects/../backend', 'rest-and-api-design', 'md'],
    ['projects/hacks/extra', 'page', 'md'],
    ['learning-resources', 'page', 'md'],
    ['backend', '../secret', 'md'],
    ['backend', 'a/b', 'md'],
    ['backend', '..', 'md'],
    ['Backend', 'page', 'md'],
    ['handbooks/', 'page', 'md'],
    ['/handbooks', 'page', 'md'],
    ['notes', 'page', 'md'],
    ['src', 'page', 'md'],
    ['blog', 'page', 'md'],
    ['', 'page', 'md'],
    ['backend', '', 'md'],
    ['backend', 'page', 'txt'],
    ['backend', 'page.md', 'md'],
    ['backend', 'Hello', 'md'],
    ['..', 'page', 'md'],
    ['.', 'page', 'md'],
  ];
  for (const [folder, slug, ext] of rejected) {
    assert.equal(pageFilePath(folder, slug, ext), null, `${folder} ${slug} ${ext}`);
  }
  for (const path of [
    'src/content/docs/notes/backend/../../blog/x.md',
    'src/content/docs/notes/not-a-shelf/x.md',
    'src/content/blog/../docs/notes/backend/x.md',
    'src/content/docs/notes/backend/%2e%2e/x.md',
    'src/content/docs/notes/backend/../../etc/passwd.md',
    'src/content/docs/notes/projects/hacks/../../../secret.md',
    'src\\content\\docs\\notes\\backend\\x.md',
    'src/content/docs/notes/backend/x.md/extra',
  ]) {
    assert.equal(isAllowedWritePath(path), false, path);
  }

  const onDisk = await foldersWithPages(join(root, 'src/content/docs/notes'));
  assert.deepEqual([...NOTE_FOLDERS].sort(), onDisk.sort());
  for (const folder of NOTE_FOLDERS) assert.equal(typeof FOLDER_LABELS[folder], 'string', folder);
  assert.equal(typeof FOLDER_LABELS[WRITINGS_FOLDER], 'string');
  for (const folder of PRIVATE_NOTE_FOLDERS) assert.equal(NOTE_FOLDERS.includes(folder), true, folder);
  const priv = await readFile(join(root, 'src/data/private.ts'), 'utf8');
  const listed = [...priv.matchAll(/'([a-z0-9-]+)'/g)].map((match) => match[1]);
  assert.deepEqual([...PRIVATE_NOTE_FOLDERS], listed);
});

test('a repeated title heading is rendered once', () => {
  const body = '# Quantum Computing — Index\n\n## Summary\n\nKept.\n';
  const stripped = markdownWithoutDuplicateTitle('Quantum Computing — Index', body);
  assert.equal(stripped.startsWith('## Summary'), true);
  assert.equal(markdownWithoutDuplicateTitle('Other title', body), body.replace(/\r\n/g, '\n'));
  assert.equal(markdownWithoutDuplicateTitle('Definitions', 'No heading here.\n'), 'No heading here.\n');
  assert.match(markdownWithoutDuplicateTitle('Chapter', '\n\n# Chapter\n\nNext\n'), /^Next/);
  assert.match(markdownWithoutDuplicateTitle('Title', '## Title\n\nStay\n'), /^## Title/);
  const later = 'Glossary\n\n# Cosmological Models\n\n## Universe\n';
  const kept = markdownWithoutDuplicateTitle('Cosmological Models', later);
  assert.match(kept, /^Glossary/);
  assert.doesNotMatch(kept, /^# Cosmological Models/m);
  assert.match(kept, /## Universe/);
  const fenced = '```\n# Title\n```\n';
  assert.equal(markdownWithoutDuplicateTitle('Title', fenced), fenced);
});

test('note pages keep nested frontmatter and omit visibility', () => {
  const source = `---
title: "B-trees vs LSM trees"
description: "Where a key lives."
sidebar:
  badge:
    text: sample
    variant: tip
---

import Widget from './Widget.astro';

# B-trees vs LSM trees

Body
`;
  const parsed = parsePage(source, 'databases');
  assert.equal(parsed.title, 'B-trees vs LSM trees');
  assert.equal(parsed.description, 'Where a key lives.');
  assert.deepEqual(parsed.extra, ['sidebar:', '  badge:', '    text: sample', '    variant: tip']);
  assert.match(parsed.body, /^import Widget/);
  const built = buildNoteMarkdown({ ...parsed, private: true, date: '2026-01-01' });
  assert.equal(built.error, undefined);
  assert.doesNotMatch(built.text, /private:/);
  assert.doesNotMatch(built.text, /^date:/m);
  const again = parseWriting(built.text, NOTE_FRONTMATTER);
  assert.equal(again.title, parsed.title);
  assert.deepEqual(again.extra, parsed.extra);
  assert.match(again.body, /import Widget/);
  assert.equal(buildPageMarkdown(WRITINGS_FOLDER, { title: 'T', date: '2026-12-17', private: true, body: 'A' }).text.includes('private: true'), true);
  assert.equal(buildNoteMarkdown({ title: '', body: 'A' }).error, 'Add a title.');
});

test('writing markdown round-trips frontmatter', () => {
  const built = buildWritingMarkdown({
    title: 'A "quiet" note: draft',
    date: '2026-12-17',
    description: 'Kept off the index',
    private: true,
    body: 'Hello\n',
    extra: ['review: later', 'title: nope', 'private: false'],
  });
  assert.equal(built.error, undefined);
  const parsed = parseWriting(built.text);
  assert.equal(parsed.title, 'A "quiet" note: draft');
  assert.equal(parsed.date, '2026-12-17');
  assert.equal(parsed.description, 'Kept off the index');
  assert.equal(parsed.private, true);
  assert.equal(parsed.body, 'Hello\n');
  assert.deepEqual(parsed.extra, ['review: later']);
  assert.equal(buildWritingMarkdown({ title: 'x', date: '2026-02-31', body: 'a' }).error, 'Date must be YYYY-MM-DD.');
  assert.equal(buildWritingMarkdown({ title: '', date: '2026-12-17', body: 'a' }).error, 'Add a title.');
});

test('public writing omits the private flag', () => {
  const built = buildWritingMarkdown({
    title: 'Public',
    date: '2026-01-02',
    description: '',
    private: false,
    body: 'Body',
  });
  assert.match(built.text, /^---\n/);
  assert.doesNotMatch(built.text, /private:/);
  assert.equal(parseWriting(built.text).private, false);
});

test('lab links reject unsafe urls and round-trip the data file', async () => {
  assert.equal(sanitizeLabEntries([{ title: 'X', href: 'javascript:alert(1)', blurb: 'no' }]).error !== undefined, true);
  assert.equal(sanitizeLabEntries([{ title: 'X', href: 'https://user:pass@example.com', blurb: '' }]).error !== undefined, true);
  assert.equal(sanitizeLabEntries([{ title: 'X', href: '/../secret', blurb: '' }]).error !== undefined, true);
  assert.equal(sanitizeLabEntries([{ title: 'X', href: '//evil.example', blurb: '' }]).error !== undefined, true);
  const kept = sanitizeLabEntries([{ title: 'DB', href: '/dbsim/', blurb: 'here', group: 'here', swatch: 'moss', icon: 'nodes' }]);
  assert.equal(kept.entries[0].href, '/dbsim/');
  assert.equal(kept.entries[0].external, false);
  const raw = await readFile(join(root, LAB_PATH), 'utf8');
  const cleaned = sanitizeLabEntries(JSON.parse(raw));
  assert.equal(cleaned.error, undefined);
  assert.equal(formatLab(cleaned.entries), raw);
});
