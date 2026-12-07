import assert from 'node:assert/strict';
import test from 'node:test';
import { hasOwnerSession, ownerKeyMatches, ownerSessionCookie } from '../server/ownerSession.js';

test('one-time owner sign-in issues a browser-only credential that cannot outlive owner key rotation', () => {
  const key = 'key for this regression test';
  const header = ownerSessionCookie(key);
  const cookie = header.split(';')[0];
  const request = new Request('https://example.test/api/workspaces', { headers: { Cookie: cookie } });

  assert.match(header, /; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000$/);
  assert(!header.includes(key));
  assert(ownerKeyMatches(key, key));
  assert(hasOwnerSession(request, key));
  assert(!hasOwnerSession(request, 'rotated key'));
  assert(!hasOwnerSession(new Request(request, { headers: { Cookie: cookie + '.x' } }), key));
});
