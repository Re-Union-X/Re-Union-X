// Chiusura dei periodi delle missioni (server.js settleClock): node server/test-mission-settle.js
'use strict';
const fs = require('fs'); const os = require('os'); const path = require('path');
const SAVE = path.join(os.tmpdir(), `khux-test-settle-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* nuovo */ }
process.env.KHUX_SAVE = SAVE; process.env.KHUX_PET = '1';
delete process.env.KHUX_SERVER_TIME;
const realNowFn = Date.now; const at = (iso) => { const ms = Date.parse(iso); Date.now = () => ms; };
at('2026-10-16T15:00:00Z');
const log = console.log; const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const errors = []; const check = (ok, msg) => { if (!ok) errors.push(msg); };
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
t.player.medals = t.player.medals || [];
quiet(() => t.settleClock());

const daily = t.masterRows('mission').find((r) => r.missionType === 2 && t.MISSION_COUNTER[r.conditionId] === 'quest');
const list1 = quiet(() => t.missionsData());
check(list1.some((m) => m.id === daily.id), 'Daily attiva');
quiet(() => t.missionCount('quest', daily.targetNum[0]));
check(quiet(() => t.missionsData()).find((m) => m.id === daily.id).status === 1, 'Daily completata');
const presentsBefore = (t.player.presents || []).length;
// il giorno dopo alle 09:00: periodo chiuso, premio nei Presents una volta
at('2026-10-17T09:00:00Z');
quiet(() => t.settleClock());
quiet(() => t.settleClock());
const added = (t.player.presents || []).slice(presentsBefore);
check(added.length >= 1 && added.some((p) => p.comment === 'Daily Mission reward'), `Presents: ${JSON.stringify(added)}`);
check(quiet(() => t.missionsData()).find((m) => m.id === daily.id).status === 0, 'Daily ripartita');
// riscossione della campagna vecchia: niente premio
const stone = t.player.freeStone || 0;
call(t.respondMissionReceive, { receiveMissionIds: [daily.id] });
check((t.player.freeStone || 0) === stone, 'riscossione dopo la scadenza pagata');
// riavvio: nessuna seconda consegna
const n = (t.player.presents || []).length;
quiet(() => t.settleClock());
check((t.player.presents || []).length === n, 'consegna doppia');
// confine delle 08:00: alle 07:59 del 18 il giorno e' ancora il 17
at('2026-10-18T07:59:00Z');
quiet(() => t.missionCount('quest', 1));
at('2026-10-18T08:00:00Z');
check(quiet(() => t.missionsData()).find((m) => m.id === daily.id).numUpper === 0, 'azzeramento alle 08:00');

// Weekly A/B: una sola serie attiva per settimana, alternata
at('2026-10-14T12:00:00Z');
const wk = quiet(() => t.missionsData()).map((m) => m.id).filter((id) => id >= 3001 && id <= 3020);
at('2026-10-21T12:00:00Z');
const wk2 = quiet(() => t.missionsData()).map((m) => m.id).filter((id) => id >= 3001 && id <= 3020);
check(wk.length === 10 && wk2.length === 10, `Weekly attive ${wk.length}/${wk2.length}`);
check(!wk.some((id) => wk2.includes(id)), 'serie A/B non alternate');
// la serie A (3001-3010) e' quella delle settimane pari
const evenWk = require('./clock').weekIndex(Date.parse('2026-10-14T12:00:00Z')) % 2 === 0 ? wk : wk2;
check(evenWk.every((id) => id <= 3010), `serie A non attiva nella settimana pari: ${evenWk}`);

// I-365: Weekly missions are party missions (user ruling 01-12). Without a party they count nothing, show
// status 0 / numUpper 0 and /user/mission/receive (Receive All too) skips them; the party total is the player's
// own progress from party create/join in that week; received flags stay per account per week.
{
  const clk = require('./clock');
  const ws = clk.weekStartOf(clk.weekIndex(Date.parse('2026-11-04T12:00:00Z')));
  const atMs = (ms) => { Date.now = () => ms; };
  atMs(ws + 3600000);
  quiet(() => t.settleClock());
  delete t.player.party;
  const listed = (id) => quiet(() => t.missionsData()).find((m) => m.id === id);
  const activeIds = new Set(quiet(() => t.missionsData()).map((m) => m.id));
  // the 10 Weekly rows of the series, without the Limited VIP Coin Weekly (I-330, conditionId 90: checked below)
  const vipW = t.masterRows('mission').find((r) => r.missionType === 3 && r.conditionId === 90 && activeIds.has(r.id));
  const weekly = t.masterRows('mission').filter((r) => r.missionType === 3 && r.conditionId !== 90 && activeIds.has(r.id));
  const raidW = weekly.filter((r) => t.MISSION_COUNTER[r.conditionId] === 'raid').sort((a, b) => a.targetNum[0] - b.targetNum[0])[0];
  const raidD = t.masterRows('mission').find((r) => r.missionType === 2 && t.MISSION_COUNTER[r.conditionId] === 'raid' && activeIds.has(r.id));
  check(weekly.length === 10 && raidW && raidD, `righe Weekly/Daily raid: ${weekly.length} ${raidW?.id} ${raidD?.id}`);
  const jewels = () => t.player.freeStone || 0;
  const pay = (r) => (r.rewardType === 2 ? r.itemNum : 0);
  // no party: weekly counters do not move, the daily does
  quiet(() => t.missionCount('raid', raidW.targetNum[0]));
  check((t.player.missions?.[raidW.id]?.count || 0) === 0, `no party: weekly counted ${t.player.missions?.[raidW.id]?.count}`);
  check(listed(raidD.id).status === 1, 'no party: daily raid counted');
  check(weekly.every((r) => { const m = listed(r.id); return m && m.status === 0 && m.numUpper === 0; }), 'no party: weekly rows sent with status 0 / numUpper 0');
  // no party: a completed weekly (old save) is refused, the daily pays (Receive All = every id)
  t.player.missions[raidW.id].count = raidW.targetNum[0];
  let before = jewels();
  call(t.respondMissionReceive, { receiveMissionIds: [...weekly.map((r) => r.id), raidD.id] });
  check(!t.player.missions[raidW.id].received, 'no party: weekly received');
  check(t.player.missions[raidD.id].received && jewels() - before === pay(raidD), `no party: Receive All paid ${jewels() - before}, daily only ${pay(raidD)}`);
  // party created mid-week: counts only from the creation
  atMs(ws + 2 * 3600000);
  call(t.respondParty, 'partycreate', { name: 'Solo' });
  check(listed(raidW.id).numUpper === 0, `party created: counter from zero (${listed(raidW.id).numUpper})`);
  quiet(() => t.missionCount('raid', raidW.targetNum[0] - 1));
  check(listed(raidW.id).status === 0, 'party: weekly not complete yet');
  quiet(() => t.missionCount('raid', 1));
  check(listed(raidW.id).status === 1, 'party: weekly complete');
  before = jewels();
  call(t.respondMissionReceive, { receiveMissionIds: [raidW.id] });
  check(t.player.missions[raidW.id].received && jewels() - before === pay(raidW) && pay(raidW) === 100, `party: weekly paid ${jewels() - before}`);
  // leave and re-create in the same week: progress restarts, the received row does not pay again
  call(t.respondParty, 'partyleave', {});
  check(listed(raidW.id).numUpper === 0 && listed(raidW.id).status === 0, 'left: weekly row status 0');
  call(t.respondParty, 'partycreate', { name: 'Solo 2' });
  quiet(() => t.missionCount('raid', raidW.targetNum[0]));
  before = jewels();
  call(t.respondMissionReceive, { receiveMissionIds: weekly.map((r) => r.id) });
  check(jewels() === before, `re-created party: received weekly paid again (${jewels() - before})`);
  check(listed(raidW.id).status === 2, 're-created party: row stays received');
  // another weekly counted before leaving is zeroed by the leave
  const raidW2 = weekly.filter((r) => t.MISSION_COUNTER[r.conditionId] === 'raid' && r.id !== raidW.id)[0];
  const c2 = listed(raidW2.id).numUpper;
  check(c2 > 0, `party: second raid weekly counted (${c2})`);
  call(t.respondParty, 'partyleave', {});
  call(t.respondParty, 'partycreate', { name: 'Solo 3' });
  check(listed(raidW2.id).numUpper === 0, `re-created party: counter zeroed (${listed(raidW2.id).numUpper})`);
  // I-330: the Limited VIP Coin Weekly counts the other Weekly rows done (received or reached), pays reward type 36
  check(vipW && vipW.rewardType === 36 && vipW.targetNum[0] === 10, `Limited VIP Coin Weekly row ${vipW && vipW.id}`);
  const doneNow = listed(vipW.id).numUpper;
  check(doneNow === 1, `VIP weekly: one row received so far (${doneNow})`);
  for (const r of weekly) { const s = t.player.missions[r.id] || {}; t.player.missions[r.id] = { ...s, period: s.period ?? t.player.missions[raidW.id].period, count: r.targetNum[0] }; }
  check(listed(vipW.id).status === 1 && listed(vipW.id).numUpper === 10, `VIP weekly complete (${JSON.stringify(listed(vipW.id))})`);
  const coins = t.player.limitedVipPoint || 0;
  call(t.respondMissionReceive, { receiveMissionIds: [vipW.id] });
  check(t.player.missions[vipW.id].received && (t.player.limitedVipPoint || 0) - coins === vipW.itemNum, `VIP weekly paid ${(t.player.limitedVipPoint || 0) - coins} Limited VIP Coins`);
  call(t.respondParty, 'partyleave', {});
}

Date.now = realNowFn;
try { fs.unlinkSync(SAVE); } catch { /* tolto */ }
if (errors.length) { log(`ERRORI (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1); }
log('OK: chiusura dei periodi');
