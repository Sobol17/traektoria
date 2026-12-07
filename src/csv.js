import Papa from 'papaparse';

const numericPattern = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i;
const clockPattern = /^([01]?\d|2[0-3]):([0-5]\d):([0-5]\d)(?:[.,](\d+))?$/;
const isoPattern = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;

export function numberOf(raw) {
  const value = raw?.trim();
  if (!value || !numericPattern.test(value)) return null;
  const number = Number(value.replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

function clockOf(raw) {
  const parts = clockPattern.exec(raw);
  if (!parts) return null;
  return Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3]) + Number('0.' + (parts[4] || 0));
}

function dateOf(raw) {
  if (!isoPattern.test(raw)) return null;
  const timestamp = Date.parse(raw.replace(' ', 'T'));
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function axisValue(raw, kind) {
  if (!raw?.trim()) return null;
  if (kind === 'number') return numberOf(raw);
  if (kind === 'clock') return clockOf(raw.trim());
  if (kind === 'date') return dateOf(raw.trim());
  return raw;
}

function classify(rows, index) {
  let kind = null;
  for (const row of rows) {
    const value = row[index]?.trim();
    if (!value) continue;
    if (kind === null) {
      if (numberOf(value) !== null) kind = 'number';
      else if (clockOf(value) !== null) kind = 'clock';
      else if (dateOf(value) !== null) kind = 'date';
      else return 'text';
    } else if (axisValue(value, kind) === null) {
      return 'text';
    }
  }
  return kind ?? 'empty';
}

export function parseCsv(text) {
  const result = Papa.parse(text.replace(/^\uFEFF/, ''), {
    skipEmptyLines: true,
    delimitersToGuess: [',', ';', '\t'],
  });
  const error = result.errors.find(issue => issue.code !== 'UndetectableDelimiter');
  if (error) throw new Error('Проверьте кавычки и разделители в CSV.');
  const [header, ...rows] = result.data;
  if (!header || header.length < 2) throw new Error('Нужны хотя бы два столбца. Используйте запятую, точку с запятой или табуляцию.');
  if (!rows.length) throw new Error('В файле есть заголовки, но нет строк с данными.');
  const extra = rows.findIndex(row => row.length > header.length);
  if (extra >= 0) throw new Error('В записи ' + (extra + 1) + ' больше полей, чем в заголовке. Проверьте разделители.');
  const columns = header.map((name, index) => {
    const label = name.trim() || 'Столбец ' + (index + 1);
    const duplicate = header.some((other, i) => i !== index && other.trim() === label);
    return { index, label: duplicate ? label + ' [' + (index + 1) + ']' : label, kind: classify(rows, index) };
  });
  if (!columns.some(col => col.kind === 'number')) {
    throw new Error('Для оси Y нужен числовой столбец. В нём допустимы числа и пустые ячейки.');
  }
  return { header, columns, rows };
}

export function initialPlot(data, id) {
  const usable = data.columns.filter(c => c.kind !== 'empty');
  const firstNumeric = usable.find(c => c.kind === 'number');
  const timeLike = usable.find(c => c.kind === 'clock' || c.kind === 'date' || /^(elapsed_s|time|time_s|seconds|время)(\b|$)/i.test(c.label));
  let x = timeLike ?? usable[0];
  if (!usable.some(c => c.kind === 'number' && c !== x)) x = usable.find(c => c !== firstNumeric) ?? x;
  const y = usable.find(c => c.kind === 'number' && c !== x) ?? firstNumeric;
  const size = usable.find(c => c.kind === 'number' && c !== x && c !== y) ?? y;
  return {
    id, type: 'line', x: x.index, ys: [y.index], right: null,
    category: x.index, pieValue: y.index, distribution: y.index, bins: 0,
    bubbleY: y.index, size: size.index,
  };
}

export function clockLabel(total) {
  const ms = Math.round(total * 1000);
  const two = n => String(n).padStart(2, '0');
  return two(Math.floor(ms / 3600000)) + ':' + two(Math.floor(ms / 60000) % 60) + ':' + two(Math.floor(ms / 1000) % 60) +
    (ms % 1000 ? ',' + String(ms % 1000).padStart(3, '0').replace(/0+$/, '') : '');
}
