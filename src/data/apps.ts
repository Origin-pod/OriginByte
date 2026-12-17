import { site } from './site';

export type AppGroup = 'here' | 'ou' | 'sq';

export interface LabApp {
  title: string;
  /** TODO(owner): placeholder blurbs are still marked blurbPlaceholder. */
  blurb: string;
  /** Set when the one-line blurb is still the mockup’s placeholder copy. */
  blurbPlaceholder?: true;
  href: string;
  external?: boolean;
  group: AppGroup;
  swatch: 'verm' | 'sand' | 'moss' | 'blue' | 'black' | 'lilac' | 'cream' | 'rose';
  icon: string;
}

/** Deployed sites open in a new tab. Repositories stay on GitHub. */
export function opensLiveSite(app: LabApp): boolean {
  return Boolean(app.external && !/github\.com/i.test(app.href));
}

const I = {
  brain: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="5" cy="6" r="2.2"/><circle cx="14" cy="5" r="2.2"/><circle cx="10" cy="14" r="2.6"/><path d="M7 6.5l5-1M6 8l3 4M13 7l-2 5"/></svg>',
  lines: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 5h12M4 9h8M4 13h10M4 17h5"/></svg>',
  shield: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M10 2.5l6 3v4c0 4-2.6 6.6-6 8-3.4-1.4-6-4-6-8v-4z"/><path d="M7.5 10l1.8 1.8L13 8"/></svg>',
  art: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 15c3-8 6 2 9-5s4-4 5-6"/><circle cx="5" cy="5" r="1.5"/></svg>',
  nodes: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="12" y="3" width="5" height="5" rx="1"/><rect x="7.5" y="12" width="5" height="5" rx="1"/><path d="M5.5 8v2h9V8M10 10v2"/></svg>',
  chart: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2.5" y="2.5" width="15" height="15" rx="2"/><path d="M5 13c2.5-6 5 1 10-6"/></svg>',
  wave: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 12c2 3 5 3 7 0s5-3 7 0"/><circle cx="14" cy="6" r="1.2" fill="currentColor"/></svg>',
  bloom: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="10" cy="10" r="2"/><circle cx="10" cy="5" r="2.4"/><circle cx="14.6" cy="8.6" r="2.4"/><circle cx="12.8" cy="14" r="2.4"/><circle cx="7.2" cy="14" r="2.4"/><circle cx="5.4" cy="8.6" r="2.4"/></svg>',
  plus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 10h14M10 6v8"/><circle cx="10" cy="10" r="7"/></svg>',
  dash: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 2"><rect x="3" y="3" width="14" height="14" rx="3"/></svg>',
  bookmark: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M6 3h8v14l-4-3-4 3z"/></svg>',
  die: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="14" height="14" rx="3"/><circle cx="7" cy="7" r="1" fill="currentColor" stroke="none"/><circle cx="13" cy="7" r="1" fill="currentColor" stroke="none"/><circle cx="7" cy="13" r="1" fill="currentColor" stroke="none"/><circle cx="13" cy="13" r="1" fill="currentColor" stroke="none"/></svg>',
  cube: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M10 2.5l7 3.5v8L10 17.5 3 14V6z"/><path d="M10 10.2l7-4M10 10.2L3 6.2M10 10.2v7.3"/></svg>',
  book: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 4.5h4.8A2.7 2.7 0 0 1 11.5 7.2V16a2.2 2.2 0 0 0-2.2-2H4z"/><path d="M16 4.5h-4.8A2.7 2.7 0 0 0 8.5 7.2V16a2.2 2.2 0 0 1 2.2-2H16z"/></svg>',
};

/** Apps that run on this site, then apps that live elsewhere. */
export const apps: LabApp[] = [
  {
    title: 'DB Simulator',
    blurb: 'A visual, modular database builder. Snap engine blocks together and watch the trade-offs.',
    blurbPlaceholder: true,
    href: site.dbSim,
    group: 'here',
    swatch: 'moss',
    icon: I.nodes,
  },
  {
    title: 'OriginBrain',
    blurb: 'A second brain of linked notes.',
    blurbPlaceholder: true,
    href: 'https://github.com/Origin-pod/OriginBrain',
    external: true,
    group: 'ou',
    swatch: 'lilac',
    icon: I.brain,
  },
  {
    title: 'OriginSublime',
    blurb: 'An editor, rebuilt for fun.',
    blurbPlaceholder: true,
    href: 'https://github.com/Origin-pod/OriginSublime',
    external: true,
    group: 'ou',
    swatch: 'verm',
    icon: I.lines,
  },
  {
    title: 'OriginSteward',
    blurb: 'Keeps the other apps tidy.',
    blurbPlaceholder: true,
    href: 'https://github.com/Origin-pod/OriginSteward',
    external: true,
    group: 'ou',
    swatch: 'sand',
    icon: I.shield,
  },
  {
    title: 'OriginArt',
    blurb: 'Generative sketches.',
    blurbPlaceholder: true,
    href: 'https://github.com/Origin-pod/OriginArt',
    external: true,
    group: 'ou',
    swatch: 'rose',
    icon: I.art,
  },
  {
    title: 'Party World',
    blurb: 'Free party games for one phone. Works offline once loaded. No sign-up, no app.',
    href: 'https://partygame.world',
    external: true,
    group: 'sq',
    swatch: 'verm',
    icon: I.die,
  },
  {
    title: 'Viz-Wizard',
    blurb: 'Understand any repository in 30 seconds. A 3D view of the architecture.',
    href: 'https://viz-wizard.pages.dev',
    external: true,
    group: 'sq',
    swatch: 'blue',
    icon: I.cube,
  },
  {
    title: 'Ponder Monkey',
    blurb: 'Tech and business, decoded. Short breakdowns you can watch, then try.',
    href: 'https://pondermonkey.pages.dev',
    external: true,
    group: 'sq',
    swatch: 'sand',
    icon: I.book,
  },
  {
    title: 'CanvasGPT',
    blurb: 'Sketch on a canvas, ask a model.',
    blurbPlaceholder: true,
    href: 'https://canvasgpt.pages.dev/',
    external: true,
    group: 'sq',
    swatch: 'cream',
    icon: I.chart,
  },
  {
    title: 'Parseltongue',
    blurb: 'A tiny language that hisses.',
    blurbPlaceholder: true,
    href: 'https://github.com/that-in-rust/parseltongue',
    external: true,
    group: 'sq',
    swatch: 'moss',
    icon: I.wave,
  },
  {
    title: 'Blr-CherryBlossom',
    blurb: 'Bengaluru in pink season.',
    blurbPlaceholder: true,
    href: 'https://blr-cherryblossom.pages.dev',
    external: true,
    group: 'sq',
    swatch: 'rose',
    icon: I.bloom,
  },
  {
    title: 'RSVP-Reader',
    blurb: 'Read one word at a time, fast.',
    blurbPlaceholder: true,
    href: 'https://rv-reader.pages.dev/',
    external: true,
    group: 'sq',
    swatch: 'black',
    icon: I.plus,
  },
  {
    title: 'Vanish',
    blurb: 'Messages that disappear.',
    blurbPlaceholder: true,
    href: 'https://github.com/happycoder0011/Vanish',
    external: true,
    group: 'sq',
    swatch: 'lilac',
    icon: I.dash,
  },
  {
    title: 'Twitter Bookmarks 2.0',
    blurb: 'Bookmarks you can actually find.',
    blurbPlaceholder: true,
    href: 'https://github.com/happycoder0011/Twitter-Bookmark-2.0',
    external: true,
    group: 'sq',
    swatch: 'blue',
    icon: I.bookmark,
  },
];

export const appGroups: { id: AppGroup; title: string; hint: string }[] = [
  { id: 'here', title: 'Runs on this site', hint: '/dbsim' },
  { id: 'ou', title: 'Origin Universe', hint: 'own repos' },
  { id: 'sq', title: 'Side quests', hint: 'live sites and repos' },
];
