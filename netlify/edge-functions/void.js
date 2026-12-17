import { authed, notFound, safeEqual, sign, VOID_SESSION_MS, VOID_SESSION_SECONDS } from '../edge-shared/void-auth.js';

// Pages are gzip+base64 chunks, one page at a time. A single multi-megabyte
// line makes Netlify's edge bundler fail the deploy.
const catalog = /* BEGIN_PAGES */ {"meta":[],"read":{}} /* END_PAGES */;
const editorChunks = /* BEGIN_EDITOR */ [] /* END_EDITOR */;
const editorJs = Array.isArray(editorChunks) ? editorChunks.join('') : '';

let metaPromise;
const pageCache = new Map();

function bytesFromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function inflate(chunks) {
  const bytes = bytesFromBase64(chunks.join(''));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

function meta() {
  if (!metaPromise) {
    metaPromise = !catalog.meta || !catalog.meta.length
      ? Promise.resolve({ private: [], publicExceptions: [], privatePrefixes: [], files: {} })
      : inflate(catalog.meta).then((text) => JSON.parse(text));
  }
  return metaPromise;
}

async function pageHtml(key) {
  if (pageCache.has(key)) return pageCache.get(key);
  const chunks = catalog.read && catalog.read[key];
  if (!chunks || !chunks.length) return undefined;
  const html = await inflate(chunks);
  pageCache.set(key, html);
  return html;
}

function html(body) {
  const token = '<!--OB_EDITOR-->';
  const at = body.indexOf(token);
  const page = at < 0 ? body : `${body.slice(0, at)}<script>${editorJs}</script>${body.slice(at + token.length)}`;
  return new Response(page, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function norm(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname;
}

function underPrivateFolder(pathname, sealed) {
  const path = norm(pathname);
  const prefixes = list(sealed.privatePrefixes).slice().sort((a, b) => b.length - a.length);
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function routePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname;
}

function fileHref(sealed, path) {
  const files = sealed && sealed.files;
  if (!files || typeof files !== 'object' || typeof path !== 'string' || !path) return '';
  if (!Object.prototype.hasOwnProperty.call(files, path)) return '';
  const href = files[path];
  if (typeof href !== 'string' || !href.startsWith('/')) return '';
  return href;
}

async function serveEditor(url, cookie, secret) {
  if (!(await authed(cookie, secret))) return notFound();
  const requested = url.searchParams.get('path') || url.searchParams.get('edit') || '';
  const href = fileHref(await meta(), requested);
  if (!href) return notFound();
  const page = await pageHtml(href);
  if (!page) return notFound();
  return html(page);
}

function unlockStatus() {
  return new Response(null, {
    status: 204,
    headers: {
      'cache-control': 'private, no-store',
      'cdn-cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

export default async (request, context) => {
  const url = new URL(request.url);
  const secret = Netlify.env.get('VOID_PASSWORD') || '';
  const cookie = context.cookies.get('ob-void');
  const pathname = routePath(url.pathname);

  if (request.method === 'GET' && pathname === '/api/void' && url.searchParams.get('check') === '1') {
    if (!(await authed(cookie, secret))) return notFound();
    return unlockStatus();
  }

  if (
    request.method === 'GET' &&
    (pathname === '/api/void/edit' || (pathname === '/api/void' && url.searchParams.has('edit')))
  ) {
    return serveEditor(url, cookie, secret);
  }

  if (pathname === '/api/void') {
    if (request.method === 'POST') {
      const form = await request.formData();
      const word = String(form.get('word') ?? '');
      if (!secret || !safeEqual(word, secret)) {
        return new Response('That word does not open it.', {
          status: 401,
          headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
      const exp = String(Date.now() + VOID_SESSION_MS);
      context.cookies.set({
        name: 'ob-void',
        value: `${exp}.${await sign(exp, secret)}`,
        path: '/',
        httpOnly: true,
        secure: url.protocol === 'https:',
        sameSite: 'Lax',
        maxAge: VOID_SESSION_SECONDS,
      });
      return new Response(null, { status: 303, headers: { location: '/api/void', 'cache-control': 'no-store' } });
    }
    if (!(await authed(cookie, secret))) return notFound();
    return html((await pageHtml('/api/void')) || '');
  }

  const key = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  const sealed = await meta();
  // Public notes and writings stay on the static file so the CDN cache is shared.
  // Only pages that are absent from the public site swap in the calm read view.
  const hidden =
    list(sealed.private).includes(key) ||
    (underPrivateFolder(url.pathname, sealed) && !list(sealed.publicExceptions).includes(key));
  if (!hidden) return context.next();
  if (!(await authed(cookie, secret))) return notFound();
  const page = await pageHtml(key);
  if (page) return html(page);
  return notFound();
};

export const config = {
  path: ['/api/void', '/api/void/', '/api/void/edit', '/api/void/edit/', '/blog/*', '/notes/*'],
};
