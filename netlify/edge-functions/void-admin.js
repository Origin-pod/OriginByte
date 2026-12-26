/**
 * Admin API for the sealed shelves. Every route 404s until the ob-void cookie checks out.
 * GITHUB_TOKEN stays on the server.
 */
import { requireAdmin } from '../edge-shared/void-auth.js';
import {
  LAB_PATH,
  VISIBILITY_PATH,
  WRITINGS_FOLDER,
  buildPageMarkdown,
  folderIsPrivate,
  formatFolderVisibility,
  formatLab,
  contentFileRef,
  isAllowedWritePath,
  pageFilePath,
  parseFolderVisibility,
  parsePage,
  resolvePrivate,
  sanitizeLabEntries,
  setFolderVisibility,
} from '../edge-shared/admin-files.js';
import {
  githubErrorText,
  githubLogLine,
  redactSecrets,
  safeGithubMessage,
  trimGithubToken,
} from '../edge-shared/github-errors.js';

const REPO = 'Origin-pod/OriginByte';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

function branchName() {
  const name = String(Netlify.env.get('GITHUB_BRANCH') || 'master').trim() || 'master';
  if (!/^[A-Za-z0-9._/-]{1,120}$/.test(name)) return null;
  if (name.includes('..') || name.startsWith('/') || name.endsWith('/') || name.includes('//')) return null;
  return name;
}

function encodeRepoPath(path) {
  return path.split('/').map((part) => encodeURIComponent(part)).join('/');
}

function encodeBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function decodeBase64(value) {
  const binary = atob(String(value).replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function githubFailure(action, res, data) {
  const message = safeGithubMessage(res.status, githubErrorText(data), res.headers);
  console.error(githubLogLine(action, res.status, message, res.headers));
  return new Error(message);
}

function commitUrl(data) {
  const url = data?.commit?.html_url || '';
  if (/^https:\/\/github\.com\/Origin-pod\/OriginByte\/commit\/[0-9a-f]{7,40}$/.test(url)) return url;
  const sha = data?.commit?.sha || '';
  if (/^[0-9a-f]{40}$/.test(sha)) return `https://github.com/${REPO}/commit/${sha}`;
  return '';
}

async function github(token, path, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${trimGithubToken(token)}`);
  headers.set('Accept', 'application/vnd.github+json');
  headers.set('X-GitHub-Api-Version', '2022-11-28');
  headers.set('User-Agent', 'originbyte-void-admin');
  try {
    return await fetch(`https://api.github.com${path}`, { ...init, headers, redirect: 'manual' });
  } catch (error) {
    const detail = redactSecrets(error && error.message ? error.message : 'GitHub request failed.');
    console.error(githubLogLine('fetch', 0, detail));
    throw new Error('Could not reach GitHub.');
  }
}

async function readRepoFile(token, branch, path) {
  if (!isAllowedWritePath(path)) throw new Error('That path is not editable.');
  const res = await github(
    token,
    `/repos/${REPO}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(branch)}`,
  );
  if (res.status === 301 || res.status === 302) {
    console.error(githubLogLine(`read ${path}`, res.status, 'GitHub redirected the contents request.', res.headers));
    throw new Error('GitHub redirected the contents request.');
  }
  if (res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw githubFailure(`read ${path}`, res, data);
  if (!data || data.type !== 'file' || typeof data.content !== 'string' || typeof data.sha !== 'string') {
    console.error(githubLogLine(`read ${path}`, res.status, 'GitHub returned an unexpected file response.', res.headers));
    throw new Error('GitHub returned an unexpected file response.');
  }
  try {
    return { sha: data.sha, text: decodeBase64(data.content) };
  } catch (error) {
    const detail = redactSecrets(error && error.message ? error.message : 'decode failed');
    console.error(githubLogLine(`read ${path}`, res.status, `Could not decode GitHub file content (${detail}).`, res.headers));
    throw new Error('Could not decode GitHub file content.');
  }
}

async function writeRepoFile(token, branch, path, text, sha, message) {
  if (!isAllowedWritePath(path)) throw new Error('That path is not editable.');
  const body = {
    message: String(message).slice(0, 120),
    content: encodeBase64(text),
    branch,
  };
  if (sha) body.sha = sha;
  const res = await github(token, `/repos/${REPO}/contents/${encodeRepoPath(path)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 301 || res.status === 302) {
    console.error(githubLogLine(`write ${path}`, res.status, 'GitHub redirected the contents request.', res.headers));
    throw new Error('GitHub redirected the contents request.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (safeGithubMessage(res.status, githubErrorText(data), res.headers) === 'identical') {
      return { unchanged: true, url: '', sha: sha || '' };
    }
    throw githubFailure(`write ${path}`, res, data);
  }
  return { unchanged: false, url: commitUrl(data), sha: data.commit?.sha || '' };
}

function missingToken() {
  return json(
    {
      error:
        'GITHUB_TOKEN is not set. Add GITHUB_TOKEN in the Netlify env vars (a fine-grained personal access token with Contents: Read and write on Origin-pod/OriginByte).',
    },
    503,
  );
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > 400_000) return { error: 'That request is too large.' };
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object') return { error: 'Send a JSON object.' };
    return { value };
  } catch {
    return { error: 'Send a JSON body.' };
  }
}

function pageExtension(value, create) {
  if (value == null || value === '' || value === 'md') return 'md';
  if (value === 'mdx' && create !== true) return 'mdx';
  return null;
}

async function getPage(token, branch, url) {
  const folder = url.searchParams.get('folder') || WRITINGS_FOLDER;
  const slug = url.searchParams.get('slug') || '';
  const ext = pageExtension(url.searchParams.get('ext'), false);
  const path = ext ? pageFilePath(folder, slug, ext) : null;
  if (!path) return json({ error: 'That folder or slug is not editable.' }, 400);
  const file = await readRepoFile(token, branch, path);
  if (!file) return json({ error: 'That page is not on the branch yet.' }, 404);
  const parsed = parsePage(file.text, folder);
  const visibility = await visibilityConfig(token, branch);
  const folderPrivate = folderIsPrivate(folder, visibility.config);
  return json({
    folder,
    slug,
    ext,
    path,
    ...parsed,
    folderPrivate,
    resolvedPrivate: resolvePrivate(parsed.private, folderPrivate),
  });
}

async function visibilityConfig(token, branch) {
  const file = await readRepoFile(token, branch, VISIBILITY_PATH);
  if (!file) return { config: { folders: {} }, sha: undefined };
  const parsed = parseFolderVisibility(file.text);
  if (parsed.error) throw new Error(parsed.error);
  return { config: parsed.config, sha: file.sha };
}

async function putPageValue(token, branch, value) {
  const folder = typeof value.folder === 'string' && value.folder ? value.folder : WRITINGS_FOLDER;
  const create = value.create === true;
  const ext = pageExtension(value.ext, create);
  if (!ext) return json({ error: 'New pages are Markdown (.md) files.' }, 400);
  const path = pageFilePath(folder, value.slug, ext);
  if (!path) return json({ error: 'That folder or slug is not editable.' }, 400);
  const visibility = await visibilityConfig(token, branch);
  const markdown = buildPageMarkdown(folder, value, folderIsPrivate(folder, visibility.config));
  if (markdown.error) return json({ error: markdown.error }, 400);
  const existing = await readRepoFile(token, branch, path);
  if (create && existing) return json({ error: 'A page with that name already exists in that folder.' }, 409);
  if (!create && !existing) return json({ error: 'That page does not exist yet.' }, 404);
  const title = String(value.title || 'page').replace(/[\r\n]/g, ' ').slice(0, 72);
  const kind = folder === WRITINGS_FOLDER ? 'writing' : 'page';
  const result = await writeRepoFile(
    token,
    branch,
    path,
    markdown.text,
    existing?.sha,
    `${create ? 'Add' : 'Update'} ${kind}: ${title}`,
  );
  return json({
    ok: true,
    path,
    folder,
    slug: value.slug,
    ext,
    commitUrl: result.url,
    commitSha: result.sha,
    unchanged: result.unchanged,
  });
}

async function putPage(token, branch, request) {
  const body = await readJson(request);
  if (body.error) return json({ error: body.error }, 400);
  return putPageValue(token, branch, body.value);
}

async function getFile(token, branch, url) {
  const ref = contentFileRef(url.searchParams.get('path') || '');
  if (!ref) return json({ error: 'That file is not editable.' }, 400);
  const params = new URL(url.href);
  params.searchParams.set('folder', ref.folder);
  params.searchParams.set('slug', ref.slug);
  params.searchParams.set('ext', ref.ext);
  return getPage(token, branch, params);
}

async function putFile(token, branch, request) {
  const body = await readJson(request);
  if (body.error) return json({ error: body.error }, 400);
  const ref = contentFileRef(body.value && body.value.path);
  if (!ref) return json({ error: 'That file is not editable.' }, 400);
  return putPageValue(token, branch, {
    ...body.value,
    folder: ref.folder,
    slug: ref.slug,
    ext: ref.ext,
  });
}

async function getWriting(token, branch, url) {
  const params = new URL(url.href);
  params.searchParams.set('folder', WRITINGS_FOLDER);
  if (!params.searchParams.get('ext')) params.searchParams.set('ext', 'md');
  return getPage(token, branch, params);
}

async function putWriting(token, branch, request) {
  const body = await readJson(request);
  if (body.error) return json({ error: body.error }, 400);
  return putPageValue(token, branch, { ...body.value, folder: WRITINGS_FOLDER, ext: 'md' });
}

async function getLab(token, branch) {
  const file = await readRepoFile(token, branch, LAB_PATH);
  if (!file) return json({ error: 'src/data/lab.json is not on the branch yet.' }, 404);
  let entries;
  try {
    entries = JSON.parse(file.text);
  } catch {
    return json({ error: 'src/data/lab.json is not valid JSON.' }, 500);
  }
  if (!Array.isArray(entries)) return json({ error: 'src/data/lab.json must be a list.' }, 500);
  return json({ entries });
}

async function putLab(token, branch, request) {
  const body = await readJson(request);
  if (body.error) return json({ error: body.error }, 400);
  const cleaned = sanitizeLabEntries(body.value.entries);
  if (cleaned.error) return json({ error: cleaned.error }, 400);
  const existing = await readRepoFile(token, branch, LAB_PATH);
  const result = await writeRepoFile(
    token,
    branch,
    LAB_PATH,
    formatLab(cleaned.entries),
    existing?.sha,
    'Update lab links',
  );
  return json({
    ok: true,
    path: LAB_PATH,
    commitUrl: result.url,
    commitSha: result.sha,
    unchanged: result.unchanged,
    entries: cleaned.entries,
  });
}

async function getFolders(token, branch) {
  const visibility = await visibilityConfig(token, branch);
  return json({ folders: visibility.config.folders });
}

async function getHealth(token, branch) {
  const repo = await github(token, `/repos/${REPO}`);
  const repoData = await repo.json().catch(() => ({}));
  if (!repo.ok) throw githubFailure('health repo', repo, repoData);

  const contents = await github(
    token,
    `/repos/${REPO}/contents/${encodeRepoPath(VISIBILITY_PATH)}?ref=${encodeURIComponent(branch)}`,
  );
  const contentsData = await contents.json().catch(() => ({}));
  if (contents.status !== 404 && !contents.ok) throw githubFailure('health contents', contents, contentsData);

  return json({
    ok: true,
    repo: REPO,
    branch,
    token: 'set',
    contents: contents.status === 404 ? 'missing' : 'readable',
  });
}

async function putFolders(token, branch, request) {
  const body = await readJson(request);
  if (body.error) return json({ error: body.error }, 400);
  const visibility = await visibilityConfig(token, branch);
  const next = setFolderVisibility(visibility.config, body.value.folder, body.value.private);
  if (next.error) return json({ error: next.error }, 400);
  const result = await writeRepoFile(
    token,
    branch,
    VISIBILITY_PATH,
    formatFolderVisibility(next.config),
    visibility.sha,
    `Update folder visibility: ${String(body.value.folder || '').slice(0, 60)}`,
  );
  return json({
    ok: true,
    path: VISIBILITY_PATH,
    folder: body.value.folder,
    private: folderIsPrivate(body.value.folder, next.config),
    folders: next.config.folders,
    commitUrl: result.url,
    commitSha: result.sha,
    unchanged: result.unchanged,
  });
}

async function route(request) {
  const token = trimGithubToken(Netlify.env.get('GITHUB_TOKEN'));
  if (!token) return missingToken();
  const branch = branchName();
  if (!branch) return json({ error: 'GITHUB_BRANCH is not a valid branch name.' }, 500);

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, '');
  const routes = new Set([
    '/api/void-admin/writing',
    '/api/void-admin/page',
    '/api/void-admin/file',
    '/api/void-admin/lab',
    '/api/void-admin/folders',
    '/api/void-admin/health',
    '/api/void-admin/status',
  ]);
  if (pathname === '/api/void-admin/health' || pathname === '/api/void-admin/status') {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
    return getHealth(token, branch);
  }
  if (routes.has(pathname) && request.method !== 'GET' && request.method !== 'PUT') {
    return json({ error: 'Use GET or PUT.' }, 405);
  }
  if (pathname === '/api/void-admin/file' && request.method === 'GET') return getFile(token, branch, url);
  if (pathname === '/api/void-admin/file' && request.method === 'PUT') return putFile(token, branch, request);
  if (pathname === '/api/void-admin/page' && request.method === 'GET') return getPage(token, branch, url);
  if (pathname === '/api/void-admin/page' && request.method === 'PUT') return putPage(token, branch, request);
  if (pathname === '/api/void-admin/writing' && request.method === 'GET') return getWriting(token, branch, url);
  if (pathname === '/api/void-admin/writing' && request.method === 'PUT') return putWriting(token, branch, request);
  if (pathname === '/api/void-admin/lab' && request.method === 'GET') return getLab(token, branch);
  if (pathname === '/api/void-admin/lab' && request.method === 'PUT') return putLab(token, branch, request);
  if (pathname === '/api/void-admin/folders' && request.method === 'GET') return getFolders(token, branch);
  if (pathname === '/api/void-admin/folders' && request.method === 'PUT') return putFolders(token, branch, request);
  return new Response('Not found', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export default async (request, context) => {
  const denied = await requireAdmin(context);
  if (denied) return denied;
  try {
    return await route(request);
  } catch (error) {
    const message = redactSecrets(error && error.message ? String(error.message) : 'The admin API failed.');
    console.error(githubLogLine('admin', 500, message));
    return json({ error: message.slice(0, 400) }, 500);
  }
};

export const config = {
  path: [
    '/api/void-admin/writing',
    '/api/void-admin/page',
    '/api/void-admin/file',
    '/api/void-admin/lab',
    '/api/void-admin/folders',
    '/api/void-admin/health',
    '/api/void-admin/status',
  ],
};
