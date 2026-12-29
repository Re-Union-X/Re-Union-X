'use strict';
function makeCoopRooms(state = {sequence: 0, rooms: new Map(), active: new Map()}, {now = () => Date.now(), waitingTtlMs = 300_000} = {}) {
  const {rooms, active} = state;
  if (!Number.isSafeInteger(waitingTtlMs) || waitingTtlMs <= 0) throw new Error('invalid_waiting_ttl');
  function closeWaiting(room, reason) {
    for (const id of room.members) if (active.get(id) === room.id) active.delete(id);
    room.closed = true;
    room.closeReason = reason;
  }
  function waitingTime() {
    const t = now();
    if (!Number.isSafeInteger(t)) throw new Error('invalid_waiting_clock');
    if (state.waitingClock !== undefined && t < state.waitingClock) throw new Error('regressed_waiting_clock');
    state.waitingClock = t;
    for (const room of rooms.values()) {
      if (!room.started && !room.closed && t - room.openedAt >= waitingTtlMs) closeWaiting(room, 'expired');
    }
    return t;
  }
  const describe = (room) => ({multiRoomId: room.id, multiId: room.multi, multiStageId: room.stage,
    occupied: room.members.size, capacity: 2});
  const exact = (a, b) => Number.isSafeInteger(a) && a === b;
  function find(who, body, allowReceipt = false) {
    const room = rooms.get(body?.multiRoomId);
    if (!room || (room.closed && !(allowReceipt && room.receipts.has(who))) || !room.members.has(who) || (active.get(who) !== room.id && !(allowReceipt && room.receipts.has(who)))) throw new Error('not_in_room');
    if (!exact(body.multiStageId, room.stage)) throw new Error('wrong_stage');
    return room;
  }
  function createRoom(who, stage, multi, missions, openedAt) {
    if (!who || !Number.isSafeInteger(stage) || !stage) throw new Error('invalid_room');
    if (active.has(who)) throw new Error('already_in_room');
    const id = ++state.sequence;
    rooms.set(id, {id, stage, multi, openedAt, missions: Object.freeze([...missions]), host: who, members: new Set([who]), started: false, settling: new Set(), receipts: new Map()});
    active.set(who, id);
    return id;
  }
  return {
    list(who) {
      waitingTime();
      if (active.has(who)) return [];
      return [...rooms.values()].filter((room) => !room.closed && !room.started && room.members.size < 2).map(describe);
    },
    create(who, stage, multi, missions) {
      return createRoom(who, stage, multi, missions, waitingTime());
    },
    recreate(who, previousId, stage, multi, missions) {
      const t = waitingTime();
      const old = rooms.get(previousId);
      if (!old || old.closed || old.started || old.host !== who || active.get(who) !== old.id) throw new Error('cannot_recreate');
      closeWaiting(old, 'recreated');
      return createRoom(who, stage, multi, missions, t);
    },
    retire(who, body) {
      waitingTime();
      const room = find(who, body);
      if (room.started) throw new Error('already_started');
      if (room.host === who) closeWaiting(room, 'host_retired');
      else { room.members.delete(who); active.delete(who); }
    },
    join(who, body) {
      waitingTime();
      const room = rooms.get(body?.multiRoomId);
      if (!who || !room || room.closed || room.started || room.host === who || !exact(body.multiStageId, room.stage)) throw new Error('cannot_join');
      if (active.has(who) && active.get(who) !== room.id) throw new Error('already_in_room');
      if (!room.members.has(who) && room.members.size >= 2) throw new Error('room_full');
      room.members.add(who); active.set(who, room.id);
      return {multiRoomId: room.id, multiStageId: room.stage, multiId: room.multi, timeMissionIds: [...room.missions]};
    },
    start(who, body) {
      waitingTime();
      const room = find(who, body);
      if (who !== room.host && !room.started) throw new Error('host_not_started');
      if (room.members.size !== 2) throw new Error('guest_required');
      room.started = true;
      return room.id;
    },
    clear(who, body, settle) {
      waitingTime();
      const room = find(who, body, true);
      if (!room.started) throw new Error('not_started');
      if (room.receipts.has(who)) return structuredClone(room.receipts.get(who));
      if (room.settling.has(who)) throw new Error('settlement_in_progress');
      room.settling.add(who);
      try {
        // The sync settlement callback must be atomic or retry-safe for this scope/key.
        const receipt = settle(room.stage, room.missions, 'coop:' + room.id + ':' + who);
        room.receipts.set(who, structuredClone(receipt));
        if (room.receipts.size === room.members.size) {
          for (const id of room.members) if (active.get(id) === room.id) active.delete(id);
          room.closed = true; // archive historical receipts; release active membership
        }
        return receipt;
      } finally { room.settling.delete(who); }
    },
  };
}
module.exports = { makeCoopRooms };
