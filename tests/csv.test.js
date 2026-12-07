import test from 'node:test';
import assert from 'node:assert/strict';
import { axisValue, clockLabel, initialPlot, numberOf, parseCsv } from '../src/csv.js';

test('preserves row order, signs, gaps, original decimals and quoted values', () => {
  const csv = '\uFEFFtime;reading;note\r\n12:00:02.500;-1,25;"a;b"\r\n12:00:00.000;;"first\nline"\r\n12:00:01.000;0;x';
  const data = parseCsv(csv);
  assert.deepEqual(data.rows, [['12:00:02.500', '-1,25', 'a;b'], ['12:00:00.000', '', 'first\nline'], ['12:00:01.000', '0', 'x']]);
  assert.deepEqual(data.columns.map(c => c.kind), ['clock', 'number', 'text']);
  assert.equal(axisValue('', 'number'), null);
  assert.equal(numberOf('-1,25'), -1.25);
  assert.equal(numberOf('0'), 0);
  assert.equal(axisValue('12:00:02.500', 'clock') - axisValue('12:00:00.000', 'clock'), 2.5);
  assert.equal(clockLabel(43202.5), '12:00:02,5');
});
test('retains duplicate column positions and reads tab-delimited data', () => {
  const data = parseCsv('x\ty\ty\n1\t2\t3\n2\t4\t6');
  assert.deepEqual(data.columns.map(c => c.label), ['x', 'y [2]', 'y [3]']);
  assert.equal(initialPlot(data, 7).id, 7);
});
test('chooses independent default axes even when the sole numeric column comes first', () => {
  const data = parseCsv('value,group\n10,A\n12,B');
  const plot = initialPlot(data, 1);
  assert.equal(plot.x, 1);
  assert.deepEqual(plot.ys, [0]);
});
test('validates field counts and numeric Y without coercing text or empty cells', () => {
  assert.throws(() => parseCsv('x,y\n1,2,3'), /больше полей/);
  assert.throws(() => parseCsv('x,y\none,two'), /числовой/);
  assert.equal(numberOf('  '), null);
  assert.equal(numberOf('2kg'), null);
  assert.equal(numberOf('1e400'), null);
});
test('recognizes ISO timestamps, retaining their raw string and timezone', () => {
  const data = parseCsv('timestamp,value\n2026-10-12 08:15:00+08:00,10\n2026-10-12 08:15:01+08:00,20');
  assert.equal(data.columns[0].kind, 'date');
  assert.equal(axisValue(data.rows[1][0], 'date') - axisValue(data.rows[0][0], 'date'), 1000);
  assert.equal(data.rows[0][0], '2026-10-12 08:15:00+08:00');
});

test('accepts a single numeric column and preserves quoted values across chunks', () => {
  const data = parseCsv('speed\n10\n12');
  assert.deepEqual(initialPlot(data, 1).ys, [0]);
  const note = 'a'.repeat(300_000) + '\n,b';
  assert.deepEqual(parseCsv('speed,note\n10,"' + note + '"\n12,b').rows, [['10', note], ['12', 'b']]);
});
