import assert from 'node:assert/strict';
import test from 'node:test';
import { workspaceAccess } from '../server/workspaceAccess.js';

const serverSecret = 'server-only test secret';

test('browser credentials scope workspace queries and never act as shared links', () => {
  const first = 'Browser ' + '1'.repeat(64);
  const second = 'Browser ' + '2'.repeat(64);
  const owner = workspaceAccess(first, serverSecret);
  assert.equal(owner.owner, true);
  assert.equal(owner.filter, 'owner_id=eq.' + owner.ownerId);
  assert.notEqual(owner.filter, workspaceAccess(second, serverSecret).filter);
  assert.equal(workspaceAccess(first.replace('Browser', 'Bearer'), serverSecret), null);
});

test('an editor link scopes queries to its token and the server secret is not a browser credential', () => {
  const share = 'x'.repeat(43);
  assert.deepEqual(workspaceAccess('Bearer ' + share, serverSecret), {
    owner: false, filter: 'share_token=eq.' + share,
  });
  assert.equal(workspaceAccess('Bearer ' + serverSecret, serverSecret), null);
  assert.equal(workspaceAccess('Browser ' + share, serverSecret), null);
});
