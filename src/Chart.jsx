import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { init, use } from 'echarts/core';
import { LineChart, BarChart, ScatterChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { Copy, X, ZoomIn } from 'lucide-react';
import { createPortal } from 'react-dom';
import { copyChartImage } from './chartImage.js';
import { buildPlotModel } from './plotModel.js';

use([LineChart, BarChart, ScatterChart, PieChart, GridComponent, TooltipComponent, CanvasRenderer]);

function readTheme() {
  const style = getComputedStyle(document.documentElement);
  const token = name => style.getPropertyValue(name).trim();
  return {
    colors: Array.from({ length: 10 }, (_, index) => token('--series-' + index)),
    ink: token('--ink'), muted: token('--muted'), line: token('--line'),
    edge: token('--field-edge'), surface: token('--panel'), font: token('--sans'),
  };
}

function ChartSurface({ model, theme, legend, showGrid, instance }) {
  const element = useRef(null);

  useEffect(() => {
    if (!element.current || !model.option) return;
    const chart = init(element.current, null, { renderer: 'canvas' });
    instance.current = chart;
    const axes = model.option.yAxis;
    const gridOverride = !showGrid && axes
      ? { yAxis: [].concat(axes).map(axis => ({ ...axis, splitLine: { show: false } })) }
      : {};
    chart.setOption({
      animation: false, color: theme.colors,
      textStyle: { fontFamily: theme.font, color: theme.muted },
      grid: { top: 20, bottom: 30, left: 12, right: 12, containLabel: true },
      ...model.option,
      ...gridOverride,
      tooltip: {
        confine: true, backgroundColor: theme.surface, borderColor: theme.line, padding: 10,
        textStyle: { color: theme.ink, fontSize: 12 },
        extraCssText: 'max-width:90%;white-space:normal;overflow-wrap:anywhere;pointer-events:none',
        ...model.option.tooltip,
      },
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      instance.current = null;
      chart.dispose();
    };
  }, [model, theme, showGrid, instance]);

  if (model.empty) return <p className="plot-empty" role="status">{model.empty}</p>;
  return <>
    {legend.length > 0 && <div className="legend" aria-label="Ряды графика">
      {legend.map((item, index) =>
        <span key={index}><i style={{ '--series': item.color, borderTopStyle: item.style ?? 'solid' }} />{item.label}</span>)}
    </div>}
    <figure>
      <div ref={element} className="plot" role="img"
        aria-label={[model.caption, ...(model.legend ?? []).map(item => item.label)].join('. ')} />
      <figcaption>{model.caption}</figcaption>
    </figure>
  </>;
}

function CopyButton({ disabled, instance, title, model, legend, theme }) {
  const [status, setStatus] = useState('');
  const copying = useRef(false);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(''), 5000);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    if (copying.current || !instance.current) return;
    copying.current = true;
    setStatus('');
    try {
      await copyChartImage(instance.current, { title, caption: model.caption, legend, theme });
      setStatus('График скопирован');
    } catch {
      setStatus('Не удалось скопировать график. Проверьте доступ к буферу обмена.');
    } finally {
      copying.current = false;
    }
  }
  return <div className="chart-copy">
    <button className="icon-btn chart-tool" type="button" aria-label="Копировать график" title="Копировать график"
      disabled={disabled} onClick={copy}><Copy size={18} aria-hidden="true" /></button>
    <span className="copy-status" role="status">{status}</span>
  </div>;
}

function FullscreenChart({ title, restoreFocus, onClose, ...surface }) {
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const instance = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    closeButton.current.focus();
    return () => { if (element.open) element.close(); };
  }, []);

  return createPortal(<dialog className="fullscreen-chart" ref={dialog} aria-labelledby={id} onClose={() => {
    onClose();
    restoreFocus.current?.focus({ preventScroll: true });
  }}>
    <div className="dialog-head">
      <h2 id={id}>{title}</h2>
      <div className="chart-actions">
        <CopyButton {...surface} title={title} instance={instance} />
        <button className="icon-btn chart-tool" type="button" ref={closeButton} aria-label="Закрыть полноэкранный просмотр"
          title="Закрыть полноэкранный просмотр (Esc)" onClick={() => dialog.current.close()}><X size={20} aria-hidden="true" /></button>
      </div>
    </div>
    <ChartSurface {...surface} instance={instance} />
  </dialog>, document.body);
}

export default function Chart({ data, plot, showLegend, showGrid, title, titleId, number, actions }) {
  const [fullscreen, setFullscreen] = useState(false);
  const zoom = useRef(null);
  const instance = useRef(null);
  const theme = useMemo(readTheme, []);
  const model = useMemo(() => buildPlotModel(data, plot, theme), [data, plot, theme]);
  const surface = { model, theme, showGrid, legend: showLegend ? model.legend ?? [] : [] };

  return <>
    <div className="chart-head">
      <div>
        {number && <span className="plot-number">График {plot.id}</span>}
        <h2 id={titleId} tabIndex={-1}>{title}</h2>
      </div>
      <div className="chart-actions">
        <CopyButton {...surface} title={title} instance={instance} disabled={!model.option} />
        <button className="icon-btn chart-tool" type="button" ref={zoom} disabled={!model.option}
          aria-haspopup="dialog" aria-label="Открыть график на весь экран" title="Открыть график на весь экран"
          onClick={() => setFullscreen(true)}><ZoomIn size={19} aria-hidden="true" /></button>
        {actions}
      </div>
    </div>
    <ChartSurface {...surface} instance={instance} />
    {fullscreen && <FullscreenChart {...surface} title={title} restoreFocus={zoom} onClose={() => setFullscreen(false)} />}
  </>;
}
