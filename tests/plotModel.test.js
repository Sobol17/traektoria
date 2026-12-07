import test from 'node:test';
import assert from 'node:assert/strict';
import { initialPlot, parseCsv } from '../src/csv.js';
import { buildPlotModel, histogram } from '../src/plotModel.js';

const theme = { colors: Array.from({ length: 10 }, (_, i) => String(i)) };
const dataset = parseCsv('group,x,y,r\nA,0,2,1\nB,1,4,4\nA,2,3,0\nB,3,,9');

test('histogram includes each sample once, with internal edges on the right and maximum included', () => {
  assert.deepEqual(histogram([-2, -1, 0, 1, 2], 2), [
    { low: -2, high: 0, count: 2 }, { low: 0, high: 2, count: 3 },
  ]);
  assert.deepEqual(histogram([7, 7], 10), [{ low: 7, high: 7, count: 2 }]);
  assert.deepEqual(histogram([], 5), []);
  const model = buildPlotModel(dataset, { type: 'histogram', distribution: 2, bins: 2 }, theme);
  assert.deepEqual(model.option.series[0].data, [1, 2]);
});

test('pie sums by category and does not invent a distribution for negatives or a zero total', () => {
  const plot = { type: 'pie', category: 0, pieValue: 2 };
  assert.deepEqual(buildPlotModel(dataset, plot, theme).option.series[0].data, [
    { name: 'A', value: 5 }, { name: 'B', value: 4 },
  ]);
  for (const raw of ['group,x,y\nA,0,-1\nB,1,5', 'group,x,y\nA,0,0']) {
    assert.ok(buildPlotModel(parseCsv(raw), plot, theme).empty);
  }
  const many = parseCsv('group,y\n' + Array.from({ length: 14 }, (_, i) => i + ',1').join('\n'));
  const model = buildPlotModel(many, { ...plot, pieValue: 1 }, theme);
  assert.equal(model.option.series[0].data.length, 10);
  assert.equal(model.option.series[0].data.at(-1).value, 5);
});

test('bubble area follows size and only complete positive-size rows are shown', () => {
  const model = buildPlotModel(dataset, { type: 'bubble', x: 1, bubbleY: 2, size: 3 }, theme);
  const series = model.option.series[0];
  assert.deepEqual(series.data, [[0, 2, 0, 1], [1, 4, 1, 4]]);
  assert.equal(series.symbolSize(series.data[1]) / series.symbolSize(series.data[0]), 2);
});

test('stacked charts keep independent options, original gaps, and separate Y axes', () => {
  const first = { ...initialPlot(dataset, 1), x: 1, ys: [2, 3], right: 3 };
  const second = { ...initialPlot(dataset, 2), type: 'pie' };
  const model = buildPlotModel(dataset, first, theme);
  assert.equal(model.option.yAxis.length, 2);
  assert.equal(model.option.series[1].yAxisIndex, 1);
  assert.equal(model.option.series[0].data[3][1], null);
  assert.equal(buildPlotModel(dataset, second, theme).option.series[0].type, 'pie');
});

test('keeps large line charts bounded while retaining their first-series peaks and gaps', () => {
  const data = parseCsv('x,y\n' + Array.from({ length: 10_000 }, (_, i) =>
    i + ',' + (i === 3 ? 100 : i === 4 ? '' : 1)).join('\n'));
  const model = buildPlotModel(data, initialPlot(data, 1), theme);
  const points = model.option.series[0].data;
  assert.ok(points.length <= 5000);
  assert.deepEqual(points[0], [0, 1, 0]);
  assert.deepEqual(points.at(-1), [9999, 1, 9999]);
  assert.deepEqual(points.find(point => point[2] === 3), [3, 100, 3]);
  assert.deepEqual(points.find(point => point[2] === 4), [4, null, 4]);
  assert.match(model.caption, /выборка/);
});
