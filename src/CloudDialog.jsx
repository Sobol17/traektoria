import React, { useEffect, useRef, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { cloudRequest, linkToSharedWorkspace, rememberOwnerKey, savedOwnerKey } from './cloudWorkspace.js';

const headings = {
  library: 'Мои пространства',
  restore: 'Открыть пространство',
  save: 'Сохранить онлайн',
  share: 'Поделиться пространством',
};
const timestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export default function CloudDialog({ mode, info, onClose, onSave, onRestore, onRotate }) {
  const dialog = useRef(null);
  const [key, setKey] = useState(savedOwnerKey);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [replace, setReplace] = useState(false);
  const link = mode === 'share' ? linkToSharedWorkspace(info) : '';

  useEffect(() => { dialog.current.showModal(); }, []);

  async function submit(event) {
    event.preventDefault();
    const secret = key.trim();
    setBusy(true);
    setNotice('');
    try {
      if (mode === 'library') {
        setRows(await cloudRequest(secret));
        rememberOwnerKey(secret);
      } else if (mode === 'restore') {
        await onRestore(secret);
      } else {
        await onSave(secret);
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
      setNotice('Ссылка скопирована.');
    } catch {
      setNotice('Выделите ссылку и скопируйте её вручную.');
    }
  }

  async function rotate() {
    setBusy(true);
    setNotice('');
    try {
      await onRotate();
      setReplace(false);
      setNotice('Новая ссылка готова.');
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
    {mode === 'share' ? <>
      <p className="cloud-note">По этой ссылке можно открыть CSV и сохранять изменения графиков в общем пространстве.</p>
      <label className="field-label cloud-field">Ссылка с правом редактирования
        <input className="chart-name" value={link} readOnly onFocus={event => event.currentTarget.select()} />
      </label>
      <div className="cloud-actions">
        <button className="secondary" type="button" disabled={busy} onClick={() => setReplace(value => !value)}>Заменить ссылку</button>
        <button className="primary" type="button" onClick={copy}><Copy size={16}/>Копировать ссылку</button>
      </div>
      {replace && <div className="cloud-confirm">
        <p>Старая ссылка перестанет открывать пространство и сохранять правки.</p>
        <button className="secondary" type="button" disabled={busy} onClick={rotate}>Подтвердить замену</button>
      </div>}
    </> : rows ? <div className="cloud-library">
      {rows.length ? rows.map(row => (
        <a key={row.id} href={'?workspace=' + row.id}>
          <strong>{row.file_name}</strong>
          <time dateTime={row.updated_at}>{timestamp.format(new Date(row.updated_at))}</time>
        </a>
      )) : <p>Сохранённых пространств пока нет.</p>}
    </div> : <form onSubmit={submit}>
      {mode === 'save' && <p className="cloud-note">CSV, вкладки и настройки графиков сохранятся онлайн. Ссылку для преподавателя можно будет скопировать после сохранения.</p>}
      <label className="field-label cloud-field">Ключ владельца
        <input className="chart-name" type="password" autoComplete="current-password" required value={key}
          disabled={busy} onChange={event => setKey(event.target.value)} />
      </label>
      <div className="cloud-actions">
        <button className="primary" disabled={busy}>{busy ? 'Соединяемся…' : mode === 'save' ? 'Сохранить' : 'Открыть'}</button>
      </div>
    </form>}
    {notice && <p className="cloud-note" role="status">{notice}</p>}
  </dialog>;
}
