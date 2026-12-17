import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import rehypeMermaid from 'rehype-mermaid';
import visibility from './src/data/folder-visibility.json' with { type: 'json' };
import { folderIsPrivate } from './netlify/edge-shared/admin-files.js';

function dir(label, directory, extra = {}) {
  const folder = directory.replace(/^notes\//, '');
  if (folderIsPrivate(folder, visibility)) return null;
  return { label, autogenerate: { directory, ...extra } };
}

function keep(items) {
  return items.filter(Boolean);
}

const themeBoot = `(function(){var t=null;try{t=localStorage.getItem('ob-theme')}catch(e){}if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var r=document.documentElement;r.dataset.theme=t;r.classList.add('js');try{localStorage.setItem('starlight-theme',t)}catch(e){}try{if(sessionStorage.getItem('ssr:devmode')==='1')r.classList.add('ssr-unlocked');else r.classList.add('ssr-locked')}catch(e){r.classList.add('ssr-locked')}})();`;

const publicSidebar = keep([
  dir('Frontend', 'notes/frontend'),
  dir('Backend', 'notes/backend'),
  dir('System Programming', 'notes/system-programming'),
  dir('Browser', 'notes/browser'),
  dir('Databases', 'notes/databases'),
  dir('OS', 'notes/os'),
  dir('Random Explorations', 'notes/random-explorations'),
  dir('Thinking Patterns', 'notes/thinking-patterns'),
  {
    label: 'Learning Resources',
    items: keep([
      dir('Book Notes', 'notes/learning-resources/book-notes'),
      dir('To-Read', 'notes/learning-resources/to-read'),
      dir('Courses', 'notes/learning-resources/courses'),
    ]),
  },
  dir('Conference Talks', 'notes/conference-talks'),
  dir('Research Papers', 'notes/research-papers'),
  {
    label: 'Projects & Tools',
    items: keep([
      dir('Project Ideas', 'notes/projects', { collapsed: true }),
      dir('LuminaJS', 'notes/projects/luminajs'),
      dir('Prompt Library', 'notes/projects/prompt-library'),
      dir('HandsFree', 'notes/projects/handsfree'),
      dir('Hacks', 'notes/projects/hacks'),
    ]),
  },
  dir('Dev Tooling', 'notes/dev-tooling'),
  dir('Physics', 'notes/theoretical-physics'),
  dir('Quantum computing', 'notes/quantum-computing'),
  dir('Handbooks', 'notes/handbooks'),
]);

const sidebar = publicSidebar;

const iconLinks = [
  { tag: 'link', attrs: { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' } },
  { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' } },
  { tag: 'link', attrs: { rel: 'manifest', href: '/site.webmanifest' } },
  { tag: 'meta', attrs: { name: 'theme-color', content: '#fbfbfa', media: '(prefers-color-scheme: light)' } },
  { tag: 'meta', attrs: { name: 'theme-color', content: '#0f0f0e', media: '(prefers-color-scheme: dark)' } },
  { tag: 'meta', attrs: { property: 'og:image', content: 'https://sheetal.live/og.png' } },
  { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
  { tag: 'meta', attrs: { name: 'twitter:image', content: 'https://sheetal.live/og.png' } },
];

export default defineConfig({
  site: 'https://sheetal.live',
  trailingSlash: 'always',
  markdown: {
    rehypePlugins: [
      [rehypeMermaid, { strategy: 'img-svg', dark: true }],
    ],
  },
  integrations: [
    starlight({
      title: 'Sheetal Singh',
      titleDelimiter: '—',
      favicon: '/favicon.svg',
      disable404Route: true,
      credits: false,
      lastUpdated: false,
      editLink: {
        baseUrl: 'https://github.com/Origin-pod/OriginByte/edit/master/',
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/Origin-pod' },
        { icon: 'x.com', label: 'X', href: 'https://x.com/sheetalssr' },
        { icon: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/sheetal-singh-218855176' },
      ],
      customCss: [
        './src/styles/fonts.css',
        './src/styles/site.css',
        './src/styles/pages.css',
        './src/styles/gate.css',
        './src/styles/starlight.css',
      ],
      head: [
        { tag: 'script', content: themeBoot },
        { tag: 'meta', attrs: { name: 'color-scheme', content: 'light dark' } },
        ...iconLinks,
      ],
      components: {
        Head: './src/components/starlight/Head.astro',
        ThemeProvider: './src/components/starlight/ThemeProvider.astro',
        PageFrame: './src/components/starlight/PageFrame.astro',
        TwoColumnContent: './src/components/starlight/TwoColumnContent.astro',
        PageTitle: './src/components/starlight/PageTitle.astro',
        Footer: './src/components/starlight/Footer.astro',
        SkipLink: './src/components/starlight/SkipLink.astro',
      },
      sidebar,
    }),
    react(),
  ],
});
