import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsv } from '../src/csv.js';
import { initialWorkspace, newChart, newSpace, validWorkspace, workspaceContentChanged } from '../src/workspaceState.js';

const data = parseCsv('time,speed,charge\n0,12,52\n1,15,51\n');

test('preserves independent spaces and empty chart selection in a saved workspace', () => {
  const state = initialWorkspace(data);
  state.spaces[0].charts[0].plot.ys = [];
  state.spaces.push(newSpace(data, 3));
  state.active = 3;
  state.nextSpaceId = 4;
  assert.equal(validWorkspace(JSON.parse(JSON.stringify(state)), data.columns.length), true);
  assert.equal(validWorkspace({ spaces: [], active: null, nextSpaceId: 4 }, data.columns.length), true);
  state.spaces[0] = { ...state.spaces[0], charts: [], selected: null };
  assert.equal(validWorkspace(state, data.columns.length), true);
});

test('only content edits require a new cloud revision', () => {
  const state = initialWorkspace(data);
  const first = state.spaces[0];
  first.charts.push(newChart(data, first.nextPlotId++));
  state.spaces.push(newSpace(data, state.nextSpaceId++));
  const view = { ...state, active: 2, spaces: [{ ...first, selected: 2 }, state.spaces[1]] };
  assert.equal(workspaceContentChanged(state, view), false);
  const changed = { ...first, charts: [{ ...first.charts[0], title: 'Скорость' }, first.charts[1]] };
  assert.equal(workspaceContentChanged(state, { ...state, spaces: [changed, state.spaces[1]] }), true);
});

test('rejects a workspace that references absent spaces, charts or data columns', () => {
  const state = initialWorkspace(data);
  assert.equal(validWorkspace({ ...state, active: 2 }, data.columns.length), false);
  assert.equal(validWorkspace({ ...state, spaces: [{ ...state.spaces[0], selected: 2 }] }, data.columns.length), false);
  state.spaces[0].charts[0].plot.x = 3;
  assert.equal(validWorkspace(state, data.columns.length), false);
});
