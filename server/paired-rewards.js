'use strict';

// A paired clear has no room ID. Only a successful paired start binds an actor.
// Reject a late two-member retry after create has replaced the paid room.
function damageRank(room, body, actor) {
  const list = body.memberList;
  if (room.partyActor === undefined) return Array.isArray(list) && list.length > 1 ? null : 1;
  if (!room.partyActor || room.partyActor !== actor || !Array.isArray(list) || list.length !== 2) return null;
  const expected = { multiRoomId: room.roomId, multiId: room.multiId, multiStageId: room.multiStageId };
  for (const [key, value] of Object.entries(expected)) {
    if (body[key] !== undefined && Number(body[key]) !== value) return null;
  }
  const scores = [1, 2].map(id => list.find(m => m?.userId === id)?.totalDamage);
  if (!scores.every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  // Equal scores share a rank, independent of report order.
  return 1 + scores.filter(n => n > scores[actor - 1]).length;
}

// Adapt only the damage row. The stock calculator still handles every award.
function forRank(stage, rank) {
  if (rank === 1) return stage;
  if (!(stage?.validDamagemvp >= rank)) return { ...stage, validDamagemvp: 0 };
  const result = { ...stage };
  for (const field of ['RewardType', 'ItemId', 'ItemNum', 'SkillId', 'SkillLv']) {
    const key = 'damagemvp' + field;
    result[key] = [stage[key]?.[rank - 1]];
  }
  return result;
}

module.exports = { damageRank, forRank };
