import { authed, notFound, safeEqual, sign } from '../edge-shared/void-auth.js';
import { PRIVATE_NOTE_FOLDERS } from '../edge-shared/admin-files.js';

const pages = /* BEGIN_PAGES */ {} /* END_PAGES */;

function html(body) {
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

function isPrivatePath(pathname) {
  return PRIVATE_NOTE_FOLDERS.some((shelf) => pathname === `/notes/${shelf}` || pathname.startsWith(`/notes/${shelf}/`));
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
      const exp = String(Date.now() + 14 * 24 * 60 * 60 * 1000);
      context.cookies.set({
        name: 'ob-void',
        value: `${exp}.${await sign(exp, secret)}`,
        path: '/',
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
        maxAge: 14 * 24 * 60 * 60,
      });
      return new Response(null, { status: 303, headers: { location: '/api/void', 'cache-control': 'no-store' } });
    }
    if (!(await authed(cookie, secret))) return notFound();
    return html(pages['/api/void'] || '');
  }

  const key = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  const sealed = Object.hasOwn(pages, key) ? pages[key] : undefined;
  // Public blog pages are static files. Private writings are sealed into `pages` at build time.
  if (!isPrivatePath(url.pathname) && !sealed) return context.next();
  if (!(await authed(cookie, secret))) return notFound();
  return sealed ? html(sealed) : notFound();
};

export const config = {
  path: [
    '/api/void',
    '/blog/*',
    '/notes/theoretical-physics',
    '/notes/theoretical-physics/*',
    '/notes/quantum-computing',
    '/notes/quantum-computing/*',
    '/notes/handbooks',
    '/notes/handbooks/*',
  ],
};
