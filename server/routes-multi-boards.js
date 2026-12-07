// Cross Boards (sphere type 9; Union Cross Part 2 Task 3, spec docs/superpowers/specs/2026-12-06-union-cross-part2-cross-boards-design.md
// decisions 1, 4, 5, 6). The boards of a coin are game_data/multi_boards.json `coins[coin]` (make-multi-boards.js: the original
// type-9 rows of the donated 2021 master); only the boards of the coin shown now are handed out (shownCoinOf: the coin of the event
// on the Union Cross panel, a coinless one taking eventCoin / the Story week's coin event), bought with the one Cross Coin balance
// (player.multiPoint, userPoint.multiPoint). A board with openId 5 is handed out once board openParam is complete (openAfter).
// Timed boards (Thumper 8-9, Darkgnaw, Booster [Org XIII]) are handed out with their coin, with no date wait (spec «Hand-out»).
// Save (absent in older saves: empty defaults):
//   player.multiSphere {[boardId]: {id, unlock[], getDatetime}}  kept for good: progress comes back with the coin
//   player.multiSphereSent [boardId]   the type-9 boards the client holds as far as the server knows
// The original boards share rows (83 arryIds, 88 masuIds used by several boards): rows are looked up by board.arryId / masuId,
// and every reward is granted with the board id (grantSphereReward third argument: the Booster key of a shared masu row).
// Client list protocol, node list and unlock step shared with the Event and Coliseum boards (sphere-board-core.js). Every cell is
// paid once; index 22 of sphereMasu is the completion reward, paid once. A medal with the medal storage full goes to the Presents.
'use strict';
const core = require('./sphere-board-core');
const { cellSkill } = require('./avatar-boards');

const TYPE = 9;
const MEDAL = 3;

// The coin whose boards are shown (decisions 4-5): the coin of the shown event's rows (the same on every row), else
// boards.eventCoin[eventKey], else boards.weekCoin[Story week start 'YYYY-MM-DD'], else null. Coins are strings.
function shownCoinOf({ event, boards, weekStart }) {
  const b = boards || {};
  const own = event && (event.rows || []).map((r) => r && r.coinId).find((c) => c !== undefined && c !== null && c !== 0 && c !== '0' && c !== '');
  if (own) return String(own);
  // a merged event (make-multi.js mergeBanners, user 07-12) also answers to the eventCoin entry of any of its banners
  const ecOf = (k) => (b.eventCoin || {})[k];
  const ec = event && (ecOf(event.eventKey) || (event.banners || []).map(ecOf).find(Boolean));
  if (ec) return String(ec);
  const wc = weekStart ? (b.weekCoin || {})[String(weekStart).slice(0, 10)] : null;
  return wc ? String(wc) : null;
}

// deps: player, master (table) -> rows, boards () -> multi_boards.json | null, shownCoin () -> coin | null, grantSphereReward
// (masu, index, boardId), now () -> ms, nextUserSphereId (), medalCount (), medalCap (), addPresent ({type, id, num, skillId}, text), log
function multiBoardRoutes({ player, master, boards, shownCoin, grantSphereReward, now, nextUserSphereId, medalCount = () => 0, medalCap = () => Infinity,
  addPresent = () => {}, log = (...m) => console.log(...m) }) {
  const B = () => (typeof boards === 'function' ? boards() : boards) || {};
  const boardRow = (id) => master('sphere').find((r) => r.sphereBoardId === Number(id) && r.type === TYPE);
  const masuOf = (board) => master('sphereMasu').find((r) => r.masuId === board.masuId);
  const nodesOf = (board) => core.nodesOf(master, board);
  // a board served by the master with its three rows and a reward on every node (as routes-colosseum-boards.js servable)
  const warned = new Set();
  function servable(id) {
    const b = boardRow(id), m = b && masuOf(b);
    if (!b || !m || !master('sphereArray').some((r) => r.arryId === b.arryId)) {
      if (!warned.has(id)) { warned.add(id); log(`[cross boards] board ${id} not handed out: no sphere / sphereArray / sphereMasu row`); }
      return false;
    }
    const empty = nodesOf(b).filter((n) => !m.rewardSelect[n - 1]);
    if (empty.length && !warned.has(id)) { warned.add(id); log(`[cross boards] board ${id} not handed out: nodes ${empty.join(', ')} without a reward`); }
    return !empty.length;
  }
  const stateOf = (id) => (player.multiSphere || {})[Number(id)];
  const complete = (id) => { const s = stateOf(id), b = boardRow(id); return !!(s && b) && nodesOf(b).every((n) => s.unlock.includes(n)); };
  // openId 5: opens when board openParam is complete (multi_boards.json openAfter, else the row's own openParam)
  function opened(id) {
    const b = boardRow(id), after = (B().openAfter || {})[id] ?? (b && b.openId === 5 ? b.openParam : null);
    return !after || complete(after);
  }

  // the boards handed out now: those of the shown coin, in multi_boards.json order. Their state is made here (kept for good)
  function active() {
    const coin = shownCoin();
    if (coin === null || coin === undefined) return [];
    const out = [];
    for (const raw of (B().coins || {})[String(coin)] || []) {
      const id = Number(raw);
      if (!servable(id) || !opened(id)) continue;
      const box = (player.multiSphere ||= {});
      if (!box[id]) box[id] = { id: nextUserSphereId(), unlock: [], getDatetime: now() };
      out.push(id);
    }
    return out;
  }
  // every type-9 board the client may hold: those ever handed out (a state) or sent
  const known = () => [...new Set([...(player.multiSphereSent || []).map(Number), ...Object.keys(player.multiSphere || {}).map(Number)])].sort((a, b) => a - b);
  const { check, list } = core.sentListProtocol({ player, sentKey: 'multiSphereSent', type: TYPE, active, known });

  // one cell's reward, with the board id: a medal that does not fit the medal storage goes to the Presents
  function pay(board, masu, i) {
    const val = masu.rewardValue[i] || 1;
    if (masu.rewardSelect[i] === MEDAL && masu.rewardId[i] && medalCount() + val > medalCap()) {
      const skillId = cellSkill(masu, i);
      addPresent({ type: MEDAL, id: masu.rewardId[i], num: val, ...(skillId ? { skillId } : {}) }, `Cross Board «${board.boardName}»: medal storage full`);
      log(`[cross boards] board ${board.sphereBoardId} cell ${i + 1}: medal ${masu.rewardId[i]} to the Presents (storage full)`);
    } else grantSphereReward(masu, i, board.sphereBoardId);
  }

  // POST /user/sphere/update on a type-9 board: {ok, why?, nodes, spent, completed}. Refused (nothing changes) when the board is not
  // handed out (another coin, its openParam board not complete), the node is not on the board or already open, or the Cross Coins
  // are short
  function update(boardId, releaseMasuId, allOpen = false) {
    const id = Number(boardId), board = boardRow(id);
    const no = (why, nodes = [], spent = 0) => ({ ok: false, why, nodes, spent, completed: false });
    if (!board) return no('not a Cross Board');
    if (!active().includes(id)) return no('not handed out');
    const s = stateOf(id), masu = masuOf(board), nodes = nodesOf(board);
    const todo = core.nodesToOpen(nodes, s.unlock, releaseMasuId, allOpen);
    const cost = core.costOf(masu, todo);
    if (!todo.length) return no('node', todo);
    const have = Number(player.multiPoint) || 0;
    if (have < cost) return no(`coins ${have} < ${cost}`, todo);
    player.multiPoint = have - cost;
    const was = complete(id);
    core.openNodes({ nodes, state: s, todo, pay: (i) => pay(board, masu, i) });
    return { ok: true, nodes: todo, spent: cost, completed: !was && complete(id) };
  }

  return { TYPE, active, list, check, update, known, stateOf, isMultiBoard: (id) => !!boardRow(id) };
}

module.exports = multiBoardRoutes;
module.exports.TYPE = TYPE;
// The Cross Boards of an event for the catalog card: the same coin rule as the panel (shownCoinOf), with the Story week of the
// event's first row (the weekCoin entry whose 7 days hold it) in place of the current week. 0 without a file, a coin or boards.
function boardCountOf({ event, boards }) { return boardIdsOf({ event, boards }).length; }
// the Cross Board ids of an event (the catalog card strip and the detail page): the boards of the coin boardCountOf counts, [] without one
function boardIdsOf({ event, boards }) {
  if (!event || !boards) return [];
  const first = (event.rows || []).map((r) => String((r && r.start) || '').slice(0, 10)).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort()[0];
  // the weekCoin key is the Story week start (any weekday): the latest key at or before the first row's day, within 7 days of it
  let weekStart = null;
  if (first) {
    const t = Date.parse(`${first}T00:00:00Z`);
    const key = Object.keys(boards.weekCoin || {}).map((k) => String(k).slice(0, 10)).filter((k) => /^\d{4}-\d\d-\d\d$/.test(k) && k <= first).sort().pop();
    if (key && t < Date.parse(`${key}T00:00:00Z`) + 7 * 86400000) weekStart = key;
  }
  const coin = shownCoinOf({ event, boards, weekStart });
  return coin ? ((boards.coins || {})[coin] || []).map(Number) : [];
}
module.exports.shownCoinOf = shownCoinOf;
module.exports.boardCountOf = boardCountOf;
module.exports.boardIdsOf = boardIdsOf;
