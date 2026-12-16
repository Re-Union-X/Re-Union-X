// Chance spawns (plan 2026-11-23-chance-spawns-materials, Task 1): node server/test-random-enemies.js
// /stage/start sends userRandomEnemies [{uniqueSymbolEnemyId}] = the squads the client REMOVES (client RE 23-11): each uid of
// the stage POI «random» list is removed with probability 1/2, the target squad never; no list -> [].
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const SAVE = path.join(os.tmpdir(), `khux-test-random-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* new */ }
process.env.KHUX_SAVE = SAVE;
delete process.env.KHUX_REAL_NOW; delete process.env.KHUX_SERVER_TIME;
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
const P = t.STAGE_POI;

check(typeof t.stageRandomEnemies === 'function', 'stageRandomEnemies is not a function');
if (typeof t.stageRandomEnemies === 'function') {
  P[990001] = { chests: [], enemies: [], random: [3, 7], target: 9 };
  let r = t.stageRandomEnemies(990001, seq(0.2, 0.8));
  check(JSON.stringify(r) === '[{"uniqueSymbolEnemyId":3}]', `random_rolls_half: ${JSON.stringify(r)}`);
  P[990002] = { chests: [], enemies: [], random: [9], target: 9 };
  r = t.stageRandomEnemies(990002, () => 0);
  check(JSON.stringify(r) === '[]', `random_never_target: ${JSON.stringify(r)}`);
  P[990003] = { chests: [], enemies: [] };
  check(JSON.stringify(t.stageRandomEnemies(990003, () => 0)) === '[]', 'random_absent_empty: POI without random');
  check(JSON.stringify(t.stageRandomEnemies(990004, () => 0)) === '[]', 'random_absent_empty: no POI');
  // a per-stage rate (POI randomRate = chance to APPEAR, user 23-11: the Countdown Fireworks 0.9): removed when rng() < 1 - rate
  P[990006] = { random: [3, 4], target: 9, randomRate: 0.9 };
  r = t.stageRandomEnemies(990006, seq(0.3, 0.05));
  check(JSON.stringify(r) === '[{"uniqueSymbolEnemyId":4}]', `randomRate 0.9: ${JSON.stringify(r)}`);
  // Review Focus 2: a POI with random but no enemies list
  P[990005] = { random: [4] };
  check(JSON.stringify(t.stageRandomEnemies(990005, () => 0.9)) === '[]', 'random without enemies list');
}

// Rare Enemy Perk (owner 16-12-2026, official notice 20192): appear chance x (100% + luck); luck 10 = +2 +4 +4 worn
P[990007] = { random: [3], target: 9 };
check(JSON.stringify(t.stageRandomEnemies(990007, () => 0.46, 10)) === '[]', 'perk 10: 0.55 appear chance keeps the squad at 0.46');
check(JSON.stringify(t.stageRandomEnemies(990007, () => 0.44, 10)) === '[{"uniqueSymbolEnemyId":3}]', 'perk 10: removed below 0.45');
check(JSON.stringify(t.stageRandomEnemies(990007, () => 0.46, 0)) === '[{"uniqueSymbolEnemyId":3}]', 'no perk: removed at 0.46 (1/2)');
P[990008] = { random: [3], target: 9, randomRate: 0.95 };
check(JSON.stringify(t.stageRandomEnemies(990008, () => 0.001, 10)) === '[]', 'perk: chance capped at 1');

// stage_start_sends_list
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
// the worn parts' Rare Enemy Perk: Cheshire Cat: Mask (+2) and Easter Hat (+4) = 6
check(t.rareEnemyLuck() === 0, 'new player wears no rare enemy perk: ' + t.rareEnemyLuck());
if (t.player) {
  t.player.avatar = { ...(t.player.avatar || {}), accessoriesPartsIds: [101029, 101063] };
  check(t.rareEnemyLuck() === 6, 'worn +2 and +4 = 6: ' + t.rareEnemyLuck());
  t.player.avatar.accessoriesPartsIds = [];
}
P[1010] = Object.assign({}, P[1010], { random: [5] });
const mr = Math.random;
Math.random = () => 0;
let r;
try { r = call(t.respondStageStart, { stageId: 1010, supportUserId: 0, userKeybladeId: 1 }); } finally { Math.random = mr; }
check(JSON.stringify(r.userRandomEnemies) === '[{"uniqueSymbolEnemyId":5}]', `stage_start_sends_list: ${JSON.stringify(r.userRandomEnemies)}`);
delete P[1010].random;
r = call(t.respondStageStart, { stageId: 1010, supportUserId: 0, userKeybladeId: 1 });
check(JSON.stringify(r.userRandomEnemies) === '[]', 'a stage without random sends []');

try { fs.unlinkSync(SAVE); } catch { /* gone */ }
if (errors.length) { console.log(`FAIL ${errors.length}\n- ${errors.join('\n- ')}`); process.exit(1); }
console.log('OK test-random-enemies');
