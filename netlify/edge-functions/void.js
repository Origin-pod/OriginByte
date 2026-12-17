import { authed, notFound, safeEqual, sign, VOID_SESSION_MS, VOID_SESSION_SECONDS } from '../edge-shared/void-auth.js';

const catalog = /* BEGIN_PAGES */ {"private":[],"publicExceptions":[],"privatePrefixes":[],"read":{}} /* END_PAGES */;
const editorJs = /* BEGIN_EDITOR */ "" /* END_EDITOR */;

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

function readMap() {
  const read = catalog && catalog.read;
  return read && typeof read === 'object' ? read : {};
}

function norm(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname;
}

function underPrivateFolder(pathname) {
  const path = norm(pathname);
  const prefixes = list(catalog.privatePrefixes).slice().sort((a, b) => b.length - a.length);
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export default async (request, context) => {
  const url = new URL(request.url);
  const secret = Netlify.env.get('VOID_PASSWORD') || '';
  const cookie = context.cookies.get('ob-void');

  if (url.pathname === '/api/void' || url.pathname === '/api/void/') {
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
    const index = readMap()['/api/void'];
    return html(index || '');
  }

  const key = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  const page = Object.hasOwn(readMap(), key) ? readMap()[key] : undefined;
  if (await authed(cookie, secret)) {
    // Authenticated visits get the calm read view, including pages that are also public files.
    if (page) return html(page);
    return context.next();
  }
  if (list(catalog.private).includes(key)) return notFound();
  if (list(catalog.publicExceptions).includes(key)) return context.next();
  if (underPrivateFolder(url.pathname)) return notFound();
  return context.next();
};

export const config = {
  path: ['/api/void', '/blog/*', '/notes/*'],
};
