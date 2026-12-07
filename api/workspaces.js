import { randomBytes } from 'node:crypto';
import { validWorkspace } from '../src/workspaceState.js';
import { workspaceAccess } from '../server/workspaceAccess.js';
import { hasCloudSession, sessionCookie, validAccessCode } from '../server/cloudSession.js';

const table = '/rest/v1/trajectory_workspaces';
const metadata = 'id,file_name,column_count,snapshot,revision,share_token';
const limits = { file: 3_900_000, snapshot: 262_144 };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const newToken = () => randomBytes(32).toString('base64url');
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
const reply = (value, status = 200) => Response.json(value, { status, headers });
const problem = (message, status) => reply({ message }, status);

function database() {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  return async (query, { method = 'GET', body, prefer = 'return=representation' } = {}) => {
    const response = await fetch(url.replace(/\/$/, '') + table + query, {
      method,
      signal: AbortSignal.timeout(15_000),
      headers: {
        apikey: key,
        ...(key.startsWith('eyJ') ? { Authorization: 'Bearer ' + key } : {}),
        'Content-Type': 'application/json',
        Prefer: prefer,
      },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) throw Object.assign(new Error('Storage request failed'), { status: response.status });
    return response.json();
  };
}

function matchSnapshot(snapshot, count) {
  return validWorkspace(snapshot, count) && Buffer.byteLength(JSON.stringify(snapshot)) <= limits.snapshot;
}

function view(row, owner) {
  return {
    id: row.id, name: row.file_name, snapshot: row.snapshot, revision: row.revision,
    ...(owner ? { shareToken: row.share_token } : {}),
  };
}

export default {
  async fetch(request) {
    const { TRAJECTORIA_OWNER_KEY: serverSecret, TRAJECTORIA_ACCESS_CODE: code } = process.env;
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY || !serverSecret || !code) {
      return problem('Облачное хранилище ещё не настроено.', 503);
    }

    const { searchParams, origin } = new URL(request.url);
    const method = request.method;
    if (method !== 'GET' && request.headers.get('Origin') && request.headers.get('Origin') !== origin) {
      return problem('Откройте «Траекторию», чтобы сохранить изменения.', 403);
    }
    if (method === 'POST' && searchParams.has('login')) {
      try {
        if (Number(request.headers.get('Content-Length')) > 1024) return problem('Проверьте код доступа.', 400);
        const { code: candidate } = await request.json();
        if (!validAccessCode(candidate, code)) return problem('Проверьте код доступа.', 403);
        const response = reply({ authenticated: true });
        response.headers.set('Set-Cookie', sessionCookie(serverSecret, code));
        return response;
      } catch {
        return problem('Введите код доступа.', 400);
      }
    }
    if (!hasCloudSession(request, serverSecret, code)) {
      return reply({ message: 'Введите код доступа.', code: 'access_required' }, 401);
    }
    if (method === 'GET' && searchParams.has('session')) return reply({ authenticated: true });
    const access = workspaceAccess(request.headers.get('Authorization') ?? '', serverSecret);
    if (!access) return problem('Откройте пространство в браузере или перейдите по ссылке.', 401);
    const { owner } = access;
    const id = searchParams.get('id');
    const db = database();
    try {
      if (!id && !owner) return problem('Откройте пространство по ссылке.', 401);
      if (!id && method === 'POST' && owner) {
        const form = await request.formData();
        const source = form.get('source');
        const name = form.get('name');
        const draftId = form.get('id');
        const count = Number(form.get('columns'));
        const snapshot = JSON.parse(form.get('snapshot'));
        if (typeof draftId !== 'string' || !uuid.test(draftId) ||
          !(source instanceof Blob) || !source.size || source.size > limits.file ||
          typeof name !== 'string' || name.length > 255 || !/\.(csv|tsv)$/i.test(name) ||
          !Number.isSafeInteger(count) || count < 1 || !matchSnapshot(snapshot, count)) {
          return problem('Проверьте размер файла и настройки графиков.', 400);
        }
        const bytes = Buffer.from(await source.arrayBuffer());
        if (bytes[0] !== 31 || bytes[1] !== 139) return problem('Ожидался файл CSV или TSV в gzip.', 400);
        const [row] = await db('?select=' + metadata, {
          method: 'POST',
          prefer: 'return=representation,resolution=ignore-duplicates',
          body: {
            id: draftId, owner_id: access.ownerId, file_name: name, column_count: count, snapshot,
            source_gzip: '\\x' + bytes.toString('hex'), share_token: newToken(),
          },
        });
        if (row) return reply({ ...view(row, true), created: true }, 201);
        const [existing] = await db('?id=eq.' + draftId + '&' + access.filter + '&select=' + metadata);
        return existing ? reply(view(existing, true)) : problem('Не удалось создать пространство. Откройте файл заново.', 409);
      }

      if (!id && method === 'GET' && owner) {
        const rows = await db('?' + access.filter + '&select=id,file_name,updated_at&order=updated_at.desc');
        return reply(rows);
      }

      if (!id || !uuid.test(id)) return problem('Пространство не найдено.', 404);
      const filter = '?id=eq.' + id + '&' + access.filter;

      if (method === 'GET' && searchParams.has('file')) {
        const [row] = await db(filter + '&select=source_gzip');
        if (!row) return problem('Пространство не найдено или ссылка заменена.', 404);
        const source = Buffer.from(row.source_gzip.slice(2), 'hex');
        return new Response(source, { headers: { ...headers, 'Content-Type': 'application/gzip' } });
      }
      if (method === 'GET') {
        const [row] = await db(filter + '&select=' + metadata);
        return row ? reply(view(row, owner)) : problem('Пространство недоступно в этом браузере или ссылка заменена.', 404);
      }
      if (method === 'PATCH') {
        const changes = await request.json();
        const [row] = await db(filter + '&select=column_count');
        if (!row) return problem('Пространство не найдено или ссылка заменена.', 404);
        if (!Number.isSafeInteger(changes.revision) || changes.revision < 1 ||
          !matchSnapshot(changes.snapshot, row.column_count)) return problem('Настройки графиков не удалось сохранить.', 400);
        const [saved] = await db(filter + '&revision=eq.' + changes.revision + '&select=revision', {
          method: 'PATCH',
          body: { snapshot: changes.snapshot, revision: changes.revision + 1, updated_at: new Date().toISOString() },
        });
        return saved ? reply({ revision: saved.revision }) : problem('Кто-то уже сохранил более свежую версию.', 409);
      }
      if (method === 'POST' && owner && searchParams.has('rotate')) {
        const [row] = await db(filter + '&select=share_token', { method: 'PATCH', body: { share_token: newToken() } });
        return row ? reply({ shareToken: row.share_token }) : problem('Пространство не найдено.', 404);
      }
      if (method === 'DELETE' && owner) {
        const [row] = await db(filter + '&select=id', { method: 'DELETE' });
        return row ? reply({ deleted: true }) : problem('Пространство не найдено.', 404);
      }
      return problem('Это действие недоступно.', 405);
    } catch (error) {
      if (error instanceof SyntaxError) return problem('Некорректный запрос.', 400);
      if (error.status === 507) return problem('Облачное хранилище заполнено.', 507);
      if (error.status === 429) return problem('Лимит места для этого браузера исчерпан. Удалите ненужные файлы в «Моих пространствах».', 429);
      return problem('Облачное хранилище недоступно. Попробуйте ещё раз.', 502);
    }
  },
};
