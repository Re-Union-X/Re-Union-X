#!/usr/bin/env node
// PvP master rows (PvP Part 1 Task 1; plan docs/superpowers/plans/2026-11-30-pvp.md, spec
// docs/superpowers/specs/2026-11-30-pvp-design.md, client facts docs/notes/server.md#pvp).
// Source: the private PvP week record (KHUX_PVP_SRC, a JSON {weeks: [...]}, outside the repo; without it nothing is written):
// 158 original WW weeks 2018-05 .. 2021-05, each {pvp, rankingPvp, rankBrackets[], scoreRewards[]} with the real dates.
// Written here:
// - pvp: one row per week (holdKeyblade padded to the 4.3.1 schema, int[9]);
// - pvpScoreReward: the week's point prizes; Deluxe weeks (stageId 78620) have their 1,000 / 1,500 / 2,000 rows rescaled to
//   600 / 750 / 900 (spec decision 8: 35 battles x 30 points = 1,050 at most a week; 900 = 30 wins), 300 / 500 unchanged;
// - rankingPvp: one per week, its single bracket table repeated for the 8 classes (as in the original rows);
// - rankingReward: the week's prize brackets, appended to the existing table (ids must be free, or equal rows from a re-run);
// - stage 78610 / 78620: the PvP stage rows (stageKind 3, no map), shaped on a Coliseum stage row of our master.
// Every reward array is cut to its valid count and padded to the schema length (make-colosseum.js schemaRow).
'use strict';
const fs = require('fs');
const path = require('path');
const { schemaRow } = require('./make-colosseum');

const REGULAR_STAGE = 78610;
const PVP_BGM = 501000420; // oc_bgm_000002
const DELUXE_STAGE = 78620;
const DELUXE_SCORE = { 1000: 600, 1500: 750, 2000: 900 };
const SCORE_REWARD = ['type', 'id', 'skillType', 'skillId', 'skillLv', 'num'];
const RANK_REWARD = ['type', 'id', 'skillType', 'skillId', 'skillLv', 'burstUpperNumber', 'num'];
const validFor = (fields, n) => Object.fromEntries(fields.map((f) => [f, n || 0]));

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
    const deluxe = p.stageId === DELUXE_STAGE;
    for (const s of w.scoreRewards) {
      const scoreVal = deluxe && DELUXE_SCORE[s.score] ? DELUXE_SCORE[s.score] : s.score;
      out.pvpScoreReward.push(schemaRow('pvpScoreReward', { ...s, score: scoreVal }, validFor(SCORE_REWARD, s.validReward)));
    }
    const rp = w.rankingPvp;
    out.rankingPvp.push(schemaRow('rankingPvp', { ...rp, pvpStartRank: Array(8).fill(rp.pvpStartRank[0]), pvpEndRank: Array(8).fill(rp.pvpEndRank[0]) }));
    for (const b of w.rankBrackets) out.rankingReward.push(schemaRow('rankingReward', b, validFor(RANK_REWARD, b.validReward)));
  }
  out.stage = [REGULAR_STAGE, DELUXE_STAGE].map((id) => stageRow(stageTemplate, id));
  return out;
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
    if (old && JSON.stringify(old) !== JSON.stringify(r)) throw new Error(`make-pvp: ${path.basename(file)} id ${r[key]} already taken by another row`);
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
  return { weeks: weeks.length };
}

module.exports = { REGULAR_STAGE, DELUXE_STAGE, DELUXE_SCORE, loadWeeks, weekRows, patch };
