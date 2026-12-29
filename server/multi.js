// Union Cross (multiplayer, actions 158-166 of json/server_api.json): answers for a player alone in a room (I-056).
// Origin: the ReLux Team's multi.js (donated and authorized for reuse; time missions, treasures and the Photon start are theirs),
// merged with our Story-week schedule (multi-schedule.js) and room state. Notes: docs/notes/union_cross.md.
//
// The 4.3.1 client plays the rooms over Photon (ExitGames LoadBalancing): after /multi/create it connects over UDP to the master
// server of /multi/status.serverAddress ("host:port"), creates or joins a room and only then sends /multi/start. The Photon
// emulator is server/photon.js (also the ReLux Team's), started with the server (KHUX_PHOTON=0 turns it off).
'use strict';

const { shownRow, pickStage } = require('./multi-schedule');
const { nodesOf } = require('./sphere-board-core');
const { clearRewards, reportedTimeMissionIds } = require('./multi-rewards');

const PHOTON_PORT = Number(process.env.KHUX_PHOTON_PORT || 5055);
const toMs = (s) => Date.parse(String(s).replace(' ', 'T').replace(/Z?$/, 'Z'));

function routeMulti(p, {coop = false} = {}) {
  switch (p) {
    case '/multi/status': return 'multistatus';
    case '/multi/talk': return 'multitalk';
    case '/multi/matching/member/list': return 'multimembers';
    case '/multi/create': return 'multicreate';
    case '/multi/recreate': return coop ? 'multirecreate' : 'multicreate';
    case '/multi/join': return 'multijoin'; // opt-in internal gameplay adapter; not a stock client route
    case '/multi/start': return 'multistart';
    case '/multi/retire': return 'multiretire';
    case '/multi/continue': return 'multicontinue';
    case '/multi/clear': return 'multiclear';
    default: return null;
  }
}

// Chat phrases (type 31; user 06-12 «like the original», tmp research: donor multiTalk 280 phrases, type 31 paid only by the Cross
// Boards): a player has the starting set from the beginning (game_data/multi_boards.json talkStart, make-multi-boards.js: the phrases
// no Cross Board of the original pays = talkIds 1-20 «Hi!», «Thanks!» ..., never a reward, and 16 phrases on no board, kept
// unlocked {not original}); every other phrase is unlocked by buying its Cross Board cell (grantSphereReward 31 -> unlockTalk).
// Save: player.multiTalk [talkId] = the phrases unlocked by a cell. Absent in older saves: built once (migrateTalk) from
// player.multiTalkCells (the cells recorded 06-12) and the type-31 cells of the Cross Boards already bought (player.multiSphere:
// unlocked nodes, and the completion reward of a complete board). No talkStart (no Cross Board index): every phrase, as no board can
// unlock one.
const TALK_SELECT = 31, COMPLETION = 22, CROSS_TYPE = 9;
function migrateTalk(player, master) {
  if (Array.isArray(player.multiTalk)) return false;
  const got = new Set((player.multiTalkCells || []).map(Number).filter(Boolean));
  const boards = new Map(master('sphere').filter((r) => r.type === CROSS_TYPE).map((r) => [r.sphereBoardId, r]));
  const masus = new Map(master('sphereMasu').map((r) => [r.masuId, r]));
  for (const [id, st] of Object.entries(player.multiSphere || {})) {
    const b = boards.get(Number(id)), m = b && masus.get(b.masuId);
    if (!m || !st) continue;
    const open = new Set((st.unlock || []).map(Number));
    for (const n of open) if (m.rewardSelect[n - 1] === TALK_SELECT && m.rewardId[n - 1]) got.add(m.rewardId[n - 1]);
    const nodes = nodesOf(master, b);
    if (nodes.length && nodes.every((n) => open.has(n)) && m.rewardSelect[COMPLETION] === TALK_SELECT && m.rewardId[COMPLETION]) got.add(m.rewardId[COMPLETION]);
  }
  player.multiTalk = [...got].sort((a, b) => a - b);
  return true;
}
// a bought type-31 cell: true when the phrase was not unlocked yet (once per phrase)
function unlockTalk(player, master, talkId) {
  migrateTalk(player, master);
  const id = Number(talkId);
  if (!id || player.multiTalk.includes(id)) return false;
  player.multiTalk = [...player.multiTalk, id].sort((a, b) => a - b);
  return true;
}
// the phrases offered: the starting set and the unlocked ones, among the multiTalk table (talkStart null: every phrase)
function talkIdsOf(known, talkStart, unlocked) {
  if (!Array.isArray(talkStart)) return [...known];
  const own = new Set([...talkStart, ...(unlocked || [])].map(Number));
  return known.filter((id) => own.has(id));
}

// ctx: { ret, send, serverTime, masterRows, userPointData, userKeybladesData, schemaResponse, publicHost, player, savePlayer,
//        schedule () -> {events, first} | null (game_data/multi_events.json), storyDay () -> 'YYYY-MM-DD' (Story week),
//        keptKey () -> eventKey | null (player.multiKept), keptBanner? () -> bannerKey | null (player.multiKeptBanner), endTime () -> the Story week's end (server clock),
//        stageTreasures (multiStageId) -> userTreasures, rnd? () -> [0,1), startPhoton? (port, log, address),
//        boards? () -> game_data/multi_boards.json | null (talkStart), realNow? () -> the real moment (ms, UTC) }
function makeMulti(ctx) {
  // Optional request-scoped gameplay context. No change to stock singleton/transport.
  const coop = ctx.coopRooms;
  const who = ctx.coopPlayerId;
  const coResponse = (res, fn) => {
    try { return ctx.send(res, 200, fn()); }
    catch (err) { return ctx.send(res, 409, { ret: ctx.ret(), error: err.message }); }
  };
  function coopClear(body) {
    return coop.clear(who, body, (stageId, missions, receiptId) => {
      const st = ctx.masterRows('multiStage').find((r) => r.multiStageId === stageId);
      if (!st || !ctx.settleCoopClear) throw new Error('settlement_unavailable');
      const allowed = new Set(missions);
      const reported = new Set(reportedTimeMissionIds(body).filter((id) => allowed.has(id)));
      const tmRows = ctx.masterRows('multiTimemission').filter((r) => reported.has(r.timemissionId));
      // No real-team award is inferred from solo rank 1 or solo no-help assumptions.
      const rewards = clearRewards({ ...st, validDamagemvp: 0, nohelpmvpRewardType: 0 }, tmRows, body);
      return ctx.settleCoopClear({ stageId, receiptId, ...rewards, paidTimeMissionIds: tmRows.map((r) => r.timemissionId) });
    });
  }
  const rnd = () => (ctx.rnd ? ctx.rnd() : Math.random());
  const servedIds = () => ctx.masterRows('multiStage').map((r) => r.multiStageId);
  const events = () => {
    try { const s = ctx.schedule && ctx.schedule(); return Array.isArray(s?.events) ? s.events : []; } catch (e) {
      console.log(`[multi] schedule: ${e.message}`); return [];
    }
  };
  // minute of the day of the server clock ('YYYY-MM-DD HH:MM:SS')
  const minuteOfDay = () => { const t = String(ctx.serverTime() || ''); return (Number(t.slice(11, 13)) || 0) * 60 + (Number(t.slice(14, 16)) || 0); };
  const storyDay = () => (ctx.storyDay ? ctx.storyDay() : String(ctx.serverTime()).slice(0, 10));
  const keptKey = () => (ctx.keptKey ? ctx.keptKey() || null : null);
  // one banner of the kept event kept on its own (user 07-12): the panel always shows it (multi-schedule.js shownRow keptBanner)
  const keptBanner = () => (ctx.keptBanner ? ctx.keptBanner() || null : null);
  // a kept event replays its original week on the player's REAL clock (user 07-12): weekday and minute of the real moment, UTC as the
  // original rows. The Story week (storyDay, a Monday) and the game clock (restarts at 2021-05-15 on every server start) gave Monday
  // only: the 2017 daily banners never changed
  const realOpts = () => {
    const t = new Date(ctx.realNow ? ctx.realNow() : Date.now());
    return { storyDay: t.toISOString().slice(0, 10), minuteOfDay: t.getUTCHours() * 60 + t.getUTCMinutes() };
  };
  const playable = (row, served) => !!row && Array.isArray(row.weight) && pickStage(row, () => 0, served) !== null;

  // The event and row shown now, always with at least one served stage: the kept event (its time-of-day row), else the Story
  // week's row; a row without a served stage gives way to another row of its event, then to the nearest other event.
  // null = no playable event in the schedule (the caller falls back to the master).
  function current(served = servedIds()) {
    const evs = events();
    if (!evs.length) return null;
    const opts = { storyDay: storyDay(), minuteOfDay: minuteOfDay() };
    const kept = keptKey();
    if (kept) {
      const k = shownRow(evs, { ...realOpts(), keptKey: kept, keptBanner: keptBanner() });
      if (k && (k.event.eventKey === kept || (k.event.banners || []).includes(kept)) && playable(k.row, served)) return k;
    }
    const sh = shownRow(evs, { ...opts, keptKey: null });
    if (!sh) return null;
    if (playable(sh.row, served)) return sh;
    const other = (sh.event.rows || []).find((r) => playable(r, served));
    if (other) return { event: sh.event, row: other };
    const t = toMs(`${opts.storyDay} 00:00:00`) + opts.minuteOfDay * 60000;
    const dist = (e) => Math.min(...(e.rows || []).map((r) => { const s = toMs(r.start), x = toMs(r.end); return t < s ? s - t : t > x ? t - x : 0; }));
    const rest = evs.filter((e) => e !== sh.event && (e.rows || []).length).sort((a, b) => dist(a) - dist(b));
    for (const e of rest) {
      const tod = shownRow([e], { ...opts, keptKey: e.eventKey });
      if (tod && playable(tod.row, served)) return { event: e, row: tod.row };
      const any = e.rows.find((r) => playable(r, served));
      if (any) return { event: e, row: any };
    }
    return null;
  }

  // last resort (no schedule, or nothing playable in it): a master row with a served stage, else the first row, else multiId 1
  function placeholder(served = servedIds()) {
    const rows = ctx.masterRows('multi');
    return rows.find((r) => r.valid !== 0 && playable(r, served)) || rows[0] || { multiId: 1, useAp: 0, bannerUrl: '' };
  }

  const masterRow = (multiId) => ctx.masterRows('multi').find((r) => r.multiId === multiId);
  // the card path of make-multi.js (/web/multi/img/...) made absolute (ctx.absUrl: server.js WEB_BASE), as the master rows the client reads
  const abs = (u) => (ctx.absUrl ? ctx.absUrl(u) : u);

  // GET /multi/status (158): serverAddress (string, required), multiEvents[] (required: the client reads only [0], an empty list
  // crashes the Quest screen; element multiId int, useAp int, endTime date, bannerUrl string), multiUsers[] (optional).
  function status() {
    const cur = current();
    const row = cur ? cur.row : placeholder();
    const m = masterRow(row.multiId) || row;
    return {
      ret: ctx.ret(),
      serverAddress: `${ctx.publicHost()}:${PHOTON_PORT}`,
      multiEvents: [{
        multiId: row.multiId, useAp: Number(row.useAp ?? m.useAp) || 0,
        endTime: (ctx.endTime && ctx.endTime()) || '2030-12-31 23:59:59', bannerUrl: abs(m.bannerUrl || ''),
      }],
      multiUsers: require('./party-pair-view').others(),
    };
  }

  // GET /multi/matching/member/list (166): matchingMemberList[] = Party members looking for companions (as supportUsers).
  // Empty: Button_Last_Member stays hidden.
  function members() {
    // Synthetic descriptors intentionally do not model the stock supportUser schema.
    return { ret: ctx.ret(), matchingMemberList: coop ? coop.list(who) : [] };
  }

  // the stage's time missions: one per validTimemission slot i, a multiTimemission row of timemissionStartId[i]..EndId[i] picked
  // by its weight<i+1> (uniform when none weighs). ReLux: the client reads them from the room state, [] crashed (null row).
  function timeMissionIds(multiStageId) {
    const st = ctx.masterRows('multiStage').find((r) => r.multiStageId === multiStageId);
    const tms = ctx.masterRows('multiTimemission');
    const out = [];
    for (let i = 0; st && i < Math.min(st.validTimemission || 0, 10); i++) {
      const range = tms.filter((r) => r.timemissionId >= st.timemissionStartId[i] && r.timemissionId <= st.timemissionEndId[i])
        .sort((a, b) => a.timemissionId - b.timemissionId);
      if (!range.length) continue;
      const w = range.map((r) => Number(r[`weight${i + 1}`]) || 0);
      const total = w.reduce((a, b) => a + b, 0);
      let pick = range[Math.min(range.length - 1, Math.floor(rnd() * range.length))];
      if (total > 0) {
        let x = rnd() * total;
        for (let k = 0; k < range.length; k++) { if (w[k] > 0 && x < w[k]) { pick = range[k]; break; } x -= w[k]; }
      }
      out.push(pick.timemissionId);
    }
    if (!out.length && tms.length) out.push(tms[0].timemissionId);
    return out;
  }

  // POST /multi/create (160, body {multiId}) and /multi/recreate (161, {multiId, prevMultiRoomId}): the five arrays of
  // /stage/start, then multiStageId (uint) and multiRoomId (uint64). The stage is picked once, from the row of the shown event
  // with the client's multiId (the time of day may have moved since /multi/status), and kept by the room.
  function create(body, replacing = false) {
    const served = servedIds();
    const want = Number(body?.multiId) || 0;
    const cur = current(served);
    let event = cur?.event || null;
    let row = cur?.row || null;
    if (want && row?.multiId !== want) {
      const same = event && (event.rows || []).find((r) => r.multiId === want && playable(r, served));
      const found = same ? { event, row: same } : events().flatMap((e) => (e.rows || []).map((r) => ({ event: e, row: r })))
        .find((x) => x.row.multiId === want && playable(x.row, served));
      if (found) ({ event, row } = found);
    }
    if (!row) { row = (want && masterRow(want)) || placeholder(served); event = null; }
    const multiId = want || row.multiId;
    let multiStageId = pickStage(row, rnd, served) ?? (row.stageStartId?.[0] || served[0] || 0);
    const p = ctx.player;
    const prev = Number(body?.prevMultiRoomId) || 0;

    // one room at a time: a recreate (or a new create) drops the previous room; timeMissionIds = the only ones /multi/clear pays
    let tmIds = timeMissionIds(multiStageId);
    if (coop) {
      if (!served.includes(multiStageId)) throw new Error('stage_unavailable');
      const roomId = replacing ? coop.recreate(who, body?.prevMultiRoomId, multiStageId, multiId, tmIds) : coop.create(who, multiStageId, multiId, tmIds);
      return {ret: ctx.ret(), userRandomEnemies: [], userRandomEnemyLevel: [], userEnemyDropItems: [], userTreasures: [],
        timeMissionIds: tmIds, multiStageId, multiRoomId: roomId};
    }
    const next = (p.multiRoomSeq || 0) + 1;
    const chosen = require('./party-launch').select(cur, want,
      { roomId: next, multiStageId, timeMissionIds: tmIds }, ctx.masterRows, ctx.rollPartyEnemies);
    if (!chosen) return null;
    const roomId = chosen.roomId;
    multiStageId = chosen.multiStageId;
    tmIds = chosen.timeMissionIds;
    p.multiRoomSeq = Math.max(next, roomId);
    p.multiRoom = { roomId, multiId, multiStageId, eventKey: event?.eventKey || null, created: Date.now(), cleared: false, timeMissionIds: tmIds };
    if (chosen.paired) p.multiRoom.partyActor = 0;
    const userTreasures = ctx.stageTreasures ? ctx.stageTreasures(multiStageId) : [];
    // the enemies' Cross Coin bags (bench 06-12: the ReLux flow sent none, the original rows give every enemy one)
    const userEnemyDropItems = ctx.stageEnemyDrops ? ctx.stageEnemyDrops(multiStageId, chosen.enemyDrops) : [];
    ctx.savePlayer();
    console.log(`[multi] room ${roomId}${prev ? ` (replaces ${prev})` : ''}: multiId ${multiId}, event ${event?.eventKey || '-'}, `
      + `multiStageId ${multiStageId} (the client now connects to Photon, UDP ${PHOTON_PORT})`);
    return {
      ret: ctx.ret(),
      userRandomEnemies: [], userEnemyDropItems, userTreasures, userRandomEnemyLevel: [],
      timeMissionIds: tmIds,
      multiStageId, multiRoomId: roomId,
    };
  }

  // POST /multi/start (162; body multiId, multiStageId, userKeybladeId, roomCreateUserId, multiRoomId, isSteal): userData.userPoint,
  // userKeybladeId (uint64), campaigns[]. Sent after entering the Photon room; the room keeps the stage picked at create.
  function start(body) {
    const room = coop ? null : ctx.player.multiRoom;
    if (!coop && !require('./party-launch').start(body, room)) return null;
    if (room && body?.multiRoomId && Number(body.multiRoomId) !== room.roomId) {
      console.log(`[multi] start: multiRoomId ${body.multiRoomId} is not the open room ${room.roomId}`);
    }
    return {
      ret: ctx.ret(),
      userData: { userPoint: ctx.userPointData(ctx.serverTime()) },
      userKeybladeId: Number(body?.userKeybladeId) || 1,
      campaigns: [],
    };
  }

  // GET /multi/talk (159, I-299): multiTalkIds = the chat phrases the player owns (as the ReLux Team's server, user 06-12): the
  // starting set and the phrases unlocked by a Cross Board cell (talkIdsOf). The client does not let «Select a chat phrase»
  // close without one phrase: an empty list softlocked it (I-299), so with no starting set the first phrases of the table.
  function talk() {
    const known = ctx.masterRows('multiTalk').map((r) => r.talkId).sort((a, b) => a - b);
    const p = ctx.player;
    if (migrateTalk(p, ctx.masterRows)) ctx.savePlayer();
    let boards = null;
    try { boards = ctx.boards ? ctx.boards() : null; } catch (e) { console.log(`[multi] talk: ${e.message}`); }
    const ids = talkIdsOf(known, boards && boards.talkStart, p.multiTalk);
    return { ret: ctx.ret(), multiTalkIds: ids.length ? ids : known.slice(0, 20) };
  }

  return {
    route: routeMulti,
    current,
    realOpts,
    respond(kind, res, body) {
      const reply = result => result ? ctx.send(res, 200, result)
        : ctx.send(res, 409, { ret: ctx.ret(), error: 'party_unavailable' });
      switch (kind) {
        case 'multistatus': return ctx.send(res, 200, status());
        case 'multitalk': return ctx.send(res, 200, talk(body));
        case 'multimembers': return coop ? coResponse(res, members) : ctx.send(res, 200, members());
        case 'multicreate': return coop ? coResponse(res, () => create(body)) : reply(create(body));
        case 'multirecreate': return coResponse(res, () => create(body, true));
        case 'multijoin': return coop ? coResponse(res, () => ({ret: ctx.ret(), ...coop.join(who, body)})) : ctx.send(res, 404, {ret: ctx.ret()});
        case 'multiclear': if (coop) return coResponse(res, () => coopClear(body)); break;
        case 'multistart': return coop ? coResponse(res, () => { coop.start(who, body); return start(body); }) : reply(start(body));
        // POST /multi/retire (164): the client reads only ret
        case 'multiretire':
          if (!coop) require('./party-launch').retire(body, ctx.player.multiRoom);
          return coop ? coResponse(res, () => { coop.retire(who, body); return {ret: ctx.ret()}; }) : ctx.send(res, 200, { ret: ctx.ret() });
        // POST /multi/continue (165): userKeyblades[]
        case 'multicontinue': return ctx.send(res, 200, { ret: ctx.ret(), userKeyblades: ctx.userKeybladesData() });
        // POST /multi/clear (163) is answered by server.js respondMultiClear (the /stage/clear flow and the clear rewards)
        default: return ctx.send(res, 200, { ret: ctx.ret() });
      }
      return ctx.send(res, 200, { ret: ctx.ret() });
    },
    // Photon emulator (photon.js) on PHOTON_PORT; the game server address handed to the client is the one of /multi/status
    startPhoton(log = console.log) {
      if (process.env.KHUX_PHOTON === '0') { log('Photon off (KHUX_PHOTON=0): Union Cross rooms cannot open'); return null; }
      const start = ctx.startPhoton || require('./photon').startPhoton;
      return start(PHOTON_PORT, log, `${ctx.publicHost()}:${PHOTON_PORT}`);
    },
  };
}

module.exports = { makeMulti, routeMulti, PHOTON_PORT, migrateTalk, unlockTalk, talkIdsOf };
