// Dark Road player state and battles (I-327 phases 2-3). The rules are those the offline 5.0.1 client computes locally in
// place of the server (private notes DR_RULES_501.md, «local battle server»): encounters from darkEnemyEncountlist (type 1
// weighted, type 2 sequential), a drop rolled from darkEnemyDropList when an enemy spawns, BP = the per-kill BP the client
// reports (capped by darkMisc 20002), continue = 1 amulet, the boss path moves on to the next openId after a clear, enemy
// books count the kills. Response keys follow the 4.3.1 parsers (DR_PARSERS_431.md).
'use strict';
const darkRes = require('./dark-resource');

const rows = (t) => darkRes.masterRows(t);
const misc = (id, def) => { const r = rows('darkMisc').find((m) => m.miscId === id); return r ? r.value : def; };
const ASSET_KEYS = ['bp', 'key1', 'key2', 'drawTicket', 'amulet', 'shopPoint'];
// reward type -> asset key (5.0.1 processKill: 202/203/204/211/212/221)
const ASSET_OF = { 202: 'bp', 203: 'amulet', 204: 'drawTicket', 211: 'key1', 212: 'key2', 221: 'shopPoint' };

// the Dark state inside the player save (player.dark), filled on first use: darkInitItem cards, empty assets, first boss
function state(d, now) {
  d.asset = d.asset || { bp: 0, key1: 0, key2: 0, drawTicket: 0, amulet: 0, shopPoint: 0 };
  d.level = d.level || 1;
  d.bossOpen = playableOpen(d.bossOpen || 1);
  d.books = d.books || {};
  d.materials = d.materials || [];
  for (const x of d.materials) if (!x.getDatetime) x.getDatetime = now; // the 4.3.1 material parser needs it
  // material equip set 1 (5.0.1 save: {userMaterialEquipId, darkUserMaterialEquipSlots[{slotNumber, userMaterialId}]}); the 4.3.1
  // battle reads the FIRST set with no empty check and looks each non-zero userMaterialId up in the materials (crash on [])
  d.equips = d.equips || [{ userMaterialEquipId: 1, darkUserMaterialEquipSlots: [] }];
  // 5.0.1 user/create: every darkInitItem card (category 201) with userCardId = cardId, enhance 0; deck 1 = 30 slots, the card
  // at slot equipNo (1-based: 1001 @1, 1002 @6, 1003 @11), 0 = empty
  const init = rows('darkInitItem').filter((r) => r.category === 201);
  if (!d.cards || d.cards.some((c) => c.userCardId !== c.cardId)) {
    d.cards = init.map((r) => ({ userCardId: r.itemId, cardId: r.itemId, enhanceCount: 0, getDatetime: now }));
  }
  if (!d.deck) {
    d.deck = new Array(30).fill(0);
    for (const r of init) if (r.equipType === 3 && r.equipNo >= 1 && r.equipNo <= 30) d.deck[r.equipNo - 1] = r.itemId;
  }
  return d;
}

function status(level) {
  const L = Math.min(level, misc(10206, 99));
  const p = rows('darkPlayer').filter((r) => r.lv <= L);
  const sum = (k) => p.reduce((n, r) => n + (r[k] || 0), 0);
  return { level, hp: misc(10201, 100) + sum('hp'), attack: misc(10202, 10) + sum('attack'), defense: misc(10203, 10) + sum('defense'),
    magic: misc(10204, 10) + sum('magicAttack'), resistMagic: misc(10205, 10) + sum('magicDefense') };
}

// the boss path (darkBossStage by openId): main-mission steps (scenarioType 2: openId 2, 6, 12, ... ids 9000100x) need
// darkMainMission, which neither 5.0.1 nor the 4.3.1 APK holds (the Home's Main Mission window crashed on the missing text):
// they count as done, the path moves on to the next battle step (capped by darkMisc 10501)
function playableOpen(open) {
  const byOpen = new Map(rows('darkBossStage').map((r) => [r.openId, r]));
  const cap = misc(10501, 118);
  while (byOpen.get(open) && byOpen.get(open).scenarioType === 2 && open < cap) open++;
  return open;
}

// encounter list of a lead id: the rows from leadId on with the same listId
function encounters(leadId) {
  const all = rows('darkEnemyEncountlist');
  const byId = new Map(all.map((r) => [r.enemyEncountlistId, r]));
  const first = byId.get(leadId);
  const out = [];
  for (let id = leadId; first && byId.get(id) && byId.get(id).listId === first.listId; id++) out.push(byId.get(id));
  return out;
}

function rollDrop(enemyId, rnd) {
  const enemy = rows('darkEnemy').find((e) => e.enemyId === enemyId);
  const drops = rows('darkEnemyDropList');
  const byId = new Map(drops.map((r) => [r.rewardDropId, r]));
  const lead = enemy && byId.get(enemy.droplistLeadId);
  if (!lead) return null;
  const list = [];
  for (let id = enemy.droplistLeadId; byId.get(id) && byId.get(id).tableId === lead.tableId; id++) list.push(byId.get(id));
  const total = list.reduce((n, r) => n + (r.isDeleted ? 0 : r.weight), 0);
  if (total <= 0) return null;
  let x = Math.floor(rnd() * total) + 1;
  for (const r of list) { const w = r.isDeleted ? 0 : r.weight; if (w > 0 && (x -= w) <= 0) return r; }
  return null;
}

function spawn(enemyId, rnd) {
  const drop = rollDrop(enemyId, rnd);
  return { enemyId, dropId: drop ? drop.rewardDropId : 0,
    data: { encountEnemyHash: 'DummyHash', enemyId, enemyType: 0, mapId: 0, bgmBattle: 0,
      darkRewardItem: drop ? { rewardType: drop.rewardType, rewardId: drop.itemId, rewardNum: drop.itemNum } : { rewardType: 1, rewardId: 0, rewardNum: 0 } } };
}

function pick(list, type, s, rnd) {
  if (!list.length) return 50010001; // 5.0.1: a missing row is a Shadow
  if (type === 2) { const r = list[s.cursor % list.length]; s.cursor++; return r.enemyId; }
  const total = list.reduce((n, r) => n + r.weight, 0);
  let x = Math.floor(rnd() * total) + 1;
  for (const r of list) if (r.weight > 0 && (x -= r.weight) <= 0) return r.enemyId;
  return list[0].enemyId;
}

// a kill: the enemy's book +1, its drop into the stage gains
function kill(d, s, e) {
  s.kills = (s.kills || 0) + 1;
  d.books[e.enemyId] = (d.books[e.enemyId] || 0) + 1;
  const drop = e.dropId && rows('darkEnemyDropList').find((r) => r.rewardDropId === e.dropId);
  if (!drop) return;
  if (drop.rewardType === 301 || drop.rewardType === 201 || ASSET_OF[drop.rewardType]) s.dropCount[e.dropId] = (s.dropCount[e.dropId] || 0) + 1;
}

function addMaterial(d, materialId, n, now) {
  const cap = misc(10401, 999999);
  const m = d.materials.find((x) => x.materialId === materialId);
  if (m) m.number = Math.min(m.number + n, cap);
  else d.materials.push({ userMaterialId: d.materials.reduce((x, y) => Math.max(x, y.userMaterialId), 0) + 1, materialId, number: Math.min(n, cap), getDatetime: now });
}

// stage end (world exit 272/310, boss clear 275): BP from the client's per-kill values, drops paid, state saved
function finish(d, s, bps, now) {
  const killedEnemyBp = Math.min(Math.floor((s.bpSum || 0) + (bps || []).reduce((n, v) => n + (Number(v) || 0), 0)), 2 ** 31 - 1, misc(20002, 999999999));
  d.asset.bp += killedEnemyBp;
  const rewards = [];
  for (const [dropId, count] of Object.entries(s.dropCount || {})) {
    const r = rows('darkEnemyDropList').find((x) => x.rewardDropId === Number(dropId));
    if (!r) continue;
    const n = r.itemNum * count;
    if (r.rewardType === 301) addMaterial(d, r.itemId, n, now);
    else if (ASSET_OF[r.rewardType]) d.asset[ASSET_OF[r.rewardType]] = Math.min(d.asset[ASSET_OF[r.rewardType]] + n, misc(10401, 999999));
    rewards.push({ rewardType: r.rewardType, rewardId: r.itemId, rewardNum: n });
  }
  return { darkRewardItems: rewards, darkUserMaterials: d.materials, darkUserCards: [], darkUserAsset: d.asset, killedEnemyNum: s.kills || 0,
    killedEnemyBp, isUnlockMaterialEquipNumber: 0, pveRewardIds: [], startFloorNum: 0, endFloorNum: 0, allFloorNum: 0, userRank: 0 };
}

// the BP the client reports: boss clear sends one number «bp» (bench 11-12); arrays kept for the world actions (to check)
const killsOf = (b) => (Array.isArray(b && b.bps) ? b.bps : Array.isArray(b && b.killedEnemyBps) ? b.killedEnemyBps : Number.isFinite(b && b.bp) ? [b.bp] : []);

// method, path (lower case, no query), request body, ctx {dark, save, serverTime}, rnd -> response body (without ret) or null
function respond(m, p, b, ctx, rnd = Math.random) {
  const d = ctx.dark;
  if (!d) return null;
  const now = ctx.serverTime();
  state(d, now);
  const save = () => { if (ctx.save) ctx.save(); };
  // boss stage (265 start / 269 continue / 275 clear / 276 retire)
  if (p === '/dark/stage/boss/start') {
    const row = rows('darkBossStage').find((r) => r.openId === d.bossOpen) || rows('darkBossStage').find((r) => r.openId === 1);
    const s = d.session = { kind: 'boss', openId: row ? row.openId : 1, cursor: 0, queue: [], dropCount: {}, kills: 0 };
    const list = row ? encounters(row.enemyListLeadId) : [];
    const n = row && row.validEnemyId ? row.enemyListCount : 0;
    for (let i = 0; i < n; i++) s.queue.push(spawn(pick(list, row.enemyListType, s, rnd), rnd));
    if (row && row.validBossId) {
      if (s.queue.length) s.queue[s.queue.length - 1] = spawn(row.bossId, rnd); else s.queue.push(spawn(row.bossId, rnd));
    }
    save();
    return { darkEnemyData: s.queue.map((e) => e.data), darkEnemyGroupHash: 'DummyGroupHash', darkUserAsset: d.asset };
  }
  if (p === '/dark/stage/boss/continue' || p.startsWith('/dark/stage/world/continue')) {
    if (p.startsWith('/dark/stage/world/continue') && d.session) { for (let i = 0; i < killsOf(b).length && d.session.queue.length; i++) kill(d, d.session, d.session.queue.shift()); d.session.bpSum = (d.session.bpSum || 0) + killsOf(b).reduce((n, v) => n + (Number(v) || 0), 0); }
    d.asset.amulet = Math.max(0, d.asset.amulet - 1);
    save();
    return { darkUserAsset: d.asset };
  }
  if (p === '/dark/stage/boss/clear') {
    const s = d.session || { queue: [], dropCount: {}, kills: 0, openId: d.bossOpen };
    while (s.queue.length) kill(d, s, s.queue.shift());
    const out = finish(d, s, killsOf(b), now);
    if (rows('darkBossStage').some((r) => r.openId === s.openId + 1) && s.openId >= d.bossOpen) d.bossOpen = playableOpen(Math.min(s.openId + 1, misc(10501, 118)));
    d.session = null;
    save();
    return out;
  }
  if (p === '/dark/stage/boss/retire') { d.session = null; save(); return {}; }
  // world stage (264/307 start, 271/308 win, 272/310 exit)
  if (p.startsWith('/dark/stage/world/start')) {
    const w = rows('darkWorldStage').find((r) => r.worldStageId === Number(b && b.worldStageId)) || rows('darkWorldStage').find((r) => r.worldStageId > 999999);
    const s = d.session = { kind: 'world', worldStageId: w ? w.worldStageId : 0, type: w ? w.enemyListType : 1, lead: w ? w.enemyListLeadId : 0, cursor: 0, queue: [], dropCount: {}, kills: 0 };
    const list = encounters(s.lead);
    for (let i = 0; i < 2; i++) s.queue.push(spawn(pick(list, s.type, s, rnd), rnd));
    save();
    return { darkUserAsset: d.asset, darkEnemyData: s.queue.slice(-2).map((e) => e.data) };
  }
  if (p.startsWith('/dark/stage/world/win')) {
    const s = d.session; if (!s) return { darkEnemyData: [] };
    // 5.0.1 world win: each kill reported with its BP (bps[]), summed into the stage total paid at exit
    for (let i = 0; i < Math.max(1, killsOf(b).length) && s.queue.length; i++) kill(d, s, s.queue.shift());
    s.bpSum = (s.bpSum || 0) + killsOf(b).reduce((n, v) => n + (Number(v) || 0), 0);
    const e = spawn(pick(encounters(s.lead), s.type, s, rnd), rnd); s.queue.push(e);
    save();
    return { darkEnemyData: [e.data] };
  }
  if (p.startsWith('/dark/stage/world/exit')) {
    const s = d.session || { queue: [], dropCount: {}, kills: 0 };
    const out = finish(d, s, killsOf(b), now);
    d.session = null; save();
    return out;
  }
  // player data the home reads
  if (m === 'GET' && p === '/dark/user/card') return { darkUserCards: d.cards };
  if (m === 'GET' && p === '/dark/user/deck') return { darkUserDecks: [{ userDeckId: 1, deckCards: d.deck }] };
  if (m === 'GET' && p === '/dark/material') return { darkUserMaterials: d.materials };
  if (p === '/dark/material/equip') {
    if (m !== 'GET' && b && Array.isArray(b.darkUserMaterialEquipSlots)) {
      const have = new Set(d.materials.map((x) => x.userMaterialId));
      d.equips[0].darkUserMaterialEquipSlots = b.darkUserMaterialEquipSlots
        .filter((x) => Number.isInteger(x.slotNumber) && (!x.userMaterialId || have.has(x.userMaterialId)))
        .map((x) => ({ slotNumber: x.slotNumber, userMaterialId: x.userMaterialId || 0 }));
      save();
    }
    return { darkUserMaterialEquips: d.equips };
  }
  if (m === 'GET' && p === '/dark/user') {
    return { darkUser: { userId: 1, userName: String(ctx.userName || ''), nativeTagName: '', isAdult: 1 }, darkUserStatus: status(d.level), darkUserAsset: d.asset,
      darkUserGetBp: { getBpDate: now }, darkStageResumption: { worldStageId: 0, bossStageId: 0, eventStageId: 0, pveStageId: 0 } };
  }
  return null;
}

module.exports = { respond, state, status, playableOpen, encounters, rollDrop };
