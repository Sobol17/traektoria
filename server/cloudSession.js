import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const cookieName = '__Host-traektoria-access';
const lifetime = 30 * 24 * 60 * 60;
const now = () => Math.floor(Date.now() / 1000);
const digest = value => createHash('sha256').update(value).digest();
const sign = (secret, code, expiry) => createHmac('sha256', secret)
  .update('cloud-access:' + expiry + ':' + code).digest('base64url');

export function validAccessCode(candidate, code) {
  return typeof candidate === 'string' && candidate.length <= 128 &&
    timingSafeEqual(digest(candidate), digest(code));
}

export function sessionCookie(secret, code) {
  const expiry = now() + lifetime;
  return cookieName + '=' + expiry + '.' + sign(secret, code, expiry) +
    '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + lifetime;
}

export function hasCloudSession(request, secret, code) {
  const cookie = (request.headers.get('Cookie') ?? '').split(';')
    .map(entry => entry.trim()).find(entry => entry.startsWith(cookieName + '='));
  if (!cookie) return false;
  const value = cookie.slice(cookieName.length + 1);
  if (!/^\d{10}\.[\w-]{43}$/.test(value)) return false;
  const [expiry, signature] = value.split('.');
  return Number(expiry) > now() && timingSafeEqual(digest(signature), digest(sign(secret, code, expiry)));
}
