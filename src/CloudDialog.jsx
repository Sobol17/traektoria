import React, { useEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { cloudRequest, savedOwnerKey } from './cloudWorkspace.js';

const headings = {
  library: 'Мои пространства',
  restore: 'Открыть пространство',
  authorize: 'Поделиться пространством',
  copy: 'Ссылка для преподавателя',
};
const timestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export default function CloudDialog({ mode, link, onClose, onShare, onRestore, onRotate, onCopy }) {
  const dialog = useRef(null);
  const [key, setKey] = useState(savedOwnerKey);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(mode === 'library');
  const [notice, setNotice] = useState('');

  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    if (mode !== 'library') return;
    const request = new AbortController();
    cloudRequest(key, { signal: request.signal })
      .then(setRows)
      .catch(error => {
        if (!request.signal.aborted && error.status !== 401) setNotice(error.message);
      })
      .finally(() => { if (!request.signal.aborted) setBusy(false); });
    return () => request.abort();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const secret = key.trim();
    setBusy(true);
    setNotice('');
    try {
      if (mode === 'library') {
        setRows(await cloudRequest(secret));
      } else if (mode === 'restore') {
        await onRestore(secret);
      } else {
        await onShare(secret);
      }
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      onCopy();
    } catch {
      setNotice('Выделите ссылку и скопируйте её вручную.');
    }
  }

  async function rotate(id) {
    setBusy(true);
    setNotice('');
    try {
      await onRotate(id, key.trim());
      setNotice('Старая ссылка отключена. Новую можно скопировать из пространства.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="cloud-title" onClose={onClose}
    onCancel={event => { if (busy) event.preventDefault(); }}>
    <div className="dialog-head">
      <h2 id="cloud-title">{headings[mode]}</h2>
      <button className="icon-btn" type="button" disabled={busy} onClick={() => dialog.current.close()} aria-label="Закрыть"><X /></button>
    </div>
    {mode === 'copy' ? <>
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
        </div>
      )) : <p>Сохранённых пространств пока нет.</p>}
    </div> : mode === 'library' && busy && !key ? <p className="cloud-note" role="status">Открываем пространства…</p> : <form onSubmit={submit}>
      {mode === 'authorize' && <p className="cloud-note">Введи ключ владельца, чтобы сохранить CSV и скопировать ссылку. Этот браузер запомнит вход.</p>}
      <label className="field-label cloud-field">Ключ владельца
        <input className="chart-name" type="password" autoComplete="current-password" required value={key}
          disabled={busy} onChange={event => setKey(event.target.value)} />
      </label>
      <div className="cloud-actions">
        <button className="primary" disabled={busy}>{busy ? 'Соединяемся…' : mode === 'authorize' ? 'Поделиться' : 'Открыть'}</button>
      </div>
    </form>}
    {notice && <p className="cloud-note" role="status">{notice}</p>}
  </dialog>;
}
