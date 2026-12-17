/** Shared gate for the sealed shelves. Unauthenticated requests look like a missing page. */

/** Unlock lasts one hour, then the sealed pages close again. */
export const VOID_SESSION_SECONDS = 60 * 60;
export const VOID_SESSION_MS = VOID_SESSION_SECONDS * 1000;

export function notFound() {
  return new Response('Not found', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function safeEqual(a, b) {
  const enc = new TextEncoder();
  const left = enc.encode(a);
  const right = enc.encode(b);
  const len = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < len; i++) diff |= (left[i] || 0) ^ (right[i] || 0);
  return diff === 0;
}

export async function sign(value, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(value));
  return [...new Uint8Array(sig)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function authed(cookie, secret) {
  if (!secret || !cookie) return false;
  const [exp, sig] = cookie.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = await sign(exp, secret);
  return safeEqual(sig, expected);
}

export async function requireAdmin(context) {
  const secret = Netlify.env.get('VOID_PASSWORD') || '';
  const cookie = context.cookies.get('ob-void');
  if (!(await authed(cookie, secret))) return notFound();
  return null;
}
