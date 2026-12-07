import { useEffect, useRef, useState } from 'react';

const api = '/api/workspaces';
const keyName = 'traektoria.owner';
const maxCompressedSize = 3_900_000;

export function workspaceRoute() {
  const shared = new URLSearchParams(location.hash.slice(1)).get('share');
  if (shared) {
    const [id, key] = shared.split('.');
    return { id, key, owner: false };
  }
  const id = new URLSearchParams(location.search).get('workspace');
  return id ? { id, key: savedOwnerKey(), owner: true } : null;
}

export function savedOwnerKey() {
  try { return sessionStorage.getItem(keyName) ?? ''; } catch { return ''; }
}

export function linkToSharedWorkspace(info) {
  const url = new URL(location.pathname, location.origin);
  url.hash = 'share=' + info.id + '.' + info.shareToken;
  return url.href;
}

export async function copyWorkspaceLink(linkOrPromise) {
  async function write() {
    if (typeof linkOrPromise !== 'string' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      const item = new ClipboardItem({ 'text/plain': linkOrPromise.then(link => new Blob([link], { type: 'text/plain' })) });
      await navigator.clipboard.write([item]);
    } else {
      const link = typeof linkOrPromise === 'string' ? linkOrPromise : await linkOrPromise;
      await navigator.clipboard.writeText(link);
    }
  }
  const [link, copied] = await Promise.allSettled([linkOrPromise, write()]);
  if (link.status === 'rejected') throw link.reason;
  return { link: link.value, copied: copied.status === 'fulfilled' };
}

export async function cloudRequest(key, { id, action, method = 'GET', body, signal } = {}) {
  const query = new URLSearchParams(id ? { id } : {});
  if (action) query.set(action, '1');
  const response = await fetch(api + '?' + query, {
    method, signal,
    headers: {
      ...(key ? { Authorization: 'Bearer ' + key } : {}),
      ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
  });
  if (!response.ok) {
    const content = await response.json().catch(() => null);
    const error = new Error(content?.message ?? 'Не удалось связаться с облачным хранилищем.');
    error.status = response.status;
    throw error;
  }
  return action === 'file' ? response : response.json();
}

export async function uploadWorkspace(key, id, file, columnCount, snapshot) {
  const compressed = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  if (compressed.size > maxCompressedSize) {
    throw new Error('Файл после сжатия превышает 3,9 МБ. Для облачного сохранения выберите файл меньшего размера.');
  }
  const form = new FormData();
  form.set('id', id);
  form.set('name', file.name);
  form.set('source', compressed, 'source.gz');
  form.set('columns', String(columnCount));
  form.set('snapshot', JSON.stringify(snapshot));
  return cloudRequest(key, { method: 'POST', body: form });
}

export async function downloadSource(key, info, signal) {
  const response = await cloudRequest(key, { id: info.id, action: 'file', signal });
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  const source = await new Response(stream).blob();
  return new File([source], info.name);
}

export function useWorkspaceAutosave(connection, snapshot) {
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState(null);
  const request = useRef(null);
  const allowUnload = useRef(false);
  const session = result?.id === connection?.id ? result : connection;
  const dirty = Boolean(session && snapshot !== session.snapshot);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!dirty || saving || failure) return;
    const timer = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      setSaving(true);
      try {
        const { revision } = await cloudRequest(connection.key, {
          id: session.id, method: 'PATCH', signal: controller.signal,
          body: JSON.stringify({ snapshot, revision: session.revision }),
        });
        setResult({ id: session.id, snapshot, revision });
      } catch (error) {
        if (!controller.signal.aborted) setFailure(error);
      } finally {
        if (!controller.signal.aborted) setSaving(false);
      }
    }, 550);
    return () => clearTimeout(timer);
  }, [connection, dirty, failure, saving, session, snapshot]);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event) {
      if (allowUnload.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  function loadLatest() {
    allowUnload.current = true;
    location.reload();
  }
  return { dirty, failure, retry: () => setFailure(null), loadLatest };
}
