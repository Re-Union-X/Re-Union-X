#!/usr/bin/env node
// Cross Boards (Union Cross Part 2, spec docs/superpowers/specs/2026-12-06-union-cross-part2-cross-boards-design.md): the
// original type-9 rows sphere / sphereArray / sphereMasu of the donated 2021 master, and game_data/multi_boards.json.
// Inputs (private, local only, never committed; read through env with these defaults):
// - KHUX_MULTI_BOARDS_SRC: the donated master folder (sphere, sphereArray, sphereMasu; medal and emblem for the name checks);
// - KHUX_CROSS_BOARDS: the board -> coin table of the private builder (Task 1): {coins: {"<coinId>" | "event:<key>": [boardId]},
//   weekCoin: {"YYYY-MM-DD": coin}, eventCoin: {"<eventKey>": coin}, unassigned, judgements}.
// Rows:
// - Only the boards listed in `coins` get rows; each one gets its sphere row and its sphereArray / sphereMasu rows, copied as they
//   are (original ids 2900001..2911102, arryId / masuId, layout, costs, rewards), with detailUrl "" (no detail popup) and price 0.
//   As in the original, boards share layouts and cells (83 arryIds, 88 masuIds are used by more than one board): a shared row is
//   written once, so a masu row's own sphereBoardId names only the first board of it (look rows up by board.masuId). A collision
//   with a row of our master stops the build.
// - Every reward cell must pay something of ours: 2 Jewels and the tickets need no row (40 = the Draw Ticket of Nov. 2020 on, written as 41: I-595); 3 medal,
//   5 material, 7 title, 20 / 23 avatar part, 31 chat phrase (multiTalk talkId), 33 Spirit part, 34 Booster (game_data/boosters.json)
//   need the id in our table of that kind. A Booster whose record has the label boosterGroupDeduced (its medal group deduced from
//   the original notice / khuxwiki, user 06-12: FINAL FANTASY, Organization XIII) gives its board that label (Notice line).
//   Resolutions that change an id, each a board label:
//   medalByName (a donor medal id we lack: our one medal of that name and rarity, copies excluded, as make-events / event-boards),
//   boosterIdByName (a Booster id we did not build: a built copy of the same name, each donor id its own copy, as raid-boards),
//   ticketByBoardName (41: the currency named by the board, Holiday Draw Ticket / Spooky Cookie / Moogle Points, else Draw
//   Ticket; the original had one currency renamed by the event, ours are separate currencies: gacha.js TICKET_CURRENCIES), unless
//   multi_boards_config.json `ticketByBoard` ({"<boardId>": {ticket, why}}) names the currency of that board (label ticketByBoard;
//   06-12: the «Completion Rewards» boards of February 2021 paid Moogle Points, as their notices say). Boards sharing one masu row
//   must resolve to the same ticket, else the build stops (an override never changes the cell of another board silently).
// - Anything else stops the build with the list of board / cell / reward, unless multi_boards_config.json `standIn` declares the
//   reward ({"<sel>:<id>": {sel, id, value?, why}}): then the cell pays that existing item, the board gets the label boardStandIn
//   and the report lists it (for the Notice line). Never silent.
// - multi_boards_config.json `heldBoards` ({"<boardId>": reason}): boards not handed out (no rows, out of `coins`), listed in
//   report.held (06-12: the FINAL FANTASY, Organization XIII and 7★ R Booster boards were held until their Booster groups were
//   settled; served since fix 2 of 06-12, the list is empty).
// - multi_boards_config.json `attachBoards` ([{boards, toCoin, eventKey, eventName, fromCoin, theme, from, to, why}], user 07-12, I-399):
//   the boards of the original weeks whose every stage lost its map (no event of those weeks is served, so their coin is never
//   shown) are appended to the coin of the nearest served event (`toCoin`, after its own boards) {not original}. Each gets the label
//   attachedBoard and report.attached lists the groups (the Union Cross notice). A board already in a coin, missing from the
//   source, or a `toCoin` that is not a served coin stops the build.
// - Chat phrases (type 31, user 06-12 «like the original»): talkStart = the multiTalk phrases of our master that no type-9 board of
//   the source pays (talkIds 1-20, the starting set, never a reward, and the 16 phrases on no board): the phrases a player has from
//   the start; every other phrase is unlocked by buying its cell (multi.js talk).
// game_data/multi_boards.json = {coins, weekCoin, eventCoin, openAfter: {boardId: openParam} (openId 5: opens when board openParam is
// complete), labels: {boardId: [label]}, talkStart: [talkId], report}.
// Run by make-game-tables.js (patch) after the Boosters and avatar boards, before the reward medal renumbering.
//   node server/make-multi-boards.js [master folder]
'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULT_SRC = 'D:/Progetto_Restauro_KH_UX/Reddit Donators/ReLux Team/KHUX_pacchetto_18_11_2026/pkg/server_master';
const DEFAULT_TABLE = 'D:/Progetto_Restauro_KH_UX/private/events/uc_boards/cross_boards.json';
const CONFIG_FILE = process.env.KHUX_MULTI_BOARDS_CONFIG || path.join(__dirname, 'multi_boards_config.json');
const TYPE = 9, ID_MIN = 2900001, ID_MAX = 2911102;
const MASU = 23;
const ID_FREE = new Set([2]); // Jewels
const TABLE_OF = { 3: 'medal', 5: 'material', 7: 'title', 20: 'avatarParts', 23: 'avatarParts', 31: 'multiTalk', 33: 'petParts' };
const KEY_OF = { medal: 'medalId', material: 'materialId', title: 'titleId', avatarParts: 'avatarPartsId', multiTalk: 'talkId', petParts: 'petPartsId' };
// 41: rewardId = index of gacha.js TICKET_CURRENCIES, by the board name
const TICKET_BOARDS = [[/holiday draw ticket/i, 1], [/spooky cookie/i, 2], [/moogle point/i, 3]];

const ticketOf = (boardName) => (TICKET_BOARDS.find(([re]) => re.test(String(boardName || ''))) || [null, 0])[1];
const TICKETS = 4; // gacha.js TICKET_CURRENCIES: draw, holiday, spooky, moogle

// rows: donor {sphere, sphereArray, sphereMasu} (type 9 rows and theirs); master: our tables (also sphere* for the collision check);
// boosters: game_data/boosters.json; donorMedals / donorBoosters: the donor medal and emblem tables (name checks); config: standIn
function buildMultiBoards({ table, rows, master, boosters = null, donorMedals = [], donorBoosters = [], config = {} }) {
  const sphereOf = new Map(rows.sphere.filter((r) => r.type === TYPE).map((r) => [r.sphereBoardId, r]));
  const arrayOf = new Map(rows.sphereArray.map((r) => [r.arryId, r]));
  const masuOf = new Map(rows.sphereMasu.map((r) => [r.masuId, r]));
  const ids = {};
  for (const [t, k] of Object.entries(KEY_OF)) ids[t] = new Set((master[t] || []).map((r) => r[k]));
  const ourMedal = new Map((master.medal || []).map((r) => [r.medalId, r]));
  const donorMedal = new Map(donorMedals.map((r) => [r.medalId, r]));
  const donorBooster = new Map(donorBoosters.map((r) => [r.emblemId, r]));
  const boosterIds = new Set(Object.keys((boosters && boosters.byId) || {}).map(Number));
  const groupDeduced = (id) => ((((boosters && boosters.byId) || {})[id] || {}).labels || []).includes('boosterGroupDeduced');
  const boosterByName = (boosters && boosters.byName) || {};
  const medalByName = new Map();
  for (const m of master.medal || []) {
    if (m.groupId && m.groupId !== m.medalId) continue; // a copy (boosted, trait) of another row
    const k = `${m.rare}|${m.name}`;
    (medalByName.get(k) || medalByName.set(k, []).get(k)).push(m);
  }
  const boosterCopy = new Map(), copiesUsed = new Map();
  const standIn = config.standIn || {};
  const ticketByBoard = config.ticketByBoard || {};
  // the ticket currency of a board's type-41 cells: the config override, else the board name
  const ticketFor = (s) => (String(s.sphereBoardId) in ticketByBoard ? Number(ticketByBoard[s.sphereBoardId].ticket) : ticketOf(s.boardName));

  // {sel, id, value, label?} or {why}
  function resolve(sel, id, value, s) {
    if (ID_FREE.has(sel)) return { sel, id, value };
    // I-595: the boards with type 40 cells are all of Nov. 2020 - Feb. 2021, when that code was the Draw Ticket (ticket-codes.js; their
    // names, cards and banners say «Draw Ticket»), not the Platinum Ticket it is for us
    if (sel === 40) return { sel: 41, id: ticketFor(s), value };
    if (sel === 41) {
      const t = ticketFor(s);
      return { sel, id: t, value, ...(String(s.sphereBoardId) in ticketByBoard ? { label: 'ticketByBoard' } : t !== id ? { label: 'ticketByBoardName' } : {}) };
    }
    if (sel === 3) {
      const own = ourMedal.get(id), d = donorMedal.get(id);
      if (own && (!d || (d.name === own.name && Number(d.rare) === Number(own.rare)))) return { sel, id, value };
      if (!d) return { why: 'medal not in our master nor in the donor medal table' };
      const hits = medalByName.get(`${d.rare}|${d.name}`) || [];
      if (hits.length !== 1) return { why: `medal «${d.name}» ${d.rare}★: ${hits.length} rows of ours match` };
      return { sel, id: hits[0].medalId, value, label: 'medalByName' };
    }
    if (sel === 34) {
      if (boosterIds.has(id)) return { sel, id, value, ...(groupDeduced(id) ? { label: 'boosterGroupDeduced' } : {}) };
      if (boosterCopy.has(id)) return { sel, id: boosterCopy.get(id), value, label: 'boosterIdByName' };
      const d = donorBooster.get(id);
      if (!d) return { why: 'Booster not built and not in the donor emblem table' };
      const copies = boosterByName[d.name] || [], k = copiesUsed.get(d.name) || 0;
      if (k >= copies.length) return { why: `Booster «${d.name}»: ${copies.length ? `only ${copies.length} built copies` : 'not built'}` };
      copiesUsed.set(d.name, k + 1);
      boosterCopy.set(id, copies[k]);
      return { sel, id: copies[k], value, label: 'boosterIdByName' };
    }
    const t = TABLE_OF[sel];
    if (!t) return { why: `no item type for rewardSelect ${sel}` };
    return ids[t].has(id) ? { sel, id, value } : { why: `no ${t} row ${id}` };
  }

  // collisions with our master (rows of this generator from an earlier run are expected to be removed by the caller)
  const taken = {
    sphere: new Set((master.sphere || []).map((r) => r.sphereBoardId)),
    sphereArray: new Set((master.sphereArray || []).map((r) => r.arryId)),
    sphereMasu: new Set((master.sphereMasu || []).map((r) => r.masuId)),
  };
  const out = { sphere: [], sphereArray: [], sphereMasu: [], coins: {}, weekCoin: table.weekCoin || {}, eventCoin: table.eventCoin || {},
    openAfter: {}, labels: {} };
  const report = { boards: 0, cellsBySelect: {}, completionBySelect: {}, labelCounts: {}, medalByName: [], boosterIdByName: [], ticketByBoardName: [], ticketByBoard: [],
    boosterGroupDeduced: [], standIn: [], held: [], notInCoins: [], attached: [] };
  const problems = [];
  const inCoins = new Set(), heldIds = new Set();
  const heldBoards = config.heldBoards || {};
  for (const [coin, list] of Object.entries(table.coins || {})) {
    out.coins[coin] = list.filter((id) => !(String(id) in heldBoards));
    if (!out.coins[coin].length) delete out.coins[coin];
    for (const id of list) {
      if (String(id) in heldBoards) { heldIds.add(id); report.held.push({ board: id, coin, why: String(heldBoards[id]) }); continue; }
      if (inCoins.has(id)) problems.push(`board ${id}: listed twice in coins`);
      inCoins.add(id);
    }
  }
  // boards of the weeks with no served event, appended to the coin of the nearest served event (attachBoards)
  const attachedTo = new Map();
  for (const a of config.attachBoards || []) {
    const to = String(a.toCoin), list = (a.boards || []).map(Number);
    if (!out.coins[to]) { problems.push(`attachBoards ${a.eventKey}: toCoin ${to} is not a served coin`); continue; }
    if (!list.length) problems.push(`attachBoards ${a.eventKey}: no boards`);
    for (const id of list) {
      if (!sphereOf.has(id)) { problems.push(`board ${id}: in attachBoards but not a type-${TYPE} row of the source`); continue; }
      if (inCoins.has(id)) { problems.push(`board ${id}: in attachBoards but already in a coin`); continue; }
      out.coins[to].push(id);
      inCoins.add(id);
      attachedTo.set(id, to);
    }
    report.attached.push({ eventKey: a.eventKey, eventName: a.eventName, toCoin: to, fromCoin: String(a.fromCoin || ''), theme: a.theme || '',
      from: a.from || '', to: a.to || '', boards: list.length });
  }
  for (const [id, o] of Object.entries(ticketByBoard)) {
    const t = Number(o && o.ticket);
    if (!(Number.isInteger(t) && t >= 0 && t < TICKETS)) problems.push(`board ${id}: ticketByBoard ticket ${o && o.ticket} is not 0..${TICKETS - 1}`);
    if (!inCoins.has(Number(id))) problems.push(`board ${id}: in ticketByBoard but not handed out`);
    else if (!(sphereOf.get(Number(id)) && (masuOf.get(sphereOf.get(Number(id)).masuId) || { rewardSelect: [] }).rewardSelect.includes(41))) problems.push(`board ${id}: in ticketByBoard but has no ticket (41) cell`);
  }
  const masuDone = new Map(), arryDone = new Set();
  const pushBoard = (s, a, masu, labels) => {
    const id = s.sphereBoardId;
    out.sphere.push({ ...s, detailUrl: '', price: 0 });
    if (!arryDone.has(s.arryId)) { arryDone.add(s.arryId); out.sphereArray.push(JSON.parse(JSON.stringify(a))); }
    if (masu) out.sphereMasu.push(masu);
    if (s.openId === 5) {
      out.openAfter[id] = s.openParam;
      if (!inCoins.has(s.openParam)) problems.push(`board ${id}: opens after ${s.openParam}, which is in no coin`);
    }
    const all = new Set(labels);
    if (attachedTo.has(id)) all.add('attachedBoard');
    if (all.size) {
      out.labels[id] = [...all].sort();
      for (const l of all) report.labelCounts[l] = (report.labelCounts[l] || 0) + 1;
    }
  };
  for (const id of [...inCoins].sort((a, b) => a - b)) {
    const s = sphereOf.get(id);
    if (!s) { problems.push(`board ${id}: not a type-${TYPE} row of the source`); continue; }
    if (id < ID_MIN || id > ID_MAX) problems.push(`board ${id}: outside ${ID_MIN}..${ID_MAX}`);
    const a = arrayOf.get(s.arryId), m = masuOf.get(s.masuId);
    if (!a) problems.push(`board ${id}: no sphereArray row ${s.arryId}`);
    if (!m) problems.push(`board ${id}: no sphereMasu row ${s.masuId}`);
    if (taken.sphere.has(id)) problems.push(`board ${id}: sphereBoardId already in our master`);
    if (taken.sphereArray.has(s.arryId)) problems.push(`board ${id}: arryId ${s.arryId} already in our master`);
    if (taken.sphereMasu.has(s.masuId)) problems.push(`board ${id}: masuId ${s.masuId} already in our master`);
    if (!a || !m) continue;
    // boards may share their layout (arryId) and their cells (masuId), as in the original: each shared row is emitted and
    // resolved once, every board sharing it gets its labels
    const done = masuDone.get(s.masuId);
    if (done) {
      if (done.ticket !== ticketFor(s) && done.masu.rewardSelect.includes(41)) problems.push(`board ${id}: shares masu ${s.masuId} with board ${done.board}, whose ticket (name or ticketByBoard) is another one`);
      pushBoard(s, a, null, done.labels);
      continue;
    }
    const masu = JSON.parse(JSON.stringify(m));
    const labels = new Set();
    for (let i = 0; i < MASU; i++) {
      const sel = masu.rewardSelect[i], rid = masu.rewardId[i], value = masu.rewardValue[i];
      if (!sel) continue;
      const by = i === MASU - 1 ? report.completionBySelect : report.cellsBySelect;
      by[sel] = (by[sel] || 0) + 1;
      let r = resolve(sel, rid, value, s);
      if (r.why) {
        const decl = standIn[`${sel}:${rid}`];
        if (!decl) { problems.push(`board ${id} cell ${i}: rewardSelect ${sel} id ${rid}: ${r.why}`); continue; }
        const v = resolve(Number(decl.sel), Number(decl.id), decl.value ?? value, s);
        if (v.why || v.label) { problems.push(`board ${id} cell ${i}: stand-in ${decl.sel}:${decl.id} for ${sel}:${rid} does not resolve as it is (${v.why || v.label})`); continue; }
        r = { ...v, label: 'boardStandIn' };
        report.standIn.push({ board: id, cell: i, from: `${sel}:${rid}`, to: `${v.sel}:${v.id}`, why: decl.why || '' });
      } else if (r.label) report[r.label].push({ board: id, cell: i, from: `${sel}:${rid}`, to: `${r.sel}:${r.id}` });
      if (r.label) labels.add(r.label);
      masu.rewardSelect[i] = r.sel;
      masu.rewardId[i] = r.id;
      masu.rewardValue[i] = r.value;
    }
    masuDone.set(s.masuId, { board: id, masu, labels, ticket: ticketFor(s) });
    pushBoard(s, a, masu, labels);
  }
  for (const id of Object.keys(heldBoards).map(Number)) if (!heldIds.has(id)) problems.push(`board ${id}: in heldBoards but in no coin`);
  if (problems.length) {
    throw new Error(`multi boards: ${problems.length} problem(s) (resolve them, or declare the reward in standIn of multi_boards_config.json):\n  ${problems.join('\n  ')}`);
  }
  report.boards = out.sphere.length;
  report.notInCoins = [...sphereOf.keys()].filter((id) => !inCoins.has(id)).sort((a, b) => a - b);
  // chat phrases: on a type-9 board of the source (any, handed out or not) = unlocked by its cell; the rest = the starting set
  const talkOnBoard = new Set(), talkServed = new Set();
  const servedMasu = new Set(out.sphere.map((x) => x.masuId));
  for (const s of sphereOf.values()) {
    const m = masuOf.get(s.masuId);
    if (!m) continue;
    m.rewardSelect.forEach((sel, i) => { if (sel === 31) { talkOnBoard.add(m.rewardId[i]); if (servedMasu.has(m.masuId)) talkServed.add(m.rewardId[i]); } });
  }
  const talkIds = (master.multiTalk || []).map((r) => r.talkId).sort((a, b) => a - b);
  out.talkStart = talkIds.filter((id) => !talkOnBoard.has(id));
  report.talk = { phrases: talkIds.length, start: out.talkStart.length, onServedBoards: talkIds.filter((id) => talkServed.has(id)).length,
    onlyOnBoardsNotServed: talkIds.filter((id) => talkOnBoard.has(id) && !talkServed.has(id)).length };
  out.report = report;
  return out;
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
function readTable(dir, name) {
  const j = readJson(path.join(dir, name + '.json'));
  return Array.isArray(j) ? j : j.rows;
}
const readOr = (f, dflt) => { try { return readJson(f); } catch { return dflt; } };

// the inputs of buildMultiBoards from the files (throws when the source or the table is missing)
function loadInputs({ masterDir, gameDir, src = process.env.KHUX_MULTI_BOARDS_SRC || DEFAULT_SRC, tableFile = process.env.KHUX_CROSS_BOARDS || DEFAULT_TABLE, configFile = CONFIG_FILE }) {
  const table = readJson(tableFile);
  const sphere = readTable(src, 'sphere').filter((r) => r.type === TYPE);
  const arryIds = new Set(sphere.map((r) => r.arryId)), masuIds = new Set(sphere.map((r) => r.masuId));
  const rows = { sphere, sphereArray: readTable(src, 'sphereArray').filter((r) => arryIds.has(r.arryId)),
    sphereMasu: readTable(src, 'sphereMasu').filter((r) => masuIds.has(r.masuId)) };
  const master = {};
  for (const t of ['medal', 'material', 'title', 'avatarParts', 'multiTalk', 'petParts', 'sphere', 'sphereArray', 'sphereMasu']) {
    try { master[t] = readTable(masterDir, t); } catch { master[t] = []; }
  }
  const inRange = (id) => id >= ID_MIN && id <= ID_MAX;
  // our own rows of an earlier run (type-9 boards in the range and their array / masu rows) do not collide
  const prev = master.sphere.filter((r) => r.type === TYPE && inRange(r.sphereBoardId));
  const prevArry = new Set(prev.map((r) => r.arryId)), prevMasu = new Set(prev.map((r) => r.masuId));
  master.sphere = master.sphere.filter((r) => !prev.includes(r));
  master.sphereArray = master.sphereArray.filter((r) => !prevArry.has(r.arryId));
  master.sphereMasu = master.sphereMasu.filter((r) => !prevMasu.has(r.masuId));
  let donorMedals = [], donorBoosters = [];
  try { donorMedals = readTable(src, 'medal'); } catch { console.warn(`multi boards: ${src}/medal.json not readable: medal names not checked`); }
  try { donorBoosters = readTable(src, 'emblem'); } catch { console.warn(`multi boards: ${src}/emblem.json not readable: Boosters by id only`); }
  return { table, rows, master, boosters: readOr(path.join(gameDir, 'boosters.json'), null), donorMedals, donorBoosters, config: readOr(configFile, {}) };
}

// in place on a master folder: appends the rows and writes game_data/multi_boards.json. A missing (ENOENT) private source or table: a warning,
// no type-9 rows and an empty index (the client then shows «No Cross Boards.»)
function patch(masterDir, gameDir = path.join(__dirname, 'game_data')) {
  fs.mkdirSync(gameDir, { recursive: true });
  const outFile = path.join(gameDir, 'multi_boards.json');
  let inp;
  try { inp = loadInputs({ masterDir, gameDir }); } catch (e) {
    if (e.code !== 'ENOENT') throw e; // corrupt or unreadable source: stop the build, never ship a master without Cross Boards
    console.warn(`multi boards: private source or board table not readable (${e.code || e.message}): no Cross Boards`);
    fs.writeFileSync(outFile, JSON.stringify({ coins: {}, weekCoin: {}, eventCoin: {}, openAfter: {}, labels: {}, report: { missing: String(e.code || e.message) } }));
    return null;
  }
  const r = buildMultiBoards(inp);
  const drop = { sphere: new Set(r.sphere.map((x) => x.sphereBoardId)), sphereArray: new Set(r.sphereArray.map((x) => x.arryId)),
    sphereMasu: new Set(r.sphereMasu.map((x) => x.masuId)) };
  const key = { sphere: 'sphereBoardId', sphereArray: 'arryId', sphereMasu: 'masuId' };
  for (const t of ['sphere', 'sphereArray', 'sphereMasu']) {
    const f = path.join(masterDir, t + '.json');
    const old = fs.existsSync(f) ? readTable(masterDir, t) : [];
    fs.writeFileSync(f, JSON.stringify([...old.filter((x) => !drop[t].has(x[key[t]])), ...r[t]]));
  }
  const { coins, weekCoin, eventCoin, openAfter, labels, talkStart, report } = r;
  fs.writeFileSync(outFile, JSON.stringify({ coins, weekCoin, eventCoin, openAfter, labels, talkStart, report }));
  // the Cross Board pictures for the web cards of the Union Cross Catalog (build-resources.ps1 make_avatar_card_web.py --tsv, as the
  // Raid / Event Board lists): every board of a coin, its card img/sphere_incentive/<id>.png from the --loc root (originals.tsv section 74)
  const art = [...new Set(Object.values(coins).flat().map(Number))].sort((a, b) => a - b);
  fs.writeFileSync(path.join(gameDir, 'multi_board_art.tsv'), '# Cross Board pictures, written by server/make-multi-boards.js (Union Cross Catalog web cards).\n'
    + '# Columns as in originals.tsv. loc = the WW 2018 download container records of the ReLux Team pack (originals.tsv section 74).\n'
    + art.map((id) => `img/sphere_incentive/${id}.png\tloc`).join('\n') + '\n');
  console.log(`multi boards: ${report.boards} Cross Boards (${Object.keys(coins).length} coins), labels ${JSON.stringify(report.labelCounts)}, ${report.standIn.length} stand-in cell(s), ${report.held.length} held board(s), ${report.notInCoins.length} source boards in no coin, chat phrases ${JSON.stringify(report.talk)}`);
  return r;
}

if (require.main === module) patch(process.argv[2] || process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data'));

module.exports = { buildMultiBoards, loadInputs, patch, ticketOf, DEFAULT_SRC, DEFAULT_TABLE, TYPE, ID_MIN, ID_MAX };
