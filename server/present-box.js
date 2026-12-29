'use strict';

function addPlayerPresent(player, realNow, resourceType, resourceId, number, comment, skillId, dots, skillLv) {
  player.presents = player.presents || [];
  const id = Math.max(player.presentLastId || 0, ...player.presents.map((p) => p.userPresentId)) + 1;
  player.presents.push({ userPresentId: id, resourceType, resourceId, number,
    limitDatetime: realNow() + 30 * 86400000, comment, created: realNow(), ...(skillId ? { skillId } : {}), ...(skillId && skillLv ? { skillLv } : {}), ...(dots ? { dots } : {}) });
  player.presentLastId = id;
}

module.exports = {addPlayerPresent};
