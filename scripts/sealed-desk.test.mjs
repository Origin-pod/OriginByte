import test from 'node:test';
import assert from 'node:assert/strict';
import { headingTexts, renderSealedIndex } from './sealed-desk.mjs';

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
    lab: [{ title: 'DB Simulator', href: '/dbsim/', blurb: 'here', group: 'here' }],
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

  const headings = headingTexts(visible);
  const counts = new Map();
  for (const text of headings) counts.set(text, (counts.get(text) || 0) + 1);
  for (const [text, count] of counts) assert.equal(count, 1, text);
  assert.deepEqual(headings, ['Sealed shelves', 'Writings', 'Physics Private', 'Resource links']);
});
