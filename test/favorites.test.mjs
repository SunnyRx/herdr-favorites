import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {perform} from '../mods/favorites/action.mjs';
import {favoritesInstalled, store} from '../mods/favorites/lib.js';

function fixture(ctx) {
  const dir = mkdtempSync(join(tmpdir(), 'favorites-test-'));
  ctx.after(() => rmSync(dir, {recursive: true, force: true}));
  const files = store(dir);
  const agent = {address: 'demo/t1', core: 'sample', pid: 100, created_ms: 1234,
    state: 'live', reported: true, status: {app: 'opencode', title: 'Example', session_id: 'ses_demo'},
    foreground: {pid: 101, cwd: '/example', name: 'opencode', argv: ['opencode']}};
  const space = {id: 'demo/sp1', machine: 'demo'};
  const world = {cores: new Map([['demo', 'sample']]), terminals: new Map([[agent.address, agent]])};
  const calls = [];
  const io = {
    now: () => 5000, launchFolder: dir,
    layout: () => ({spaces: [space], panes: new Map([[agent.address, {space: space.id}]])}),
    snapshot: () => structuredClone(world),
    identify: t => ({session_id: t.status.session_id}), verify: () => true,
    app: (...args) => { calls.push(args); return {terminal: 'demo/t2'}; },
  };
  const act = (action, target = agent.address) => perform(action, target, files, io);
  const entries = () => Object.values(files.readArchive().items);
  return {agent, world, calls, io, act, entries};
}

test('the release manifest matches the files shipped with this mod', () => {
  assert.equal(favoritesInstalled(join(import.meta.dirname, '..')), true, 'Run node tools/refresh-manifest.mjs after runtime changes');
});

test('a live match focuses the pane and unstar does not end the process', ctx => {
  const f = fixture(ctx);
  f.act('star');
  const [{id}] = f.entries();
  assert.equal(f.act('open', id).action, 'focus');
  f.act('unstar', id);
  assert.deepEqual(f.entries(), []);
  assert.deepEqual(f.calls, [['do', 'pane.focus', '--terminal', f.agent.address]]);
});

test('a switch during identification cannot save the wrong conversation', ctx => {
  const f = fixture(ctx);
  f.io.identify = t => {
    f.agent.status.session_id = 'ses_switched';
    return {session_id: t.status.session_id};
  };
  assert.throws(() => f.act('star'), /会话已变化/);
  assert.deepEqual(f.entries(), []);
});

test('a live-only bookmark cannot launch a replacement after exit', ctx => {
  const f = fixture(ctx);
  f.io.identify = () => null;
  f.act('star');
  const [item] = f.entries();
  assert.equal(item.can_resume, false);
  f.world.terminals.clear();
  assert.throws(() => f.act('open', item.id), /原会话 ID/);
  assert.deepEqual(f.calls, []);
});

test('a remote resume requires the same Core and native history, with one launch per minute', ctx => {
  const f = fixture(ctx);
  f.act('star');
  const [{id}] = f.entries();
  f.world.terminals.clear();
  f.world.cores.set('demo', 'other');
  assert.throws(() => f.act('open', id), /原机器/);
  f.world.cores.set('demo', 'sample');
  f.io.verify = () => false;
  assert.throws(() => f.act('open', id), /原生历史/);
  f.io.verify = () => true;
  assert.equal(f.act('open', id).action, 'resume');
  assert.throws(() => f.act('open', id), /等待/);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0][1], 'tab.new');
  assert.deepEqual(JSON.parse(f.calls[0][2]).argv, ['opencode', '--session', 'ses_demo']);
});
