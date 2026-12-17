/** Folder defaults for the public site. File-level `private` is applied when the content collection is loaded. */
import visibility from './folder-visibility.json';
import { folderIsPrivate } from '../../netlify/edge-shared/admin-files.js';

export const PRIVATE_SHELVES = ['theoretical-physics', 'quantum-computing', 'handbooks'] as const;

export function isPrivateShelf(id: string): boolean {
  return folderIsPrivate(id, visibility);
}

export function isPrivateDocId(id: string): boolean {
  const clean = id.replace(/\.mdx?$/, '');
  const rel = clean.startsWith('notes/') ? clean.slice('notes/'.length) : clean;
  const folder = rel.split('/')[0] ?? '';
  return isPrivateShelf(folder);
}
