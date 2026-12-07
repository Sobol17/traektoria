import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeftRight, Axis3D, CircleHelp, FileSpreadsheet, Layers2, LockKeyhole, Upload, X,
} from 'lucide-react';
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
          <span className="privacy"><LockKeyhole size={15} />Файл остаётся на устройстве</span>
          <button className="primary" onClick={open} disabled={busy}>
            <Upload size={17} />{busy ? 'Читаем файл…' : 'Выбрать файл'}
          </button>
        </div>
      </div>
    </section>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [fileName, setFileName] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [help, setHelp] = useState(false);
  const input = useRef(null);
  const worker = useRef(null);
  useEffect(() => () => worker.current?.terminate(), []);
  function read(file) {
    worker.current?.terminate();
    worker.current = null;
    setError('');
    if (!/\.(csv|tsv)$/i.test(file.name)) {
      setError('Выберите файл с расширением .csv или .tsv.');
      setBusy(false);
      return;
    }
    setBusy(true);
    const parser = new Worker(new URL('./import.worker.js', import.meta.url), { type: 'module' });
    worker.current = parser;
    function finish(message) {
      if (worker.current !== parser) return;
      if (message.error) setError(message.error);
      else {
        setData(message.data);
        setFileName(file.name);
        setRevision(n => n + 1);
      }
      setBusy(false);
      parser.terminate();
      worker.current = null;
    }
    parser.onmessage = ({ data: message }) => finish(message);
    parser.onerror = () => finish({ error: 'Не удалось открыть файл. Попробуйте выбрать его ещё раз.' });
    parser.postMessage(file);
  }

  return <>
    <a className="skip" href="#main">К содержимому</a>
    <header className="app-bar">
      <div className="bar-inner">
        <div className="identity">
          <img src="./mark.svg" className="brand-mark" width="32" height="32" alt="" />
          <strong>Траектория</strong>
          <span className="product">Онлайн-лаборатория телеметрии</span>
        </div>
        <button className="help-btn" onClick={() => setHelp(true)}>
          <CircleHelp size={17} />Справка
        </button>
      </div>
    </header>
    <main id="main" className={data ? 'work-page' : 'start-page'}>
      {data && (
        <div className="heading">
          <div>
            <h1>Графики поездки</h1>
            <p className="file-meta">
              <strong><FileSpreadsheet size={16} />{fileName}</strong>
              <span>Строк: {formats.format(data.rows.length)}</span>
              <span>Столбцов: {data.columns.length}</span>
            </p>
          </div>
          <button className="secondary" disabled={busy} onClick={() => input.current.click()}>
            <ArrowLeftRight size={16} />{busy ? 'Читаем файл…' : 'Сменить файл'}
          </button>
        </div>
      )}
      <input ref={input} hidden type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" onChange={e => { if (e.target.files[0]) read(e.target.files[0]); e.target.value = ''; }}/>
      {data && error && <p role="alert" className="error">{error}</p>}
      {data ? <Suspense fallback={<p role="status">Открываем пространство…</p>}><Workspace key={revision} data={data}/></Suspense> : <Landing busy={busy} error={error} open={() => input.current.click()} onFile={read}/>}
      <span className="sr-only" role="status">{busy ? 'Читаем файл' : data ? 'Открыт файл ' + fileName : ''}</span>
    </main>
    {help && <Help onClose={() => setHelp(false)}/>}
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
