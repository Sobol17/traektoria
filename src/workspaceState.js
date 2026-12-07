import { initialPlot } from './csv.js';
import { histogramBinCounts, plotTypes } from './plotOptions.js';

export function newChart(data, id) {
  return { plot: initialPlot(data, id), title: '', showLegend: true, showGrid: true };
}

export function newSpace(data, id) {
  return { id, charts: [newChart(data, 1)], selected: 1, nextPlotId: 2 };
}

export function initialWorkspace(data) {
  return { spaces: [newSpace(data, 1)], active: 1, nextSpaceId: 2 };
}

export function workspaceContentChanged(previous, current) {
  if (previous.nextSpaceId !== current.nextSpaceId || previous.spaces.length !== current.spaces.length) return true;
  return current.spaces.some((space, index) => {
    const saved = previous.spaces[index];
    return space.id !== saved.id || space.nextPlotId !== saved.nextPlotId ||
      space.charts.length !== saved.charts.length || space.charts.some((chart, i) => chart !== saved.charts[i]);
  });
}
const positiveInt = value => Number.isSafeInteger(value) && value > 0;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const column = (value, limit) => Number.isSafeInteger(value) && value >= 0 && value < limit;

export function validWorkspace(snapshot, columnCount = Number.MAX_SAFE_INTEGER) {
  if (!object(snapshot) || !Array.isArray(snapshot.spaces) || !positiveInt(snapshot.nextSpaceId)) return false;
  const spaceIds = new Set();
  for (const space of snapshot.spaces) {
    if (!object(space) || !positiveInt(space.id) || space.id >= snapshot.nextSpaceId || spaceIds.has(space.id) ||
      !positiveInt(space.nextPlotId) || !Array.isArray(space.charts)) return false;
    spaceIds.add(space.id);
    const chartIds = new Set();
    for (const chart of space.charts) {
      if (!object(chart) || typeof chart.title !== 'string' || typeof chart.showLegend !== 'boolean' ||
        typeof chart.showGrid !== 'boolean' || !object(chart.plot)) return false;
      const { plot } = chart;
      if (!positiveInt(plot.id) || chartIds.has(plot.id) || plot.id >= space.nextPlotId || !Object.hasOwn(plotTypes, plot.type)) return false;
      chartIds.add(plot.id);
      if (!['x', 'category', 'pieValue', 'distribution', 'bubbleY', 'size'].every(key => column(plot[key], columnCount)) ||
        !Array.isArray(plot.ys) || new Set(plot.ys).size !== plot.ys.length || !plot.ys.every(value => column(value, columnCount)) ||
        !(plot.right === null || (plot.ys.length > 1 && plot.ys.includes(plot.right))) ||
        !histogramBinCounts.includes(plot.bins)) return false;
    }
    if (chartIds.size ? !chartIds.has(space.selected) : space.selected !== null) return false;
  }
  return spaceIds.size ? spaceIds.has(snapshot.active) : snapshot.active === null;
}
