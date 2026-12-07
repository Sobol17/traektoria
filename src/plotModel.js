import { axisValue, clockLabel, numberOf } from './csv.js';

const symbols = ['circle', 'diamond', 'triangle', 'rect'];
const lineStyles = ['solid', 'dashed', 'dotted'];
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 9 });
const number = value => numberFormat.format(value);

// Every interval includes its lower bound. Only the last one includes its upper bound.
export function histogram(values, requestedBins) {
  if (!values.length) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (min === max) return [{ low: min, high: max, count: values.length }];
  const count = requestedBins || Math.ceil(Math.log2(values.length) + 1);
  const boundaries = [min];
  for (let i = 1; i < count; i++) {
    const fraction = i / count;
    const edge = min * (1 - fraction) + max * fraction;
    if (edge > boundaries.at(-1) && edge < max) boundaries.push(edge);
  }
  boundaries.push(max);
  const bins = boundaries.slice(1).map((high, i) => ({ low: boundaries[i], high, count: 0 }));
  for (const value of values) {
    // At most a few dozen bins, with exact comparisons at stored boundaries.
    let low = 0;
    let high = bins.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (value < bins[middle].high) high = middle;
      else low = middle + 1;
    }
    bins[low].count++;
  }
  return bins;
}

function histogramModel(data, plot, theme) {
  const values = data.rows.map(row => numberOf(row[plot.distribution])).filter(value => value !== null);
  const bins = histogram(values, plot.bins);
  if (!bins.length) return { empty: 'В выбранном столбце нет чисел.' };
  const labels = bins.map(({ low, high }, index) => {
    if (low === high) return number(low);
    const closing = index === bins.length - 1 ? ']' : ')';
    return '[' + number(low) + '; ' + number(high) + closing;
  });
  const field = data.columns[plot.distribution].label;
  return {
    caption: field + ' · По вертикали — число строк в интервале',
    option: {
      xAxis: { type: 'category', data: labels, axisLabel: { hideOverlap: true } },
      yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: theme.line } } },
      tooltip: {
        trigger: 'item',
        formatter: point => tooltipText([labels[point.dataIndex], 'Строк: ' + point.value]),
      },
      series: [{ type: 'bar', data: bins.map(bin => bin.count), barWidth: '100%',
        itemStyle: { color: theme.colors[0], borderColor: theme.surface, borderWidth: 1 } }],
    },
  };
}

function pieModel(data, plot, theme) {
  const sums = new Map();
  for (const row of data.rows) {
    const name = row[plot.category];
    const value = numberOf(row[plot.pieValue]);
    if (!name?.trim() || value === null) continue;
    if (value < 0) return { empty: 'В выбранном столбце есть отрицательные значения. Для долей выберите неотрицательный показатель.' };
    sums.set(name, (sums.get(name) ?? 0) + value);
  }
  const slices = Array.from(sums, ([name, value]) => ({ name, value })).filter(slice => slice.value > 0);
  if (!slices.length) return { empty: 'Для круговой диаграммы нужна хотя бы одна категория с положительной суммой.' };
  if (!Number.isFinite(slices.reduce((sum, slice) => sum + slice.value, 0))) {
    return { empty: 'Сумма значений слишком велика для расчёта долей.' };
  }

  let caption = 'Доля в сумме «' + data.columns[plot.pieValue].label + '» по столбцу «' + data.columns[plot.category].label + '».';
  if (slices.length > theme.colors.length) {
    slices.sort((a, b) => b.value - a.value);
    const rest = slices.splice(theme.colors.length - 1);
    let name = 'Остальные (' + rest.length + ')';
    while (sums.has(name)) name += ' ·';
    slices.push({ name, value: rest.reduce((sum, slice) => sum + slice.value, 0) });
    caption += ' Малые категории объединены в последний сектор.';
  }
  return {
    caption,
    legend: slices.map((slice, i) => ({ label: slice.name, color: theme.colors[i] })),
    option: {
      tooltip: { trigger: 'item', formatter: point => tooltipText([point.name, number(point.value) + ' · ' + number(point.percent) + ' %']) },
      series: [{ type: 'pie', cursor: 'default', radius: '82%', stillShowZeroSum: false,
        label: { show: false }, itemStyle: { borderWidth: 1, borderColor: theme.surface }, data: slices }],
    },
  };
}

// CSV values are inserted as text even when the tooltip renderer uses HTML.
function tooltipText(lines) {
  const box = document.createElement('div');
  for (const text of lines) {
    const line = document.createElement('div');
    line.textContent = text;
    box.append(line);
  }
  return box;
}

function plotRows(rows, limit, peakField) {
  if (rows.length <= limit) return rows.map((_, index) => index);
  if (peakField === undefined || limit < 5) {
    return Array.from({ length: limit }, (_, index) => Math.round(index * (rows.length - 1) / (limit - 1)));
  }
  // Retain the first series' extremes and a gap in each interval, in file order.
  const intervals = Math.floor((limit - 2) / 3);
  const indices = [0];
  for (let bin = 0; bin < intervals; bin++) {
    const start = 1 + Math.floor(bin * (rows.length - 2) / intervals);
    const end = 1 + Math.floor((bin + 1) * (rows.length - 2) / intervals);
    let min = Infinity;
    let max = -Infinity;
    let low;
    let high;
    let gap;
    for (let index = start; index < end; index++) {
      const value = numberOf(rows[index][peakField]);
      if (value === null) {
        gap ??= index;
      } else {
        if (value < min) { min = value; low = index; }
        if (value > max) { max = value; high = index; }
      }
    }
    indices.push(...[...new Set([low, high, gap])].filter(Number.isInteger).sort((a, b) => a - b));
  }
  indices.push(rows.length - 1);
  return indices;
}

function xyModel(data, plot, theme) {
  const x = data.columns[plot.x];
  const isBubble = plot.type === 'bubble';
  const fields = isBubble ? [plot.bubbleY] : plot.ys;
  if (!fields.length) return { empty: 'Выберите хотя бы один столбец для оси Y.' };
  const limit = Math.min(5000, Math.max(2, Math.floor(15000 / fields.length)));
  const indices = plotRows(data.rows, limit, plot.type === 'line' ? fields[0] : undefined);
  const xs = indices.map(index => axisValue(data.rows[index][x.index], x.kind));
  const categories = x.kind === 'text' ? [...new Set(xs.filter(value => value !== null))] : [];
  const positions = new Map(categories.map((value, i) => [value, i]));
  const separate = fields.length > 1 && fields.includes(plot.right);
  let hasPairs = false;
  const series = fields.map((index, i) => {
    const points = [];
    let maxSize = 0;
    function addPoint(r, xv) {
      const row = data.rows[r];
      const yv = numberOf(row[index]);
      const point = [x.kind === 'text' ? positions.get(xv) ?? null : xv, xv === null ? null : yv, r];
      if (isBubble) {
        const size = numberOf(row[plot.size]);
        if (xv === null || yv === null || !(size > 0)) return false;
        point.push(size);
        maxSize = Math.max(maxSize, size);
      }
      points.push(point);
      return xv !== null && yv !== null;
    }
    let visible = false;
    indices.forEach((row, sample) => {
      if (addPoint(row, xs[sample])) visible = true;
    });
    // A sparse signal may have no matches in the shared selection.
    if (!visible && indices.length < data.rows.length) {
      const row = data.rows.findIndex(row => numberOf(row[index]) !== null &&
        axisValue(row[x.index], x.kind) !== null && (!isBubble || numberOf(row[plot.size]) > 0));
      if (row !== -1) {
        const xv = axisValue(data.rows[row][x.index], x.kind);
        if (x.kind === 'text' && !positions.has(xv)) {
          positions.set(xv, categories.length);
          categories.push(xv);
        }
        visible = addPoint(row, xv);
        points.sort((a, b) => a[2] - b[2]);
      }
    }
    hasPairs ||= visible;
    return {
      id: String(index), name: data.columns[index].label,
      type: isBubble ? 'scatter' : plot.type, data: points,
      yAxisIndex: separate && plot.right === index ? 1 : 0,
      symbol: symbols[i % symbols.length],
      symbolSize: isBubble ? point => 38 * Math.sqrt(point[3] / maxSize) : plot.type === 'scatter' ? 6 : 3,
      lineStyle: { width: 2, type: lineStyles[i % lineStyles.length] },
      itemStyle: { color: theme.colors[i % theme.colors.length], opacity: isBubble ? 0.62 : 1 },
      barMaxWidth: 22, connectNulls: false, encode: { x: 0, y: 1 },
    };
  });

  if (!hasPairs) return { empty: isBubble
    ? 'Нет строк с заполненными X, Y и положительным размером пузырька.'
    : 'В выбранных столбцах нет строк, где одновременно заполнены X и Y.' };

  const yAxis = position => ({
    type: 'value', position, scale: plot.type !== 'bar', splitNumber: 5,
    axisLabel: { color: theme.muted, formatter: number },
    splitLine: { show: position === 'left', lineStyle: { color: theme.line, type: 'dashed' } },
  });
  const xType = { date: 'time', text: 'category' }[x.kind] ?? 'value';
  const formatX = { clock: clockLabel, number }[x.kind];
  return {
    caption: 'Ось X · ' + x.label + (isBubble ? ' · Площадь пузырька · ' + data.columns[plot.size].label : '') +
      (indices.length < data.rows.length ? ' · Показана выборка из ' + number(data.rows.length) + ' строк' : ''),
    legend: fields.map((index, i) => ({
      label: data.columns[index].label + (separate && plot.right === index ? ' (справа)' : ''),
      color: theme.colors[i % theme.colors.length], style: lineStyles[i % lineStyles.length],
    })),
    option: {
      tooltip: {
        trigger: isBubble || plot.type === 'scatter' ? 'item' : 'axis',
        formatter(params) {
          const points = Array.isArray(params) ? params : [params];
          const lines = [];
          for (const point of points) {
            const row = data.rows[point.data?.[2]];
            if (!row || numberOf(row[point.seriesId]) === null) continue;
            lines.push(x.label + ' = ' + row[x.index] + ' · ' + data.columns[point.seriesId].label + ' = ' + row[point.seriesId]);
            if (isBubble) lines.push('Размер · ' + data.columns[plot.size].label + ' = ' + row[plot.size]);
          }
          return tooltipText(lines);
        },
      },
      xAxis: {
        type: xType, data: xType === 'category' ? categories : undefined, scale: true,
        min: xType === 'category' ? undefined : 'dataMin', max: xType === 'category' ? undefined : 'dataMax',
        axisLine: { lineStyle: { color: theme.edge } },
        axisLabel: { color: theme.muted, hideOverlap: true, width: 120, overflow: 'truncate', formatter: formatX },
        splitLine: { show: false },
      },
      yAxis: separate ? [yAxis('left'), yAxis('right')] : [yAxis('left')], series,
    },
  };
}

export function buildPlotModel(data, plot, theme) {
  if (plot.type === 'pie') return pieModel(data, plot, theme);
  if (plot.type === 'histogram') return histogramModel(data, plot, theme);
  return xyModel(data, plot, theme);
}
