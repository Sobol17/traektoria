import React from 'react';
import FieldSelect from './FieldSelect.jsx';
import { Bubbles, ChartColumn, ChartLine, ChartNoAxesColumn, ChartPie, ChartScatter, Check, SlidersHorizontal } from 'lucide-react';

export const chartTypes = {
  line: ['Линии', 'Линейный график', ChartLine],
  scatter: ['Точки', 'Точечный график', ChartScatter],
  bar: ['Столбцы', 'Столбчатый график', ChartColumn],
  pie: ['Круговая', 'Круговая диаграмма', ChartPie],
  histogram: ['Гистограмма', 'Гистограмма', ChartNoAxesColumn],
  bubble: ['Пузырьки', 'Пузырьковая диаграмма', Bubbles],
};

export function chartTitle(chart) {
  return chart.title.trim() || chartTypes[chart.plot.type][1];
}

function DisplayCheckbox({ label, checked, onChange }) {
  return <label className="check-row">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
    <span className="checkbox" aria-hidden="true"><Check size={12} /></span><span>{label}</span>
  </label>;
}

export default function PlotSettings({ data, chart, charts, onSelect, update, updateDisplay }) {
  const { plot } = chart;
  const fields = data.columns.filter(c => c.kind !== 'empty').map(c => ({ label: c.label, value: c.index }));
  const numbers = fields.filter(f => data.columns[f.value].kind === 'number');
  const multi = ['line', 'scatter', 'bar'].includes(plot.type);

  function picker(label, property, options) {
    return <FieldSelect label={label} options={options} value={plot[property]} onChange={value => update({ [property]: value })} />;
  }
  function toggle(index) {
    const ys = plot.ys.includes(index) ? plot.ys.filter(i => i !== index) : [...plot.ys, index];
    update({ ys, right: ys.length > 1 && ys.includes(plot.right) ? plot.right : null });
  }
  return <aside id="plot-settings" className="panel settings" aria-label={'Настройки графика ' + plot.id}>
    <div className="settings-head">
      <h2 id="plot-settings-heading" tabIndex={-1}><SlidersHorizontal size={18} />Настройки графика {plot.id}</h2>
      {charts.length > 1 && <FieldSelect label="Редактируемый график" value={plot.id} onChange={onSelect}
        options={charts.map(c => ({ value: c.plot.id, label: 'График ' + c.plot.id + ' · ' + chartTitle(c) }))} />}
    </div>
    <div className="setting-body">
      <label className="field-label">Название графика
        <input className="chart-name" type="text" value={chart.title} placeholder={chartTypes[plot.type][1]}
          onChange={event => updateDisplay({ title: event.target.value })} />
      </label>
      <fieldset><legend>Вид визуализации</legend>
        <div className="type-options">
          {Object.entries(chartTypes).map(([id, [label, , Icon]]) =>
            <button key={id} aria-pressed={plot.type === id} onClick={() => update({ type: id })}>
              <Icon size={17} />{label}
            </button>)}
        </div>
      </fieldset>
      {(multi || plot.type === 'bubble') && picker('Ось X', 'x', fields)}
      {multi && <>
        <fieldset><legend>Ось Y</legend><p className="field-hint">Можно выбрать несколько столбцов</p>
          <div className="column-list">{numbers.map(({ value, label }) =>
            <label key={value} className="check-row">
              <input type="checkbox" checked={plot.ys.includes(value)} onChange={() => toggle(value)} />
              <span className="checkbox" aria-hidden="true"><Check size={12} /></span><span>{label}</span>
            </label>)}</div>
        </fieldset>
        {plot.ys.length > 1 && picker('Правая шкала Y', 'right', [
          { value: null, label: 'Общая шкала для всех' },
          ...numbers.filter(f => plot.ys.includes(f.value)),
        ])}
      </>}
      {plot.type === 'pie' && <>
        {picker('Категории', 'category', fields)}
        {picker('Значения секторов', 'pieValue', numbers)}
        <p className="field-hint">Значения одной категории суммируются. Для долей подходят числа от нуля.</p>
      </>}
      {plot.type === 'histogram' && <>
        {picker('Числовой столбец', 'distribution', numbers)}
        <FieldSelect label="Число интервалов" searchable={false} value={plot.bins}
          options={[0, 5, 10, 20, 40].map(n => ({ value: n, label: n ? String(n) : 'Автоматически' }))}
          onChange={bins => update({ bins })} />
        <p className="field-hint">Высота столбца показывает, сколько строк попало в интервал.</p>
      </>}
      {plot.type === 'bubble' && <>
        {picker('Ось Y', 'bubbleY', numbers)}
        {picker('Размер пузырька', 'size', numbers)}
        <p className="field-hint">Площадь пропорциональна значению. Показаны строки с положительным размером.</p>
      </>}
      <fieldset><legend>Оформление</legend>
        {plot.type !== 'histogram' && <DisplayCheckbox label="Показывать легенду" checked={chart.showLegend}
          onChange={showLegend => updateDisplay({ showLegend })} />}
        {plot.type !== 'pie' && <DisplayCheckbox label="Показывать сетку" checked={chart.showGrid}
          onChange={showGrid => updateDisplay({ showGrid })} />}
      </fieldset>
    </div>
  </aside>;
}
