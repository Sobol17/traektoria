import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsv } from '../src/csv.js';
import { initialWorkspace, newSpace, validWorkspace } from '../src/workspaceState.js';

const data = parseCsv('time,speed,charge\n0,12,52\n1,15,51\n');

test('preserves independent spaces and empty chart selection in a saved workspace', () => {
  const state = initialWorkspace(data);
  state.spaces[0].charts[0].plot.ys = [];
  state.spaces.push(newSpace(data, 3));
  state.active = 3;
  state.nextSpaceId = 4;
  assert.equal(validWorkspace(JSON.parse(JSON.stringify(state)), data.columns.length), true);
  assert.equal(validWorkspace({ spaces: [], active: null, nextSpaceId: 4 }, data.columns.length), true);
});

test('rejects a workspace that references absent spaces, charts or data columns', () => {
  const state = initialWorkspace(data);
  assert.equal(validWorkspace({ ...state, active: 2 }, data.columns.length), false);
  assert.equal(validWorkspace({ ...state, spaces: [{ ...state.spaces[0], selected: 2 }] }, data.columns.length), false);
  state.spaces[0].charts[0].plot.x = 3;
  assert.equal(validWorkspace(state, data.columns.length), false);
});
