// Union Cross (multiplayer, actions 158-166 of json/server_api.json): answers for a player alone in a room (I-056).
// Origin: the ReLux Team's multi.js (donated and authorized for reuse; time missions, treasures and the Photon start are theirs),
// merged with our Story-week schedule (multi-schedule.js) and room state. Notes: docs/notes/union_cross.md.
//
// The 4.3.1 client plays the rooms over Photon (ExitGames LoadBalancing): after /multi/create it connects over UDP to the master
// server of /multi/status.serverAddress ("host:port"), creates or joins a room and only then sends /multi/start. The Photon
// emulator is server/photon.js (also the ReLux Team's), started with the server (KHUX_PHOTON=0 turns it off).
'use strict';

const { shownRow, pickStage } = require('./multi-schedule');

const PHOTON_PORT = Number(process.env.KHUX_PHOTON_PORT || 5055);
const toMs = (s) => Date.parse(String(s).replace(' ', 'T').replace(/Z?$/, 'Z'));

function routeMulti(p) {
  switch (p) {
    case '/multi/status': return 'multistatus';
    case '/multi/talk': return 'multitalk';
    case '/multi/matching/member/list': return 'multimembers';
    case '/multi/create': case '/multi/recreate': return 'multicreate';
    case '/multi/start': return 'multistart';
    case '/multi/retire': return 'multiretire';
    case '/multi/continue': return 'multicontinue';
    case '/multi/clear': return 'multiclear';
    default: return null;
  }
}

// ctx: { ret, send, serverTime, masterRows, userPointData, userKeybladesData, schemaResponse, publicHost, player, savePlayer,
//        schedule () -> {events, first} | null (game_data/multi_events.json), storyDay () -> 'YYYY-MM-DD' (Story week),
//        keptKey () -> eventKey | null (player.multiKept), endTime () -> the Story week's end (server clock),
//        stageTreasures (multiStageId) -> userTreasures, rnd? () -> [0,1), startPhoton? (port, log, address) }
function makeMulti(ctx) {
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
      const k = shownRow(evs, { ...opts, keptKey: kept });
      if (k && k.event.eventKey === kept && playable(k.row, served)) return k;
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
      multiUsers: [],
    };
  }

  // GET /multi/matching/member/list (166): matchingMemberList[] = Party members looking for companions (as supportUsers).
  // Empty: Button_Last_Member stays hidden.
  function members() {
    return { ret: ctx.ret(), matchingMemberList: [] };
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
  function create(body) {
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
    const multiStageId = pickStage(row, rnd, served) ?? (row.stageStartId?.[0] || served[0] || 0);
    const p = ctx.player;
    const prev = Number(body?.prevMultiRoomId) || 0;
    p.multiRoomSeq = (p.multiRoomSeq || 0) + 1;
    const roomId = p.multiRoomSeq;
    // one room at a time: a recreate (or a new create) drops the previous room; timeMissionIds = the only ones /multi/clear pays
    const tmIds = timeMissionIds(multiStageId);
    p.multiRoom = { roomId, multiId, multiStageId, eventKey: event?.eventKey || null, created: Date.now(), cleared: false, timeMissionIds: tmIds };
    const userTreasures = ctx.stageTreasures ? ctx.stageTreasures(multiStageId) : [];
    // the enemies' Cross Coin bags (bench 06-12: the ReLux flow sent none, the original rows give every enemy one)
    const userEnemyDropItems = ctx.stageEnemyDrops ? ctx.stageEnemyDrops(multiStageId) : [];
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
    const room = ctx.player.multiRoom;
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

  // /multi/talk (159, I-299): the player's chat phrases (8 slots of the «Select a chat phrase» screen). A body with multiTalkIds
  // saves them (only talkIds of the multiTalk table, at most 8, order kept); without a saved list the first 8 phrases of the
  // table («Hi!», «Thanks!», ...). The client does not let the screen close without one phrase: an empty list softlocked it.
  const TALK_SLOTS = 8;
  function talk(body) {
    const known = ctx.masterRows('multiTalk').map((r) => r.talkId).sort((a, b) => a - b);
    const valid = new Set(known);
    const p = ctx.player;
    if (Array.isArray(body?.multiTalkIds)) {
      const ids = body.multiTalkIds.map(Number).filter((id) => valid.has(id)).slice(0, TALK_SLOTS);
      if (ids.length) { p.multiTalkIds = ids; ctx.savePlayer(); }
    }
    const saved = (p.multiTalkIds || []).filter((id) => valid.has(id));
    return { ret: ctx.ret(), multiTalkIds: saved.length ? saved : known.slice(0, TALK_SLOTS) };
  }

  return {
    route: routeMulti,
    current,
    respond(kind, res, body) {
      switch (kind) {
        case 'multistatus': return ctx.send(res, 200, status());
        case 'multitalk': return ctx.send(res, 200, talk(body));
        case 'multimembers': return ctx.send(res, 200, members());
        case 'multicreate': return ctx.send(res, 200, create(body));
        case 'multistart': return ctx.send(res, 200, start(body));
        // POST /multi/retire (164): the client reads only ret
        case 'multiretire': return ctx.send(res, 200, { ret: ctx.ret() });
        // POST /multi/continue (165): userKeyblades[]
        case 'multicontinue': return ctx.send(res, 200, { ret: ctx.ret(), userKeyblades: ctx.userKeybladesData() });
        // POST /multi/clear (163) is answered by server.js respondMultiClear (the /stage/clear flow and the clear rewards)
        default: return ctx.send(res, 200, { ret: ctx.ret() });
      }
    },
    // Photon emulator (photon.js) on PHOTON_PORT; the game server address handed to the client is the one of /multi/status
    startPhoton(log = console.log) {
      if (process.env.KHUX_PHOTON === '0') { log('Photon off (KHUX_PHOTON=0): Union Cross rooms cannot open'); return null; }
      const start = ctx.startPhoton || require('./photon').startPhoton;
      return start(PHOTON_PORT, log, `${ctx.publicHost()}:${PHOTON_PORT}`);
    },
  };
}

module.exports = { makeMulti, routeMulti, PHOTON_PORT };
