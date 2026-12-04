// Union Cross clear rewards (I-056, plan 2026-12-04-union-cross-part1 Task 5): what one clear of a multiStage pays to a player
// alone in the room. Origin: the ReLux Team's multiClearCoins (donated and authorized for reuse; the multiStage / multiTimemission
// field reading is theirs), reduced to the rulings of the plan:
// - completion mission (clearmission*), the time missions done (rows of the room's timeMissionIds the client reported);
// - damage MVP rank 1 (damagemvp*[0]: alone, the player dealt all the damage);
// - «No Support Needed» (nohelpmvp*): nobody was rescued; the support MVP (helpmvp*) is not paid, there was nobody to support.
// Cross Coins (type 32) are summed into `coins` (one balance, player.multiPoint); every other prize is an item with its skill
// (as the first-clear medals of I-392).
'use strict';

const CROSS_COIN = 32;

// stageRow: the multiStage row; timeMissionRows: the multiTimemission rows achieved (already checked against the room);
// req: the /multi/clear body (unused for now: alone, the rank is always 1). -> { items: [{type, id, num, skillId?, skillLv?}], coins }
function clearRewards(stageRow, timeMissionRows = [], req = {}) { // eslint-disable-line no-unused-vars
  const items = [];
  let coins = 0;
  const pay = (type, id, num, skillId, skillLv) => {
    type = Number(type) || 0; num = Number(num) || 0;
    if (!type || !num) return;
    if (type === CROSS_COIN) { coins += num; return; }
    const it = { type, id: Number(id) || 0, num };
    if (Number(skillId)) { it.skillId = Number(skillId); it.skillLv = Number(skillLv) || 1; }
    items.push(it);
  };
  const st = stageRow || {};
  pay(st.clearmissionRewardType, st.clearmissionItemId, st.clearmissionItemNum, st.clearmissionSkillId, st.clearmissionSkillLv);
  if ((Number(st.validDamagemvp) || 0) > 0) {
    pay(st.damagemvpRewardType?.[0], st.damagemvpItemId?.[0], st.damagemvpItemNum?.[0], st.damagemvpSkillId?.[0], st.damagemvpSkillLv?.[0]);
  }
  pay(st.nohelpmvpRewardType, st.nohelpmvpItemId, st.nohelpmvpItemNum, st.nohelpmvpSkillId, st.nohelpmvpSkillLv);
  for (const r of timeMissionRows || []) pay(r.rewardType, r.itemId, r.itemNum, r.skillId, r.skillLv);
  return { items, coins };
}

// the time missions the client says it achieved: timeMissions [{id}] (ReLux reading) or plain id lists
function reportedTimeMissionIds(req = {}) {
  const ids = [];
  for (const m of Array.isArray(req.timeMissions) ? req.timeMissions : []) ids.push(Number(m?.id ?? m?.timemissionId ?? m));
  for (const k of ['timeMissionIds', 'clearTimeMissionIds']) for (const id of Array.isArray(req[k]) ? req[k] : []) ids.push(Number(id));
  return [...new Set(ids.filter((n) => n > 0))];
}

module.exports = { clearRewards, reportedTimeMissionIds, CROSS_COIN };
