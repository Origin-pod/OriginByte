import entries from './lab.json';

export type LinkVisibility = 'public' | 'private';

export interface LabLink {
  title: string;
  /** TODO(owner): placeholder blurbs are still marked blurbPlaceholder. */
  blurb: string;
  /** Set when the one-line blurb is still the mockup’s placeholder copy. */
  blurbPlaceholder?: true;
  href: string;
  external?: boolean;
  /** Freeform shelf category. Empty means uncategorized. */
  category: string;
  /** Stable filter key derived from category. */
  categoryId: string;
  visibility: LinkVisibility;
  /** When true, the link also appears on the Lab page of own projects. */
  lab: boolean;
  swatch: 'verm' | 'sand' | 'moss' | 'blue' | 'black' | 'lilac' | 'cream' | 'rose';
  icon: string;
}

/** Deployed sites open in a new tab. Repositories stay on GitHub. */
export function opensLiveSite(app: Pick<LabLink, 'external' | 'href'>): boolean {
  return Boolean(app.external && !/github\.com/i.test(app.href));
}

/** Stable filter key for a freeform category label. Matches admin-files.categoryKey. */
export function categoryKey(category: string): string {
  return String(category ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

const swatches = ['verm', 'sand', 'moss', 'blue', 'black', 'lilac', 'cream', 'rose'] as const;

function swatchOf(value: string, title: string): LabLink['swatch'] {
  if ((swatches as readonly string[]).includes(value)) return value as LabLink['swatch'];
  throw new Error(`Unknown swatch for ${title}`);
}

function iconOf(value: string, title: string): string {
  if (Object.hasOwn(I, value)) return I[value as keyof typeof I];
  throw new Error(`Unknown icon for ${title}`);
}

function asLink(entry: (typeof entries)[number]): LabLink {
  const category = typeof entry.category === 'string' ? entry.category : '';
  return {
    title: entry.title,
    blurb: entry.blurb,
    ...(entry.blurbPlaceholder ? { blurbPlaceholder: true as const } : {}),
    href: entry.href,
    ...(entry.external ? { external: true } : {}),
    category,
    categoryId: categoryKey(category),
    visibility: entry.visibility === 'private' ? 'private' : 'public',
    lab: entry.lab === true,
    swatch: swatchOf(entry.swatch, entry.title),
    icon: iconOf(entry.icon, entry.title),
  };
}

const allLinks: LabLink[] = entries.map(asLink);

/**
 * Public Links shelf. Private entries stay out of the public build entirely —
 * they are only rendered inside Sealed Shelves from the raw lab.json file.
 */
export const links: LabLink[] = allLinks.filter((entry) => entry.visibility !== 'private');

/** Own projects on the Lab page. Subset of public links with lab: true. */
export const apps: LabLink[] = links.filter((entry) => entry.lab);

/** Categories currently used by public links, for the shelf filter. */
export const linkCategories: { id: string; label: string }[] = (() => {
  const seen = new Map<string, string>();
  for (const entry of links) {
    if (!entry.categoryId) continue;
    if (!seen.has(entry.categoryId)) seen.set(entry.categoryId, entry.category);
  }
  return [...seen.entries()]
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
})();
