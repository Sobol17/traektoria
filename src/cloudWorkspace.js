import { useEffect, useRef, useState } from 'react';
import { maxSourceSize } from './csv.js';
import { workspaceContentChanged } from './workspaceState.js';

const api = '/api/workspaces';
const browserKeyName = 'traektoria.browser';
const maxCompressedSize = 3_900_000;
const sourceSizeError = 'Размер исходного CSV для общего пространства превышает 128 МиБ.';
let browserKey;

function readOrCreateBrowserKey() {
  if (browserKey) return browserKey;
  try { browserKey = localStorage.getItem(browserKeyName); } catch { /* Continue without storage. */ }
  if (!/^[a-f0-9]{64}$/.test(browserKey ?? '')) {
    browserKey = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(browserKeyName, browserKey); } catch { /* Available in this tab. */ }
  }
  return browserKey;
}

function ownerToken() {
  return navigator.locks?.request(browserKeyName, readOrCreateBrowserKey) ?? readOrCreateBrowserKey();
}

export function workspaceRoute() {
  const shared = new URLSearchParams(location.hash.slice(1)).get('share');
  if (shared) {
    const [id, key] = shared.split('.');
    return { id, key, owner: false };
  }
  const id = new URLSearchParams(location.search).get('workspace');
  return id ? { id, owner: true } : null;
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
      Authorization: key ? 'Bearer ' + key : 'Browser ' + await ownerToken(),
      ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
  });
  if (!response.ok) {
    const content = await response.json().catch(() => null);
    const error = new Error(content?.message ?? 'Не удалось связаться с облачным хранилищем.');
    error.status = response.status;
    error.code = content?.code;
    throw error;
  }
  return action === 'file' ? response : response.json();
}

export function requestAccess(code, signal) {
  return cloudRequest(null, { action: 'login', method: 'POST', body: JSON.stringify({ code }), signal });
}

export async function uploadWorkspace(id, file, columnCount, snapshot, signal) {
  if (file.size > maxSourceSize) throw new Error(sourceSizeError);
  const compressed = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'), { signal })).blob();
  signal?.throwIfAborted();
  if (compressed.size > maxCompressedSize) {
    throw new Error('Файл после сжатия превышает 3,9 МБ. Для облачного сохранения выберите файл меньшего размера.');
  }
  const form = new FormData();
  form.set('id', id);
  form.set('name', file.name);
  form.set('source', compressed, 'source.gz');
  form.set('columns', String(columnCount));
  form.set('snapshot', JSON.stringify(snapshot));
  return cloudRequest(null, { method: 'POST', body: form, signal });
}

export async function downloadSource(key, info, signal) {
  const response = await cloudRequest(key, { id: info.id, action: 'file', signal });
  let length = 0;
  const sizeLimit = new TransformStream({
    transform(chunk, output) {
      length += chunk.byteLength;
      if (length > maxSourceSize) throw new Error(sourceSizeError);
      output.enqueue(chunk);
    },
  });
  const stream = response.body.pipeThrough(new DecompressionStream('gzip')).pipeThrough(sizeLimit);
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
  const dirty = Boolean(session && snapshot && workspaceContentChanged(session.snapshot, snapshot));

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

  function leave() {
    allowUnload.current = true;
  }
  return {
    dirty, failure, retry: () => setFailure(null),
    loadLatest: () => { leave(); location.reload(); },
    leave,
  };
}
