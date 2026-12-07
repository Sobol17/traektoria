import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeftRight, Axis3D, Check, CircleHelp, FileSpreadsheet, Layers2, LockKeyhole, Share2, Upload, X,
} from 'lucide-react';
import CloudDialog from './CloudDialog.jsx';
import { cloudRequest, copyWorkspaceLink, downloadSource, linkToSharedWorkspace, savedOwnerKey, uploadWorkspace, useWorkspaceAutosave, workspaceRoute } from './cloudWorkspace.js';
import { initialWorkspace, validWorkspace } from './workspaceState.js';
import './style.css';

const Workspace = lazy(() => import('./Workspace.jsx'));
const formats = new Intl.NumberFormat('ru-RU');
const guide = [
  [FileSpreadsheet, 'Откройте CSV', 'Первая строка файла должна содержать названия столбцов.'],
  [Axis3D, 'Выберите оси', 'Укажите столбец для X и один или несколько числовых столбцов для Y.'],
  [Layers2, 'Сравните графики', 'Добавьте второй график и нажмите «Настроить» на нужной карточке. Выбрать график можно и в списке «Редактируемый график». Верхние вкладки переключают пространства.'],
];

function Guide() {
  return <ol className="guide">{guide.map(([Icon, title, copy]) =>
    <li key={title}><span className="guide-icon"><Icon size={20} /></span><div><strong>{title}</strong><p>{copy}</p></div></li>)}</ol>;
}

function Help({ onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} aria-labelledby="help-title" onClose={onClose} onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
    <div className="dialog-head"><h2 id="help-title">Как построить график</h2><button className="icon-btn" onClick={() => dialog.current.close()} aria-label="Закрыть справку"><X /></button></div>
    <Guide />
    <p className="help-note">Поддерживаются разделители: запятая, точка с запятой и табуляция. Пустая ячейка оставляет разрыв в линии. После смены файла графики строятся заново.</p>
  </dialog>;
}

function Landing({ open, busy, onFile, error }) {
  const [dragging, setDragging] = useState(false);
  return (
    <section className="landing" aria-labelledby="start-title">
      <div className="welcome">
        <img src="./mark.svg" className="welcome-mark" width="56" height="56" alt="" />
        <h1 id="start-title">Графики поездки</h1>
        <p>Откройте CSV, выберите оси и сравните показатели поездки.</p>
      </div>
      <div
        className={'drop-zone panel' + (dragging ? ' dragging' : '')}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]);
        }}
      >
        <div className="upload-prompt">
          <span className="upload-icon"><FileSpreadsheet size={28} strokeWidth={1.5} /></span>
          <div>
            <h2>Перетащите CSV-файл сюда</h2>
            <p>В первой строке должны быть названия столбцов.</p>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="upload-actions">
          <span className="privacy"><LockKeyhole size={15} />Локальный просмотр</span>
          <button className="primary" onClick={open} disabled={busy}>
            <Upload size={17} />{busy ? 'Читаем файл…' : 'Выбрать файл'}
          </button>
        </div>
      </div>
    </section>
  );
}

function App() {
  const [route] = useState(workspaceRoute);
  const [data, setData] = useState(null);
  const [file, setFile] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [cloud, setCloud] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');
  const [fallbackLink, setFallbackLink] = useState('');
  const [toast, setToast] = useState(null);
  const [help, setHelp] = useState(false);
  const input = useRef(null);
  const shareButton = useRef(null);
  const draftId = useRef(null);
  const worker = useRef(null);
  const autosave = useWorkspaceAutosave(cloud, snapshot);

  useEffect(() => () => worker.current?.terminate(), []);
  useEffect(() => {
    if (!route) return;
    const controller = new AbortController();
    restore(route.key, controller.signal).catch(error => {
      if (!controller.signal.aborted && !(route.owner && error.status === 401)) setError(error.message);
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  function parse(file) {
    worker.current?.terminate();
    const parser = new Worker(new URL('./import.worker.js', import.meta.url), { type: 'module' });
    worker.current = parser;
    return new Promise((resolve, reject) => {
      function finish(message) {
        if (worker.current !== parser) return;
        parser.terminate();
        worker.current = null;
        if (message.error) reject(new Error(message.error));
        else resolve(message.data);
      }
      parser.onmessage = event => finish(event.data);
      parser.onerror = () => finish({ error: 'Не удалось прочитать файл. Попробуйте выбрать его ещё раз.' });
      parser.postMessage(file);
    });
  }

  function showFile(file, data, snapshot) {
    setData(data);
    setFile(file);
    draftId.current = null;
    setSnapshot(snapshot);
    setShareError('');
    setToast(null);
    setRevision(n => n + 1);
  }

  async function read(file) {
    if (busy || sharing) return;
    setError('');
    if (!/\.(csv|tsv)$/i.test(file.name)) {
      setError('Выберите файл с расширением .csv или .tsv.');
      return;
    }
    setBusy(true);
    try {
      const data = await parse(file);
      showFile(file, data, initialWorkspace(data));
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function restore(key, signal) {
    setBusy(true);
    setError('');
    try {
      const info = await cloudRequest(key, { id: route.id, signal });
      const file = await downloadSource(key, info, signal);
      const data = await parse(file);
      if (signal?.aborted) return;
      if (!validWorkspace(info.snapshot, data.columns.length)) throw new Error('Сохранённые настройки графиков повреждены.');
      showFile(file, data, info.snapshot);
      setCloud({ ...info, key, owner: route.owner });
      setDialog(null);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }

  async function createShareLink(key) {
    draftId.current ??= crypto.randomUUID();
    const info = await uploadWorkspace(key, draftId.current, file, data.columns.length, snapshot);
    if (!info.created) {
      const { revision } = await cloudRequest(key, {
        id: info.id, method: 'PATCH', body: JSON.stringify({ snapshot, revision: info.revision }),
      });
      info.revision = revision;
    }
    history.replaceState(null, '', '?workspace=' + info.id);
    setCloud({ ...info, key, owner: true, snapshot });
    return linkToSharedWorkspace(info);
  }

  function showCopied() {
    setDialog(null);
    setToast({ message: 'Ссылка скопирована' });
    if (dialog) requestAnimationFrame(() => shareButton.current?.focus({ preventScroll: true }));
  }

  async function share(key) {
    setSharing(true);
    setShareError('');
    setToast(null);
    try {
      const { link, copied } = await copyWorkspaceLink(cloud ? linkToSharedWorkspace(cloud) : createShareLink(key ?? savedOwnerKey()));
      if (copied) showCopied();
      else {
        setFallbackLink(link);
        setDialog('copy');
      }
    } catch (error) {
      if (key !== undefined) throw error;
      if (error.status === 401) setDialog('authorize');
      else setShareError(error.message);
    } finally {
      setSharing(false);
    }
  }

  async function rotateLink(id, key) {
    const { shareToken } = await cloudRequest(key, { id, method: 'POST', action: 'rotate' });
    setCloud(current => current?.id === id ? { ...current, shareToken } : current);
  }

  return <>
    <a className="skip" href="#main" onClick={event => {
      event.preventDefault();
      document.getElementById('main').focus();
    }}>К содержимому</a>
    <header className="app-bar">
      <div className="bar-inner">
        <div className="identity">
          <img src="./mark.svg" className="brand-mark" width="32" height="32" alt="" />
          <strong>Траектория</strong>
          <span className="product">Онлайн-лаборатория телеметрии</span>
        </div>
        <div className="cloud-actions">
          {(!route || route.owner) && <button className="help-btn" onClick={() => setDialog('library')}>Мои пространства</button>}
          <button className="help-btn" onClick={() => setHelp(true)}>
            <CircleHelp size={17} />Справка
          </button>
        </div>
      </div>
    </header>
    <main id="main" tabIndex={-1} className={data || route ? 'work-page' : 'start-page'}>
      {data && (
        <div className="heading">
          <div>
            <h1>Графики поездки</h1>
            <p className="file-meta">
              <strong><FileSpreadsheet size={16} />{file.name}</strong>
              <span>Строк: {formats.format(data.rows.length)}</span>
              <span>Столбцов: {data.columns.length}</span>
            </p>
          </div>
          <div className="cloud-actions">
            {(!cloud || cloud.owner) && <button ref={shareButton} className="primary"
              disabled={busy || sharing || autosave.dirty} onClick={() => share()}>
              <Share2 size={16} aria-hidden="true" />{sharing ? 'Готовим ссылку…' : 'Поделиться'}
            </button>}
            {cloud ? <a className="secondary" href={location.pathname}>Новый файл</a> :
              <button className="secondary" disabled={busy || sharing} onClick={() => input.current.click()}>
                <ArrowLeftRight size={16} />{busy ? 'Читаем файл…' : 'Сменить файл'}
              </button>}
          </div>
        </div>
      )}
      {shareError && <p className="error" role="alert">{shareError}</p>}
      {cloud && <div className="cloud-state">
        <span role="status">{autosave.failure ? autosave.failure.message :
          autosave.dirty ? 'Сохраняем изменения…' : 'Изменения сохранены онлайн'}</span>
        {autosave.failure && (autosave.failure.status === 409
          ? <button className="secondary" onClick={autosave.loadLatest}>Загрузить общую версию вместо моих правок</button>
          : <button className="secondary" onClick={autosave.retry}>Повторить сохранение</button>)}
      </div>}
      <input ref={input} hidden type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" onChange={e => { if (e.target.files[0]) read(e.target.files[0]); e.target.value = ''; }}/>
      {data && error && <p role="alert" className="error">{error}</p>}
      {data ? <Suspense fallback={<p role="status">Открываем пространство…</p>}>
        <Workspace key={revision} data={data} snapshot={snapshot} setSnapshot={setSnapshot}/>
      </Suspense> : route ? <section className="panel empty-spaces">
        <h1>Общее пространство</h1>
        {error && <p className="error" role="alert">{error}</p>}
        {busy && <p role="status">Открываем пространство…</p>}
        {!busy && route.owner && <button className="primary" onClick={() => setDialog('restore')}>Открыть с ключом владельца</button>}
        {!busy && <a className="secondary" href={location.pathname}>На главную</a>}
      </section> : <Landing busy={busy} error={error} open={() => input.current.click()} onFile={read}/>}
      <span className="sr-only" role="status">{busy ? 'Читаем файл' : data ? 'Открыт файл ' + file.name : ''}</span>
    </main>
    {help && <Help onClose={() => setHelp(false)}/>}
    {dialog && <CloudDialog key={dialog} mode={dialog} link={fallbackLink} onClose={() => setDialog(null)}
      onShare={share} onRestore={restore} onRotate={rotateLink} onCopy={showCopied}/>}
    <div className="share-toast" role="status" aria-atomic="true">
      {toast && <span><Check size={17} aria-hidden="true" />{toast.message}</span>}
    </div>
  </>;
}

function Route() {
  const [url, setUrl] = useState(() => location.href);
  useEffect(() => {
    const change = () => setUrl(location.href);
    window.addEventListener('hashchange', change);
    window.addEventListener('popstate', change);
    return () => {
      window.removeEventListener('hashchange', change);
      window.removeEventListener('popstate', change);
    };
  }, []);
  return <App key={url} />;
}

createRoot(document.getElementById('root')).render(<Route/>);
