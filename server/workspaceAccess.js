import { createHmac } from 'node:crypto';

export function workspaceAccess(authorization, serverSecret) {
  const [scheme, token, extra] = authorization.split(' ');
  if (extra !== undefined) return null;
  if (scheme === 'Browser' && /^[a-f0-9]{64}$/.test(token ?? '')) {
    const ownerId = createHmac('sha256', serverSecret).update('traektoria-browser:' + token).digest('hex');
    return { owner: true, ownerId, filter: 'owner_id=eq.' + ownerId };
  }
  if (scheme === 'Bearer' && /^[\w-]{43}$/.test(token ?? '')) {
    return { owner: false, filter: 'share_token=eq.' + token };
  }
  return null;
}
