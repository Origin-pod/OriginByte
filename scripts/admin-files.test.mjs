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
  VISIBILITY_PATH,
  WRITINGS_FOLDER,
  buildNoteMarkdown,
  buildPageMarkdown,
  buildWritingMarkdown,
  contentFileRef,
  defaultFolderPrivate,
  folderIsPrivate,
  formatFolderVisibility,
  categoryKey,
  formatLab,
  isAllowedWritePath,
  isPublicLabEntry,
  markdownWithoutDuplicateTitle,
  MAX_LAB_LINKS,
  pageFilePath,
  parseFolderVisibility,
  parsePage,
  parseWriting,
  resolvePrivate,
  sanitizeFolderVisibility,
  safeEditorReturn,
  sanitizeLabEntries,
  setFolderVisibility,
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
  assert.equal(isAllowedWritePath(VISIBILITY_PATH), true);
  assert.equal(isAllowedWritePath('src/data/folder-visibility.json.bak'), false);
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
  const built = buildNoteMarkdown({ ...parsed, private: true, date: '2026-01-01' }, false);
  assert.equal(built.error, undefined);
  assert.match(built.text, /private: true/);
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
  assert.equal(parseWriting(built.text).private, null);
  assert.equal(resolvePrivate(null, false), false);
});

test('note files can force public or private against the folder default', () => {
  assert.equal(defaultFolderPrivate('theoretical-physics'), true);
  assert.equal(defaultFolderPrivate('quantum-computing'), true);
  assert.equal(defaultFolderPrivate('handbooks'), true);
  assert.equal(defaultFolderPrivate('frontend'), false);
  assert.equal(defaultFolderPrivate('projects/hacks'), false);
  assert.equal(defaultFolderPrivate(WRITINGS_FOLDER), false);

  const sealed = buildNoteMarkdown({ title: 'Hidden', body: 'No.\n', private: true }, false);
  assert.match(sealed.text, /private: true/);
  assert.equal(parsePage(sealed.text, 'frontend').private, true);
  assert.equal(resolvePrivate(parsePage(sealed.text, 'frontend').private, false), true);

  const opened = buildNoteMarkdown({ title: 'Shown', body: 'Yes.\n', private: false }, true);
  assert.match(opened.text, /private: false/);
  assert.equal(parsePage(opened.text, 'handbooks').private, false);
  assert.equal(resolvePrivate(false, true), false);

  const inherited = buildNoteMarkdown({ title: 'Draft', body: 'Stay.\n', private: true }, true);
  assert.doesNotMatch(inherited.text, /private:/);
  assert.equal(parsePage(inherited.text, 'handbooks').private, null);
  assert.equal(resolvePrivate(null, true), true);

  const omitted = `---\ntitle: "Plain"\n---\n\nBody\n`;
  assert.equal(parsePage(omitted, 'frontend').private, null);
  assert.equal(resolvePrivate(null, folderIsPrivate('frontend', { folders: {} })), false);
  assert.equal(resolvePrivate(null, folderIsPrivate('theoretical-physics', { folders: {} })), true);
});

test('folder visibility overrides defaults and only stores allowlisted folders', async () => {
  assert.equal(sanitizeFolderVisibility({ folders: { nope: true } }).error, 'That folder is not editable.');
  assert.equal(sanitizeFolderVisibility({ folders: { frontend: 'yes' } }).error, 'Visibility must be public or private.');
  assert.equal(sanitizeFolderVisibility(['frontend']).error !== undefined, true);

  const saved = setFolderVisibility({ folders: {} }, 'frontend', true);
  assert.equal(saved.error, undefined);
  assert.deepEqual(saved.config.folders, { frontend: true });
  assert.equal(folderIsPrivate('frontend', saved.config), true);
  assert.match(formatFolderVisibility(saved.config), /"frontend": true/);

  const opened = setFolderVisibility({ folders: {} }, 'theoretical-physics', false);
  assert.equal(folderIsPrivate('theoretical-physics', opened.config), false);
  assert.equal(folderIsPrivate('handbooks', opened.config), true);

  const back = setFolderVisibility(opened.config, 'theoretical-physics', true);
  assert.deepEqual(back.config.folders, {});
  assert.equal(formatFolderVisibility(back.config), '{\n  "folders": {}\n}\n');

  const round = parseFolderVisibility(formatFolderVisibility(saved.config));
  assert.deepEqual(round.config, saved.config);
  assert.equal(isAllowedWritePath(VISIBILITY_PATH), true);
  const onDisk = JSON.parse(await readFile(join(root, VISIBILITY_PATH), 'utf8'));
  assert.deepEqual(parseFolderVisibility(JSON.stringify(onDisk)).config.folders, onDisk.folders);
});

test('lab links reject unsafe urls and round-trip the data file', async () => {
  assert.equal(sanitizeLabEntries([{ title: 'X', href: 'javascript:alert(1)', blurb: 'no' }]).error !== undefined, true);
  assert.equal(sanitizeLabEntries([{ title: 'X', href: 'https://user:pass@example.com', blurb: '' }]).error !== undefined, true);
  assert.equal(sanitizeLabEntries([{ title: 'X', href: '/../secret', blurb: '' }]).error !== undefined, true);
  assert.equal(sanitizeLabEntries([{ title: 'X', href: '//evil.example', blurb: '' }]).error !== undefined, true);
  assert.equal(
    sanitizeLabEntries([{ title: 'X', href: 'https://example.com', blurb: '', category: 'a'.repeat(41) }]).error !== undefined,
    true,
  );
  assert.equal(
    sanitizeLabEntries([{ title: 'X', href: 'https://example.com', blurb: '', category: 'bad<cat>' }]).error !== undefined,
    true,
  );
  assert.equal(
    sanitizeLabEntries([{ title: 'X', href: 'https://example.com', blurb: '', visibility: 'secret' }]).error !== undefined,
    true,
  );
  const kept = sanitizeLabEntries([
    { title: 'DB', href: '/dbsim/', blurb: 'here', group: 'here', swatch: 'moss', icon: 'nodes' },
  ]);
  assert.equal(kept.error, undefined);
  assert.equal(kept.entries[0].href, '/dbsim/');
  assert.equal(kept.entries[0].external, false);
  assert.equal(kept.entries[0].category, 'Projects');
  assert.equal(kept.entries[0].visibility, 'public');
  assert.equal(kept.entries[0].lab, true);
  assert.equal(isPublicLabEntry(kept.entries[0]), true);

  const privateLink = sanitizeLabEntries([
    {
      title: 'Secret',
      href: 'https://example.com/secret',
      blurb: '',
      category: 'Reading',
      visibility: 'private',
      lab: false,
    },
  ]);
  assert.equal(privateLink.error, undefined);
  assert.equal(privateLink.entries[0].visibility, 'private');
  assert.equal(privateLink.entries[0].lab, false);
  assert.equal(privateLink.entries[0].category, 'Reading');
  assert.equal(isPublicLabEntry(privateLink.entries[0]), false);
  assert.equal(categoryKey('Reading'), 'reading');
  assert.equal(categoryKey('On this site'), 'on-this-site');

  const freeform = sanitizeLabEntries([
    { title: 'Gallery', href: 'https://example.com', blurb: '', category: 'Resources', lab: false },
  ]);
  assert.equal(freeform.entries[0].lab, false);
  assert.equal(freeform.entries[0].category, 'Resources');
  assert.equal(freeform.entries[0].visibility, 'public');

  assert.equal(MAX_LAB_LINKS, 200);
  assert.equal(
    sanitizeLabEntries(
      Array.from({ length: MAX_LAB_LINKS + 1 }, (_, i) => ({
        title: `L${i}`,
        href: `https://example.com/${i}`,
        blurb: '',
      })),
    ).error !== undefined,
    true,
  );

  const raw = await readFile(join(root, LAB_PATH), 'utf8');
  const cleaned = sanitizeLabEntries(JSON.parse(raw));
  assert.equal(cleaned.error, undefined);
  assert.equal(formatLab(cleaned.entries), raw);
  assert.equal(cleaned.entries.every((entry) => entry.visibility === 'public' || entry.visibility === 'private'), true);
  assert.equal(cleaned.entries.some((entry) => entry.lab === false), true);
  assert.equal(cleaned.entries.every((entry) => typeof entry.category === 'string'), true);
  assert.equal(cleaned.entries.some((entry) => entry.category === 'Projects' && entry.lab === true), true);
  assert.equal(cleaned.entries.some((entry) => entry.category === 'Resources' && entry.lab === false), true);
  assert.equal(cleaned.entries.every((entry) => !['here', 'origin', 'elsewhere'].includes(entry.category)), true);
});

test('the on-site editor opens allowlisted content files and returns only to the site', () => {
  assert.deepEqual(contentFileRef('src/content/blog/from-html-to-pixel.md'), {
    folder: WRITINGS_FOLDER,
    slug: 'from-html-to-pixel',
    ext: 'md',
    path: 'src/content/blog/from-html-to-pixel.md',
  });
  assert.deepEqual(contentFileRef('src/content/docs/notes/databases/b-trees-vs-lsm.mdx'), {
    folder: 'databases',
    slug: 'b-trees-vs-lsm',
    ext: 'mdx',
    path: 'src/content/docs/notes/databases/b-trees-vs-lsm.mdx',
  });
  assert.deepEqual(contentFileRef('src/content/docs/notes/handbooks/index.md'), {
    folder: 'handbooks',
    slug: 'index',
    ext: 'md',
    path: 'src/content/docs/notes/handbooks/index.md',
  });
  for (const path of [
    LAB_PATH,
    VISIBILITY_PATH,
    'src/content/blog/../docs/notes/backend/x.md',
    'src/content/docs/notes/not-a-shelf/x.md',
    'src/content/docs/notes/backend/x.md ',
    'https://github.com/Origin-pod/OriginByte/edit/master/README.md',
    '',
  ]) {
    assert.equal(contentFileRef(path), null, path);
  }

  assert.equal(safeEditorReturn('/api/void'), '/api/void');
  assert.equal(safeEditorReturn('/api/void/'), '/api/void');
  assert.equal(safeEditorReturn('/notes/backend/rest-and-api-design/'), '/notes/backend/rest-and-api-design/');
  assert.equal(safeEditorReturn('/blog/2025-07-02-from-html-to-pixel/'), '/blog/2025-07-02-from-html-to-pixel/');
  assert.equal(safeEditorReturn('/notes/'), '/notes/');
  for (const value of [
    '/api/void-admin/file',
    '/api/void/edit',
    'https://github.com/Origin-pod/OriginByte/edit/master/README.md',
    '//evil.example',
    '/notes/../secret/',
    '/\\notes/',
    '/notes/backend/foo/?x=1',
    'javascript:alert(1)',
    '',
  ]) {
    assert.equal(safeEditorReturn(value), '', value);
  }
});
