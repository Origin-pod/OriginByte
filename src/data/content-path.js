import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pageFilePath, writingFilePath } from '../../netlify/edge-shared/admin-files.js';

const NOTES = join(process.cwd(), 'src/content/docs/notes');

function noteFile(rel, ext) {
  return join(NOTES, `${rel}.${ext}`);
}

/**
 * Repo path for a Starlight docs id, or null when the file is not an allowlisted note.
 * `notes/handbooks` is the index file. Extension comes from the file on disk.
 */
export function noteRepoPath(id) {
  const clean = String(id ?? '').replace(/\.mdx?$/, '');
  if (!clean.startsWith('notes/')) return null;
  const rel = clean.slice('notes/'.length);
  if (!rel || rel.includes('..') || rel.includes('\\') || rel.includes('\0') || rel.includes('%')) return null;
  const parent = rel.split('/').slice(0, -1).join('/');
  const leaf = rel.split('/').pop();
  for (const ext of ['md', 'mdx']) {
    if (existsSync(noteFile(rel, ext)) && pageFilePath(parent, leaf, ext)) {
      return `src/content/docs/notes/${rel}.${ext}`;
    }
  }
  for (const ext of ['md', 'mdx']) {
    if (existsSync(join(NOTES, rel, `index.${ext}`)) && pageFilePath(rel, 'index', ext)) {
      return `src/content/docs/notes/${rel}/index.${ext}`;
    }
  }
  return null;
}

/** Repo path for a blog collection id, or null when it is not an allowlisted writing. */
export function writingRepoPath(id) {
  const slug = String(id ?? '').replace(/\.md$/, '');
  if (slug.includes('..') || slug.includes('/') || slug.includes('\\')) return null;
  const path = writingFilePath(slug);
  if (!path || !existsSync(join(process.cwd(), path))) return null;
  return path;
}
