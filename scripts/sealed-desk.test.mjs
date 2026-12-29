import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { authed, sign, VOID_SESSION_MS, VOID_SESSION_SECONDS } from '../netlify/edge-shared/void-auth.js';
import { headingTexts, renderReadPage, renderSealedIndex } from './sealed-desk.mjs';

test('sealed index keeps one heading each and parks forms off the list', async () => {
  const html = await renderSealedIndex({
    folders: [
      {
        id: 'writings',
        label: 'Writings',
        private: false,
        pages: [
          {
            slug: 'alpha',
            ext: 'md',
            path: 'src/content/blog/alpha.md',
            title: 'Alpha',
            href: '/blog/alpha/',
            date: '2026-01-01',
            private: false,
            body: '# Alpha\n\nBody\n',
          },
        ],
      },
      {
        id: 'theoretical-physics',
        label: 'Physics',
        private: true,
        pages: [
          {
            slug: 'definitions',
            ext: 'md',
            path: 'src/content/docs/notes/theoretical-physics/definitions.md',
            title: 'Definitions',
            href: '/notes/theoretical-physics/definitions/',
            body: 'No heading.\n',
          },
        ],
      },
      {
        id: 'projects/hacks',
        label: 'Projects / Hacks',
        private: false,
        pages: [],
      },
    ],
    lab: [
      { title: 'DB Simulator', href: '/dbsim/', blurb: 'here', category: 'Projects', visibility: 'public', lab: true },
      { title: 'Private note', href: 'https://example.com/p', blurb: '', category: 'Reading', visibility: 'private', lab: false },
      { title: 'Gallery', href: 'https://example.com/g', blurb: '', category: 'Resources', visibility: 'public', lab: false },
    ],
  });

  const visible = html.slice(html.indexOf('<main>'), html.indexOf('id="view-compose"'));
  assert.equal(visible.includes('<form'), false);
  assert.equal(visible.includes('id="link-form"'), false);
  assert.equal(visible.includes('id="page-form"'), false);
  assert.match(html, /id="mode-link"/);
  assert.match(html, /id="mode-page"/);
  assert.match(html, /id="add-open"/);
  assert.match(html, /value="projects\/hacks"/);
  assert.match(html, /value="writings"/);
  assert.match(html, /id="lab-filter"/);
  assert.match(html, /data-lab-filter="all"/);
  assert.match(html, /data-lab-filter="projects"/);
  assert.match(html, /data-lab-filter="reading"/);
  assert.match(html, /data-lab-filter="resources"/);
  assert.match(html, /id="lab-category"/);
  assert.match(html, /value="Resources"/);
  assert.match(html, /id="lab-vis-public"/);
  assert.match(html, /id="lab-vis-private"/);
  assert.match(html, /id="lab-on-lab"/);
  assert.match(html, /class="badge private">Private</);
  assert.match(visible, /data-cat="reading"/);
  assert.match(visible, /data-cat="resources"/);

  const headings = headingTexts(visible);
  const counts = new Map();
  for (const text of headings) counts.set(text, (counts.get(text) || 0) + 1);
  for (const [text, count] of counts) assert.equal(count, 1, text);
  assert.deepEqual(headings, ['Sealed shelves', 'Writings', 'Physics', 'Resource links']);
  assert.match(html, /data-folder="writings"/);
  assert.match(html, /data-folder="theoretical-physics"/);
  assert.match(html, /data-folder-private="true"/);
  assert.match(html, /class="badge private">Private</);
  assert.match(html, /class="badge">Public</);
  assert.match(html, /href="\/api\/void\/edit\?path=src%2Fcontent%2Fblog%2Falpha\.md&amp;from=%2Fapi%2Fvoid"/);
  assert.match(
    html,
    /href="\/api\/void\/edit\?path=src%2Fcontent%2Fdocs%2Fnotes%2Ftheoretical-physics%2Fdefinitions\.md&amp;from=%2Fapi%2Fvoid"/,
  );
  assert.doesNotMatch(html, /github\.com\/Origin-pod\/OriginByte\/edit/);
  assert.doesNotMatch(html, /class="panes"/);
  assert.doesNotMatch(html, /href="\/"/);
  assert.doesNotMatch(html, /href="\/notes\/"/);
});

test('a page opens in read view and edit stays on the same document', () => {
  const html = renderReadPage({
    title: 'Definitions',
    folder: 'theoretical-physics',
    folderLabel: 'Physics',
    slug: 'definitions',
    ext: 'md',
    path: 'src/content/docs/notes/theoretical-physics/definitions.md',
    href: '/notes/theoretical-physics/definitions/',
    private: true,
    body: 'A closed universe.\n',
    html: '<p>A closed universe.</p>',
  });
  assert.match(html, /href="\/api\/void"/);
  assert.match(html, /id="show-edit"/);
  assert.match(html, /id="back-read"/);
  assert.match(html, /id="vis-public"/);
  assert.match(html, /id="vis-private"/);
  assert.match(html, /"path":"src\/content\/docs\/notes\/theoretical-physics\/definitions.md"/);
  assert.doesNotMatch(html, /github\.com\/Origin-pod\/OriginByte\/edit/);
  assert.doesNotMatch(html, /class="panes"/);
  assert.doesNotMatch(html, /href="\/"/);
  assert.doesNotMatch(html, /href="\/notes\/"/);
  const headings = headingTexts(html);
  assert.equal(headings.filter((text) => text === 'Definitions').length, 1);
});

test('the unlock lasts 60 minutes and back steps stay inside the shelves', async () => {
  assert.equal(VOID_SESSION_SECONDS, 3600);
  assert.equal(VOID_SESSION_MS, 3_600_000);
  const secret = 'test-secret';
  const exp = String(Date.now() + VOID_SESSION_MS);
  assert.equal(await authed(`${exp}.${await sign(exp, secret)}`, secret), true);
  const stale = String(Date.now() - 1000);
  assert.equal(await authed(`${stale}.${await sign(stale, secret)}`, secret), false);
  const future = String(Date.now() + 14 * 24 * 60 * 60 * 1000);
  assert.equal(await authed(`${future}.${await sign(future, secret)}`, secret), true);
  const src = await readFile(new URL('../netlify/edge-functions/void.js', import.meta.url), 'utf8');
  assert.match(src, /VOID_SESSION_SECONDS/);
  assert.match(src, /VOID_SESSION_MS/);
  assert.match(src, /sameSite:\s*'Lax'/);
  assert.match(src, /httpOnly:\s*true/);
  assert.match(src, /path:\s*'\/'/);
  assert.match(src, /secure:\s*url\.protocol === 'https:'/);
  assert.match(src, /location:\s*'\/api\/void'/);
  assert.doesNotMatch(src, /14 \* 24/);
  const client = await readFile(new URL('./sealed-desk-client.js', import.meta.url), 'utf8');
  assert.match(client, /pushState/);
  assert.match(client, /popstate/);
  assert.match(client, /\/api\/void/);
  assert.match(client, /fetch\('\/api\/void-admin\/file'/);
  assert.match(client, /path: page\.path/);
  assert.match(client, /credentials: 'same-origin'/);
  assert.doesNotMatch(client, /github\.com\/Origin-pod\/OriginByte\/edit/);
  assert.doesNotMatch(client, /location\.href\s*=\s*'\/'/);
  assert.doesNotMatch(client, /href="\/"/);
});
