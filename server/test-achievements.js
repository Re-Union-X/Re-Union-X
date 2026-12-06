// Prova di GET /stage/achievements (I-037: percentuali e COMPLETE delle categorie di Quests), senza client:
//
//   node server/test-achievements.js [cartella master]   (default server/master_data)
//
// Regola del client: «Progress: N%» con N = numeratore * 100 / denominatore (troncato), COMPLETE quando
// numeratore >= denominatore. Story = obiettivi compiuti di Standard (1-979) + Proud su tutti i loro obiettivi;
// Union Cross (user 06-12): the served quests of the event the panel shows now, one objective each (cleared = stageScores entry).
// Special (Task 7): objectives done / 3 x stages of the Special quests open now (server specialAchievement). With the
// private catalogue the index is built in memory from server/special_periods.json (temp file, KHUX_SPECIAL_INDEX) and
// the clock is fixed on a Tuesday without VIP: story 1-100 is period 1 (EXP Power 3 + Evolve Power 2 + Treasure Trove
// 1 stage = 0/18), the whole story period 5 (MOG 5 + EXP & Evolve Power 1 + Day of the Weekly Quest EXP 1 = 0/21).
// Without it: the game_data index, expected value from the open events.
// Casi: giocatore nuovo, storia parziale, storia tutta superata con e senza tutti gli obiettivi, Proud parziale e
// completa, salvataggio vecchio senza clearMissions. Non tocca server/save: KHUX_SAVE punta a un file temporaneo.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const SAVE = path.join(os.tmpdir(), `khux-test-achievements-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* nuovo */ }
process.env.KHUX_MASTER_DIR = MASTER;
process.env.KHUX_SAVE = SAVE;
delete process.env.KHUX_VIP;
const NOW = Date.parse('2026-10-27T09:00:00Z'); // Tuesday 09:00 UTC (game day Tuesday)
Date.now = () => NOW;
// Special index of the authored rules (temp folder on D:, project rule), when the private catalogue is here
const SRC = process.env.KHUX_SPECIAL_SRC || 'D:\\Progetto_Restauro_KH_UX\\private\\events\\special\\special_quests.json';
const TMP = process.env.KHUX_TMP || 'D:\\Progetto_Restauro_KH_UX\\tmp';
let INDEX = null;
if (fs.existsSync(SRC)) {
  const t = (n) => JSON.parse(fs.readFileSync(path.join(MASTER, n + '.json'), 'utf8'));
  const own = (r) => r.stageId >= 970000 && r.stageId <= 979999;
  const built = require('./make-special').build(require('./special_periods.json'), JSON.parse(fs.readFileSync(SRC, 'utf8')), {
    stage: t('stage').filter((r) => !own(r)), reward: t('reward').filter((r) => r.rewardId < 970000), enemy: t('enemy'), medal: t('medal'),
    material: t('material'), skill: t('skill'), title: t('title'), keyblade: t('keyblade'), avatarParts: t('avatarParts') });
  fs.mkdirSync(TMP, { recursive: true });
  INDEX = path.join(TMP, `khux-test-achievements-special-${process.pid}.json`);
  fs.writeFileSync(INDEX, JSON.stringify(built.index));
  process.env.KHUX_SPECIAL_INDEX = INDEX;
} else console.log(`(private catalogue ${SRC} missing: Special from server/game_data/special.json)`);
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };

const stages = JSON.parse(fs.readFileSync(path.join(MASTER, 'stage.json'), 'utf8'));
const story = stages.filter((r) => r.stageKind === 1 && r.id >= 1 && r.id <= 979).sort((a, b) => a.id - b.id);
const proud = stages.filter((r) => r.stageKind === 4 && r.stageId > 1000000).sort((a, b) => a.id - b.id);
const objs = (r) => Math.min(3, r.validSubmission || 0);
const STORY_OBJ = story.reduce((a, r) => a + objs(r), 0);
const PROUD_OBJ = proud.reduce((a, r) => a + objs(r), 0);
const TOTAL = STORY_OBJ + PROUD_OBJ;
check(story.length === 979 && proud.length === 979, `righe: storia ${story.length}, Proud ${proud.length}`);
check(TOTAL > 0 && TOTAL <= 0x7fff, `obiettivi totali ${TOTAL} fuori dagli short`);

const { _test: t } = quiet(() => require('./server'));
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
const p = t.player;
// come il client: percentuale troncata, COMPLETE con num >= den
const view = (n, d) => (n >= d ? 'COMPLETE' : `${Math.trunc((n * 100) / d)}%`);
const ach = () => call(t.respondStageAchievements).stageAchievement;
const story0 = (a) => view(a.mainNumerator, a.mainDenominator);
// Expected Progress of a tab (bench 25-11): every quest it lists now and does not lock (isLock 1), the catalog banners included,
// each stage once (the shared Training Grounds), min(3, validSubmission) objectives (1 when none); none done; no quest 0/1
const rowOf = new Map(stages.map((r) => [r.stageId, r]));
const dueOf = (list) => {
  const ids = new Set(list.filter((e) => e.isLock !== 1).flatMap((e) => e.stages.map((x) => x.stageId)));
  const d = [...ids].reduce((n, id) => { const k = Math.min(3, rowOf.get(id)?.validSubmission ?? 3); return n + (k > 0 ? k : 1); }, 0);
  return d ? [0, d] : [0, 1];
};
const strengthNow = () => dueOf(t.specialEvents());
const eventNow = () => dueOf([...t.raidEventsNow(), ...t.eventRoutes().catalogEvents(), ...t.eventRoutes().events()]);
// Union Cross: the served quests of the event shown now (multi().current()), cleared ones in p.stageScores; none: 0/1
const multiIds = () => {
  const cur = quiet(() => t.multi().current());
  const served = stagesMulti.map((r) => r.multiStageId);
  return cur ? require('./multi-pages').stagesOf(cur.event, served) : [];
};
const stagesMulti = JSON.parse(fs.readFileSync(path.join(MASTER, 'multiStage.json'), 'utf8'));
const multiNow = () => { const ids = multiIds(); return ids.length ? [ids.filter((id) => id in (p.stageScores || {})).length, ids.length] : [0, 1]; };
const emptyOk = (a, when, exact) => {
  const [sn, sd] = exact || strengthNow();
  check(a.strengthNumerator === sn && a.strengthDenominator === sd, `${when}: Special ${a.strengthNumerator}/${a.strengthDenominator} (expected ${sn}/${sd})`);
  // Events: the raids, the Event Catalog banner and the event cards listed now
  const [en, ed] = eventNow();
  check(a.eventNumerator === en && a.eventDenominator === ed, `${when}: event ${a.eventNumerator}/${a.eventDenominator} (expected ${en}/${ed})`);
  const [mn, md] = multiNow();
  check(a.multiNumerator === mn && a.multiDenominator === md, `${when}: multi ${a.multiNumerator}/${a.multiDenominator} (expected ${mn}/${md})`);
  check(a.colosseumRank === 0 && a.pvpRanking && a.pvpRanking.userPvpRanking && a.pvpRanking.userPvpRanking.rank === 0,
    `${when}: Coliseum senza classifica`);
};

// forma completa della risposta (campi obbligatori dello schema del client)
call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
p.stageScores = {}; p.clearMissions = {};
let a = ach();
for (const k of ['mainNumerator', 'mainDenominator', 'strengthNumerator', 'strengthDenominator', 'eventNumerator',
  'eventDenominator', 'multiNumerator', 'multiDenominator', 'colosseumRank']) check(Number.isInteger(a[k]), `campo ${k} mancante`);
check(Number.isInteger(a.pvpRanking.rankingStatus) && ['rank', 'class', 'point'].every((k) => Number.isInteger(a.pvpRanking.userPvpRanking[k])),
  'pvpRanking incompleto');

// 1. giocatore nuovo: 0%, nessuna categoria COMPLETE
check(a.mainNumerator === 0 && a.mainDenominator === TOTAL && story0(a) === '0%', `nuovo: ${a.mainNumerator}/${a.mainDenominator}`);
emptyOk(a, 'nuovo', [0, 1]); // Special locked before story quest 6

// 2. storia parziale: 1-100 superate, ognuna con 2 obiettivi su 3 (la 978 non c'entra)
for (const r of story.slice(0, 100)) { p.stageScores[r.stageId] = 10; p.clearMissions[r.stageId] = [1, 2]; }
a = ach();
check(a.mainNumerator === 200 && a.mainDenominator === TOTAL, `storia 1-100 con 2 obiettivi: ${a.mainNumerator}`);
check(story0(a) === `${Math.trunc(20000 / TOTAL)}%`, `storia parziale: ${story0(a)}`);
// superata senza obiettivi: non conta; obiettivi doppi o fuori intervallo: non contano
p.stageScores[story[100].stageId] = 10; p.clearMissions[story[100].stageId] = [];
p.clearMissions[story[0].stageId] = [1, 1, 2, 7];
check(ach().mainNumerator === 200, `duplicati/fuori intervallo contati: ${ach().mainNumerator}`);
// missioni di prova (tour 991001-991008) e stage sconosciuti fuori dal conto
p.clearMissions[991001] = [1, 2, 3]; p.clearMissions[123456789] = [1];
check(ach().mainNumerator === 200, 'tour/stage sconosciuti contati');
check(!INDEX || t.specialCtx().period === 1, `story 1-100: period ${t.specialCtx().period} (expected 1)`);
emptyOk(ach(), 'storia parziale');

// 3. tutta la storia superata ma senza tutti gli obiettivi: niente COMPLETE (e la Proud manca)
for (const r of story) { p.stageScores[r.stageId] = 10; p.clearMissions[r.stageId] = [1]; }
a = ach();
const one = story.filter((r) => objs(r) >= 1).length;
check(a.mainNumerator === one && story0(a) !== 'COMPLETE', `storia tutta con 1 obiettivo: ${a.mainNumerator} ${story0(a)}`);

// 4. tutta la storia con tutti gli obiettivi: meta' (la Proud e' nel conto), non COMPLETE
for (const r of story) p.clearMissions[r.stageId] = Array.from({ length: objs(r) }, (_, i) => i + 1);
a = ach();
check(a.mainNumerator === STORY_OBJ && story0(a) === `${Math.trunc((STORY_OBJ * 100) / TOTAL)}%`, `storia completa: ${a.mainNumerator} ${story0(a)}`);

// 5. Proud parziale: 1-300 con tutti gli obiettivi
for (const r of proud.slice(0, 300)) { p.stageScores[r.stageId] = 1; p.clearMissions[r.stageId] = Array.from({ length: objs(r) }, (_, i) => i + 1); }
a = ach();
const p300 = proud.slice(0, 300).reduce((s, r) => s + objs(r), 0);
check(a.mainNumerator === STORY_OBJ + p300 && story0(a) !== 'COMPLETE', `Proud 1-300: ${a.mainNumerator} ${story0(a)}`);

// 6. Proud tutta superata, ma l'ultima con 2 obiettivi su 3: 99%, non COMPLETE
for (const r of proud) { p.stageScores[r.stageId] = 1; p.clearMissions[r.stageId] = Array.from({ length: objs(r) }, (_, i) => i + 1); }
const lastObj = [...proud].reverse().find((r) => objs(r) === 3);
p.clearMissions[lastObj.stageId] = [1, 2];
a = ach();
check(a.mainNumerator === TOTAL - 1 && story0(a) === '99%', `un obiettivo mancante: ${a.mainNumerator} ${story0(a)}`);

// 7. tutto: COMPLETE solo per Story; le altre restano 0%
p.clearMissions[lastObj.stageId] = [1, 2, 3];
a = ach();
check(a.mainNumerator === TOTAL && a.mainDenominator === TOTAL && story0(a) === 'COMPLETE', `tutto: ${a.mainNumerator}/${a.mainDenominator}`);
check(!INDEX || t.specialCtx().period === 5, `whole story: period ${t.specialCtx().period} (expected 5)`);
emptyOk(a, 'tutto');

// 8. salvataggio vecchio senza clearMissions: risponde 0%
delete p.clearMissions;
a = ach();
check(a.mainNumerator === 0 && story0(a) === '0%', 'salvataggio senza clearMissions');
p.clearMissions = {};

// 9. la rotta (GET con la query cifrata del client)
check(require('./server').route('/stage/achievements?m=1&i=1&v=x') === 'stageachievements', 'rotta /stage/achievements');
try { fs.unlinkSync(SAVE); } catch { /* tolto */ }
if (INDEX) try { fs.unlinkSync(INDEX); } catch { /* removed */ }
// Events: objectives done on a listed raid quest count (user 03-11)
{
  const evs = t.raidEventsNow().filter((e) => e.eventType === 2);
  const sid = evs.length ? evs[0].stages[0].stageId : 0;
  if (sid) {
    p.clearMissions[sid] = [1, 2, 3];
    const b = ach();
    check(b.eventNumerator === 3, `event numerator after one raid quest with 3 objectives: ${b.eventNumerator}`);
    delete p.clearMissions[sid];
  } else console.log('(no raid event this week: Events numerator check skipped)');
}
// Union Cross: one cleared quest of the event shown now counts 1, never COMPLETE with one of many; quests of other events do not count
{
  const ids = multiIds();
  check(ids.length > 0, 'Union Cross: no served quest in the event shown now (multi_events.json missing?)');
  if (ids.length) {
    const other = stagesMulti.map((r) => r.multiStageId).find((id) => !ids.includes(id));
    if (other) p.stageScores[other] = 1;
    let b = ach();
    check(b.multiNumerator === 0 && b.multiDenominator === ids.length, `multi with another event's quest cleared: ${b.multiNumerator}/${b.multiDenominator}`);
    p.stageScores[ids[0]] = 0; // a clear with 0 Lux is still a clear
    b = ach();
    check(b.multiNumerator === 1 && b.multiDenominator === ids.length, `multi after one clear: ${b.multiNumerator}/${b.multiDenominator}`);
    for (const id of ids) p.stageScores[id] = 1;
    b = ach();
    check(view(b.multiNumerator, b.multiDenominator) === 'COMPLETE', `multi all cleared: ${b.multiNumerator}/${b.multiDenominator}`);
    for (const id of [...ids, other]) delete p.stageScores[id];
  }
}
if (errors.length) { log(`ERRORI (${errors.length}):\n  ` + errors.slice(0, 60).join('\n  ')); process.exit(1); }
log(`OK: /stage/achievements (Story ${STORY_OBJ} + Proud ${PROUD_OBJ} obiettivi, Special and Events from the listed quests (catalog banners included), Union Cross from the event shown now)`);
