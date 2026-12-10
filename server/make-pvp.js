#!/usr/bin/env node
// PvP master rows (PvP Part 1 Task 1; plan docs/superpowers/plans/2026-11-30-pvp.md, spec
// docs/superpowers/specs/2026-11-30-pvp-design.md, client facts docs/notes/server.md#pvp).
// Source: the private PvP week record (KHUX_PVP_SRC, a JSON {weeks: [...]}, outside the repo; without it nothing is written):
// 158 original WW weeks 2018-05 .. 2021-05, each {pvp, rankingPvp, rankBrackets[], scoreRewards[]} with the real dates.
// Written here:
// - pvp: one row per week (holdKeyblade padded to the 4.3.1 schema, int[9]);
// - pvpScoreReward: the week's point prizes at their original thresholds (a win gives the original 100 points, user 01-12; the
//   Deluxe rescale to 600 / 750 / 900 of spec decision 8 is gone);
// - rankingPvp: one per week, its single bracket table repeated for the 8 classes (as in the original rows);
// - rankingReward: the week's prize brackets, appended to the existing table (ids must be free, or equal rows from a re-run);
// - stage 78610 / 78620: the PvP stage rows (stageKind 3, no map), shaped on a Coliseum stage row of our master.
// Every reward array is cut to its valid count and padded to the schema length (make-colosseum.js schemaRow). Medal prizes
// (type 3) carry the original server's ids: PRIZE_MEDAL gives ours (same name and LV in medal.json); an unknown one stops the run.
'use strict';
const fs = require('fs');
const path = require('path');
const { schemaRow } = require('./make-colosseum');

const REGULAR_STAGE = 78610;
const PVP_BGM = 501000420; // oc_bgm_000002
const DELUXE_STAGE = 78620;
// original id -> ours: Blue Fairy [SA Bonus LV 1..8] 90206 + 10(n-1) -> 301494 + n, Dual Meow Wow [SAB LV 7 / 8 / 9],
// Sora & Moogle B (checked by name and LV against medal.json, test-make-pvp every_prize_medal_exists)
const PRIZE_MEDAL = new Map([...Array.from({ length: 8 }, (_, i) => [90206 + 10 * i, 301495 + i]),
  [90316, 301682], [90326, 301683], [90336, 301684], [90616, 302016]]);
const MEDAL = 3;
const SCORE_REWARD = ['type', 'id', 'skillType', 'skillId', 'skillLv', 'num'];
const RANK_REWARD = ['type', 'id', 'skillType', 'skillId', 'skillLv', 'burstUpperNumber', 'num'];
const validFor = (fields, n) => Object.fromEntries(fields.map((f) => [f, n || 0]));
// PvP Part 6: the ticket prizes in the currency of their week (notices N70063, N70390, N70581, N70912-13, N71415-18, N72012,
// N73121, N73482, N74463): type 41 id 41 was one currency the original renamed per event -> our gacha.js TICKET_CURRENCIES id
// (0 Draw Ticket, 1 Holiday Draw Ticket, 2 Spooky Cookie, 3 Moogle Point); type 40 id 40 was the Platinum Ticket until its
// draw ended (2020-10-20), then the Draw Ticket (type 41 id 0)
const DRAW_TICKET = 41, PLATINUM = 40;
const RENAMED = [['2020-10-13', '2020-10-26', 2], ['2020-12-08', '2021-01-04', 1], ['2021-02-09', '2021-03-01', 3]];
function ourCurrencies(row, start) {
  const d = String(start).slice(0, 10);
  const type = row.type.slice(), id = row.id.slice();
  for (let i = 0; i < row.validReward; i++) {
    if (type[i] === DRAW_TICKET && id[i] === DRAW_TICKET) id[i] = (RENAMED.find(([a, b]) => d >= a && d <= b) || [0, 0, 0])[2];
    else if (type[i] === PLATINUM && d > '2020-10-20') { type[i] = DRAW_TICKET; id[i] = 0; }
  }
  return { ...row, type, id };
}
function ourMedals(row) {
  const id = row.id.map((v, i) => {
    if (i >= row.validReward || row.type[i] !== MEDAL) return v;
    if (!PRIZE_MEDAL.has(v)) throw new Error(`make-pvp: prize medal ${v} has no id in our medal table`);
    return PRIZE_MEDAL.get(v);
  });
  return { ...row, id };
}

function loadWeeks(src) {
  const weeks = JSON.parse(fs.readFileSync(src, 'utf8')).weeks;
  if (!Array.isArray(weeks)) throw new Error(`make-pvp: ${src} has no weeks[]`);
  return weeks.slice().sort((a, b) => a.pvp.startTime.localeCompare(b.pvp.startTime) || a.pvp.pvpId - b.pvp.pvpId);
}

function stageRow(template, stageId) {
  // bgm: the original PvP music oc_bgm_000002 (501000420) in all three fields (ReLux's device master rows; footage utsHosNN5Sg,
  // research 01-12); the Coliseum PvE template's bgmBoss 501000130 is the story boss theme
  const r = schemaRow('stage', { ...template, stageId, id: stageId, stageBinId: 0, name: 'strDummy', mapName: '...', useAp: 0, thumbId: 0,
    bgmField: PVP_BGM, bgmBattle: PVP_BGM, bgmBoss: PVP_BGM,
    beforeDramaId: [], beforeDramaType: [], afterDramaId: [], afterDramaType: [] }, { beforeDramaId: 0, beforeDramaType: 0, afterDramaId: 0, afterDramaType: 0 });
  for (const k of ['validBeforeDrama', 'validAfterDrama', 'validClearGetItem', 'validSubmission', 'validClearGetTitle', 'validClearGetSphere']) if (k in r) r[k] = 0;
  return r;
}

function weekRows(weeks, { stageTemplate }) {
  const out = { pvp: [], rankingPvp: [], pvpScoreReward: [], rankingReward: [], stage: [] };
  for (const w of weeks) {
    const p = w.pvp;
    out.pvp.push(schemaRow('pvp', p, { holdKeyblade: p.validHoldKeyblade }));
    for (const s of w.scoreRewards) out.pvpScoreReward.push(schemaRow('pvpScoreReward', ourCurrencies(ourMedals(s), p.startTime), validFor(SCORE_REWARD, s.validReward)));
    const rp = w.rankingPvp;
    out.rankingPvp.push(schemaRow('rankingPvp', { ...rp, pvpStartRank: Array(8).fill(rp.pvpStartRank[0]), pvpEndRank: Array(8).fill(rp.pvpEndRank[0]) }));
    for (const b of w.rankBrackets) out.rankingReward.push(schemaRow('rankingReward', ourCurrencies(ourMedals(b), p.startTime), validFor(RANK_REWARD, b.validReward)));
  }
  out.stage = [REGULAR_STAGE, DELUXE_STAGE].map((id) => stageRow(stageTemplate, id));
  // the weeks share their point prize rows (158 weeks, 31 ids): one row per id, else the server paid a reached row once per
  // copy (10-12-2026: 26 copies of «300 points» = 260 tickets instead of 10). Copies must be equal: a difference stops the run.
  const seen = new Map();
  out.pvpScoreReward = out.pvpScoreReward.filter((r) => {
    const k = JSON.stringify(r), old = seen.get(r.scoreRewardId);
    if (old === undefined) { seen.set(r.scoreRewardId, k); return true; }
    if (old !== k) throw new Error(`pvpScoreReward ${r.scoreRewardId}: two weeks give the same id different contents`);
    return false;
  });
  return out;
}

// PvP missions of the original notices (PvP Part 5 Task 5; our ids, no original rows exist), shaped on the Daily 2001
// «Participate in the Coliseum (PVP) 1 times» (counter 28, page 24); server.js shows them by the period of the live PvP week
// (pvp-rules pvpMissionIds):
// - 2901 Daily 1 time = 100 Jewels (from 2020-10-12, N70277; 2001-2003 = 30 Jewels each before);
// - 4901 / 4902 Limited weekly 15 / 30 times = Silver Ticket x1 each (2018-09-18, N44735 and the WW Limited tab);
// - 4903 / 4904 Limited weekly 15 times = Blue Fairy [SA Bonus LV 8] x1, 30 times = Platinum Ticket x1 (2019-03-12, N51102),
//   deleted on 2020-10-13 (N70278).
const SILVER_TICKET = 38, PLATINUM_TICKET = 40, BLUE_FAIRY_LV8 = 301502;
function missionRows(daily) {
  const row = (id, missionType, n, rewardType, itemId, itemNum) => ({ ...daily, id, missionType, sortId: id % 100,
    missionName: `Participate in the Coliseum (PVP) ${n} times`, targetNum: [n], rewardType, itemId, itemNum });
  return [row(2901, 2, 1, 2, 0, 100), row(4901, 4, 15, SILVER_TICKET, 0, 1), row(4902, 4, 30, SILVER_TICKET, 0, 1),
    row(4903, 4, 15, MEDAL, BLUE_FAIRY_LV8, 1), row(4904, 4, 30, PLATINUM_TICKET, 0, 1)];
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, rows) => fs.writeFileSync(f, JSON.stringify(rows));

// rows keyed by `key` merged into a table: a taken id with a different row stops the run, an equal row (re-run) is replaced
function mergeRows(file, key, rows) {
  const have = fs.existsSync(file) ? readJson(file) : [];
  const byId = new Map(have.map((r) => [r[key], r]));
  const mine = new Set(rows.map((r) => r[key]));
  for (const r of rows) {
    const old = byId.get(r[key]);
    // a row written by an earlier run with the original medal ids (before PRIZE_MEDAL) is ours too: replaced
    const mapped = old && Array.isArray(old.id) && Array.isArray(old.type)
      ? { ...old, id: old.id.map((v, i) => (old.type[i] === MEDAL && PRIZE_MEDAL.has(v) ? PRIZE_MEDAL.get(v) : v)) } : old;
    // (or one that differs only in its reward types / ids: the currency remap of Part 6)
    const bare = (x) => JSON.stringify({ ...x, type: null, id: null });
    if (old && JSON.stringify(mapped) !== JSON.stringify(r) && !(Array.isArray(old.type) && bare(old) === bare(r))) throw new Error(`make-pvp: ${path.basename(file)} id ${r[key]} already taken by another row`);
  }
  writeJson(file, [...have.filter((r) => !mine.has(r[key])), ...rows].sort((a, b) => a[key] - b[key]));
}

function patch(outDir, { src } = {}) {
  if (!src) return { weeks: 0 };
  const weeks = loadWeeks(src);
  const stages = readJson(path.join(outDir, 'stage.json'));
  const stageTemplate = stages.find((r) => r.stageKind === 3 && r.stageId !== REGULAR_STAGE && r.stageId !== DELUXE_STAGE);
  if (!stageTemplate) throw new Error('make-pvp: no stageKind 3 row in stage.json to shape the PvP stage rows on');
  const rows = weekRows(weeks, { stageTemplate });
  mergeRows(path.join(outDir, 'rankingReward.json'), 'rankingRewardId', rows.rankingReward);
  mergeRows(path.join(outDir, 'stage.json'), 'id', rows.stage);
  writeJson(path.join(outDir, 'pvp.json'), rows.pvp);
  writeJson(path.join(outDir, 'pvpScoreReward.json'), rows.pvpScoreReward);
  writeJson(path.join(outDir, 'rankingPvp.json'), rows.rankingPvp);
  const missionFile = path.join(outDir, 'mission.json');
  const daily = fs.existsSync(missionFile) && readJson(missionFile).find((r) => r.id === 2001);
  if (daily) mergeRows(missionFile, 'id', missionRows(daily));
  return { weeks: weeks.length };
}

module.exports = { REGULAR_STAGE, DELUXE_STAGE, PRIZE_MEDAL, missionRows, loadWeeks, weekRows, patch };
