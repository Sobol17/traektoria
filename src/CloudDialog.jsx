import React, { useEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { cloudRequest } from './cloudWorkspace.js';

const headings = {
  library: 'Мои пространства',
  copy: 'Ссылка для преподавателя',
  access: 'Введите код владельца',
};
const timestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export default function CloudDialog({ mode, link, onClose, onRotate, onDelete, onCopy, onAccess, onAccessRequired }) {
  const dialog = useRef(null);
  const pending = useRef(null);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(mode === 'library');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');

  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (mode !== 'library') return;
    const request = new AbortController();
    cloudRequest(null, { signal: request.signal })
      .then(setRows)
      .catch(error => {
        if (request.signal.aborted) return;
        if (error.code === 'access_required') onAccessRequired();
        else setNotice(error.message);
      })
      .finally(() => { if (!request.signal.aborted) setBusy(false); });
    return () => request.abort();
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      onCopy();
    } catch {
      setNotice('Выделите ссылку и скопируйте её вручную.');
    }
  }

  async function run(action) {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setNotice('');
    try {
      await action(request.signal);
    } catch (error) {
      if (!request.signal.aborted) setNotice(error.message);
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  function rotate(id) {
    return run(async signal => {
      await onRotate(id, signal);
      setNotice('Старая ссылка отключена. Новую можно скопировать из пространства.');
    });
  }

  function remove(id) {
    return run(async signal => {
      await onDelete(id, signal);
      setRows(rows => rows.filter(row => row.id !== id));
      setNotice('Пространство удалено.');
    });
  }

  return <dialog ref={dialog} aria-labelledby="cloud-title" onClose={onClose}
    onCancel={event => { if (busy) event.preventDefault(); }}>
    <div className="dialog-head">
      <h2 id="cloud-title">{headings[mode]}</h2>
      <button className="icon-btn" type="button" disabled={busy} onClick={() => dialog.current.close()} aria-label="Закрыть"><X /></button>
    </div>
    {mode === 'access' ? <form onSubmit={event => {
      event.preventDefault();
      run(signal => onAccess(code.trim(), signal));
    }}>
      <p className="cloud-note">Код предоставляет доступ к облаку в этом браузере. Если вам прислали ссылку на пространство, попросите код у отправителя.</p>
      <label className="field-label cloud-field">Код владельца
        <input className="chart-name" type="password" autoComplete="off" autoFocus required maxLength={128}
          value={code} onChange={event => setCode(event.target.value)} />
      </label>
      <div className="cloud-actions">
        <button className="primary" type="submit" disabled={busy || !code.trim()}>{busy ? 'Входим…' : 'Продолжить'}</button>
      </div>
    </form> : mode === 'copy' ? <>
      <p className="cloud-note">Браузер заблокировал доступ к буферу обмена. Скопируйте ссылку вручную или повторите попытку.</p>
      <label className="field-label cloud-field">Ссылка с правом редактирования
        <input className="chart-name" value={link} readOnly onFocus={event => event.currentTarget.select()} />
      </label>
      <div className="cloud-actions">
        <button className="primary" type="button" onClick={copy}><Copy size={16}/>Копировать ссылку</button>
      </div>
    </> : rows ? <div className="cloud-library">
      {rows.length ? rows.map(row => (
        <div className="cloud-library-item" key={row.id}>
          <a href={'?workspace=' + row.id}>
            <strong>{row.file_name}</strong>
            <time dateTime={row.updated_at}>{timestamp.format(new Date(row.updated_at))}</time>
          </a>
          <details>
            <summary>Заменить ссылку</summary>
            <p className="cloud-note">Старая ссылка перестанет открывать пространство и сохранять правки.</p>
            <button className="secondary" type="button" disabled={busy} onClick={() => rotate(row.id)}>Подтвердить замену</button>
          </details>
          <details>
            <summary>Удалить из облака</summary>
            <p className="cloud-note">CSV и настройки графиков будут удалены, ссылка перестанет открываться.</p>
            <button className="primary delete-confirm" type="button" disabled={busy} onClick={() => remove(row.id)}>Удалить файл и графики</button>
          </details>
        </div>
      )) : <p>Сохранённых пространств пока нет.</p>}
    </div> : busy ? <p className="cloud-note" role="status">Открываем пространства…</p> : null}
    {notice && <p className="cloud-note" role="status">{notice}</p>}
  </dialog>;
}
