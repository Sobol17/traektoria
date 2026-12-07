import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const cookie = '__Host-traektoria-owner';
const sessionLifetime = 30 * 24 * 60 * 60;
const now = () => Math.floor(Date.now() / 1000);
const digest = value => createHash('sha256').update(value).digest();
const sign = (key, expires) => createHmac('sha256', key)
  .update('traektoria-owner-session:' + expires)
  .digest('base64url');

export function ownerKeyMatches(candidate, key) {
  return Boolean(candidate) && timingSafeEqual(digest(candidate), digest(key));
}

export function hasOwnerSession(request, key) {
  const entry = request.headers.get('Cookie')?.split(';')
    .map(value => value.trim()).find(value => value.startsWith(cookie + '='));
  const [expires, signature, extra] = entry?.slice(cookie.length + 1).split('.') ?? [];
  if (!/^\d{10}$/.test(expires) || !/^[\w-]{43}$/.test(signature ?? '') || extra !== undefined ||
    Number(expires) <= now()) return false;
  return timingSafeEqual(digest(signature), digest(sign(key, expires)));
}

export function ownerSessionCookie(key) {
  const expires = now() + sessionLifetime;
  return cookie + '=' + expires + '.' + sign(key, expires) +
    '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + sessionLifetime;
}
