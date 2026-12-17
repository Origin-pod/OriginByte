import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import {
  NOTE_FRONTMATTER,
  WRITINGS_FOLDER,
  folderIsPrivate,
  parseWriting,
  resolvePrivate,
} from '../netlify/edge-shared/admin-files.js';
import visibility from './data/folder-visibility.json';

/**
 * Starlight's id for `notes/handbooks/index.md` is `notes/handbooks`, not `notes/handbooks/index`.
 * Resolve both shapes back to the file and its allowlisted folder.
 */
function locateNote(id: string): { folder: string; file: string } | null {
  const clean = id.replace(/\.mdx?$/, '');
  if (!clean.startsWith('notes/')) return null;
  const rel = clean.slice('notes/'.length);
  const root = join(process.cwd(), 'src/content/docs/notes');
  const exts = ['.md', '.mdx', '.markdown'];
  const parent = rel.split('/').slice(0, -1).join('/');
  const candidates = [
    ...exts.map((ext) => ({ folder: parent, file: join(root, `${rel}${ext}`) })),
    ...exts.map((ext) => ({ folder: rel, file: join(root, rel, `index${ext}`) })),
  ];
  return candidates.find((candidate) => existsSync(candidate.file)) ?? null;
}

type DocsLoadContext = Parameters<NonNullable<ReturnType<typeof docsLoader>['load']>>[0];

/**
 * A note is a draft when it is private: explicit frontmatter wins, otherwise the
 * folder default (or folder-visibility.json) decides. Drafts are omitted from
 * production pages, the sidebar, and Pagefind.
 *
 * The flag has to be set inside parseData, before the glob loader stores the entry.
 * A later write to the stored object does not mark the data store dirty. On a warm
 * cache that is harmless, because the previous sync already saved draft: true. On
 * Netlify, a content-config change clears the store and a debounced save can flush
 * the entry before that later write, so the private page is built into dist/.
 */
function privateDocsLoader() {
  const base = docsLoader();
  return {
    name: 'originbyte-docs',
    load: async (context: DocsLoadContext) => {
      const parseData = context.parseData;
      await base.load!({
        ...context,
        parseData: async (entry) => {
          const data = await parseData(entry);
          const located = locateNote(String(entry.id)) ?? locateNoteFile(entry.filePath);
          if (!located) return data;
          const explicit = parseWriting(readFileSync(located.file, 'utf8'), NOTE_FRONTMATTER).private;
          const sealed = resolvePrivate(explicit, folderIsPrivate(located.folder, visibility));
          if (!sealed) return data;
          return { ...data, draft: true };
        },
      });
    },
  };
}

/** File-path fallback when a collection id is not `notes/...`. */
function locateNoteFile(filePath?: string): { folder: string; file: string } | null {
  if (!filePath) return null;
  const normalized = filePath.replaceAll('\\', '/');
  const marker = '/src/content/docs/notes/';
  const at = normalized.lastIndexOf(marker);
  if (at < 0) return null;
  const rel = normalized.slice(at + marker.length);
  const slash = rel.lastIndexOf('/');
  if (slash <= 0) return null;
  return { folder: rel.slice(0, slash), file: filePath };
}

/**
 * Private writings are omitted from the collection, so production does not emit their
 * pages or Pagefind entries. The sealed build renders them into the void edge function.
 */
function publicBlogLoader() {
  const base = glob({ pattern: '**/*.md', base: './src/content/blog' });
  const writingsPrivate = folderIsPrivate(WRITINGS_FOLDER, visibility);
  return {
    name: 'originbyte-blog',
    load: async (context: Parameters<NonNullable<ReturnType<typeof glob>['load']>>[0]) => {
      await base.load!(context);
      for (const id of context.store.keys()) {
        const entry = context.store.get(id);
        const data = entry?.data as { private?: boolean } | undefined;
        const explicit = data?.private === true ? true : data?.private === false ? false : null;
        if (resolvePrivate(explicit, writingsPrivate)) context.store.delete(id);
      }
    },
  };
}

export const collections = {
  docs: defineCollection({
    loader: privateDocsLoader(),
    schema: docsSchema({
      extend: z.object({
        /** Omitted inherits the folder. true is always sealed. false is always public. */
        private: z.boolean().optional(),
      }),
    }),
  }),
  blog: defineCollection({
    loader: publicBlogLoader(),
    schema: z.object({
      title: z.string(),
      description: z.string().optional(),
      date: z.coerce.date().optional(),
      /** Omitted inherits Writings. true is sealed. false stays on /blog/ even if Writings is private. */
      private: z.boolean().optional(),
    }),
  }),
};
