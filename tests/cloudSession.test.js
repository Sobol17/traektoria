import assert from 'node:assert/strict';
import test from 'node:test';
import { hasCloudSession, sessionCookie, validAccessCode } from '../server/cloudSession.js';

test('authenticates the access code and scopes a revocable session to the site', () => {
  const secret = 'test-secret';
  const code = 'test-access-code';
  assert.equal(validAccessCode(code, code), true);
  assert.equal(validAccessCode('wrong-code', code), false);
  const cookie = sessionCookie(secret, code);
  assert.match(cookie, /; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000$/);
  const request = new Request('https://example.com', { headers: { Cookie: cookie.split(';')[0] } });
  assert.equal(hasCloudSession(request, secret, code), true);
  assert.equal(hasCloudSession(request, secret, 'rotated-code'), false);
  assert.equal(hasCloudSession(new Request(request.url), secret, code), false);
});
