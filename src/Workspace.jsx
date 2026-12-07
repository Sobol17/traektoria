import React, { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, ChevronDown, Columns3, Layers2, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { newChart, newSpace } from './workspaceState.js';
import PlotSettings, { chartTitle } from './PlotSettings.jsx';

const Chart = lazy(() => import('./Chart.jsx'));
const plotNouns = { one: 'график', few: 'графика', many: 'графиков' };
const plurals = new Intl.PluralRules('ru');
const narrow = window.matchMedia('(max-width: 760px)');
function subscribeToWidth(callback) {
  narrow.addEventListener('change', callback);
  return () => narrow.removeEventListener('change', callback);
}

function Preview({ data }) {
  return <details className="panel preview">
    <summary><Columns3 size={18}/><span>Первые строки CSV</span><ChevronDown size={17}/></summary>
    <div className="scroll-table" tabIndex={0} aria-label="Исходные значения CSV">
      <table>
        <thead><tr>{data.columns.map(c => <th key={c.index}>{c.label}</th>)}</tr></thead>
        <tbody>{data.rows.slice(0, 8).map((row, i) =>
          <tr key={i}>{data.columns.map(c => <td key={c.index}>{row[c.index]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </details>;
}

function DeleteSpaceDialog({ space, onCancel, onDelete }) {
  const dialog = useRef(null);
  const count = space.charts.length;
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} aria-labelledby="delete-title" aria-describedby="delete-description"
    onClose={event => event.currentTarget.returnValue === 'delete' ? onDelete() : onCancel()}>
    <div className="dialog-head"><h2 id="delete-title">Удалить пространство {space.id}?</h2></div>
    <p id="delete-description">Это удалит {count} {plotNouns[plurals.select(count)]} вместе с настройками. CSV останется открытым.</p>
    <form method="dialog" className="dialog-actions">
      <button className="secondary" value="cancel">Отмена</button>
      <button className="primary delete-confirm" value="delete">Удалить пространство</button>
    </form>
  </dialog>;
}

export default function Workspace({ data, snapshot, setSnapshot }) {
  const { spaces, active, nextSpaceId } = snapshot;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const tabs = useRef(null);
  const compact = useSyncExternalStore(subscribeToWidth, () => narrow.matches);
  const space = spaces.find(s => s.id === active);
  const selected = space?.charts.find(chart => chart.plot.id === space.selected);

  function editSpace(edit) {
    setSnapshot(current => ({ ...current, spaces: current.spaces.map(s => s.id === active ? edit(s) : s) }));
  }
  function setActive(id) {
    setSnapshot(current => current.active === id ? current : { ...current, active: id });
  }
  function editSelected(change) {
    editSpace(s => ({ ...s, charts: s.charts.map(chart => chart.plot.id === selected.plot.id ? change(chart) : chart) }));
  }
  function addSpace() {
    const id = nextSpaceId;
    setSnapshot(current => ({ spaces: [...current.spaces, newSpace(data, id)], active: id, nextSpaceId: id + 1 }));
    requestAnimationFrame(() => document.getElementById('space-tab-' + id)?.focus());
  }
  function removeSpace() {
    const index = spaces.indexOf(space);
    const next = spaces[index + 1] ?? spaces[index - 1];
    setConfirmDelete(false);
    setSnapshot(current => ({ ...current, spaces: current.spaces.filter(s => s.id !== space.id), active: next?.id ?? null }));
    requestAnimationFrame(() => document.getElementById(next ? 'space-tab-' + next.id : 'create-space')?.focus());
  }
  function selectPlot(id, fromPanel = false) {
    editSpace(s => ({ ...s, selected: id }));
    requestAnimationFrame(() => {
      const heading = document.getElementById('plot-settings-heading');
      if (!compact) document.getElementById('plot-settings')?.scrollTo(0, 0);
      if (fromPanel && !compact) {
        document.getElementById('plot-title-' + active + '-' + id)?.closest('article')?.scrollIntoView({ block: 'start' });
      } else if (compact) {
        heading?.scrollIntoView({ block: 'start' });
      }
      heading?.focus({ preventScroll: true });
    });
  }
  function addPlot() {
    const id = space.nextPlotId;
    editSpace(s => ({ ...s, nextPlotId: id + 1, selected: id, charts: [...s.charts, newChart(data, id)] }));
    requestAnimationFrame(() => {
      const title = document.getElementById('plot-title-' + active + '-' + id);
      title?.focus({ preventScroll: true });
      title?.closest('article')?.scrollIntoView({ block: 'start' });
    });
  }
  function removePlot(id) {
    editSpace(s => {
      const index = s.charts.findIndex(c => c.plot.id === id);
      const remaining = s.charts.filter(c => c.plot.id !== id);
      return { ...s, charts: remaining, selected: s.selected === id ? remaining[Math.max(0, index - 1)]?.plot.id ?? null : s.selected };
    });
  }
  function navigateTabs(event) {
    const index = spaces.findIndex(s => s.id === active);
    const targets = {
      ArrowLeft: (index + spaces.length - 1) % spaces.length,
      ArrowRight: (index + 1) % spaces.length,
      Home: 0, End: spaces.length - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    const next = targets[event.key];
    setActive(spaces[next].id);
    tabs.current.children[next].focus();
  }

  if (!space) return <div className="plot-stack">
    <section className="panel empty-spaces">
      <Layers2 size={26} aria-hidden="true" />
      <h2>Пространств пока нет</h2>
      <button className="primary" id="create-space" onClick={addSpace}><Plus size={16}/>Создать пространство</button>
    </section>
    <Preview data={data}/>
  </div>;
  const multiple = space.charts.length > 1;
  const settings = selected && <PlotSettings key={active + '-' + selected.plot.id} data={data} chart={selected} charts={space.charts}
    onSelect={id => selectPlot(id, true)}
    update={change => editSelected(c => ({ ...c, plot: { ...c.plot, ...change } }))}
    updateDisplay={change => editSelected(c => ({ ...c, ...change }))}/>;
  const addButton = <button className="add-plot" onClick={addPlot}><Plus size={17}/>Добавить график</button>;
  return <>
    <div className="space-bar">
      <div className="space-tabs" role="tablist" aria-label="Пространства файла" ref={tabs} onKeyDown={navigateTabs}>
        {spaces.map(s => <button key={s.id} id={'space-tab-' + s.id} className="space-tab" role="tab"
          aria-selected={s.id === active} aria-controls={s.id === active ? 'space-board' : undefined}
          tabIndex={s.id === active ? 0 : -1} onClick={() => setActive(s.id)}>
          <Layers2 size={16} />Пространство {s.id}
        </button>)}
      </div>
      <button className="new-space" onClick={addSpace}><Plus size={16} />Новое пространство</button>
      <button className="delete-space" onClick={() => setConfirmDelete(true)}><Trash2 size={16} />Удалить пространство</button>
    </div>
    <div key={active} id="space-board" role="tabpanel" aria-labelledby={'space-tab-' + active} className={selected ? 'workspace' : 'plot-stack'}>
      <div className="plot-stack">
        {space.charts.map(chart => {
          const { plot } = chart;
          const editing = plot.id === space.selected;
          const titleId = 'plot-title-' + active + '-' + plot.id;
          return <article key={plot.id} className={'panel chart-card' + (multiple && editing ? ' is-editing' : '')} aria-labelledby={titleId}>
              <Suspense fallback={<p className="plot-empty">Открываем график…</p>}>
                <Chart data={data} plot={plot} title={chartTitle(chart)} titleId={titleId} number={multiple}
                  showLegend={chart.showLegend} showGrid={chart.showGrid} actions={<>
                  {(multiple || compact) && <button className="edit-plot" aria-controls="plot-settings" aria-pressed={editing} aria-label={'Настроить график ' + plot.id}
                    onClick={() => selectPlot(plot.id)}>
                    {editing && multiple ? <><Check size={16} aria-hidden="true" />Редактируется</> : <><SlidersHorizontal size={16} aria-hidden="true" />Настроить</>}
                  </button>}
                  <button className="icon-btn" title="Удалить график" aria-label={'Удалить график ' + plot.id} onClick={() => removePlot(plot.id)}><X size={16}/></button>
                  </>}/>
              </Suspense>
              {compact && editing && settings}
            </article>;
        })}
        {addButton}
        <Preview data={data}/>
      </div>
      {!compact && settings}
    </div>
    {confirmDelete && <DeleteSpaceDialog space={space} onCancel={() => setConfirmDelete(false)} onDelete={removeSpace} />}
  </>;
}
