import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LAB_PATH,
  buildWritingMarkdown,
  formatLab,
  isAllowedWritePath,
  parseWriting,
  sanitizeLabEntries,
  writingFilePath,
} from '../netlify/edge-functions/admin-files.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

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
