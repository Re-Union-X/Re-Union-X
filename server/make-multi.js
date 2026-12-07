#!/usr/bin/env node
// Union Cross (multi) master rows and event index from the original 2021 master (I-056, spec
// docs/superpowers/specs/2026-12-04-union-cross-part1-design.md, notes docs/notes/union_cross.md). Replaces make-multi-tables.js.
// Input: the donated 2021 master tables multi / multiStage / multiTimemission / multiTalk (KHUX_MULTI_SRC, local only, never
// committed) and the JP map files (jp_data/multi_stage/mp_stg<key>.bin). Output:
// - master_data multi, multiStage, multiTimemission, multiTalk (only what can be played);
// - game_data/multi_events.json {events, first} and game_data/multi_report.json {served, leftOut} (generated, git-ignored).
// A stage is served when its map exists (key = stageBinId || multiStageId, a STANDIN_BIN stageBinId ignored; maps: the JP folder
// KHUX_MULTI_MAPS and the WW 2018 folder KHUX_MULTI_WW) and, once game_data/multi_poi.json (the map import of
// recon/tools/import_multi_stages.py, stage_poi.json format {mapKey: {enemies: [{uid, enemyId, reward, map}], chests: [{uid,
// reward, kind, map}]}}) exists: its key was imported (else «map not imported»: a map the import left out is never playable),
// every enemy of its map is in master_data/enemy.json, and every reward row its enemies and chests name exists (the client
// reads it after /multi/create: missing = crash): a master row, else the donor 2021 row (reward.json of the source, appended to
// master_data/reward.json; its medals must be served). Event names: the khuxwiki list of the Union Cross events
// (KHUX_MULTI_WIKI, reference/union_cross/data, local only) by date. The multi rows' bannerUrl is our card of the event
// (/web/multi/img, recon/tools/make_special_banners.py --section multi), never the original host. Without the source the
// old placeholder event stays (Prologue stage, always open, so the Union Cross panel does not crash).
//   node server/make-multi.js   (normally called by make-game-tables.js; then raise KHUX_REVISION)
'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULT_SRC = 'D:/Progetto_Restauro_KH_UX/Reddit Donators/ReLux Team/KHUX_pacchetto_18_11_2026/pkg/server_master';
// the WW 2018 multi_stage files (local only, private; import_multi_stages.py --ww): their keys have a map too
const DEFAULT_WW = 'D:/Progetto_Restauro_KH_UX/private/multi_stage_ww2018';
// multiStageId -> stand-in stageBinId of the ReLux 18-11 master (0 in the earlier ReLux master): another stage's map, never the
// stage's own (user decision A 06-12-2026, never substitute): ignored, the key stays the multiStageId (no original map: «no map»).
// Same list in recon/tools/import_multi_stages.py STANDIN_BIN.
const STANDIN_BIN = new Map([[31008100, 31008600], [31008200, 31008700], [31008901, 31008900], [31008902, 31008900], [31009900, 31004052]]);
const mapKeyOf = (s) => (s.stageBinId && STANDIN_BIN.get(s.multiStageId) !== s.stageBinId ? s.stageBinId : s.multiStageId);
const FIRST = '2017-07-24';
const FROM_MS = Date.UTC(2017, 0, 1);
const TO_MS = Date.UTC(2022, 0, 1);
const DAY = 86400000;
// `valid` of a donor multi row = the number of its stage slots (2..4 from 2017-06-26 on; 5..10 only on the 7 launch events of
// 2017-03-20..06-19, which a 1..4 filter used to drop): every slot of a row with valid 1..SLOTS is read
const SLOTS = 10;
const CATALOG_URL = '/web/multi'; // server.js respondMultiWeb
// the event page of the catalog (multi-pages.js detailHref, server.js respondMultiWeb /web/multi/event/<key>); the exact key, encoded
const eventDetailUrl = (key) => `${CATALOG_URL}/event/${encodeURIComponent(key)}?from=catalog`;
const DEFAULT_WIKI = 'D:/Progetto_Restauro_KH_UX/reference/union_cross/data/khuxwiki_Union_Cross_Quests_wikitext.txt';
const PT_SHIFT = 7 * 3600000; // the wiki dates are Pacific days: a row start in UTC, 7 h back (rows start 07:00 UTC = midnight PDT, 08:00 UTC = 01:00 PST)
const bannerKeyOf = (url) => String(url || '').split('/').pop();
// the card of an event (multi-pages.js serves game_data/multi_img/<trimmed key>.png there)
const cardUrl = (key) => {
  const { BASE, MULTI_IMG_VERSION, imgKey } = require('./multi-pages');
  return `${BASE}/img/v${MULTI_IMG_VERSION}/${encodeURIComponent(imgKey(key))}.png`;
};

// donor (WW 2021) medal ids -> ours: the same id when it names the same medal, else the one medal of ours with that name and rarity
// (on a tie the row whose medalId == imageId, else the normal row: no groupId), as make-events.js itemResolver
function medalMapOf(donorMedals, ourMedals) {
  const ours = new Map(ourMedals.map((m) => [m.medalId, m])), byName = new Map();
  for (const m of ourMedals) {
    const k = `${m.name}|${m.rare}`;
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k).push(m);
  }
  const out = new Map();
  for (const d of donorMedals) {
    const own = ours.get(d.medalId);
    if (own && own.name === d.name && own.rare === d.rare) { out.set(d.medalId, d.medalId); continue; }
    let rows = byName.get(`${d.name}|${d.rare}`) || [];
    if (rows.length > 1) {
      const same = rows.filter((m) => m.medalId === m.imageId);
      rows = same.length ? same : rows.filter((m) => !m.groupId);
    }
    if (rows.length === 1) out.set(d.medalId, rows[0].medalId);
  }
  return out;
}

// khuxwiki «List of Union Cross Events» rows -> [{name, from, to}] (YYYY-MM-DD, Pacific days). A row with one date lasts a week;
// the date may lack its second slash («02/2219»); the name is the banner file's without «Union Cross - » and « banner KHUX».
function wikiPeriods(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^\|\[\[File:(.+?) banner KHUX\.png[^\]]*\]\]\|\|(.*)$/.exec(line);
    if (!m) continue;
    const d = [...m[2].matchAll(/(\d\d)\/(\d\d)\/?(\d\d)\b/g)].slice(0, 2).map((x) => `20${x[3]}-${x[1]}-${x[2]}`);
    if (!d.length) continue;
    const to = d[1] || ymd(Date.parse(`${d[0]}T00:00:00Z`) + 6 * DAY);
    out.push({ name: m[1].replace(/^Union Cross - /, '').trim(), from: d[0], to });
  }
  return out;
}

const ms = (t) => Date.parse(String(t).replace(' ', 'T') + 'Z');
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const mondayMs = (t) => { const d = new Date(Math.floor(ms(t) / DAY) * DAY); return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY; };
const padTo = (a) => a.concat(Array(SLOTS - a.length).fill(0));

// An Expert banner («Beat the Challenge Boss», the Bonus Time rooms): every stage range of its rows starts at a stage id ending
// in 50..99 (31002050, 31002250 ...); the normal rooms of the same event end in 00..49 (31002000, 31002200)
const isExpert = (e) => (e.rows || []).length > 0 && e.rows.every((r) => (r.stageStartId || []).length > 0 && r.stageStartId.every((a) => a % 100 >= 50));

// One event per original event (user 07-12, Union Cross Catalog «doubles»): the original showed one banner at a time and switched
// it during the day (the Expert banner in the Bonus Time half hours, the 2017 daily banners one day each), so one event had
// several banners. Banners merge when they have the same wiki name, share a coin (rows with coin 0 count as any: the first row
// of a run pays none) and their rows overlap or touch (one day apart at most). Unnamed events never merge. The merged event keeps
// every row (sorted by start), its key is the main banner's (the earliest non-Expert one, else the earliest), `banners` lists
// every banner key (main first, then by first start) and `expert` the Expert ones; from / to span them all. A save keeping a
// merged-away key resolves through `banners` (multi-pages.js makeKeep).
function mergeBanners(events) {
  const msOf = (s) => Date.parse(String(s).replace(' ', 'T') + 'Z');
  const span = (e) => [Math.min(...e.rows.map((r) => msOf(r.start))), Math.max(...e.rows.map((r) => msOf(r.end)))];
  const coins = (e) => new Set(e.rows.map((r) => r.coinId).filter(Boolean).map(String));
  const groups = [];
  for (const e of [...events].filter((x) => (x.rows || []).length).sort((a, b) => span(a)[0] - span(b)[0] || a.eventKey.localeCompare(b.eventKey))) {
    const [s, x] = span(e), c = coins(e);
    const g = e.name ? groups.find((list) => list[0].name === e.name && list.some((o) => {
      const [os, ox] = span(o), oc = coins(o);
      const share = !c.size || !oc.size || [...c].some((k) => oc.has(k));
      return share && s <= ox + DAY && os <= x + DAY;
    })) : null;
    if (g) g.push(e); else groups.push([e]);
  }
  const out = groups.map((list) => {
    if (list.length === 1) return list[0];
    const first = (e) => span(e)[0];
    const main = list.filter((e) => !isExpert(e)).sort((a, b) => first(a) - first(b))[0] || list[0];
    const rest = list.filter((e) => e !== main).sort((a, b) => first(a) - first(b) || a.eventKey.localeCompare(b.eventKey));
    // each row remembers its banner (the event page tells when each banner shows and what its rooms drop, user 07-12)
    const rows = list.flatMap((e) => e.rows.map((r) => Object.assign({}, r, { banner: e.eventKey }))).sort((a, b) => msOf(a.start) - msOf(b.start) || a.multiId - b.multiId);
    return Object.assign({}, main, {
      rows,
      from: list.map((e) => e.from).sort()[0],
      to: list.map((e) => e.to).sort().pop(),
      banners: [main.eventKey, ...rest.map((e) => e.eventKey)],
      expert: list.filter(isExpert).map((e) => e.eventKey),
    });
  });
  // events with no rows (none today) keep their place
  for (const e of events) if (!(e.rows || []).length) out.push(e);
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.eventKey.localeCompare(b.eventKey));
}

function build(src, have) {
  const stageList = (src.multiStage || []).slice().sort((a, b) => a.multiStageId - b.multiStageId);
  const stageIds = stageList.map((s) => s.multiStageId);
  const stageIdSet = new Set(stageIds);
  const stageById = new Map(stageList.map((s) => [s.multiStageId, s]));
  const poi = have.poi || null; // null: no map import yet, the map file is enough
  const rewardIds = have.rewardIds || null, donorRewards = have.donorRewards || new Map();
  // donor (WW) medal id -> ours or null (medalMapOf); else the id must be ours as it is (medalIds); neither: no check
  const medalOf = have.medalOf || (have.medalIds ? (id) => (have.medalIds.has(id) ? id : null) : null);
  const why = new Map(); // stageId -> reason, or null when playable
  const rewardsOf = (p) => [...new Set([...(p.enemies || []), ...(p.chests || [])].map((x) => x.reward))].sort((a, b) => a - b);
  const rewardWhy = (p) => {
    if (!rewardIds) return null;
    const ids = rewardsOf(p).filter((id) => !rewardIds.has(id));
    const lost = ids.filter((id) => !donorRewards.has(id));
    if (lost.length) return `reward rows missing: ${lost.join(', ')}`;
    for (const id of ids) {
      const r = donorRewards.get(id);
      for (let i = 0; i < (r.validReward || 0); i++) {
        if (r.type[i] === 3 && medalOf && medalOf(r.id[i]) === null) return `reward ${id}: medal ${r.id[i]} not served`;
      }
    }
    return null;
  };
  const check = (id) => {
    if (why.has(id)) return why.get(id);
    const s = stageById.get(id);
    const key = mapKeyOf(s);
    let r = null;
    if (!have.mapKeys.has(key)) r = 'no map';
    else if (poi && !poi[key]) r = 'map not imported';
    else if (poi) {
      const bad = (poi[key].enemies || []).find((e) => !have.enemyIds.has(e.enemyId));
      r = bad ? `enemy ${bad.enemyId} missing` : rewardWhy(poi[key]);
    }
    why.set(id, r);
    return r;
  };

  const rows = [];
  const slotsFull = [], lost = new Set();
  for (const m of src.multi || []) {
    if (!(m.valid >= 1 && m.valid <= SLOTS)) continue;
    const t = ms(m.startTime);
    if (!(t >= FROM_MS && t < TO_MS)) continue;
    const runs = []; // [startId, endId, weight]
    for (let i = 0; i < SLOTS; i++) {
      const a = m.stageStartId[i];
      if (!stageIdSet.has(a)) continue;
      const b = m.stageEndId[i] || a; // end 0: the start stage only (launch rows 2017-03-20 / 04-12, slot 17040600)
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
    // Details of the Union Cross panel: this server's catalog (set to the event page below once the events are known), not the original host
    return Object.assign({}, m, { detailUrl: CATALOG_URL, bannerUrl: cardUrl(bannerKeyOf(m.bannerUrl)),
      stageStartId: padTo(runs.map((r) => r[0])), stageEndId: padTo(runs.map((r) => r[1])), weight: padTo(runs.map((r) => r[2])),
    });
  });

  // stages named by kept rows but not playable (a range may span stages of dropped rows only, so look at the ranges again)
  const leftOut = new Map();
  for (const m of src.multi || []) {
    if (!(m.valid >= 1 && m.valid <= SLOTS)) continue;
    const t = ms(m.startTime);
    if (!(t >= FROM_MS && t < TO_MS)) continue;
    for (let i = 0; i < SLOTS; i++) {
      const a = m.stageStartId[i];
      if (!stageIdSet.has(a)) continue;
      const b = m.stageEndId[i] || a;
      for (const id of stageIds) if (id >= a && id <= b && check(id) !== null) leftOut.set(id, why.get(id));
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
  const srcBanner = new Map(rows.map(({ m }) => [m.multiId, bannerKeyOf(m.bannerUrl)]));
  for (const m of multi) {
    const banner = srcBanner.get(m.multiId);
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
  // name: the wiki period that overlaps the event's rows (Pacific days, first start .. last end) the most days; ties: the later period.
  // User 07-12: by the first start day alone, «Get Final Fantasy Booster» (wiki from 2018-02-23; rows from 2018-02-22 PT, as its banner
  // «2/22 5:00 PM») took the name of the period still open that day, «Heart-Shaped Sunglasses, Booster (Final Form Sora)»
  const DAYMS = 86400000;
  for (const e of events) {
    const day = ymd(Math.min(...e.rows.map((r) => ms(r.start))) - PT_SHIFT);
    // rows end at hh:59:59 UTC just before a Pacific midnight (07:59:59 in winter, 06:59:59 in summer): one hour more back keeps the
    // end on its own Pacific day in both seasons («Union Cross 17» 2020-12-29..12-31 would otherwise count a day of «Vs ... Xigbar»)
    const last = ymd(Math.max(...e.rows.map((r) => ms(r.end))) - PT_SHIFT - 3600000);
    const overlap = (p) => Math.max(0, (Date.parse(p.to < last ? p.to : last) - Date.parse(p.from > day ? p.from : day)) / DAYMS + 1);
    let hit = (have.wiki || []).map((p) => ({ p, n: overlap(p) })).filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || b.p.from.localeCompare(a.p.from)).map((x) => x.p)[0];
    // none (the first launch row starts 2017-03-20, the wiki period of «Union Cross β Ver» 2017-04-06): the earliest period that
    // starts inside the event's first row
    if (!hit) {
      const r0 = e.rows.slice().sort((a, b) => ms(a.start) - ms(b.start))[0], endDay = ymd(ms(r0.end) - PT_SHIFT);
      hit = (have.wiki || []).filter((p) => day <= p.from && p.from <= endDay).sort((a, b) => a.from.localeCompare(b.from))[0];
    }
    if (hit) e.name = hit.name;
  }
  // one event per original event, not per banner (user 07-12): its normal and Expert banners, or its daily banners, become one
  // event that keeps every row (mergeBanners)
  const merged = mergeBanners(events);
  events.length = 0;
  events.push(...merged);
  // Details of the Union Cross panel (user 07-12): the page of the event the row belongs to, inside the Union Cross Catalog (BACK to
  // it), not the catalog itself; a row of no event keeps the catalog
  const eventOfRow = new Map();
  for (const e of events) for (const r of e.rows || []) eventOfRow.set(r.multiId, e.eventKey);
  for (const m of multi) if (eventOfRow.has(m.multiId)) m.detailUrl = eventDetailUrl(eventOfRow.get(m.multiId));

  // reward rows of the served stages that the master lacks: the donor rows, arrays cut to validReward (junk tails in the donor)
  const rewardRows = [];
  if (poi && rewardIds) {
    const need = new Set();
    for (const s of multiStage) for (const id of rewardsOf(poi[mapKeyOf(s)] || {})) if (!rewardIds.has(id)) need.add(id);
    for (const id of [...need].sort((a, b) => a - b)) {
      const r = donorRewards.get(id), n = r.validReward || 0, cut = {};
      for (const [k, v] of Object.entries(r)) cut[k] = Array.isArray(v) ? v.slice(0, n) : v;
      if (medalOf) cut.id = cut.id.map((x, i) => (cut.type[i] === 3 ? medalOf(x) : x));
      rewardRows.push(cut);
    }
  }

  return {
    rows: { multi, multiStage, multiTimemission, multiTalk: src.multiTalk || [] },
    events,
    rewardRows,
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
  for (const k of mapKeysOf(process.env.KHUX_MULTI_WW || DEFAULT_WW)) mapKeys.add(k);
  if (!mapKeys.size) console.warn(`multi: no map files in ${mapDir}`);
  let enemyIds = new Set();
  try { enemyIds = new Set(readTable(masterDir, 'enemy').map((e) => e.enemyId)); } catch { /* none */ }
  let poi = null;
  try { poi = JSON.parse(fs.readFileSync(path.join(gameDir, 'multi_poi.json'), 'utf8')); } catch { console.warn('multi: game_data/multi_poi.json absent (recon/tools/import_multi_stages.py): map files only, no enemy / reward check'); }
  let reward = [], donorRewards = new Map(), medalIds = null, wiki = [];
  try { reward = readTable(masterDir, 'reward'); } catch { /* none */ }
  try { donorRewards = new Map(readTable(srcDir, 'reward').map((r) => [r.rewardId, r])); } catch { console.warn(`multi: ${srcDir}/reward.json not readable: stages whose reward rows the master lacks are left out`); }
  let medalOf = null;
  try {
    const ours = readTable(masterDir, 'medal');
    medalIds = new Set(ours.map((r) => r.medalId));
    let donorMedals = [];
    try { donorMedals = readTable(srcDir, 'medal'); } catch { /* none: ids must be ours */ }
    const map = medalMapOf(donorMedals, ours);
    medalOf = (id) => (map.has(id) ? map.get(id) : medalIds.has(id) ? id : null);
  } catch { /* no medal table */ }
  const wikiFile = process.env.KHUX_MULTI_WIKI || DEFAULT_WIKI;
  try { wiki = wikiPeriods(fs.readFileSync(wikiFile, 'utf8')); } catch { console.warn(`multi: ${wikiFile} not readable, events without names`); }
  const rewardIds = new Set(reward.map((r) => r.rewardId));
  const out = build(src, { mapKeys, enemyIds, poi, rewardIds, donorRewards, medalIds, medalOf, wiki });
  for (const [name, rows] of Object.entries(out.rows)) fs.writeFileSync(path.join(masterDir, name + '.json'), JSON.stringify(rows));
  if (out.rewardRows.length) fs.writeFileSync(path.join(masterDir, 'reward.json'), JSON.stringify([...reward, ...out.rewardRows]));
  fs.writeFileSync(eventsFile, JSON.stringify({ events: out.events, first: FIRST }));
  fs.writeFileSync(reportFile, JSON.stringify(out.report));
  const named = out.events.filter((e) => e.name).length;
  console.log(`multi: ${out.report.served.length} stages served, ${out.report.leftOut.length} left out (report game_data/multi_report.json), ${out.events.length} events (${named} named), ${out.rewardRows.length} donor reward rows`);
  if (out.report.slotsFull.length) console.warn(`multi: ${out.report.slotsFull.length} rows had more than ${SLOTS} stage runs (stages in the report as 'row slots full')`);
  return out;
}

module.exports = { build, patch, wikiPeriods, medalMapOf, mapKeyOf, mergeBanners, isExpert, STANDIN_BIN };
if (require.main === module) patch(process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data'));
