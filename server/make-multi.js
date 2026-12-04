#!/usr/bin/env node
// Union Cross (multi) master rows and event index from the original 2021 master (I-056, spec
// docs/superpowers/specs/2026-12-04-union-cross-part1-design.md, notes docs/notes/union_cross.md). Replaces make-multi-tables.js.
// Input: the donated 2021 master tables multi / multiStage / multiTimemission / multiTalk (KHUX_MULTI_SRC, local only, never
// committed) and the JP map files (jp_data/multi_stage/mp_stg<key>.bin). Output:
// - master_data multi, multiStage, multiTimemission, multiTalk (only what can be played);
// - game_data/multi_events.json {events, first} and game_data/multi_report.json {served, leftOut} (generated, git-ignored).
// A stage is served when its map exists (key = stageBinId || multiStageId) and, once game_data/multi_poi.json (the map import's
// POI, {mapKey: {enemies: [{id}], chests}}) exists, every enemy of its map is in master_data/enemy.json. Without the source the
// old placeholder event stays (Prologue stage, always open, so the Union Cross panel does not crash).
//   node server/make-multi.js   (normally called by make-game-tables.js; then raise KHUX_REVISION)
'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULT_SRC = 'D:/Progetto_Restauro_KH_UX/Reddit Donators/ReLux Team/KHUX_pacchetto_18_11_2026/pkg/server_master';
const FIRST = '2017-07-24';
const FROM_MS = Date.UTC(2017, 0, 1);
const TO_MS = Date.UTC(2022, 0, 1);
const DAY = 86400000;
const SLOTS = 10;
const CATALOG_URL = '/web/multi'; // server.js respondMultiWeb

const ms = (t) => Date.parse(String(t).replace(' ', 'T') + 'Z');
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const mondayMs = (t) => { const d = new Date(Math.floor(ms(t) / DAY) * DAY); return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY; };
const padTo = (a) => a.concat(Array(SLOTS - a.length).fill(0));

function build(src, have) {
  const stageList = (src.multiStage || []).slice().sort((a, b) => a.multiStageId - b.multiStageId);
  const stageIds = stageList.map((s) => s.multiStageId);
  const stageIdSet = new Set(stageIds);
  const stageById = new Map(stageList.map((s) => [s.multiStageId, s]));
  const poi = have.poi || {};
  const why = new Map(); // stageId -> reason, or null when playable
  const check = (id) => {
    if (why.has(id)) return why.get(id);
    const s = stageById.get(id);
    const key = s.stageBinId || s.multiStageId;
    let r = null;
    if (!have.mapKeys.has(key)) r = 'no map';
    else if (poi[key]) {
      const bad = (poi[key].enemies || []).find((e) => !have.enemyIds.has(e.id));
      if (bad) r = `enemy ${bad.id} missing`;
    }
    why.set(id, r);
    return r;
  };

  const rows = [];
  const slotsFull = [], lost = new Set();
  for (const m of src.multi || []) {
    if (!(m.valid >= 1 && m.valid <= 4)) continue;
    const t = ms(m.startTime);
    if (!(t >= FROM_MS && t < TO_MS)) continue;
    const runs = []; // [startId, endId, weight]
    for (let i = 0; i < SLOTS; i++) {
      const a = m.stageStartId[i];
      if (!stageIdSet.has(a)) continue;
      const b = m.stageEndId[i];
      let last = -2;
      for (let k = 0; k < stageIds.length; k++) {
        const id = stageIds[k];
        if (id < a || id > b) continue;
        if (check(id) !== null) { last = -2; continue; }
        if (last === k - 1 && runs.length && runs[runs.length - 1][3] === i) runs[runs.length - 1][1] = id;
        else runs.push([id, id, m.weight[i], i]);
        last = k;
      }
    }
    // merge runs of equal weight that touch in multiStage order (the original may have split one range over two slots)
    const merged = [];
    for (const r of runs) {
      const p = merged[merged.length - 1];
      if (p && p[2] === r[2] && stageIds.indexOf(p[1]) + 1 === stageIds.indexOf(r[0])) p[1] = r[1];
      else merged.push(r.slice());
    }
    if (merged.length > SLOTS) {
      slotsFull.push(m.multiId);
      for (const [a, b] of merged.slice(SLOTS)) for (const id of stageIds) if (id >= a && id <= b) lost.add(id);
      console.warn(`multi: row ${m.multiId} has ${merged.length} stage runs, ${merged.length - SLOTS} beyond ${SLOTS} slots left out`);
    }
    if (!merged.length) continue;
    rows.push({ m, runs: merged.slice(0, SLOTS) });
  }

  const served = new Set();
  const multi = rows.map(({ m, runs }) => {
    for (const [a, b] of runs) for (const id of stageIds) if (id >= a && id <= b && check(id) === null) served.add(id);
    // Details of the Union Cross panel: the Union Cross Catalog of this server (multi-pages.js), not the original notice host
    return Object.assign({}, m, { detailUrl: CATALOG_URL,
      stageStartId: padTo(runs.map((r) => r[0])), stageEndId: padTo(runs.map((r) => r[1])), weight: padTo(runs.map((r) => r[2])),
    });
  });

  // stages named by kept rows but not playable (a range may span stages of dropped rows only, so look at the ranges again)
  const leftOut = new Map();
  for (const m of src.multi || []) {
    if (!(m.valid >= 1 && m.valid <= 4)) continue;
    const t = ms(m.startTime);
    if (!(t >= FROM_MS && t < TO_MS)) continue;
    for (let i = 0; i < SLOTS; i++) {
      const a = m.stageStartId[i];
      if (!stageIdSet.has(a)) continue;
      for (const id of stageIds) if (id >= a && id <= m.stageEndId[i] && check(id) !== null) leftOut.set(id, why.get(id));
    }
  }

  for (const id of lost) if (!served.has(id) && !leftOut.has(id)) leftOut.set(id, 'row slots full');
  const servedIds = [...served].sort((a, b) => a - b);
  const multiStage = servedIds.map((id) => stageById.get(id));
  const tmList = src.multiTimemission || [];
  const tmWanted = new Set();
  for (const s of multiStage) {
    for (let i = 0; i < Math.min(s.validTimemission || 0, SLOTS); i++) {
      const a = s.timemissionStartId[i], b = s.timemissionEndId[i];
      for (const tm of tmList) if (tm.timemissionId >= a && tm.timemissionId <= b) tmWanted.add(tm.timemissionId);
    }
  }
  const multiTimemission = tmList.filter((tm) => tmWanted.has(tm.timemissionId));

  // events: one per banner and run of consecutive weeks
  const byBanner = new Map();
  for (const m of multi) {
    const banner = String(m.bannerUrl || '').split('/').pop();
    if (!byBanner.has(banner)) byBanner.set(banner, []);
    byBanner.get(banner).push(m);
  }
  const events = [];
  for (const [banner, list] of byBanner) {
    list.sort((a, b) => ms(a.startTime) - ms(b.startTime) || a.multiId - b.multiId);
    let cur = null;
    for (const m of list) {
      const wk = mondayMs(m.startTime), wkEnd = Math.max(wk, mondayMs(m.endTime));
      if (!cur || wk - cur.last > 7 * DAY) {
        cur = { first: wk, last: wk, end: wk, ev: { eventKey: banner, banner, rows: [], from: '', to: '' } };
        events.push(cur.ev);
      }
      cur.last = Math.max(cur.last, wk);
      cur.end = Math.max(cur.end || 0, wkEnd);
      cur.ev.from = ymd(cur.first);
      cur.ev.to = ymd(cur.end + 6 * DAY);
      cur.ev.rows.push({ multiId: m.multiId, start: m.startTime, end: m.endTime, stageStartId: m.stageStartId.filter(Boolean),
        stageEndId: m.stageEndId.filter(Boolean), weight: m.weight.slice(0, m.stageStartId.filter(Boolean).length), useAp: m.useAp, coinId: m.coinId });
    }
  }
  events.sort((a, b) => a.from.localeCompare(b.from) || a.eventKey.localeCompare(b.eventKey));

  return {
    rows: { multi, multiStage, multiTimemission, multiTalk: src.multiTalk || [] },
    events,
    report: { served: servedIds, leftOut: [...leftOut].sort((a, b) => a[0] - b[0]), slotsFull },
  };
}

function readTable(dir, name) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, name + '.json'), 'utf8'));
  return Array.isArray(j) ? j : j.rows;
}

function mapKeysOf(dir) {
  const keys = new Set();
  let files = [];
  try { files = fs.readdirSync(dir); } catch { /* none */ }
  for (const f of files) { const m = /^mp_stg(\d+)\.bin$/.exec(f); if (m) keys.add(Number(m[1])); }
  return keys;
}

function placeholder(masterDir) {
  const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'recon', 'out', 'master_types_ww431.json'), 'utf8'));
  const blank = (table) => { const r = {}; for (const [f, t] of schema[table]) r[f] = /\[\d+\]$/.test(t) ? [] : t.startsWith('string') ? '' : 0; return r; };
  const multi = [Object.assign(blank('multi'), {
    multiId: 1, coinId: 0, useAp: Number(process.env.KHUX_MULTI_AP || 5), valid: 1,
    stageStartId: [1], stageEndId: [1], weight: [100], bannerUrl: '', detailUrl: CATALOG_URL,
    // I-130: starts before the fake clock's SAFE_FROM so the row is open in every twin month
    startTime: '2016-04-01 00:00:00', endTime: '2030-12-31 23:59:59', boardEndTime: '2030-12-31 23:59:59',
  })];
  const multiStage = [Object.assign(blank('multiStage'), { multiStageId: 1, stageBinId: Number(process.env.KHUX_MULTI_STAGE || 1010), hpFactor: 100 })];
  fs.writeFileSync(path.join(masterDir, 'multi.json'), JSON.stringify(multi));
  fs.writeFileSync(path.join(masterDir, 'multiStage.json'), JSON.stringify(multiStage));
}

function patch(masterDir, gameDir) {
  gameDir = gameDir || path.join(__dirname, 'game_data');
  const srcDir = process.env.KHUX_MULTI_SRC || DEFAULT_SRC;
  fs.mkdirSync(masterDir, { recursive: true });
  fs.mkdirSync(gameDir, { recursive: true });
  const eventsFile = path.join(gameDir, 'multi_events.json');
  const reportFile = path.join(gameDir, 'multi_report.json');
  let src;
  try {
    src = { multi: readTable(srcDir, 'multi'), multiStage: readTable(srcDir, 'multiStage'),
      multiTimemission: readTable(srcDir, 'multiTimemission'), multiTalk: readTable(srcDir, 'multiTalk') };
  } catch (e) {
    console.warn(`multi: ${srcDir} not readable (${e.code || e.message}), placeholder event kept`);
    placeholder(masterDir);
    fs.writeFileSync(eventsFile, JSON.stringify({ events: [], first: FIRST }));
    fs.writeFileSync(reportFile, JSON.stringify({ served: [], leftOut: [] }));
    return null;
  }
  const mapDir = process.env.KHUX_MULTI_MAPS || require('./local-paths').localPath('jp_data', 'multi_stage');
  const mapKeys = mapKeysOf(mapDir);
  if (!mapKeys.size) console.warn(`multi: no map files in ${mapDir}`);
  let enemyIds = new Set();
  try { enemyIds = new Set(readTable(masterDir, 'enemy').map((e) => e.enemyId)); } catch { /* none */ }
  let poi = {};
  try { poi = JSON.parse(fs.readFileSync(path.join(gameDir, 'multi_poi.json'), 'utf8')); } catch { /* none: map check only */ }
  const out = build(src, { mapKeys, enemyIds, poi });
  for (const [name, rows] of Object.entries(out.rows)) fs.writeFileSync(path.join(masterDir, name + '.json'), JSON.stringify(rows));
  fs.writeFileSync(eventsFile, JSON.stringify({ events: out.events, first: FIRST }));
  fs.writeFileSync(reportFile, JSON.stringify(out.report));
  console.log(`multi: ${out.report.served.length} stages served, ${out.report.leftOut.length} left out (report game_data/multi_report.json), ${out.events.length} events`);
  if (out.report.slotsFull.length) console.warn(`multi: ${out.report.slotsFull.length} rows had more than ${SLOTS} stage runs (stages in the report as 'row slots full')`);
  return out;
}

module.exports = { build, patch };
if (require.main === module) patch(process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data'));
