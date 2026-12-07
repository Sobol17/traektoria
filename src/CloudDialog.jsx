import React, { useEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { cloudRequest } from './cloudWorkspace.js';

const headings = {
  library: 'Мои пространства',
  copy: 'Ссылка для преподавателя',
};
const timestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export default function CloudDialog({ mode, link, onClose, onRotate, onCopy }) {
  const dialog = useRef(null);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(mode === 'library');
  const [notice, setNotice] = useState('');

  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    if (mode !== 'library') return;
    const request = new AbortController();
    cloudRequest(null, { signal: request.signal })
      .then(setRows)
      .catch(error => {
        if (!request.signal.aborted) setNotice(error.message);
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

  async function rotate(id) {
    setBusy(true);
    setNotice('');
    try {
      await onRotate(id);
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
    </div> : busy ? <p className="cloud-note" role="status">Открываем пространства…</p> : null}
    {notice && <p className="cloud-note" role="status">{notice}</p>}
  </dialog>;
}
