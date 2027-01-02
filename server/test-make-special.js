// Special tab master rows (make-special.js): node server/test-make-special.js
// Small inline fixture (no real data): a catalogue with 2 series, 3 rules entries (one removed), one story stage of
// world 1. Then a check of the authored server/special_periods.json against the real local master, when present.
'use strict';
const fs = require('fs'), path = require('path');
const ms = require('./make-special');
const { objectiveCodes } = require('./make-story-oltre');
// temp folders on the D: disk (project rule), removed at the end
const TMP = process.env.KHUX_TMP || 'D:\\Progetto_Restauro_KH_UX\\tmp';
fs.mkdirSync(TMP, { recursive: true });
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };

// --- fixture ------------------------------------------------------------------------------------------------
const catalogue = { quests: [
  { quest: 'Alpha I', series: 'Series A', world: 'Daybreak Town', room: 'Fountain Square', ap: '12 / 20 / 30', level: '25',
    target: 'King Pretender', attribute: 'Power', objectives: [
      'Defeat the target enemy within 1 turn -> Avatar Coin x5',
      'Defeat Great Pretender x 1 -> Cid 6★ x1',
      'Use 2 or more special attacks -> Mythril Shard x1'] },
  { quest: 'Alpha II', series: 'Series A', world: 'Daybreak Town', room: 'Avenue', ap: '20', level: '30-35',
    target: 'King Pretender', attribute: 'Speed', objectives: [
      'Complete without having to continue -> Avatar Coin x5',
      'Defeat the target enemy within 2 turns -> Avatar Coin x5',
      'Collect 150 or more Lux -> Mythril Shard x1'] },
  { quest: 'Beta', series: 'Series B', world: 'Wonderland', room: 'White Rabbit\'s House', ap: 'zero', level: '15',
    target: 'King Pretender', attribute: 'Power', objectives: [
      'Complete without having to continue -> (See table) x1',
      'Complete without having to continue -> (See table) x1',
      'Complete without having to continue -> (See table) x1'] },
] };
const rules = {
  periods: [{ n: 1, name: 'p1', from: '2016-04-01', to: '2020-05-22' }, { n: 4, name: 'p4', from: '2020-05-23', to: '2020-11-15' }],
  entries: [
    { key: 'alpha', evStageId: 7001, series: ['Series A'], name: 'Alpha', family: 'SQ01', periods: [4], days: ['Mon'],
      vip: false, replacedBy: null, removed: '', resetGroup: 'cid', banner: 'Special - Alpha banner KHUX.png', drops: [{ type: 3, id: 90076, num: 1 }, { type: 5, id: 1, num: 1 }] },
    { key: 'beta', evStageId: 7002, quests: ['Beta'], name: 'Beta', family: 'SQ22', periods: [4], days: 'all', vip: true,
      replacedBy: null, removed: '', resetGroup: '', useAp: [0], rewards: ['Jewel x1400', 'Cid 6★ x2', 'Mythril Shard x3'], drops: [] },
    { key: 'gone', evStageId: 7003, series: ['Series A'], name: 'Gone', family: 'SQ06', periods: [1], days: ['Sat', 'Sun'],
      vip: false, replacedBy: null, removed: 'no-use', resetGroup: '', drops: [] },
  ],
};
const story = { stageId: 1010, stageBinId: 0, id: 1, name: 'Story 1', mapName: 'Room', useAp: 3, chapterId: 1, worldId: 1, thumbId: 77,
  onlyDrama: 0, stageKind: 1, validBeforeDrama: 1, beforeDramaId: [5], beforeDramaType: [0], validAfterDrama: 0, afterDramaId: [],
  afterDramaType: [], validClearGetItem: 1, clearGetItemType: [2], clearGetItemId: [0], clearGetAssignSkillType: [1],
  clearGetAssignSkillId: [0], clearGetAssignSkillLv: [1], clearGetItemNum: [50], validSubmission: 0, raidBoss: 5001,
  bgmField: 11, bgmBattle: 12, bgmBoss: 13 };
// template of the training dummy (spec 7): the Large Body row (8xxxx form), curves of 5 points
const LARGE_BODY = { enemyId: 89007, name: 'Large Body', displayId: 7, validGrowth: 5, baseLv: [1, 35, 100, 300, 999],
  hp: [3784, 10940, 26100, 56439, 372497], attack: [1000, 1750, 2815, 6969, 17672], exp: [4, 4, 20, 20, 20], money: [13, 17, 219, 679, 2037],
  raidPoint: [0, 0, 0, 0, 0], lux: [30, 30, 145, 350, 1050], validSkill: 2, skillId: [700, 701], skillRequire: [2, 4],
  skillRequireArg: [0, 5000], skillOdds: [10000, 3000] };
const master = {
  stage: [story, { ...story, stageId: 970123, id: 970123, stageKind: 2, name: 'old special' }],
  enemy: [{ enemyId: 1, name: 'Shadow' }, { enemyId: 1006, name: 'Prize Egg' }, { enemyId: 1004, name: 'Growth Egg' }, { enemyId: 1003, name: 'King Pretender' }, { enemyId: 11003, name: 'King Pretender' },
    { enemyId: 1002, name: 'Great Pretender' }, LARGE_BODY],
  enemyAttack: [{ enemyAttackId: 700, name: 'Attack' }, { enemyAttackId: 2101, name: 'Big Self Heal', heal: 3500 }],
  keyblade: [{ keybladeId: 1, maxBurstGauge: 9 }, { keybladeId: 2, maxBurstGauge: 25 }, { keybladeId: 3, maxBurstGauge: 12 }],
  medal: [{ medalId: 90076, name: 'Cid', rare: 6 }],
  material: [{ materialId: 1, name: 'Mythril Shard' }],
  reward: [{ rewardId: 1, validReward: 1, display: [1], type: [5], id: [13], assignSkillType: [0], assignSkillId: [0],
    assignSkillLv: [0], num: [1], odds: [10000] }],
};

const EV_FIELDS = ['eventStageId', 'parentEventStageId', 'validStageId', 'stageId', 'validStageWidthId', 'stageStartId',
  'stageEndId', 'resetFlag', 'eventCategory', 'eventType', 'scoreMedalListId', 'scoreStartReward', 'scoreEndReward', 'rankingId',
  'bannerUrl', 'mypageBanner', 'detailUrl', 'startTime', 'endTime', 'endDispTime', 'boardEndTime', 'weekMonday', 'weekTuesday',
  'weekWednesday', 'weekThursday', 'weekFriday', 'weekSaturday', 'weekSunday', 'benefitId', 'benefitMonday', 'benefitTuesday',
  'benefitWednesday', 'benefitThursday', 'benefitFriday', 'benefitSaturday', 'benefitSunday', 'groupPattern', 'validMinute'];
const DATE = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/;

const out = ms.build(rules, catalogue, master);
const { stageRows, evStageRows, rewardRows, index } = out;

// evStage rows: catalogue banner 7000 + the two entries that are not removed
check(evStageRows.length === 3, `evStage rows ${evStageRows.length} (expected 3)`);
// I-353: vipTab (VIP entry on free art) is copied into the index for the banner maker; absent elsewhere
{
  const ot = ms.build({ ...rules, entries: rules.entries.map((x) => (x.key === 'beta' ? { ...x, vipTab: true } : x)) }, catalogue, master);
  check(ot.index.entries.find((x) => x.key === 'beta').vipTab === true, 'I-353: vipTab copied into the index');
  check(!('vipTab' in index.entries.find((x) => x.key === 'alpha')), 'I-353: no vipTab on an entry without it');
}
check(evStageRows.every((r) => JSON.stringify(Object.keys(r)) === JSON.stringify(EV_FIELDS)), 'evStage rows have the 38 fields in order');
check(evStageRows.every((r) => r.validStageId === r.stageId.length && r.validStageId >= 1 && r.validStageId <= 5), 'validStageId = stageId count, 1..5');
check(evStageRows.every((r) => ['startTime', 'endTime', 'endDispTime', 'boardEndTime'].every((k) => DATE.test(r[k]))), 'evStage dates');
check(evStageRows.every((r) => r.detailUrl === (r.eventStageId === 7000 ? '/web/special/catalog' : '')), 'detailUrl only on 7000');
check(evStageRows.every((r) => r.bannerUrl === `/web/special/img/v${require('./special').SPECIAL_IMG_VERSION}/${r.eventStageId}.png`), 'bannerUrl');
check(evStageRows.every((r) => r.eventCategory === 1), 'eventCategory 1');
const ev = (id) => evStageRows.find((r) => r.eventStageId === id);
check(ev(7001) && ev(7001).resetFlag === 1 && ev(7002).resetFlag === 0 && ev(7000).resetFlag === 0, 'resetFlag from resetGroup');
check(!ev(7003), 'removed entry: no evStage row');
check(ev(7000) && ev(7000).stageId.join() === '970000', 'catalogue banner holds the training stage');
check(evStageRows.every((r) => r.weekMonday === 1 && r.weekSunday === 1 && r.benefitId === 0 && r.benefitMonday === 0), 'week* 1, benefit* 0');

// stage rows
const ids = stageRows.map((r) => r.stageId);
check(stageRows.length === 4, `stage rows ${stageRows.length} (expected training + 2 + 1)`);
check(stageRows.every((r) => r.stageKind === ms.STAGE_KIND && r.id === r.stageId && r.stageBinId === r.stageId), 'stageKind K, id = stageBinId = stageId');
check(ms.STAGE_KIND === 2, 'K = stageKind 2 (bench 30-10)');
check(ids.every((id) => id >= 970000 && id <= 979999), 'stageIds in 970000-979999');
check(!ids.includes(95100) && !ids.includes(95200), 'no stageId 95100/95200');
check(stageRows.every((r) => r.validClearGetItem === 0 && r.validBeforeDrama === 0 && r.validAfterDrama === 0), 'no clear items, no dramas');
const row = (id) => stageRows.find((r) => r.stageId === id);
const a1 = row(970010), a2 = row(970011), b = row(970020), tr = row(970000);
check(a1 && a2 && b && tr, 'stage ids: 970000 + (evStageId - 7000) * 10 + i');
check(a1 && a1.useAp === 12 && a2.useAp === 20 && b.useAp === 0 && tr.useAp === 0, 'useAp: first number of «12 / 20 / 30», «zero» 0');
check(a1 && a1.name === 'Alpha I' && a1.mapName === 'Fountain Square' && a1.worldId === 1, 'name, room and world');
check(a1 && a1.thumbId === 77 && a1.bgmField === 11, 'cloned from the last story row of the world');
check(stageRows.every((r) => r.raidBoss === 0), 'raidBoss 0 on every Special and training row (not cloned from the story row)');
check(b && b.worldId === 3, 'Wonderland world 3 (no story row: fallback to the last story row)');
// objectives through objectiveCodes, like the story rows
const ctx = { target: 11003, targetName: 'King Pretender', enemyId: (n) => ({ 'great pretender': 1002, 'king pretender': 1003 })[n.toLowerCase()] || 0 };
const c0 = objectiveCodes('Defeat the target enemy within 1 turn', ctx);
check(a1 && a1.validSubmission === 3 && a1.submissionRequire[0] === c0.req && a1.submissionName[0] === c0.name
  && a1.submissionId[0] === 11003 && a1.submissionNum[0] === 1 && a1.submissionDataType[0] === 4, 'objective 1 codes as in the story rows');
check(a1 && a1.submissionRequire[1] === 4 && a1.submissionId[1] === 1002 && a1.submissionNum[1] === 1, '«Defeat Great Pretender x 1»');
check(a1 && a1.submissionRequire[2] === 5 && a1.submissionNum[2] === 2, '«Use 2 or more special attacks»');
check(a1 && a1.submissionRewardType.join() === '14,3,5' && a1.submissionItemId.join() === '0,90076,1'
  && a1.submissionItemNum.join() === '5,1,1', 'objective rewards: Avatar Coin, Cid 6★, Mythril Shard');
check(b && b.submissionRewardType.join() === '2,3,5' && b.submissionItemNum.join() === '1400,2,3', 'rewards override of the entry');
check(tr && tr.name === 'Training Grounds' && tr.validSubmission === 3 && tr.submissionRequire.join() === '12,10,4'
  && tr.submissionId.join() === '1,0,1', 'training objectives: target, no continue, Shadow x1');
check(tr && tr.submissionRewardType.join() === '4,4,4' && tr.submissionItemId.join() === '0,0,0' && tr.submissionItemNum.join() === '100,100,100', 'training rewards: Munny x100 each (user 31-10)');

// drop reward rows: one prize per row (position 0), after the current maximum
check(rewardRows.length === 3 && rewardRows.every((r) => r.rewardId > 1 && r.type.length === 1), 'one reward row per drop + the CP chest row');
check(rewardRows[0] && rewardRows[0].type[0] === 3 && rewardRows[0].id[0] === 90076 && rewardRows[1].type[0] === 5, 'medal type 3, material type 5');

// index
check(index.catalog && index.catalog.evStageId === 7000 && index.catalog.stageIds.join() === '970000' && index.catalog.useAp.join() === '0', 'index catalog');
const KEYS = ['key', 'evStageId', 'name', 'family', 'periods', 'days', 'vip', 'replacedBy', 'removed', 'campaign', 'resetGroup', 'stageIds', 'useAp'];
check(index.entries.length === 3 && index.entries.every((e) => KEYS.every((k) => k in e)), 'index entries with the Task 2 fields');
const gone = index.entries.find((e) => e.key === 'gone');
check(gone && gone.removed === 'no-use' && gone.stageIds.length === 0 && gone.useAp.length === 0, 'removed entry: index only');
const alpha = index.entries.find((e) => e.key === 'alpha');
check(alpha && alpha.banner === 'Special - Alpha banner KHUX.png' && gone.banner === '', 'index: banner file of the entry (make_special_banners.py)');
check(alpha && alpha.stageIds.join() === '970010,970011' && alpha.useAp.join() === '12,20' && alpha.campaign === null, 'index stageIds/useAp');
check(alpha && alpha.dropRewardIds.length === 2 && alpha.stages[0].wikiLv === 25 && alpha.stages[1].wikiLv === 30
  && alpha.stages[0].targetId === 11003, 'index map data for Task 4 (wikiLv, target, drops)');
// the target is the 1xxxx form of the enemy (as on the original maps and in gen_story_maps.py), same id in the objectives
check(tr && tr.submissionId[0] === 1, 'training target: Shadow 1 (the fixture has no 1xxxx Shadow)');

// map list for gen_story_maps.py (Task 4): one entry per stage, target in the 1xxxx family, drop carriers with the
// drop reward rows, enemies of «Defeat X» objectives with their objective id
const maps = out.maps || [];
check(maps.length === 4 && maps.map((m) => m.stageId).join() === '970000,970010,970011,970020', 'maps: one entry per stage');
const mA = maps.find((m) => m.stageId === 970010);
const members = (m) => m.enemies.flat();
check(mA && mA.world === 1 && mA.room === 'Fountain Square' && mA.name === 'Alpha I' && mA.target === 'King Pretender'
  && mA.targetId === 11003 && mA.level === 25 && mA.rooms === 1 && Array.isArray(mA.treasures) && mA.treasures.length === 0, 'map entry fields');
check(mA && mA.enemies.length >= 3 && mA.enemies.every((g) => g.length && g.reduce((n, x) => n + x.n, 0) <= 5), '>= 3 groups of at most 5');
check(mA && members(mA).every((x) => x.enemyId !== 11003), 'the target is not in the normal groups');
const carriers = mA ? members(mA).filter((x) => x.name !== 'King Pretender' && x.name !== 'Great Pretender') : [];
check(carriers.length === 2 && carriers.map((x) => x.reward).join() === alpha.dropRewardIds.join() && carriers.every((x) => x.n === 1),
  'one drop carrier per drop row, reward = the drop row');
// fix round 1 (bench rev 215): every enemy of a Special map with drops carries one of the entry's drop rows (round-robin,
// one enemy per member), the target too (targetReward); entries without drops: row 1 as the story maps (fix round 2:
// reward 0 = missing row, client crash risk after /stage/start, recon/tools/stage_poi.py); never 0
for (const m of maps.filter((x) => x.stageId !== 970000)) {
  const en = index.entries.find((e) => e.stageIds.includes(m.stageId));
  const ok = (r) => (en.dropRewardIds.length ? en.dropRewardIds.includes(r) : r === 1);
  check(members(m).every((x) => ok(x.reward) && x.n === 1), `map ${m.stageId}: every enemy on a drop row of the entry (or 1 without drops)`);
  check(ok(m.targetReward), `map ${m.stageId}: targetReward ${m.targetReward}`);
}
check(mA && new Set(members(mA).filter((x) => x.name === 'King Pretender').map((x) => x.reward)).size === 2, 'round-robin over both drop rows on the normal enemies');
check(mA && members(mA).filter((x) => x.name === 'King Pretender').length === 6, 'still 2 normal enemies per group, one member each');
check(carriers[0] && carriers[0].name === 'Prize Egg' && carriers[0].enemyId === 1006, 'medal drop: Prize Egg carrier');
check(mA && members(mA).some((x) => x.enemyId === 1002 && x.name === 'Great Pretender' && x.n === 1), 'objective enemy Great Pretender x1 on the map');
const mT = maps.find((m) => m.stageId === 970000);
check(mT && mT.target === 'Shadow' && mT.targetId === 1 && members(mT).every((x) => x.reward === 1) && (mT.targetReward || 1) === 1, 'training map: Shadow, no drops (row 1 as before)');

// training map (Task 10, spec 7): two paths in the 1st District (DB_0027_00_00, the room picked for «Training Grounds»,
// has 2 walkable grid points), the unkillable dummy and the CP chests (prize type 8; the largest maxBurstGauge 25 x 10000
// = 250000 CP, 60000 per chest as the largest original CP chest row 82 -> 5 chests)
check(mT && mT.training === true && mT.room === '1st District', 'training map: training flag, 1st District');
check(mT && Array.isArray(mT.dummy) && mT.dummy.length === 1 && mT.dummy[0].enemyId === ms.DUMMY_ENEMY_ID && mT.dummy[0].n === 1
  && mT.dummy[0].reward === 1 && mT.dummy[0].name === 'Training Dummy', 'training map: dummy group (reward row 1, never 0)');
check(mT && Array.isArray(mT.chests) && mT.chests.length === 5 && mT.chests.every((r) => r === ms.CP_REWARD_ID), `training map: 5 CP chests (got ${mT && JSON.stringify(mT.chests)})`);
const cpRow = rewardRows.find((r) => r.rewardId === ms.CP_REWARD_ID);
check(cpRow && cpRow.validReward === 1 && cpRow.type.join() === '8' && cpRow.num.join() === '60000' && cpRow.id.join() === '0'
  && cpRow.odds.join() === '10000' && cpRow.display.join() === '1', 'CP chest reward row: one type-8 prize of 60000');
check(ms.CP_REWARD_ID >= 970000 && ms.CP_REWARD_ID <= 979999 && rewardRows.filter((r) => r.rewardId === ms.CP_REWARD_ID).length === 1, 'CP row in the own reward range, once');
const dummyRows = out.enemyRows || [];
const dmy = dummyRows[0] || {};
const tsh = dummyRows[1] || {};
check(tsh.enemyId === ms.TRAINING_SHADOW_ID && tsh.name === 'Shadow', 'training Shadow row: copy named Shadow, own id');
check(dummyRows.length === 2 && dmy.enemyId === ms.DUMMY_ENEMY_ID && dmy.name === 'Training Dummy' && dmy.displayId === 7, 'dummy enemy row: copy of Large Body (its look)');
check(Array.isArray(dmy.hp) && dmy.hp.length === 5 && dmy.hp.every((v) => v === ms.DUMMY_HP) && ms.DUMMY_HP >= 6.5e11
  && ms.DUMMY_HP * 10000 < 2 ** 63 && Number.isSafeInteger(ms.DUMMY_HP), 'dummy HP: the same huge value at every level (int64, x10000 safe)');
check(['exp', 'money', 'lux', 'raidPoint'].every((k) => dmy[k] && dmy[k].every((v) => v === 0)), 'dummy: no exp, munny, lux');
check(dmy.validSkill === 1 && dmy.skillId[0] === 700 && dmy.skillId.slice(1).every((x) => x === 0) && dmy.skillOdds.slice(1).every((x) => x === 0),
  'dummy: only the basic attack, no self heal (owner 22-12)');
check(LARGE_BODY.hp[0] === 3784 && LARGE_BODY.skillId[1] === 701, 'the template row is not modified');
check(index.catalog.dummyEnemyId === ms.DUMMY_ENEMY_ID && (index.catalog.rewardIds || []).join() === String(ms.CP_REWARD_ID), 'index catalog: dummy id and CP row');
{
  let threw = false;
  try { ms.build(rules, catalogue, { ...master, enemy: master.enemy.filter((e) => e.name !== 'Large Body') }); } catch { threw = true; }
  check(threw, 'no Large Body in the master: error');
}

// objectives override per quest name (catalogue quest without objectives or with a typo) and from / to in the index
{
  const ov = ['Collect 150 or more Lux -> Avatar Coin x5', 'Complete without having to continue -> Avatar Coin x5', 'Defeat Great Pretender x 1 -> Mythril Shard x1'];
  const r2 = ms.build({ ...rules, entries: [{ ...rules.entries[0], objectives: { 'Alpha II': ov }, from: '2016-05-19', to: '2017-04-19' }] }, catalogue, master);
  const s0 = r2.stageRows.find((r) => r.stageId === 970010), s1 = r2.stageRows.find((r) => r.stageId === 970011);
  check(s0 && s0.submissionRequire[0] === a1.submissionRequire[0], 'objectives override: other quests keep the catalogue ones');
  check(s1 && s1.validSubmission === 3 && s1.submissionId[2] === 1002 && s1.submissionItemId[2] === 1 && s1.submissionRewardType[1] === 14, 'objectives override: Alpha II from the entry');
  const en = r2.index.entries[0];
  check(en.from === '2016-05-19' && en.to === '2017-04-19', 'index: from / to of the entry');
  check(!('from' in alpha) && !('to' in alpha), 'index: no from / to when the entry has none');
  // I-313 (tester 24-11): the quest-list thumbnail is the icon of the map's room (room -> folder -> thumbId), when served
  const r4 = ms.build(rules, catalogue, master, { thumbOf: (room, worldId) => (room === 'Fountain Square' && worldId === 1 ? 0 : room === 'Avenue' ? 60000 : null) });
  const t0 = r4.stageRows.find((r) => r.stageId === 970010), t1 = r4.stageRows.find((r) => r.stageId === 970011), t2 = r4.stageRows.find((r) => r.stageId === 970020);
  check(t0 && t0.thumbId === 0 && t1 && t1.thumbId === 60000 && t2 && t2.thumbId === a1.thumbId - a1.thumbId + b.thumbId, `thumbnail of the room ${[t0 && t0.thumbId, t1 && t1.thumbId, t2 && t2.thumbId]}`);
  check(ms.thumbForSpecial({ 'Fountain Square': 'DB_0000_00_00' }, { Avenue: 'DB_0006_00_00' }, new Set(['1_0', '1_60000']))('Avenue', 1) === 60000
    && ms.thumbForSpecial({}, {}, new Set(['1_0']))('Avenue', 1) === null && ms.thumbForSpecial({}, { Avenue: 'DB_0006_00_00' }, null)('Avenue', 1) === null, 'thumbForSpecial');
  // I-317: «Underground Waterway x4» is the room «Underground Waterway» (as gen_story_maps.py); a room of another world -> a copy
  const tfs = ms.thumbForSpecial({ 'Underground Waterway': 'DB_0018_01_00', Glade: 'DW_0000_00_00' }, {}, new Set(['1_180100', '2_0', '3_0']));
  check(tfs('Underground Waterway x4', 1) === 180100 && tfs('Glade', 3) === 20000000 && JSON.stringify([...tfs.copies]) === '[["3_20000000","2_0"]]',
    `thumbForSpecial I-317 ${[tfs('Underground Waterway x4', 1), tfs('Glade', 3), JSON.stringify([...tfs.copies])]}`);
  // I-312 (tester 24-11): «Defeat N or more enemies» needs N enemies on the map (target included): padded with normal enemies,
  // groups of at most 5
  const ovN = ['Defeat 17 or more enemies -> Avatar Coin x5', 'Complete without having to continue -> Avatar Coin x5', 'Defeat Great Pretender x 1 -> Mythril Shard x1'];
  const r3 = ms.build({ ...rules, entries: [{ ...rules.entries[0], objectives: { 'Alpha II': ovN } }] }, catalogue, master);
  const mN = (r3.maps || []).find((m) => m.stageId === 970011);
  const nN = mN ? mN.enemies.flat().reduce((n, x) => n + x.n, 0) + 1 : 0;
  check(nN >= 17 && mN.enemies.every((g) => g.reduce((n, x) => n + x.n, 0) <= 5), `«Defeat 17 or more enemies»: ${nN} enemies on the map`);
}

// WW week-limited VIP campaigns (Task 12, spec 5.3): one entry per catalogue row `vip_limited_campaigns_ww`, key
// C<notice>, evStageId 7501 + row index, VIP, every day, period of its start, campaign window {start, end} with the
// end inclusive (the catalogue end is the next Monday, exclusive); content from rules.campaigns (catalogue quests,
// shared sets, featured medal sets, custom quests on a template), drops per quest
{
  const cat2 = { ...catalogue, quests: [...catalogue.quests,
    { quest: 'Gamma (1)', series: 'Gamma', world: 'Daybreak Town', room: 'Avenue', ap: '0', level: '25', target: 'King Pretender', objectives: [
      'Defeat Great Pretender x 1 -> Cid 6★ x1', 'Complete without having to continue -> Avatar Coin x5', 'Complete without having to continue -> Avatar Coin x5'] },
    { quest: 'Gamma (2)', series: 'Gamma', world: 'Daybreak Town', room: 'Avenue', ap: '0', level: '25', target: 'King Pretender', objectives: [
      'Defeat Great Pretender x 1 -> Cid 6★ x1', 'Complete without having to continue -> Avatar Coin x5', 'Complete without having to continue -> Avatar Coin x5'] },
    { quest: 'Gamma (3)', series: 'Gamma', world: 'Daybreak Town', room: 'Avenue', ap: '0', level: '25', target: 'King Pretender', objectives: [
      'Defeat Great Pretender x 1 -> Cid 6★ x1', 'Complete without having to continue -> Avatar Coin x5', 'Complete without having to continue -> Avatar Coin x5'] },
    { quest: 'VIP! Medal Quest', series: 'VIP! Medal Quest', world: 'Wonderland', room: 'White Rabbit\'s House', ap: 'zero', level: '15', target: 'King Pretender', objectives: [
      'Complete without having to continue -> (See table) x1', 'Complete without having to continue -> (See table) x1', 'Complete without having to continue -> (See table) x1'] },
  ], vip_limited_campaigns_ww: [
    { id: 'E100-1', notice: 100, date: '2016-05-02', title: '[Edited May 3] VIP Star Week!', start: '2016-05-02', end: '2016-05-09' },
    { id: 'E101-1', notice: 101, date: '2016-05-19', title: 'VIP Cid Week!', start: null, end: null },
    { id: 'E102-1', notice: 102, date: '2020-06-01', title: 'VIP Gamma Week!', start: '2020-06-01', end: '2020-06-15' },
  ] };
  const master2 = { ...master, medal: [...master.medal, { medalId: 500, name: 'Star', rare: 6 }, { medalId: 501, name: 'Trait Medal #9', rare: 6 },
    { medalId: 90016, name: 'Moogle', rare: 6 }] };
  const rules2 = { ...rules,
    campaignSets: { gamma: { quests: ['Gamma (1)', 'Gamma (2)', 'Gamma (3)'], pack: { objective: 0, total: 3 }, drops: [{ type: 3, id: 90076, num: 1 }] } },
    campaigns: {
      C100: { parts: [{ featured: 'Star 6★', trait: 'Trait Medal #9 6★' }, { quest: 'VIP! Star Bonus', rewards: ['Star 6★ x1', 'Moogle 6★ x1', 'Jewel x100'] }] },
      C101: { start: '2016-05-19', end: '2016-05-22', generic: true, parts: [{ quest: 'VIP Cid Week!', like: 'Alpha I', useAp: 10, dropsFrom: 'alpha' }] },
      C102: { name: 'Gamma Week', parts: [{ set: 'gamma', n: 2 }, 'Alpha II'] },
    } };
  const o = ms.build(rules2, cat2, master2);
  const camps = o.index.entries.filter((x) => x.campaign);
  check(camps.map((x) => `${x.key}:${x.evStageId}`).join() === 'C100:7501,C101:7502,C102:7503', `campaign keys / evStageIds (${camps.map((x) => x.key)})`);
  const C = (k) => camps.find((x) => x.key === k) || { stages: [], stageIds: [], periods: [], dropRewardIds: [], campaign: {} };
  check(camps.every((x) => x.vip === true && x.days === 'all' && x.replacedBy === null && !x.removed && x.family), 'campaigns: VIP, every day, not replaced');
  check(C('C100').campaign.start === '2016-05-02' && C('C100').campaign.end === '2016-05-08' && C('C100').periods.join() === '1', 'C100: window to the Sunday, period of the start');
  check(C('C101').campaign.start === '2016-05-19' && C('C101').campaign.end === '2016-05-22', 'C101: window from the rules when the catalogue has none');
  check(C('C102').periods.join() === '4' && C('C102').campaign.end === '2020-06-14', 'C102: period 4, two-week window');
  check(C('C100').name === 'VIP Star Week!' && C('C102').name === 'Gamma Week', 'campaign name: catalogue title without «[Edited ...]», or the rules name');
  check(C('C101').generic === true && C('C100').generic === false, 'generic flag in the index');
  // featured set: 2 quests, 4 medals + 1400 Jewels + the trait medal; custom quest on the VIP! Medal Quest template
  check(C('C100').stageIds.join() === '975010,975011,975012', `C100 stage ids ${C('C100').stageIds}`);
  const s = (id) => o.stageRows.find((r) => r.stageId === id) || { submissionItemId: [], submissionItemNum: [], submissionRewardType: [] };
  check(s(975010).name === 'VIP! Star (1)' && s(975011).name === 'VIP! Star (2)' && s(975012).name === 'VIP! Star Bonus', 'featured / custom quest names');
  check(s(975010).submissionRewardType.join() === '3,3,2' && s(975010).submissionItemId.join() === '500,500,0' && s(975010).submissionItemNum.join() === '1,1,1400', 'featured (1): 2 medals + 1400 Jewels');
  check(s(975011).submissionItemId.join() === '500,500,501', 'featured (2): 2 medals + the trait medal');
  check(s(975012).mapName === 'White Rabbit\'s House' && s(975012).useAp === 0 && s(975012).submissionItemNum.join() === '1,1,100', 'custom quest on the VIP! Medal Quest template');
  check(C('C100').dropRewardIds.length === 0, 'C100: no drops');
  // generic quest «like» a catalogue quest: its objectives, own name, AP and the drops of an entry
  check(s(975020).name === 'VIP Cid Week!' && s(975020).useAp === 10 && s(975020).submissionItemId.join() === '0,90076,1', 'generic quest like Alpha I');
  check(C('C101').dropRewardIds.length === 2, 'C101: drops of the entry «alpha»');
  // set with n quests of a 3-item pack: the last quest takes the rest; catalogue quest after the set
  check(C('C102').stageIds.join() === '975030,975031,975032' && s(975031).name === 'Gamma (2)' && s(975031).submissionItemNum[0] === 2
    && s(975030).submissionItemNum[0] === 1, 'set gamma n 2: (2) gives Cid x2');
  check(s(975032).name === 'Alpha II', 'catalogue quest after the set');
  // drops per quest: the set quests carry the set drop, Beta (no drops) row 1; the entry lists the union
  const st102 = C('C102').stages;
  check(C('C102').dropRewardIds.length === 1 && st102[0].dropRewardIds.join() === C('C102').dropRewardIds.join() && st102[2].dropRewardIds.length === 0, 'drops per quest');
  const mBeta = o.maps.find((m) => m.stageId === 975032), mG = o.maps.find((m) => m.stageId === 975030);
  check(mBeta && mBeta.enemies.flat().every((x) => x.reward === 1) && mBeta.targetReward === 1, 'campaign quest without drops: row 1 on every enemy');
  check(mG && mG.enemies.flat().every((x) => x.reward === C('C102').dropRewardIds[0]) && mG.targetReward === C('C102').dropRewardIds[0], 'campaign quest with drops: its drop row on every enemy');
  check(o.evStageRows.filter((r) => r.eventStageId >= 7501).map((r) => r.validStageId).join() === '3,1,3', 'one evStage row per campaign');
  // ids of the normal entries do not move
  check(o.index.entries.find((x) => x.key === 'alpha').stageIds.join() === '970010,970011' && o.rewardRows[0].rewardId === rewardRows[0].rewardId, 'normal entry ids unchanged');
  // window rules (special.currentEntries): listed in the weeks of its window only; pinnable from a later period; VIP only
  const sp = require('./special');
  const listed = (k, period, shopFrom, shopTo) => sp.currentEntries(o.index, { period, shopFrom, shopTo }).some((x) => x.key === k);
  check(listed('C100', 1, '2016-05-02', '2016-05-08') && !listed('C100', 1, '2016-05-09', '2016-05-15') && !listed('C100', 1, '2016-04-25', '2016-05-01'), 'C100 only in its week');
  check(listed('C102', 4, '2020-06-08', '2020-06-14') && !listed('C102', 4, '2020-06-15', '2020-06-21'), 'C102 in both weeks, not after');
  // user 01-12: with the Story's Shop week (shopFrom) a campaign is keepable once its own week is over, in the same period
  // too; without it (old callers) the period rule
  check(!sp.pinnable(C('C100'), 1).ok && sp.pinnable(C('C100'), 2).ok && !sp.pinnable(C('C102'), 4).ok && sp.pinnable(C('C102'), 5).ok, 'campaign without shopFrom: pinnable from a later period');
  check(!sp.pinnable(C('C100'), 1, { shopFrom: '2016-05-02' }).ok && sp.pinnable(C('C100'), 1, { shopFrom: '2016-05-09' }).ok, 'C100: keepable the week after its window, same period');
  check(!sp.pinnable(C('C102'), 4, { shopFrom: '2020-06-08' }).ok && sp.pinnable(C('C102'), 4, { shopFrom: '2020-06-15' }).ok, 'C102: not in its own week, keepable the week after');
  check(sp.lockOf(C('C100'), { weekday: 'Mon', vip: false, pinned: true }) === 1 && sp.lockOf(C('C100'), { weekday: 'Mon', vip: true, pinned: true }) === 0, 'campaign playable only with VIP');
  // errors: a catalogue row without content, content for an unknown row, more than 5 quests, missing window
  const badC = (c, why, cat = cat2) => { let t = false; try { ms.build({ ...rules2, campaigns: c }, cat, master2); } catch { t = true; } check(t, why); };
  const { C100, C101, C102 } = rules2.campaigns;
  badC({ C100, C101 }, 'campaign row without content rejected');
  badC({ C100, C101, C102, C999: C102 }, 'content for an unknown campaign rejected');
  badC({ C100, C101, C102: { parts: [{ set: 'gamma' }, 'Alpha I', 'Alpha II', 'Alpha I'] } }, 'campaign with 6 quests rejected');
  badC({ C100, C101: { parts: C101.parts }, C102 }, 'campaign without a window rejected');
  // final review: frozen evStageIds (rules.campaigns[key].evStageId). Rows shuffled and a new row added: the frozen keys
  // keep their ids (and stage ids), the new campaign takes the next free id after the highest frozen one
  const frozen = { C100: { ...C100, evStageId: 7501 }, C101: { ...C101, evStageId: 7502 }, C102: { ...C102, evStageId: 7503 } };
  const rowsF = cat2.vip_limited_campaigns_ww;
  const cat3 = { ...cat2, vip_limited_campaigns_ww: [rowsF[2], { id: 'E103-1', notice: 103, date: '2020-06-08', title: 'VIP New Week!', start: '2020-06-08', end: '2020-06-15' }, rowsF[0], rowsF[1]] };
  const o3 = ms.build({ ...rules2, campaigns: { ...frozen, C103: { parts: ['Alpha II'] } } }, cat3, master2);
  const ids3 = Object.fromEntries(o3.index.entries.filter((x) => x.campaign).map((x) => [x.key, x]));
  check(ids3.C100?.evStageId === 7501 && ids3.C101?.evStageId === 7502 && ids3.C102?.evStageId === 7503,
    `frozen evStageIds moved by a reordered catalogue: ${['C100', 'C101', 'C102'].map((k) => ids3[k]?.evStageId)}`);
  check(ids3.C102?.stageIds.join() === C('C102').stageIds.join(), `frozen stage ids moved: ${ids3.C102?.stageIds} vs ${C('C102').stageIds}`);
  check(ids3.C103?.evStageId === 7504 && ids3.C103.stageIds[0] === 975040, `new campaign: next free id (${ids3.C103?.evStageId})`);
  badC({ C100: frozen.C100, C101: { ...C101, evStageId: 7501 }, C102 }, 'two campaigns with the same frozen evStageId rejected');
}

// round 17: recurring VIP sets follow the weekly rotation. Catalogue `vip_recurring_weekly` rows -> week versions of the
// set's entry (key <entry>@<first Monday>, campaign = the row's weeks, weekOf = the entry), own stage per version with
// the row's rewards; ids frozen in rules.weekly.versions, new ones from 7700; aliases rename or leave out rewards
{
  check(ms.weeksOf('02/25/10 - 03/03/19; 03/04/19 - 03/10/19').join() === '2019-02-25,2019-03-04', `weeksOf: typo year -> the Sunday's week (${ms.weeksOf('02/25/10 - 03/03/19; 03/04/19 - 03/10/19')})`);
  check(ms.weeksOf('07/22/19 - 07/28/19 - 07/29/19 - 08/04/19').join() === '2019-07-22,2019-07-29', 'weeksOf: missing «;»');
  check(ms.weeksOf('01/30/20 - 01/26/20').join() === '2020-01-20' && ms.weeksOf('09/09/19 - 00/15/19').join() === '2019-09-09'
    && ms.weeksOf('06/10/19 - 06/16/29').join() === '2019-06-10' && ms.weeksOf('03/23/20 - 03/23/20').join() === '2020-03-23', 'weeksOf: other typos');
  check(ms.weeklyLabel('1400 Jewels') === 'Jewel x1400' && ms.weeklyLabel('8 6★ Trait Medal #205') === 'Trait Medal #205 6★ x8'
    && ms.weeklyLabel('1 6★ Moogle |}') === 'Moogle 6★ x1' && ms.weeklyLabel('Chocolate Cap (♂)') === 'Chocolate Cap (♂) x1'
    && ms.weeklyLabel('10 Power Gems') === 'Power Gems x10' && ms.weeklyLabel('1 7★', 'SN++ - Key Art 8') === 'SN++ - Key Art 8 7★ x1', 'weeklyLabel');
  const catW = { ...catalogue, vip_recurring_weekly: { 'VIP! Beta': [
    { banner: 'Get Star!', dates: '06/01/20 - 06/07/20; 06/08/20 - 06/14/20', rewards: ['1 7★ Star', '8 6★ Cid', '1 6★ Moogle'] },
    { banner: 'Gems x10', dates: '06/15/29 - 06/21/20', rewards: ['10 Power Gems', '1 6★ Cid', '1 6★ Moogle |}'] },
    { banner: 'Star again', dates: '06/15/20 - 06/21/20', rewards: ['1 7★', '1 6★ Old Medal', 'Lost Part'] },
    { banner: 'Too early', dates: '05/04/20 - 05/10/20', rewards: ['1 7★ Star', '1 6★ Moogle', '1 6★ Moogle'] },
  ], 'VIP! Skill': [{ banner: 'Skill', dates: '06/01/20 - 06/07/20', rewards: ['1 6★ ATK B X Max', '1 6★ Moogle', '1 6★ Moogle'] }] } };
  const masterW = { ...master, medal: [...master.medal, { medalId: 600, name: 'Star', rare: 7 }, { medalId: 90016, name: 'Moogle', rare: 6 }],
    material: [...master.material, { materialId: 48, name: 'Power Gem' }] };
  const weekly = { sets: { 'VIP! Beta': { entry: 'beta' } }, aliases: { 'Star again 7★': 'Star 7★', 'Old Medal 6★': 'Cid 6★', 'Lost Part': null },
    versions: { 'beta@2020-06-15': { evStageId: 7705, banner: 'Special - VIP Gems x10 banner KHUX.png' } } };
  const ow = ms.build({ ...rules, weekly }, catW, masterW);
  const wk = ow.index.entries.filter((x) => x.weekOf);
  check(wk.map((x) => `${x.key}:${x.evStageId}`).join() === 'beta@2020-06-01:7700,beta@2020-06-15:7705,beta@2020-06-15#2:7701', `week versions: keys / frozen ids (${wk.map((x) => `${x.key}:${x.evStageId}`)})`);
  const W = (k) => wk.find((x) => x.key === k) || { campaign: {}, stageIds: [], periods: [] };
  check(W('beta@2020-06-01').campaign.start === '2020-06-01' && W('beta@2020-06-01').campaign.end === '2020-06-14' && W('beta@2020-06-15').campaign.end === '2020-06-21', 'windows: first Monday to last Sunday');
  check(wk.every((x) => x.vip && x.days === 'all' && x.weekOf === 'beta' && x.periods.join() === '4' && x.name === 'Beta' && x.family === 'SQ22' && x.replacedBy === null), 'versions: VIP, every day, weekOf, period of the start, the set name');
  check(W('beta@2020-06-01').weekTitle === 'Get Star!' && W('beta@2020-06-15').banner === 'Special - VIP Gems x10 banner KHUX.png' && W('beta@2020-06-01').banner === '', 'week title; frozen banner, else the entry\'s');
  check(!wk.some((x) => /Too early/.test(x.weekTitle)), 'a row before the entry\'s window is left out');
  check(W('beta@2020-06-01').stageIds.join() === '977000' && W('beta@2020-06-15').stageIds.join() === '977050' && W('beta@2020-06-15#2').stageIds.join() === '977010', 'own stage ids per version');
  const sw = (id) => ow.stageRows.find((r) => r.stageId === id) || {};
  check(sw(977000).submissionRewardType.join() === '3,3,3' && sw(977000).submissionItemId.join() === '600,90076,90016' && sw(977000).submissionItemNum.join() === '1,8,1', `week 1 rewards: the 7★ of its row (${sw(977000).submissionItemId})`);
  check(sw(977050).submissionRewardType.join() === '5,3,3' && sw(977050).submissionItemId.join() === '48,90076,90016' && sw(977050).submissionItemNum.join() === '10,1,1', 'gems week: Power Gem x10');
  check(sw(977010).submissionItemId.join() === '600,90076,90016', 'aliases: banner-named medal, renamed medal, left out -> Moogle 6★');
  check(sw(977000).mapName === 'White Rabbit\'s House' && sw(977000).useAp === 0 && sw(977000).name === 'Beta', 'versions on the set\'s quest (room, AP, name)');
  check(ow.report.weeklyLeftOut.length === 1 && ow.report.weeklyLeftOut[0][2] === 'Lost Part' && ow.report.weeklyAliased.length === 2, 'report: left out / aliased');
  check(!wk.some((x) => /Skill/.test(x.weekTitle)), 'VIP! Skill: not a set, no versions');
  // round 18: VIP! Skill. A set with skills {catalogue skill text -> master skill name} and skillCarrier: «1 6★ <skill>» ->
  // the carrier medal of that rarity with the skill at its maxLv (submissionSkillType 1 / Id / Lv); weeks that are not
  // consecutive -> one version per run
  check(ms.skillPart('Scrooge 6★ {ATK B X Max & Lux++}').reward === 'Scrooge 6★' && ms.skillPart('Scrooge 6★ {ATK B X Max & Lux++}').skill === 'ATK B X Max & Lux++'
    && ms.skillPart('Moogle 6★').skill === null, 'skillPart');
  check(JSON.stringify(ms.runsOf(['2020-09-28', '2020-10-19', '2020-10-26', '2020-11-09'])) === JSON.stringify([['2020-09-28'], ['2020-10-19', '2020-10-26'], ['2020-11-09']]), 'runsOf');
  {
    const catS = { ...catW, vip_recurring_weekly: { 'VIP! Skill': [
      { banner: 'VIP! Skill', dates: '06/01/20 - 06/07/20; 06/15/20 - 06/21/20', rewards: ['1 6★ ATK B X Max & Lux++', '1 6★ Magic Mirror', '1 6★ Moogle'] },
      { banner: 'VIP! Skill 2', dates: '06/08/20 - 06/14/20', rewards: ['1 6★ Defense Boost VII Max', '1 6★ ATK B X Max & Lux++', '1 6★ Moogle |}'] },
    ] } };
    const masterS = { ...masterW, medal: [...masterW.medal, { medalId: 90126, name: 'Scrooge', rare: 6 }, { medalId: 90136, name: 'Magic Mirror', rare: 6 }],
      skill: [{ skillId: 1209, name: 'ATK B X Max & Lux++', maxLv: 20 }, { skillId: 1157, name: 'Defense Boost VII Max', maxLv: 20 }] };
    const rulesS = { ...rules, entries: [...rules.entries, { key: 'skill', evStageId: 7004, quests: ['Beta'], name: 'VIP! Skill', family: 'SQ22', periods: [4], days: 'all', vip: true,
      replacedBy: null, removed: '', resetGroup: '', useAp: [0], rewards: ['Scrooge 6★ {Defense Boost VII Max} x1', 'Magic Mirror 6★ x1', 'Moogle 6★ x1'], drops: [] },
      { key: 'skill-wo', evStageId: 7005, quests: ['Beta'], name: 'VIP! Skill', family: 'SQ22', periods: [4], days: 'all', vip: true, weeklyOnly: true,
      replacedBy: null, removed: '', resetGroup: '', useAp: [0], rewards: ['Scrooge 6★ {Defense Boost VII Max} x1', 'Magic Mirror 6★ x1', 'Moogle 6★ x1'], drops: [] }] };
    const weeklyS = { sets: { 'VIP! Skill': { entry: 'skill', skillCarrier: 'Scrooge', skills: { 'ATK B X Max & Lux++': 'ATK B X Max & Lux++', 'Defense Boost VII Max': 'Defense Boost VII Max' } } } };
    const os = ms.build({ ...rulesS, weekly: weeklyS }, catS, masterS);
    const vs = os.index.entries.filter((x) => x.weekOf === 'skill');
    check(vs.map((x) => `${x.key}:${x.campaign.start}/${x.campaign.end}`).join() === 'skill@2020-06-01:2020-06-01/2020-06-07,skill@2020-06-15:2020-06-15/2020-06-21,skill@2020-06-08:2020-06-08/2020-06-14',
      `skill set: one version per run of weeks (${vs.map((x) => `${x.key}:${x.campaign.start}/${x.campaign.end}`)})`);
    const rowOf = (k) => os.stageRows.find((r) => r.stageId === vs.find((x) => x.key === k).stageIds[0]);
    const a = rowOf('skill@2020-06-01'), b = rowOf('skill@2020-06-08');
    check(a.submissionRewardType.join() === '3,3,3' && a.submissionItemId.join() === '90126,90136,90016' && a.submissionItemNum.join() === '1,1,1', `skill week: Scrooge 6★ carrier (${a.submissionItemId})`);
    check(a.submissionSkillType.join() === '1,0,0' && a.submissionSkillId.join() === '1209,0,0' && a.submissionSkillLv.join() === '20,0,0', `skill week: skill 1209 at maxLv 20 on objective 1 (${a.submissionSkillId}/${a.submissionSkillLv})`);
    check(b.submissionItemId.join() === '90126,90126,90016' && b.submissionSkillId.join() === '1157,1209,0' && b.submissionSkillLv.join() === '20,20,0', `skill week 2: two skill medals (${b.submissionSkillId})`);
    const fb = os.stageRows.find((r) => r.stageId === os.index.entries.find((x) => x.key === 'skill').stageIds[0]);
    check(fb.submissionItemId[0] === 90126 && fb.submissionSkillId.join() === '1157,0,0', 'set entry (fallback): rewards with «{skill}» parsed too');
    check(os.report.weeklySkills.length === 4, `report: skill rewards (${os.report.weeklySkills.length})`);
    const sp0 = require('./special');
    // coordinator ruling 30-10: a weeklyOnly set entry (VIP! Skill) has no fallback: no rows, not in the index, its id reserved;
    // its week versions are listed only in their weeks and grouped as one quest in the catalogue
    const ow = ms.build({ ...rulesS, entries: rulesS.entries.filter((x) => x.key !== 'skill'), weekly: { sets: { 'VIP! Skill': { ...weeklyS.sets['VIP! Skill'], entry: 'skill-wo' } } } }, catS, masterS);
    const woV = ow.index.entries.filter((x) => x.weekOf === 'skill-wo');
    check(woV.length === 3 && !ow.index.entries.some((x) => x.key === 'skill-wo') && !ow.evStageRows.some((r) => r.eventStageId === 7005) && !ow.stageRows.some((r) => r.stageId === 970050),
      `weeklyOnly: versions only, no entry / rows (${woV.map((x) => x.key)})`);
    const lsW = (from, to) => sp0.currentEntries(ow.index, { period: 4, shopFrom: from, shopTo: to }).filter((x) => /^skill-wo/.test(x.key) || x.weekOf === 'skill-wo').map((x) => x.key).join();
    check(lsW('2020-06-08', '2020-06-14') === 'skill-wo@2020-06-08' && lsW('2020-06-22', '2020-06-28') === '', `weeklyOnly: nothing in a week without a row (${lsW('2020-06-22', '2020-06-28')})`);
    const famW = require('./special-pages').familiesOf(ow.index.entries).filter((f) => f.list.some((x) => x.weekOf === 'skill-wo'));
    check(famW.length === 1 && famW[0].versions.length === 3 && famW[0].list.length === 3, `weeklyOnly: catalogue groups the weeks as one quest (${famW.length} / ${famW[0]?.versions.length})`);
    let woBad = false; try { ms.build({ ...rulesS, entries: rulesS.entries.map((x) => (x.key === 'skill-wo' ? { ...x, evStageId: 7004 } : x)), weekly: { sets: {} } }, catS, masterS); } catch { woBad = true; }
    check(woBad, 'weeklyOnly: its reserved id still counts as used (no reuse)');
    const lsS = (from, to) => sp0.currentEntries(os.index, { period: 4, shopFrom: from, shopTo: to }).filter((x) => x.vip && (x.key === 'skill' || x.weekOf === 'skill')).map((x) => x.key).join();
    check(lsS('2020-06-08', '2020-06-14') === 'skill@2020-06-08' && lsS('2020-06-15', '2020-06-21') === 'skill@2020-06-15' && lsS('2020-06-22', '2020-06-28') === 'skill',
      `skill set listing per week (${lsS('2020-06-08', '2020-06-14')} / ${lsS('2020-06-15', '2020-06-21')} / ${lsS('2020-06-22', '2020-06-28')})`);
    const badS = (w, why, m = masterS) => { let t = false; try { ms.build({ ...rulesS, weekly: w }, catS, m); } catch { t = true; } check(t, why); };
    badS({ sets: { 'VIP! Skill': { ...weeklyS.sets['VIP! Skill'], skills: { ...weeklyS.sets['VIP! Skill'].skills, 'ATK B X Max & Lux++': 'No Such Skill' } } } }, 'unknown skill name rejected');
    badS({ sets: { 'VIP! Skill': { ...weeklyS.sets['VIP! Skill'], skillCarrier: undefined } } }, 'skills without a carrier rejected');
  }
  // I-348 part 4 (04-12): weeks 2020-12-21 .. 2021-02-22 from the 2021 master extract (look.donorWeekly): the donor's
  // quests of each week with their raw rewards (ids by name in our master), seasonal currencies, skills kept, a set the
  // donor lacks in a week gets an absent version (no rows), catalogue versions inside the window give way
  {
    const rulesD = { ...rules,
      periods: [...rules.periods, { n: 5, name: 'p5', from: '2020-11-16', to: '2021-06-30' }],
      entries: [...rules.entries.filter((x) => x.key !== 'beta'),
        ...['medal', 'gems', 'draw', 'skill'].map((k, i) => ({ key: k, evStageId: 7010 + i, quests: ['Beta'], name: `VIP! ${k}`, family: 'SQ22', periods: [5],
          days: 'all', vip: true, replacedBy: null, removed: '', resetGroup: '', useAp: [0], rewards: ['Cid 6★ x1', 'Cid 6★ x1', 'Cid 6★ x1'], drops: [] })),
        { key: 'mp', evStageId: 7020, quests: ['Beta'], name: 'VIP! Moogle Points Quest', family: 'SQ22', periods: [5], days: 'all', vip: true, weeklyOnly: true,
          replacedBy: null, removed: '', resetGroup: '', useAp: [0], drops: [] }] };
    const catD = { ...catalogue, vip_recurring_weekly: { 'VIP! Medal Quest': [
      { banner: 'Old Jan', dates: '01/04/21 - 01/10/21', rewards: ['1 6★ Cid', '1 6★ Cid', '1 6★ Cid'] },
      { banner: 'Old Dec', dates: '12/14/20 - 12/20/20', rewards: ['1 6★ Cid', '1 6★ Cid', '1 6★ Cid'] }] } };
    const masterD = { ...master, medal: [...master.medal, { medalId: 90016, name: 'Moogle', rare: 6 }, { medalId: 90126, name: 'Scrooge', rare: 6 }, { medalId: 700, name: 'SN++ - 22', rare: 7 }],
      material: [...master.material, { materialId: 48, name: 'Power Gem' }, { materialId: 49, name: 'Speed Gem' }],
      avatarParts: [{ avatarPartsId: 5, name: 'Snowy Mickey Ears', gender: 1 }], skill: [{ skillId: 77, name: 'ATK B XI Max & Lux++', maxLv: 20 }] };
    const R = (type, id, num, extra = {}) => ({ type, id, num, skillType: 0, skillId: 0, skillLv: 0, ...extra });
    const moogle = R(3, 90016, 1, { name: 'Moogle', rare: 6 });
    const rows = [
      { week: '2020-12-21', quest: 'VIP! Medal Quest', rewards: [R(3, 9, 1, { name: 'SN++ - 22', rare: 7 }), moogle, moogle] },
      { week: '2020-12-21', quest: 'VIP! Draw Ticket Quest', rewards: [R(41, 41, 20), moogle, moogle] },
      { week: '2020-12-28', quest: 'VIP! Skill', rewards: [R(3, 90126, 1, { name: 'Scrooge', rare: 6, skillType: 3, skillId: 1265, skillLv: 20, skillName: 'ATK B XI Max & Lux++' }), moogle, moogle] },
      { week: '2021-01-04', quest: 'VIP! Medal Quest', rewards: [R(3, 9, 1, { name: 'SN++ - 22', rare: 7 }), R(20, 201342, 1, { name: 'Snowy Mickey Ears', gender: 1 }), R(2, 0, 1400)] },
      { week: '2021-01-25', quest: 'VIP! Draw Ticket Quest', rewards: [R(40, 40, 30), moogle, moogle] },
      { week: '2021-02-08', quest: 'VIP! Gems', bannerKey: 'k9Gems', rewards: [R(5, 48, 10, { name: 'Power Gem' }), R(5, 49, 100, { name: 'Speed Gem' }), moogle] },
      { week: '2021-02-08', quest: 'VIP! Gems', rewards: [R(5, 49, 10, { name: 'Speed Gem' }), moogle, moogle] },
      { week: '2021-02-08', quest: 'VIP! Moogle Points Quest', rewards: [R(41, 41, 200), moogle, moogle] }];
    const donorWeekly = { window: ['2020-12-21', '2021-02-22'], rows };
    const weeklyD = { sets: { 'VIP! Medal Quest': { entry: 'medal' }, 'VIP! Gems': { entry: 'gems' }, 'VIP! Draw Ticket': { entry: 'draw' },
      'VIP! Skill': { entry: 'skill', skillCarrier: 'Scrooge', skills: {} }, 'VIP! Moogle Points Quest': { entry: 'mp' } } };
    weeklyD.versions = { 'gems@2021-02-08': { evStageId: 7790, donor: true, banner: 'Special - VIP Wiki Gems banner KHUX.png' } };
    const od = ms.build({ ...rulesD, weekly: weeklyD }, catD, masterD, { donorWeekly });
    const V = (k) => od.index.entries.find((x) => x.key === k);
    const S = (k) => od.stageRows.find((r) => r.stageId === (V(k) || { stageIds: [] }).stageIds[0]) || {};
    const trip = (k) => [0, 1, 2].map((i) => `${S(k).submissionRewardType?.[i]}/${S(k).submissionItemId?.[i]}/${S(k).submissionItemNum?.[i]}`).join(' ');
    check(trip('medal@2021-01-04') === '3/700/1 20/5/1 2/0/1400', `donor week replaces catalogue version (${trip('medal@2021-01-04')})`);
    check(V('medal@2020-12-14') && V('medal@2020-12-14').source !== 'relux-2021', 'a catalogue week before the window stays');
    check(V('gems@2021-02-08') && V('gems@2021-02-08#2') && trip('gems@2021-02-08') === '5/48/10 5/49/100 3/90016/1', `two gems in one week (${trip('gems@2021-02-08')})`);
    check(trip('draw@2020-12-21').startsWith('41/1/20') && trip('mp@2021-02-08').startsWith('41/3/200') && trip('draw@2021-01-25').startsWith('41/0/30'),
      `currency rule (${trip('draw@2020-12-21')} | ${trip('mp@2021-02-08')} | ${trip('draw@2021-01-25')})`);
    const sk = S('skill@2020-12-28');
    check(sk.submissionItemId?.[0] === 90126 && sk.submissionSkillType?.[0] === 3 && sk.submissionSkillId?.[0] === 77 && sk.submissionSkillLv?.[0] === 20, `skill kept (${sk.submissionSkillType} ${sk.submissionSkillId} ${sk.submissionSkillLv})`);
    check(V('gems@2021-02-08').evStageId === 7790, 'frozen id kept for a donor week version');
    // M-3 .. M-6 (04-12, part 4 deferred minors)
    {
      const B = (opts) => ms.build({ ...rulesD, ...(opts.rules || {}), weekly: { ...weeklyD, ...(opts.weekly || {}) } }, opts.cat || catD, masterD, { donorWeekly: { ...donorWeekly, ...(opts.donor || {}) } });
      // M-3: a donor week whose frozen key is `dropped` is left out, its id stays reserved
      const o3 = B({ weekly: { versions: { ...weeklyD.versions, 'gems@2021-02-08#2': { evStageId: 7791, dropped: 'test' } } } });
      check(!o3.index.entries.some((x) => x.key === 'gems@2021-02-08#2' || x.evStageId === 7791), 'M-3: dropped donor week left out, id not reused');
      // M-6: a frozen key inside the window that the donor does not produce keeps its id (no stray error, id not reused)
      const o6 = B({ weekly: { versions: { ...weeklyD.versions, 'draw@2021-02-15': { evStageId: 7792 } } } });
      check(!o6.index.entries.some((x) => x.evStageId === 7792), 'M-6: in-window frozen key reserved');
      // M-6: a skill on a reward that is not a medal stops the run
      let e6 = '';
      try { B({ donor: { rows: [{ week: '2021-02-08', quest: 'VIP! Gems', rewards: [R(5, 48, 10, { name: 'Power Gem', skillType: 3, skillId: 1265, skillLv: 20, skillName: 'ATK B XI Max & Lux++' }), moogle, moogle] }] } }); } catch (e) { e6 = e.message; }
      check(/skill on a type 5 reward/.test(e6), `M-6: skill on a non-medal rejected (${e6})`);
      // M-5: a seasonal ticket in a week the Deal does not cover whole (Holiday Deal ends Tue 2021-01-05) stops the run
      let e5 = '';
      try { B({ donor: { rows: [{ week: '2021-01-04', quest: 'VIP! Draw Ticket Quest', rewards: [R(41, 41, 20), moogle, moogle] }] } }); } catch (e) { e5 = e.message; }
      check(/seasonal ticket.*2021-01-04/.test(e5), `M-5: straddling week rejected (${e5})`);
      // M-4: a catalogue run starting in the window and running past it keeps its weeks after the window; a set without donor rows keeps its versions
      const rulesX = { entries: [...rulesD.entries, { key: 'extra', evStageId: 7030, quests: ['Beta'], name: 'VIP! Extra', family: 'SQ22', periods: [5], days: 'all', vip: true, replacedBy: null, removed: '', resetGroup: '', useAp: [0], rewards: ['Cid 6★ x1', 'Cid 6★ x1', 'Cid 6★ x1'], drops: [] }] };
      const catX = { ...catD, vip_recurring_weekly: { ...catD.vip_recurring_weekly,
        'VIP! Medal Quest': [...catD.vip_recurring_weekly['VIP! Medal Quest'], { banner: 'Late', dates: '02/15/21 - 03/07/21', rewards: ['1 6★ Cid', '1 6★ Cid', '1 6★ Cid'] }],
        'VIP! Extra': [{ banner: 'Extra Jan', dates: '01/11/21 - 01/17/21', rewards: ['1 6★ Cid', '1 6★ Cid', '1 6★ Cid'] }] } };
      const o4 = B({ rules: rulesX, cat: catX, weekly: { sets: { ...weeklyD.sets, 'VIP! Extra': { entry: 'extra' } } } });
      const late = o4.index.entries.find((x) => x.weekOf === 'medal' && x.weekTitle === 'Late');
      check(late && late.campaign.start === '2021-03-01' && late.campaign.end === '2021-03-07', `M-4: run past the window clipped (${JSON.stringify(late && late.campaign)})`);
      check(o4.index.entries.some((x) => x.weekOf === 'extra' && x.campaign.start === '2021-01-11'), 'M-4: a set without donor rows keeps its versions');
    }
    // M-2 (04-12): two quests of the same name in one week read apart by their rewards (the text of their original banners)
    check(V('gems@2021-02-08').weekTitle === 'VIP! Gems: Power Gem x10, Speed Gem x100, Moogle 6★' && V('gems@2021-02-08#2').weekTitle === 'VIP! Gems: Speed Gem x10, Moogle 6★, Moogle 6★'
      && V('medal@2021-01-04').weekTitle === 'VIP! Medal Quest', `week titles of a pair (${V('gems@2021-02-08').weekTitle} / ${V('gems@2021-02-08#2').weekTitle})`);
    check(V('gems@2021-02-08').banner === 'Special - VIP WW2021 k9Gems banner KHUX.png' && V('gems@2021-02-08#2').banner === '', `banner: the donor row's original (${V('gems@2021-02-08').banner} / ${V('gems@2021-02-08#2').banner})`);
    const famD = require('./special-pages').familiesOf(od.index.entries);
    check(!famD.some((f) => f.list.some((x) => x.absent) || (f.versions || []).some((x) => x.absent)), 'catalogue page: absent versions left out');
    const ab = V('gems@2020-12-21');
    check(ab && ab.absent === true && !(ab.stageIds || []).length && !od.evStageRows.some((r) => r.eventStageId === ab.evStageId), `absent version for a set missing in a donor week (${JSON.stringify(ab)})`);
    check(!V('medal@2020-12-28#x') && V('medal@2020-12-28') && V('medal@2020-12-28').absent === true, 'medal absent on 2020-12-28');
    // a donor row before the window (2020-12-07: only «VIP! Gems», I-348 part 5): one more version that week, the catalogue
    // weeks stay and no absent version is made for that week
    const od7 = ms.build({ ...rulesD, weekly: weeklyD }, catD, masterD, { donorWeekly: { ...donorWeekly, rows: [{ week: '2020-12-14', quest: 'VIP! Gems', rewards: [R(5, 48, 10, { name: 'Power Gem' }), R(5, 49, 100, { name: 'Speed Gem' }), moogle] }, ...rows] } });
    const V7 = (k) => od7.index.entries.find((x) => x.key === k);
    check(V7('gems@2020-12-14') && !V7('gems@2020-12-14').absent && V7('gems@2020-12-14').source === 'relux-2021', `donor row before the window served (${JSON.stringify(V7('gems@2020-12-14') && { a: V7('gems@2020-12-14').absent, s: V7('gems@2020-12-14').source })})`);
    check(V7('medal@2020-12-14') && !V7('medal@2020-12-14').absent && V7('medal@2020-12-14').source !== 'relux-2021', 'the catalogue week before the window stays');
    check(!od7.index.entries.some((x) => x.absent && x.campaign && x.campaign.start === '2020-12-14'), 'no absent version before the window');
    let bad = '';
    try { ms.build({ ...rulesD, weekly: weeklyD }, catD, masterD, { donorWeekly: { ...donorWeekly, rows: [{ ...rows[0], rewards: [R(3, 1, 1, { name: 'Nope', rare: 6 }), moogle, moogle] }] } }); } catch (e) { bad = e.message; }
    check(/medal@2020-12-21/.test(bad) && /Nope/.test(bad), `unknown id throws naming key and reward (${bad})`);
    // user 04-12: weekly.keepCatalogue lists catalogue weeks kept inside the window (Chirithy Snowman 2020-12-21): the version
    // stays and its set gets no absent marker that week
    const catK = { ...catD, vip_recurring_weekly: { ...catD.vip_recurring_weekly, 'VIP! Medal Quest': [...catD.vip_recurring_weekly['VIP! Medal Quest'],
      { banner: 'Kept Dec 28', dates: '12/28/20 - 01/03/21', rewards: ['1 6★ Cid', '1 6★ Cid', '1 6★ Cid'] }] } };
    const ok = ms.build({ ...rulesD, weekly: { ...weeklyD, keepCatalogue: ['medal@2020-12-28'] } }, catK, masterD, { donorWeekly });
    const kv = ok.index.entries.find((x) => x.key === 'medal@2020-12-28');
    check(kv && !kv.absent && kv.weekTitle === 'Kept Dec 28' && kv.source !== 'relux-2021', `keepCatalogue: the wiki week stays (${JSON.stringify(kv && { a: kv.absent, t: kv.weekTitle })})`);
    const plain = ms.build({ ...rulesD, weekly: weeklyD }, catD, masterD);
    check(plain.index.entries.filter((x) => x.weekOf).map((x) => x.key).join() === 'medal@2021-01-04,medal@2020-12-14', `no extract = catalogue only (${plain.index.entries.filter((x) => x.weekOf).map((x) => x.key)})`);
  }
  check(ow.evStageRows.filter((r) => r.eventStageId >= 7700).map((r) => `${r.eventStageId}:${r.validStageId}`).join() === '7700:1,7705:1,7701:1', 'one evStage row per version');
  check(ow.maps.filter((m) => m.stageId >= 977000).length === 3 && ow.maps.filter((m) => m.stageId >= 977000).every((m) => m.targetReward === 1 && m.enemies.flat().every((x) => x.reward === 1) && m.level === 15), 'a map per version: row 1 on every enemy, level of the set\'s quest');
  check(ow.stageRows.every((r) => r.stageId < 980000 && ![95100, 95200].includes(r.stageId)), 'stage ids < 980000, never 95100 / 95200');
  // the Special tab: the week's version instead of the set's entry; two versions are two stages with their own objectives
  const sp = require('./special');
  const ls = (from, to) => sp.currentEntries(ow.index, { period: 4, shopFrom: from, shopTo: to }).filter((x) => x.vip).map((x) => x.key).join();
  check(ls('2020-06-08', '2020-06-14') === 'beta@2020-06-01', `week 2020-06-08: its version only (${ls('2020-06-08', '2020-06-14')})`);
  check(ls('2020-06-15', '2020-06-21') === 'beta@2020-06-15,beta@2020-06-15#2', `week with two rows: both (${ls('2020-06-15', '2020-06-21')})`);
  check(ls('2020-06-22', '2020-06-28') === 'beta', 'week without a row: the set\'s entry (fallback)');
  const done = { 977050: [1, 2, 3] };
  const evs = sp.specialEvents(ow.index, { period: 4, weekday: 'Mon', vip: true, pinnedKey: '', shopFrom: '2020-06-15', shopTo: '2020-06-21',
    dayEndStr: 'D', weekEndStr: 'W', imgBase: '', stageState: (id) => ({ score: 0, playStatus: id in done ? 2 : 0, clearMissionIds: done[id] || [] }) });
  check(evs.find((x) => x.eventStageId === 7705)?.complete === 1 && evs.find((x) => x.eventStageId === 7701)?.complete === 0, 'objectives per week version (stage), not shared');
  // ids stay frozen when the table grows / reorders; a frozen key without a row and an unknown reward are rejected
  const catW2 = { ...catW, vip_recurring_weekly: { 'VIP! Beta': [catW.vip_recurring_weekly['VIP! Beta'][2], { banner: 'New', dates: '06/22/20 - 06/28/20', rewards: ['1 7★ Star', '1 6★ Moogle', '1 6★ Moogle'] }, ...catW.vip_recurring_weekly['VIP! Beta']] } };
  const frozenAll = Object.fromEntries(wk.map((x) => [x.key, { evStageId: x.evStageId }]));
  const ow2 = ms.build({ ...rules, weekly: { ...weekly, versions: frozenAll } }, catW2, masterW);
  const ids2 = Object.fromEntries(ow2.index.entries.filter((x) => x.weekOf).map((x) => [x.key, x.evStageId]));
  check(ids2['beta@2020-06-01'] === 7700 && ids2['beta@2020-06-15'] === 7705 && ids2['beta@2020-06-15#2'] === 7701 && ids2['beta@2020-06-22'] === 7702, `frozen ids kept, new version next free (${JSON.stringify(ids2)})`);
  const badW = (w, why, cat = catW) => { let t = false; try { ms.build({ ...rules, weekly: w }, cat, masterW); } catch { t = true; } check(t, why); };
  badW({ ...weekly, versions: { ...weekly.versions, 'beta@2020-07-06': { evStageId: 7800 } } }, 'frozen version without a table row rejected');
  badW({ ...weekly, aliases: {} }, 'reward not in the master without an alias rejected');
  badW({ ...weekly, sets: { 'VIP! Beta': { entry: 'nope' } } }, 'set on an unknown entry rejected');
  // fix round 1: a dropped version (its rewards are a campaign's) is left out, its id stays reserved
  const ow3 = ms.build({ ...rules, weekly: { ...weekly, versions: { ...weekly.versions, 'beta@2020-06-01': { evStageId: 7700, dropped: 'given by campaign C1' } } } }, catW, masterW);
  const ids3 = Object.fromEntries(ow3.index.entries.filter((x) => x.weekOf).map((x) => [x.key, x.evStageId]));
  check(!('beta@2020-06-01' in ids3) && ids3['beta@2020-06-15'] === 7705 && ids3['beta@2020-06-15#2'] === 7701 && !ow3.evStageRows.some((r) => r.eventStageId === 7700),
    `dropped version: left out, id 7700 reserved (${JSON.stringify(ids3)})`);
  // fix round 1: campaign ids (7501 up) and week-version ids (7700 up) never collide
  const errOf = (r, cat) => { try { ms.build(r, cat, masterW); return ''; } catch (err) { return err.message; } };
  check(/week-version id 7650 outside 7700-7999/.test(errOf({ ...rules, weekly: { ...weekly, versions: { ...weekly.versions, 'beta@2020-06-15': { evStageId: 7650 } } } }, catW)),
    'a frozen week-version id below 7700 rejected with a clear message');
  // 03-11 (Spirit parts restored): «Spirit: <name> xN» = reward type 33 (petPartsId) from master petParts; a set with
  // spirit: true pays its parts as Spirit parts (not the avatar accessory of the same name), the original 3rd reward
  // (Moogle 6★) stays; a part without a petParts row (graphics not approved yet) falls back to the filler, reported
  const masterP = { ...masterW, petParts: [{ petPartsId: 402091, name: 'Fur Hat' }, { petPartsId: 304021, name: 'Fur Head' }, { petPartsId: 308021, name: 'Fur Body' }],
    avatarParts: [{ avatarPartsId: 208001, name: 'Fur Hat', gender: 1 }, { avatarPartsId: 208002, name: 'Fur Hat', gender: 2 }] };
  const catP = { ...catW, vip_recurring_weekly: { 'VIP! Spirit': [
    { banner: 'Get Fur Hat spirit part!', dates: '06/01/20 - 06/07/20', rewards: ['1400 Jewels', 'Fur Hat', '1 6★ Moogle'] },
    { banner: 'Get Fur spirit parts!', dates: '06/08/20 - 06/14/20', rewards: ['1400 Jewels', 'Fur Head', 'Fur Body'] },
    { banner: 'Get Lost spirit part!', dates: '06/15/20 - 06/21/20', rewards: ['1400 Jewels', 'Not Approved Yet', '1 6★ Moogle'] },
  ] } };
  const op = ms.build({ ...rules, weekly: { sets: { 'VIP! Spirit': { entry: 'beta', spirit: true } } } }, catP, masterP);
  const pv = op.index.entries.filter((x) => x.weekOf);
  const prow = (k) => op.stageRows.find((r) => r.stageId === (pv.find((x) => x.key === k) || { stageIds: [] }).stageIds[0]) || {};
  check(prow('beta@2020-06-01').submissionRewardType?.join() === '2,33,3' && prow('beta@2020-06-01').submissionItemId?.join() === '0,402091,90016',
    `spirit set: Jewels, the Spirit part (type 33), Moogle 6★ (${prow('beta@2020-06-01').submissionRewardType} / ${prow('beta@2020-06-01').submissionItemId})`);
  check(prow('beta@2020-06-08').submissionRewardType?.join() === '2,33,33' && prow('beta@2020-06-08').submissionItemId?.join() === '0,304021,308021', 'spirit set: two parts in one week');
  check(prow('beta@2020-06-15').submissionRewardType?.join() === '2,3,3' && op.report.weeklyLeftOut.some(([k, i, n]) => k === 'beta@2020-06-15' && i === 2 && n === 'Not Approved Yet'),
    'spirit set: a part without a petParts row -> Moogle 6★, reported');
  check(!op.stageRows.some((r) => (r.submissionRewardType || []).includes(20)), 'spirit set: no avatar part (type 20)');
  // explicit label in an entry's rewards; an unknown Spirit part is rejected like any unknown reward
  const opE = ms.build({ ...rules, entries: rules.entries.map((x) => (x.key === 'beta' ? { ...x, rewards: ['Jewel x1400', 'Spirit: Fur Hat x1', 'Moogle 6★ x1'] } : x)) }, catalogue, masterP);
  const be = opE.stageRows.find((r) => r.stageId === opE.index.entries.find((x) => x.key === 'beta').stageIds[0]);
  check(be.submissionRewardType.join() === '2,33,3' && be.submissionItemId.join() === '0,402091,90016', `«Spirit: Fur Hat x1» -> [33, 402091] (${be.submissionRewardType} / ${be.submissionItemId})`);
  let badP = false;
  try { ms.build({ ...rules, entries: rules.entries.map((x) => (x.key === 'beta' ? { ...x, rewards: ['Jewel x1400', 'Spirit: Nope x1', 'Moogle 6★ x1'] } : x)) }, catalogue, masterP); } catch { badP = true; }
  check(badP, 'unknown «Spirit: …» reward rejected');
}
{
  const catC = { ...catalogue, quests: [...catalogue.quests, { quest: 'VIP! Medal Quest', series: 'VIP! Medal Quest', world: 'Wonderland', room: "White Rabbit's House", ap: 'zero', level: '15', target: 'King Pretender', objectives: [
    'Complete without having to continue -> (See table) x1', 'Complete without having to continue -> (See table) x1', 'Complete without having to continue -> (See table) x1'] }],
  vip_limited_campaigns_ww: [{ id: 'E1-1', notice: 1, date: '2020-06-01', title: 'A', start: '2020-06-01', end: '2020-06-08' }, { id: 'E2-1', notice: 2, date: '2020-06-08', title: 'B', start: '2020-06-08', end: '2020-06-15' }] };
  const part = { parts: [{ quest: 'VIP! X', rewards: ['Cid 6★ x1', 'Cid 6★ x1', 'Cid 6★ x1'] }] };
  const errOf = (campaigns) => { try { ms.build({ ...rules, campaigns }, catC, master); return ''; } catch (err) { return err.message; } };
  check(/campaign C2: evStageId 7700 in the week-version range \(7700\+\)/.test(errOf({ C1: { ...part, evStageId: 7699 }, C2: part })), `next campaign id reaching 7700 rejected (${errOf({ C1: { ...part, evStageId: 7699 }, C2: part })})`);
  check(/campaign C1: evStageId 7700 in the week-version range/.test(errOf({ C1: { ...part, evStageId: 7700 }, C2: { ...part, evStageId: 7501 } })), 'frozen campaign id 7700 rejected');
  check(errOf({ C1: { ...part, evStageId: 7698 }, C2: part }) === '', 'campaign ids up to 7699 accepted');
}

// errors on bad rules
const bad = (r, why) => { let t = false; try { ms.build({ ...rules, entries: r }, catalogue, master); } catch { t = true; } check(t, why); };
bad([{ ...rules.entries[0], evStageId: 7002 }, rules.entries[1]], 'duplicate evStageId rejected');
bad([{ ...rules.entries[0], series: ['Nope'] }], 'entry without quests rejected');
bad([{ ...rules.entries[0], drops: [{ type: 3, id: 12345, num: 1 }] }], 'drop not in the medal table rejected');
bad([{ ...rules.entries[0], objectives: { 'Alpha III': ['a -> Munny x1', 'b -> Munny x1', 'c -> Munny x1'] } }], 'objectives override for a quest the entry does not pick rejected');

// I-348 Adamantite Ore Challenge (user 04-12): an entry on ORIGINAL stage rows and JP maps (donorStages): the private extract
// (stages, drops) and the map import report (import_event_stages.py: status per map key, POI of the imported maps)
const AD_SUB = (o) => ({ validSubmission: 3, submissionRequire: [10, 10, 25], submissionName: ['Complete without having to continue', 'Complete without having to continue', 'Equip the %s Keyblade'],
  submissionDataType: [1, 1, 3], submissionIdType: [0, 0, 5], submissionId: [0, 0, 3000], submissionNum: [0, 0, 0], submissionRewardType: [3, 7, 14],
  submissionItemId: [90076, 12006, 0], submissionSkillType: [0, 0, 0], submissionSkillId: [0, 0, 0], submissionSkillLv: [0, 0, 0], submissionItemNum: [1, 1, 20], ...o });
const adStage = (stageId, part, o = {}) => ({ stageId, keyblade: 'Lady Luck', part, name: `Lady Luck Pt. ${part}`, mapName: 'Boardwalk', worldId: 1, thumbId: 70000,
  useAp1x: 20, disableContinue: 0, ...AD_SUB(o.sub || {}), clearGetItem: [{ type: 2, id: 0, num: 30 }], bgmField: 21, bgmBattle: 22, bgmBoss: 23,
  map: { target: 11003, targetName: 'King Pretender', cardLevel: 110 + part * 10 }, ...o.row });
const AD_EXT = { stages: [adStage(60410, 1), adStage(60411, 2, { sub: { submissionRewardType: [3, 14, 14], submissionItemId: [90076, 0, 0], submissionItemNum: [2, 20, 20] } }), adStage(60412, 3)],
  drops: [{ rewardId: 60410, validReward: 2, display: [1, 1], type: [3, 3], id: [90076, 90076], assignSkillType: [0, 0], assignSkillId: [0, 0], assignSkillLv: [0, 0], num: [1, 1], odds: [10000, 4000] }] };
const AD_MAPS = { report: { stages: [{ key: 60410, status: 'imported' }, { key: 60411, status: 'imported' }, { key: 60412, status: 'skipped', why: 'enemies not in the master: [1609110097]' }] },
  poi: { 60410: { chests: [{ uid: 9, reward: 1, kind: 0, map: 0 }], enemies: [{ uid: 1, enemyId: 11003, reward: 60410, map: 0 }, { uid: 2, enemyId: 1003, reward: 1, map: 0 }] },
    60411: { chests: [], enemies: [{ uid: 1, enemyId: 1003, reward: 60410, map: 0 }] } } };
const AD_ENTRY = { key: 'ad-ll', evStageId: 7091, donorStages: [60410, 60411, 60412], name: 'Adamantite Ore Challenge (Lady Luck)', family: 'SQ08', periods: [4],
  from: '2020-06-04', days: ['Thu'], vip: false, vipUnlock: false, replacedBy: null, removed: '', resetGroup: '', useAp: [20], banner: 'Special - Adamantite Ore Challenge banner KHUX.png', drops: [] };
const AD_RULES = { ...rules, entries: [...rules.entries, AD_ENTRY],
  donorWeeks: [{ of: 'ad-ll', evStageId: 7110, start: '2020-05-25', end: '2020-05-31', parts: 1 }, { of: 'ad-ll', evStageId: 7111, start: '2020-06-01', end: '2020-06-03', parts: 3 }] };
const AD_MASTER = { ...master, title: [{ titleId: 12006, title: 'Proficient' }] };
{
  const ad = ms.build(AD_RULES, catalogue, AD_MASTER, { donorStages: { extract: AD_EXT, ...AD_MAPS } });
  const row = (id) => ad.stageRows.find((r) => r.stageId === id);
  const r1 = row(970910), r2 = row(970911);
  check(r1 && r2 && !row(970912), `Adamantite: stage rows of the imported maps only (${ad.stageRows.filter((r) => r.stageId >= 970910 && r.stageId <= 970914).map((r) => r.stageId)})`);
  check(r1 && r1.stageBinId === 60410 && r1.name === 'Lady Luck Pt. 1' && r1.mapName === 'Boardwalk' && r1.useAp === 20 && r1.stageKind === 2 && r1.worldId === 1
    && r1.chapterId === 970 && r1.raidBoss === 0 && r1.addLevel === 0 && r1.validBeforeDrama === 0 && r1.bgmField === 21 && r1.bgmBoss === 23,
  `Adamantite: stage row on the original map (stageBinId 60410, AP 20, music of the row): ${JSON.stringify(r1 && [r1.stageBinId, r1.name, r1.useAp, r1.chapterId, r1.raidBoss, r1.bgmField])}`);
  check(r1 && r1.submissionRequire.join() === '10,10,25' && r1.submissionName[2] === 'Equip the %s Keyblade' && r1.submissionId.join() === '0,0,3000'
    && r1.submissionRewardType.join() === '3,7,14' && r1.submissionItemId.join() === '90076,12006,0' && r1.submissionItemNum.join() === '1,1,20',
  'Adamantite: objectives and rewards of the 2021 row as they are (Equip the Lady Luck Keyblade = keyblade 3000)');
  check(r1 && r1.validClearGetItem === 1 && r1.clearGetItemType.join() === '2' && r1.clearGetItemNum.join() === '30' && r1.clearGetAssignSkillType.length === 1,
    'Adamantite: first clear Jewel x30 of the original row');
  check(r2 && r2.submissionItemNum[0] === 2, 'Adamantite: each row its own rewards');
  const ev = (id) => ad.evStageRows.find((r) => r.eventStageId === id);
  check(ev(7091) && ev(7091).stageId.join() === '970910,970911' && ev(7091).validStageId === 2, `Adamantite: evStage 7091 lists the served parts (${ev(7091) && ev(7091).stageId})`);
  check(ev(7110) && ev(7110).stageId.join() === '970910' && ev(7111) && ev(7111).stageId.join() === '970910,970911',
    'Adamantite: a week of the weekly rotation lists its first parts (shared stage rows: objectives once, as the original reused 60410)');
  const en = ad.index.entries.find((e) => e.key === 'ad-ll');
  check(en && en.vipUnlock === false && en.from === '2020-06-04' && en.stageIds.join() === '970910,970911' && en.useAp.join() === '20,20', 'Adamantite: index entry (vipUnlock, from, stages, AP)');
  const s1 = en && en.stages[0];
  check(s1 && s1.mapKey === 60410 && s1.originalDrops === true && s1.wikiLv === 120 && s1.target === 'King Pretender' && s1.room === 'Boardwalk' && s1.world === 'Daybreak Town'
    && s1.quest === 'Lady Luck Pt. 1' && s1.dropRewardIds.join() === '60410', `Adamantite: index stage (map key, level, target, original drops): ${JSON.stringify(s1)}`);
  const wk = ad.index.entries.filter((e) => e.weekOf === 'ad-ll');
  check(wk.map((e) => `${e.key}:${e.evStageId}:${e.stageIds.join('+')}`).join() === 'ad-ll@2020-05-25:7110:970910,ad-ll@2020-06-01:7111:970910+970911',
    `Adamantite: week versions (${wk.map((e) => e.key)})`);
  check(wk.every((e) => e.replacedBy === 'ad-ll' && e.days === 'all' && !e.vip && e.family === 'SQ08' && e.periods.join() === '4' && e.name === AD_ENTRY.name && e.campaign && e.stages.length === e.stageIds.length),
    'Adamantite: week versions every day, free, replaced by (kept through) the daily entry');
  check(wk[0] && wk[0].weekTitle === 'Adamantite Ore Challenge (Lady Luck) Pt. 1' && wk[1].weekTitle === 'Adamantite Ore Challenge (Lady Luck) Pt. 1-3', `Adamantite: week titles (${wk.map((e) => e.weekTitle)})`);
  check(!ad.maps.some((m) => [970910, 970911].includes(m.stageId)), 'Adamantite: no generated map for a quest on its original map');
  check(Object.keys(ad.poi || {}).join() === '60410,60411' && ad.index.own && ad.index.own.poi.join() === '60410,60411' && ad.index.own.reward.join() === '60410',
    `Adamantite: POI of the served maps and own lists (${JSON.stringify(ad.index.own)})`);
  check((ad.donorRewardRows || []).map((r) => r.rewardId).join() === '60410' && ad.donorRewardRows[0].odds.join() === '10000,4000', 'Adamantite: original drop rows of the maps');
  check(ad.report.donorLeftOut.map((x) => x[0]).join() === '60412', `Adamantite: a part whose map is not imported is left out and reported (${JSON.stringify(ad.report.donorLeftOut)})`);
  // a map reward row in neither the master nor the extract: the part is left out (the client reads that row after /stage/start)
  const bad = ms.build(AD_RULES, catalogue, AD_MASTER, { donorStages: { extract: AD_EXT, report: AD_MAPS.report, poi: { ...AD_MAPS.poi, 60411: { chests: [], enemies: [{ uid: 1, enemyId: 1003, reward: 60499, map: 0 }] } } } });
  check(!bad.stageRows.some((r) => r.stageId === 970911) && bad.report.donorLeftOut.some(([k, why]) => k === 60411 && /60499/.test(why)), 'Adamantite: a part with a missing reward row is left out');
  // without the private extract (clean PC): the entry stays in the catalogue as not built, no rows, no weeks
  const none = ms.build(AD_RULES, catalogue, AD_MASTER);
  const en0 = none.index.entries.find((e) => e.key === 'ad-ll');
  check(en0 && en0.removed === 'no-source' && !en0.stageIds.length && !none.evStageRows.some((r) => [7091, 7110, 7111].includes(r.eventStageId))
    && !none.index.entries.some((e) => e.weekOf === 'ad-ll') && !none.stageRows.some((r) => r.stageId >= 970910 && r.stageId <= 970914), 'Adamantite without the extract: not built');
  // a week of an unknown entry, or with a repeated id, stops the run
  let threw = false;
  try { ms.build({ ...AD_RULES, donorWeeks: [{ of: 'nope', evStageId: 7112, start: '2020-05-25', end: '2020-05-31', parts: 1 }] }, catalogue, AD_MASTER, { donorStages: { extract: AD_EXT, ...AD_MAPS } }); } catch { threw = true; }
  check(threw, 'Adamantite: a week of an unknown entry stops the run');
}

// patch: twice on a temp master copy gives identical files; old 970123 row dropped
const dir = fs.mkdtempSync(path.join(TMP, 'special-'));
try {
  for (const [k, v] of Object.entries(master)) fs.writeFileSync(path.join(dir, k + '.json'), JSON.stringify(v));
  fs.writeFileSync(path.join(dir, 'evStage.json'), '[]');
  const opts = { rules, catalogue, gameDataDir: dir };
  ms.patch(dir, opts);
  const snap = () => ['stage', 'evStage', 'reward', 'special', 'enemy'].map((f) => fs.readFileSync(path.join(dir, f + '.json'), 'utf8'));
  const first = snap();
  ms.patch(dir, opts);
  check(JSON.stringify(first) === JSON.stringify(snap()), 'patch is idempotent');
  const st = JSON.parse(first[0]);
  check(!st.some((r) => r.stageId === 970123) && st.filter((r) => r.stageKind === 2).length === 4 && st[0].stageId === 1010, 'patch replaces own stage rows');
  check(JSON.parse(first[1]).length === 3 && JSON.parse(first[2]).length === 4, 'patch evStage and reward rows (2 drops + CP row + row 1)');
  check(JSON.parse(first[4]).filter((r) => r.enemyId === ms.DUMMY_ENEMY_ID).length === 1 && JSON.parse(first[4]).length === master.enemy.length + 2,
    'patch adds the dummy enemy row once');
  check(JSON.parse(first[3]).catalog.evStageId === 7000, 'patch writes special.json');
  const sm = fs.existsSync(path.join(dir, 'special_maps.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'special_maps.json'), 'utf8')) : null;
  check(Array.isArray(sm) && sm.length === 4, 'patch writes special_maps.json');
  // a reward row in the own range that the previous run did not write (e.g. make-game-tables from the POI) is foreign:
  // the guard runs on the unfiltered table
  const rw = JSON.parse(first[2]);
  const rejects = (rows, why) => {
    fs.writeFileSync(path.join(dir, 'reward.json'), JSON.stringify(rows));
    let threw = false;
    try { ms.patch(dir, opts); } catch { threw = true; }
    check(threw, why);
    fs.writeFileSync(path.join(dir, 'reward.json'), first[2]);
  };
  rejects([...rw, { ...rw[0], rewardId: 970050 }], 'foreign reward row 970050 (not listed by the previous run) rejected');
  rejects([...rw, { ...rw[0], rewardId: 980000 }], 'foreign reward row 980000 rejected');
  // off switch and missing private catalogue: skip with a message, no throw, nothing written
  const before = snap();
  const env = { off: process.env.KHUX_SPECIAL, src: process.env.KHUX_SPECIAL_SRC };
  try {
    process.env.KHUX_SPECIAL = '0';
    check(ms.patch(dir, opts) === null && JSON.stringify(before) === JSON.stringify(snap()), 'KHUX_SPECIAL=0: skipped');
    delete process.env.KHUX_SPECIAL;
    process.env.KHUX_SPECIAL_SRC = path.join(dir, 'missing.json');
    let r, err = null;
    try { r = ms.patch(dir, { rules, gameDataDir: dir }); } catch (e) { err = e; }
    check(!err && r === null && JSON.stringify(before) === JSON.stringify(snap()), `missing catalogue: skipped with a warning (${err && err.message})`);
  } finally {
    if (env.off === undefined) delete process.env.KHUX_SPECIAL; else process.env.KHUX_SPECIAL = env.off;
    if (env.src === undefined) delete process.env.KHUX_SPECIAL_SRC; else process.env.KHUX_SPECIAL_SRC = env.src;
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

// I-348 Adamantite: patch merges the POI of the original maps into game_data/stage_poi.json under their map keys (the other keys
// stay) and writes the original drop rows (a row with the same id written before, e.g. by make-game-tables from the POI, is
// replaced); a second run gives the same files; a run without the extract takes its own keys and rows away again
{
  const d2 = fs.mkdtempSync(path.join(TMP, 'special-ad-'));
  try {
    for (const [k, v] of Object.entries(AD_MASTER)) fs.writeFileSync(path.join(d2, k + '.json'), JSON.stringify(v));
    fs.writeFileSync(path.join(d2, 'evStage.json'), '[]');
    fs.writeFileSync(path.join(d2, 'reward.json'), JSON.stringify([...AD_MASTER.reward, { ...AD_MASTER.reward[0], rewardId: 60410, num: [9] }]));
    fs.writeFileSync(path.join(d2, 'stage_poi.json'), JSON.stringify({ 1010: { chests: [], enemies: [{ uid: 1, enemyId: 1, reward: 1, map: 0 }] } }));
    const opts = { rules: AD_RULES, catalogue, gameDataDir: d2, donorStages: { extract: AD_EXT, ...AD_MAPS } };
    const snap = () => ['stage', 'evStage', 'reward', 'special', 'stage_poi'].map((f) => fs.readFileSync(path.join(d2, f + '.json'), 'utf8'));
    ms.patch(d2, opts);
    const a = snap();
    ms.patch(d2, opts);
    check(JSON.stringify(a) === JSON.stringify(snap()), 'Adamantite patch is idempotent');
    const poi = JSON.parse(a[4]), rw = JSON.parse(a[2]);
    check(Object.keys(poi).join() === '1010,60410,60411', `Adamantite patch: POI keys ${Object.keys(poi)}`);
    check(rw.filter((r) => r.rewardId === 60410).length === 1 && rw.find((r) => r.rewardId === 60410).odds.join() === '10000,4000', 'Adamantite patch: the original drop row replaces the old 60410');
    ms.patch(d2, { ...opts, donorStages: null });
    const b = snap();
    check(Object.keys(JSON.parse(b[4])).join() === '1010' && !JSON.parse(b[2]).some((r) => r.rewardId === 60410), 'Adamantite patch without the extract: own POI keys and drop rows taken away');
  } finally { fs.rmSync(d2, { recursive: true, force: true }); }
}

// --- authored rules (server/special_periods.json) -----------------------------------------------------------
const real = require('./special_periods.json');
check(Array.isArray(real.periods) && real.periods.length === 5 && real.periods.every((p) => p.n && p.name && p.from && p.to), 'periods {n, name, from, to}');
check(real.periods[3].from === '2020-05-23' && real.periods[3].to === '2020-11-15', 'period 4 dates (spec 5.1)');
check(Array.isArray(require('./special').PERIODS) && require('./special').PERIODS.length === 5, 'special.js reads the periods array');
const p4 = real.entries.filter((e) => e.periods.includes(4) && !e.weeklyOnly);
check(p4.filter((e) => e.resetGroup === 'cid').length === 7, '7 Daily Cid entries');
check(p4.filter((e) => e.vip).length === 9, '9 VIP entries (6 + VIP! Materials 1-2 and VIP! Jewels & Spirit Part, Task 12; VIP! Skill is weeklyOnly)');
check(real.entries.filter((e) => e.removed === 'no-use').length === 1, 'Mythril Madness removed (the Adamantite Ore Challenge is served again, I-348)');
// I-353: a VIP entry wears VIP art: an original «Special - VIP ...» banner, or the free weekday art with vipTab (the red
// «VIP Quest» tab drawn by recon/tools/make_special_banners.py); campaigns have their own VIP art (rules.campaigns)
const vipArt = (e) => /^Special - VIP /.test(e.banner || '') || e.vipTab === true;
const noVipArt = real.entries.filter((e) => e.vip && !vipArt(e)).map((e) => e.key);
// user 01-12: every VIP entry wears the same purple «VIP Quest» tab (the Special Catalog colour), originals with VIP art too
const noTab = real.entries.filter((e) => e.vip && e.vipTab !== true).map((e) => e.key);
check(!noTab.length, `VIP entries without the VIP Quest tab: ${noTab.join(', ')}`);
check(!noVipArt.length, `I-353: VIP entries without VIP art: ${noVipArt.join(', ')}`);
check(['cid-vip-mon', 'cid-vip-sun'].every((k) => real.entries.find((e) => e.key === k).banner === 'Special - VIP Daily Cid Medal Challenge banner KHUX.png')
  && real.entries.find((e) => e.key === 'skill-vip').banner === 'Special - VIP Skill Quests banner KHUX.png', 'I-353: VIP Daily Cid / Skill Quests on their original VIP banners');
check(new Set(real.entries.map((e) => e.evStageId)).size === real.entries.length && new Set(real.entries.map((e) => e.key)).size === real.entries.length, 'unique keys and evStageIds');
const MASTER = path.join(__dirname, 'master_data');
const SRC = process.env.KHUX_SPECIAL_SRC || 'D:\\Progetto_Restauro_KH_UX\\private\\events\\special\\special_quests.json';
if (fs.existsSync(path.join(MASTER, 'stage.json')) && fs.existsSync(SRC)) {
  const t = (n) => JSON.parse(fs.readFileSync(path.join(MASTER, n + '.json'), 'utf8'));
  const all = ms.build(real, JSON.parse(fs.readFileSync(SRC, 'utf8')), { stage: t('stage'), enemy: t('enemy'), medal: t('medal'),
    // reward rows as the regen hands them to Special: master_data also holds the rows later steps add (1905xxx events)
    material: t('material'), reward: t('reward').filter((r) => r.rewardId < 970000), skill: t('skill'), title: t('title'), avatarParts: t('avatarParts'), keyblade: t('keyblade'), enemyAttack: t('enemyAttack'),
    petParts: JSON.parse(fs.readFileSync(path.join(__dirname, 'tables', 'petParts.json'), 'utf8')) }, { donorStages: ms.readDonorStages() });
  const live = real.entries.filter((e) => !e.removed && !e.weeklyOnly);
  // I-348: the Adamantite Ore Challenge (SQ08) entries and their weeks have rows only when the private extract and the map import are on
  // disk (each built one: one evStage row); the VIP week versions are the other weekOf entries
  const adBuilt = all.index.entries.filter((e) => e.family === 'SQ08' && e.stageIds.length);
  const weeklyV = all.index.entries.filter((e) => e.weekOf && e.family !== 'SQ08');
  check(all.evStageRows.length === 1 + live.length - 9 + adBuilt.length + 153 + 206, `real build: ${all.evStageRows.length} evStage rows (1 + ${live.length - 9} + ${adBuilt.length} Adamantite + 152 campaigns + 206 week versions)`);
  // the 120 WW week-limited VIP campaigns (Task 12)
  const sp = require('./special');
  const camps = all.index.entries.filter((e) => e.campaign && !e.weekOf);
  check(camps.length === 153 && camps.map((e) => e.evStageId).sort((a, b) => a - b).every((id, i) => id === 7501 + i) && camps.every((e) => /^C\d+(-2)?$/.test(e.key)), `real build: 153 campaigns 7501-7653 (120 of 30-10, C22565 of Part 10d, 31 of I-582, 1 of I-597) (${camps.length})`);
  // final review: the frozen ids are the ones of the live index (server/game_data/special.json, read only)
  check(camps.every((e) => real.campaigns[e.key].evStageId === e.evStageId), 'real build: campaign ids not frozen in special_periods.json');
  const LIVE = path.join(__dirname, 'game_data', 'special.json');
  if (fs.existsSync(LIVE)) {
    const liveIds = new Map(JSON.parse(fs.readFileSync(LIVE, 'utf8')).entries.filter((e) => e.campaign).map((e) => [e.key, e]));
    check(camps.every((e) => liveIds.get(e.key)?.evStageId === e.evStageId && liveIds.get(e.key).stageIds.join() === e.stageIds.join()),
      'real build: campaign evStageIds / stageIds differ from the live game_data/special.json');
  }
  check(camps.every((e) => e.vip && e.stageIds.length >= 1 && e.stageIds.length <= 5 && e.campaign.start <= e.campaign.end), 'real build: campaigns VIP, 1-5 quests, window start <= end');
  const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const listedAt0 = (from) => sp.currentEntries(all.index, { period: sp.periodOf(from, real.periods), shopFrom: from, shopTo: addD(from, 6) });
  for (const e of camps) {
    const p = sp.periodOf(e.campaign.start, real.periods);
    const has = (from, to, per = p) => sp.currentEntries(all.index, { period: per, shopFrom: from, shopTo: to }).includes(e);
    check(e.periods.join() === String(p), `${e.key}: period ${e.periods} (start ${e.campaign.start})`);
    check(has(e.campaign.start, addD(e.campaign.start, 6)), `${e.key}: not listed in its first week`);
    check(!has(addD(e.campaign.end, 1), addD(e.campaign.end, 7)) && !has(addD(e.campaign.start, -7), addD(e.campaign.start, -1)), `${e.key}: listed outside its window`);
    check(!sp.pinnable(e, p).ok && (p === 5 || sp.pinnable(e, p + 1).ok), `${e.key}: without shopFrom pinnable only from a later period`);
    check(!sp.pinnable(e, p, { shopFrom: e.campaign.start }).ok && sp.pinnable(e, p, { shopFrom: addD(e.campaign.end, 1) }).ok, `${e.key}: keepable once its week is over`);
    check(sp.lockOf(e, { weekday: 'Mon', vip: false, pinned: true }) === 1 && sp.lockOf(e, { weekday: 'Mon', vip: true, pinned: false }) === 0, `${e.key}: VIP only`);
  }
  check(new Set(all.stageRows.map((r) => r.stageId)).size === all.stageRows.length, 'real build: campaign stage ids unique');
  // fix round 1 (I-1): the campaigns of 2019-01-28..03-03 are the first weeks of the recurring VIP sets; in those weeks
  // no recurring-set reward is listed twice (fillers Jewel, Avatar Coin and Moogle 6★ apart) and the recurring
  // entries vip-medal / vip-jewels-avatar start on 2019-03-04
  const rewardsOf = (en) => en.stageIds.flatMap((id) => { const r = all.stageRows.find((x) => x.stageId === id);
    return r.submissionRewardType.map((t, i) => `${t}:${r.submissionItemId[i]}`); })
    .filter((k) => !['2:0', '14:0', '3:90016', '0:0'].includes(k));
  for (let w = '2019-01-28'; w <= '2019-02-25'; w = addD(w, 7)) {
    const listed = sp.currentEntries(all.index, { period: 3, shopFrom: w, shopTo: addD(w, 6) });
    const seen = new Map(); const twice = [];
    for (const en of listed.filter((x) => x.vip)) for (const k of new Set(rewardsOf(en))) { if (seen.has(k)) twice.push(`${k} (${seen.get(k)} + ${en.key})`); else seen.set(k, en.key); }
    check(!twice.length, `week ${w}: rewards listed twice ${twice.join(', ')}`);
    check(!listed.some((x) => x.key === 'vip-medal' || x.key === 'vip-jewels-avatar'), `week ${w}: recurring vip-medal / vip-jewels-avatar listed next to the campaign`);
  }
  check(real.entries.find((e) => e.key === 'vip-medal').from === '2019-03-04' && real.entries.find((e) => e.key === 'vip-jewels-avatar').from === '2019-03-04', 'vip-medal / vip-jewels-avatar from 2019-03-04');
  // fix round 1 (I-2): the banner plate font has no «★»: campaign names without it (quest names keep it)
  check(camps.every((e) => !/★/.test(e.name)), `campaign names with ★: ${camps.filter((e) => /★/.test(e.name)).map((e) => e.key)}`);
  // round 17: the recurring VIP sets follow the weekly rotation (catalogue vip_recurring_weekly, appendix B)
  const perSet = {};
  for (const e of weeklyV) perSet[e.weekOf] = (perSet[e.weekOf] || 0) + 1;
  check(JSON.stringify(perSet) === JSON.stringify({ 'vip-medal': 54, 'vip-gems': 18, 'vip-draw-ticket': 8, 'vip-dual-meow-wow': 5, 'vip-spirit-part': 14, 'vip-jewels-avatar': 81, 'vip-subslot': 2, 'vip-skill': 24 }),
    `real build: week versions per set ${JSON.stringify(perSet)}`);
  check(weeklyV.every((e) => real.weekly.versions[e.key]?.evStageId === e.evStageId && e.evStageId >= 7700 && e.evStageId <= 7999), 'real build: week version ids frozen in special_periods.json (7700-7999)');
  // 03-11 fix: the VIP Spirit Part quests pay the Spirit part (type 33), never the avatar accessory (20); each week its
  // original part(s) (Elsa's Magic: graphics awaiting approval -> Moogle 6★ until its row exists)
  const pRows = JSON.parse(fs.readFileSync(path.join(__dirname, 'tables', 'petParts.json'), 'utf8'));
  const pName = new Map(pRows.map((r) => [r.petPartsId, r.name]));
  const spiritQ = all.index.entries.filter((e) => /spirit/i.test(JSON.stringify(e)) && e.key !== 'C60975'); // Terra Ornament A: the two avatar parts and the Spirit one
  const objs = (e) => e.stageIds.map((id) => all.stageRows.find((r) => r.stageId === id)).map((r) => r.submissionRewardType.map((t, i) => (t === 33 ? `S:${pName.get(r.submissionItemId[i])}` : `${t}:${r.submissionItemId[i]}`)));
  check(spiritQ.length === 22 && !spiritQ.some((e) => objs(e).flat().some((x) => x.startsWith('20:'))), `real build: 22 Spirit Part quests, no avatar part (${spiritQ.length})`);
  const wkParts = Object.fromEntries(weeklyV.filter((e) => e.weekOf === 'vip-spirit-part').map((e) => [e.key.split('@')[1], objs(e)[0].join('|')]));
  const WANT = { '2020-03-09': '2:0|S:Double Cookie Headband|3:90016', '2020-03-23': '2:0|S:Lion Dancer|3:90016', '2020-03-30': '2:0|S:Chocolate Hamstar Head|S:Chocolate Hamstar Body',
    '2020-04-13': '2:0|S:Balloon Olaf & Sven|3:90016', '2020-05-25': "2:0|S:Goofy's Hat|3:90016", '2020-06-22': '2:0|S:Word Bubble: I Love Sora|3:90016',
    '2020-06-29': '2:0|S:Balloon Aqua|3:90016', '2020-08-03': '2:0|S:Cool Sunglasses|3:90016', '2020-08-17': '2:0|S:XIII Replica Hood|3:90016' };
  for (const [w, v] of Object.entries(WANT)) check(wkParts[w] === v, `real build: VIP Spirit Part week ${w}: ${wkParts[w]} (want ${v})`);
  check(wkParts['2020-04-06'] === (pRows.some((r) => r.name === "Elsa's Magic") ? "2:0|S:Elsa's Magic|3:90016" : '2:0|3:90016|3:90016'), `real build: Elsa's Magic week (${wkParts['2020-04-06']})`);
  const camp = (k) => objs(all.index.entries.find((e) => e.key === k)).map((x) => x.join('|'));
  check(camp('C48231')[2] === 'S:Festive Fur|S:Turkey Leg|S:Festive Sled', `real build: C48231 Festive Spirit Parts (${camp('C48231')[2]})`);
  check(camp('C34678').slice(1).join(' / ') === 'S:Gold Reinstar Ears|S:Gold Reinstar Head|S:Gold Reinstar Body / S:Gold Reinstar Legs|S:Gold Reinstar Tail|3:90016', `real build: C34678 Gold Reinstar (${camp('C34678')})`);
  check(camp('C41613')[0] === '2:0|S:Balloon Moogle & Chirithy|3:90016' && camp('C38260')[0] === '2:0|S:Rose Flower Petals|3:90016', 'real build: campaign Spirit parts (Balloon Moogle & Chirithy, Rose Flower Petals)');
  check(Object.keys(real.weekly.versions).filter((k) => !k.startsWith('_')).length === 234, 'real build: 234 frozen week-version ids (3 dropped, reserved; 25 of the 2021 master weeks, I-348 parts 4-5)');
  // fix round 1 (ruling): the two clipped Medal Quest rows of 2019-03-04 are the campaigns' (C49538 / C49546, C50518): dropped, ids reserved
  const dropped = Object.entries(real.weekly.versions).filter(([k, v]) => !k.startsWith('_') && v.dropped).map(([k, v]) => `${k}:${v.evStageId}`);
  check(dropped.join() === 'vip-medal@2019-03-04:7700,vip-medal@2019-03-04#2:7701,vip-skill@2021-01-04#2:7893' && !all.evStageRows.some((r) => [7700, 7701, 7893].includes(r.eventStageId)), `real build: dropped versions ${dropped}`);
  // cross-check: no week version gives a 7★ medal that a campaign of an overlapping week already gives
  const rare7 = new Set(t('medal').filter((m) => m.rare === 7).map((m) => m.medalId));
  const medals7 = (en) => en.stageIds.flatMap((id) => { const r = all.stageRows.find((x) => x.stageId === id); return r.submissionItemId.filter((m, i) => r.submissionRewardType[i] === 3 && rare7.has(m)); });
  const clash = [];
  // (the row's own first week, before the clip to the entry's from: clippedFrom)
  for (const v of weeklyV) for (const c of camps.filter((c) => c.campaign.start <= v.campaign.end && c.campaign.end >= (v.clippedFrom || v.campaign.start))) {
    const both = medals7(v).filter((m) => medals7(c).includes(m));
    if (both.length) clash.push(`${v.key} / ${c.key}: ${both}`);
  }
  check(!clash.length, `real build: 7★ medals of a week version also given by an overlapping campaign: ${clash.join('; ')}`);
  // bench rev 223: Shop weeks starting on Thursday (tranche days) list one version per set too: the one containing the
  // first day; two only when two original banners of the set ran on that day
  const jaThu = listedAt0('2020-09-03').filter((e) => e.weekOf === 'vip-jewels-avatar').map((e) => e.key);
  check(jaThu.join() === 'vip-jewels-avatar@2020-08-31', `real build: Shop week Thu 2020-09-03: one Jewels & Avatar Parts version (${jaThu})`);
  const extra = [];
  for (let d = '2018-10-01'; d <= '2021-05-31'; d = addD(d, 1)) {
    if (![1, 4].includes(new Date(d + 'T00:00:00Z').getUTCDay())) continue;
    const by = {};
    for (const en of listedAt0(d)) if (en.weekOf) (by[en.weekOf] ||= []).push(en);
    for (const [set, vs] of Object.entries(by)) if (vs.length > 1 && !vs.every((v) => v.campaign.start <= d && v.campaign.end >= d)) extra.push(`${d} ${set}: ${vs.map((v) => v.key)}`);
  }
  check(!extra.length, `real build: Monday / Thursday Shop weeks with two versions of a set that did not run together: ${extra.slice(0, 5).join('; ')}`);
  // ruling: two versions of one set in the same week where the original banners overlapped (faithful), each with a _note
  const twoWeeks = [], twoKeys = new Set();
  for (let w = '2018-10-01'; w <= '2021-05-24'; w = addD(w, 7)) {
    const by = {};
    for (const en of listedAt0(w)) if (en.weekOf) (by[en.weekOf] ||= []).push(en.key);
    for (const [set, keys] of Object.entries(by)) if (keys.length > 1) { twoWeeks.push(`${w} ${set}`); keys.forEach((k) => twoKeys.add(k)); }
  }
  check(twoWeeks.join() === ['2019-04-08 vip-medal', '2019-04-15 vip-medal', '2019-04-22 vip-medal', '2019-06-03 vip-medal', '2019-06-10 vip-medal', '2019-07-22 vip-gems', '2019-07-29 vip-gems', '2019-09-16 vip-medal', '2019-09-23 vip-medal', '2019-09-30 vip-medal', '2019-10-28 vip-medal'].join(),
    `real build: weeks with two versions of a set ${twoWeeks}`);
  check([...twoKeys].every((k) => /two/.test(real.weekly.versions[k]._note || '')) && Object.entries(real.weekly.versions).filter(([, v]) => /two versions/.test(v._note || '')).length === twoKeys.size,
    `real build: _note on exactly the versions sharing a week (${[...twoKeys].filter((k) => !real.weekly.versions[k]._note)})`);
  // round 18: VIP! Skill. Skill resolution of every reward text of the catalogue table (tmp/vipskill/SKILLS.md): the
  // master skill id, maxLv 20, carrier Scrooge 6★ (90126)
  const SKILL_IDS = { 'ATK B VIII Max & Paralysis': 1172, 'Attack Boost X Max': 1142, 'ATK B X Max & Lux++': 1209, 'AB IX Max & Lux++ & GA 2': 1222,
    'ATK B XIII Max & Paralysis': 1176, 'Defense Boost VII Max': 1157, 'ATK B XIV Max & GA 2': 1262, 'AB X Max & Lux++ & GA 2': 1223,
    'ATK B XIV Max & Paralysis': 1177, 'ATK B XIV Max & Sleep': 1163, 'ATK B XIII Max & GA 0': 1261, 'AB X Max & Lux++ & GA 1': 1224,
    'ATK B XI Max & Lux++': 1211, 'ATK B XIV Max & GA 1': 1263, 'AB X Max & Lux++ & GA 0': 1225, 'ATK B XIV Max & GA 0': 1264,
    'DEF Boost VIII Max': 1158, 'Attack Boost XV Max': 1147 };
  const catAll = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  const texts = [...new Set(catAll.vip_recurring_weekly['VIP! Skill'].flatMap((r) => r.rewards).map((x) => ms.weeklyLabel(x).replace(/ 6★ x1$/, ''))
    .filter((n) => !['Moogle', 'Magic Mirror', 'Huey & Dewey & Louie'].includes(n)))].sort();
  check(texts.join('|') === Object.keys(SKILL_IDS).sort().join('|'), `VIP! Skill reward texts: ${texts.join(' | ')}`);
  const skillT = t('skill'), skillSet = real.weekly.sets['VIP! Skill'];
  for (const [txt, id] of Object.entries(SKILL_IDS)) {
    const row = skillT.find((r) => r.name === skillSet.skills[txt]);
    check(row && row.skillId === id && row.maxLv === 20, `skill «${txt}» -> ${row ? `${row.skillId} LV ${row.maxLv}` : 'missing'} (want ${id} LV 20)`);
  }
  check(skillSet.entry === 'vip-skill' && skillSet.skillCarrier === 'Scrooge', 'VIP! Skill set: entry vip-skill, carrier Scrooge');
  const skillV = weeklyV.filter((e) => e.weekOf === 'vip-skill');
  const srow = (en) => all.stageRows.find((r) => r.stageId === en.stageIds[0]);
  const skillCells = skillV.flatMap((en) => { const r = srow(en); return [0, 1, 2].filter((i) => r.submissionSkillId[i]).map((i) => [r, i]); });
  check(skillCells.length === 40 && skillCells.every(([r, i]) => r.submissionRewardType[i] === 3 && r.submissionItemId[i] === 90126 && r.submissionItemNum[i] === 1
    && r.submissionSkillType[i] === 1 && Object.values(SKILL_IDS).includes(r.submissionSkillId[i]) && r.submissionSkillLv[i] === 20),
    `real build: VIP! Skill rewards = Scrooge 6★ x1 with a table skill at LV 20 (${skillCells.length} of 40)`);
  check(!all.index.entries.some((e) => e.key === 'vip-skill') && !all.evStageRows.some((r) => r.eventStageId === 7092) && real.entries.find((e) => e.key === 'vip-skill')?.evStageId === 7092,
    'real build: VIP! Skill has no fallback entry (ruling 30-10), id 7092 reserved');
  check(all.stageRows.filter((r) => !skillV.some((en) => en.stageIds.includes(r.stageId)))
    .every((r) => r.submissionSkillId.every((x) => x === 0)), 'real build: no assigned skill outside VIP! Skill');
  const skAt = (from) => listedAt0(from).filter((e) => e.key === 'vip-skill' || e.weekOf === 'vip-skill').map((e) => e.key).join();
  check(skAt('2020-09-07') === 'vip-skill@2020-09-07' && skAt('2020-10-19') === 'vip-skill@2020-10-19' && skAt('2020-10-12') === 'vip-skill@2020-10-12'
    && skAt('2020-10-05') === '' && skAt('2021-01-04') === 'vip-skill@2021-01-04' && skAt('2021-03-01') === '' && skAt('2019-05-20') === ''
    && skAt('2019-06-03') === '' && skAt('2019-05-27') === 'vip-skill@2019-05-27' && skAt('2019-07-15') === 'vip-skill@2019-07-08' && skAt('2019-08-05') === '' && skAt('2020-01-06') === '',
    `real build: VIP! Skill listing per week (${['2020-09-07', '2020-10-19', '2020-10-12', '2020-10-05', '2021-01-04', '2021-03-01', '2019-05-20', '2019-06-03', '2019-05-27', '2019-07-15', '2019-08-05', '2020-01-06'].map(skAt)})`);
  const famS = require('./special-pages').familiesOf(all.index.entries).filter((f) => f.list.some((x) => x.weekOf === 'vip-skill'));
  check(famS.length === 1 && famS[0].list.length === 24 && famS[0].list.every((x) => x.weekOf === 'vip-skill'), `real build: catalogue groups the 24 VIP! Skill weeks as one quest (${famS.length})`);
  const s907 = srow(skillV.find((e) => e.key === 'vip-skill@2020-09-07'));
  check(s907.submissionItemId.join() === '90126,90156,90016' && s907.submissionSkillId.join() === '1209,0,0', 'real build: week 2020-09-07 = Scrooge 6★ ATK B X Max & Lux++, Magic Mirror 6★, Moogle 6★');
  const medalOf = (label) => { const m = t('medal').filter((x) => `${x.name} ${x.rare}★` === label).sort((a, b) => a.medalId - b.medalId)[0]; return m ? m.medalId : -1; };
  const listedAt = (from) => sp.currentEntries(all.index, { period: sp.periodOf(from, real.periods), shopFrom: from, shopTo: addD(from, 6) });
  const medalAt = (from) => listedAt(from).filter((e) => e.key === 'vip-medal' || e.weekOf === 'vip-medal');
  const goofy = medalAt('2020-05-25');
  check(goofy.length === 1 && goofy[0].key === 'vip-medal@2020-05-25' && all.stageRows.find((r) => r.stageId === goofy[0].stageIds[0]).submissionItemId[0] === medalOf('SN++ - KH III Goofy 7★'),
    `real build: week 2020-05-25 lists its Medal Quest version with SN++ - KH III Goofy 7★ (${goofy.map((e) => e.key)})`);
  const cidW = medalAt('2020-06-01'), donW = medalAt('2020-06-08');
  check(cidW.length === 1 && donW.length === 1 && cidW[0].stageIds[0] !== donW[0].stageIds[0]
    && all.stageRows.find((r) => r.stageId === cidW[0].stageIds[0]).submissionItemId[0] === medalOf('SN++ - KH III Cid 7★')
    && all.stageRows.find((r) => r.stageId === donW[0].stageIds[0]).submissionItemId[0] === medalOf('SN++ - KH III Donald 7★'), 'real build: two weeks = two stages with their own rewards');
  check(medalAt('2020-05-11').map((e) => e.key).join() === 'vip-medal' && medalAt('2020-06-15').map((e) => e.key).join() === 'vip-medal', 'real build: weeks without a row keep the representative vip-medal (fallback)');
  check(listedAt('2019-07-22').filter((e) => e.weekOf === 'vip-gems').length === 2 && !listedAt('2019-07-22').some((e) => e.key === 'vip-gems'), 'real build: two Gems rows in one week, both listed, no fallback');
  check(['C49538', 'C49546', 'C50025'].every((k) => all.index.entries.find((e) => e.key === k).stages.some((st) => /★/.test(st.quest))), 'quest names keep ★');
  check(all.stageRows.every((r) => r.validSubmission === 3), 'real build: 3 objectives on every stage');
  check(all.report.stopgaps.length === 0, `real build: stopgap objectives ${JSON.stringify(all.report.stopgaps)}`);
  const mog = all.index.entries.find((e) => e.key === 'mog');
  check(mog && mog.stageIds.length === 5, 'MOG: 5 stages');
  // I-418 (tester 10-12): every enemy of a Kupo quest drops its Kupo material (x1 / x2), the keyblade quest keeps row 1
  for (const key of ['mog', 'mog-weekend']) {
    const en = all.index.entries.find((e) => e.key === key);
    [[1, 43], [2, 44], [3, 45], [4, 46]].forEach(([i, mat]) => {
      const st = en.stages[i], rows = st.dropRewardIds.map((id) => all.rewardRows.find((r) => r.rewardId === id));
      const map = all.maps.find((m) => m.stageId === st.stageId);
      check(rows.length === 2 && rows.every((r) => r.type[0] === 5 && r.id[0] === mat) && rows.map((r) => r.num[0]).sort().join() === '1,2'
        && map.enemies.flat().every((x) => st.dropRewardIds.includes(x.reward)) && st.dropRewardIds.includes(map.targetReward),
        `${key}: ${st.quest} drops material ${mat} x1 / x2 from every enemy`);
    });
    check(en.stages[0].dropRewardIds.length === 0, `${key}: the keyblade quest has no drops`);
    check(en.stages.slice(1).every((st) => st.dropRewardIds.every((id) => id >= 979900 && id <= 979989)), `${key}: Kupo drop rows in the questDrops block (no renumbering of the other entries)`);
  }
  const kupoStages = new Set(all.index.entries.filter((e) => e.key === 'mog' || e.key === 'mog-weekend').flatMap((e) => e.stageIds.slice(1)));
  // owner 22-12 (Zeii): the EXP Medals quests by tier, I 1★ / 3★, II 3★ / 5★, III 5★ / 6★ (the planes)
  const dropMedal = new Map(all.rewardRows.map((r) => [r.rewardId, r.id[0]]));
  for (const [key, base] of [['exp-power', 90020], ['exp-speed', 90030], ['exp-magic', 90040]]) {
    const en = all.index.entries.find((e) => e.key === key);
    check(JSON.stringify(en.stages.map((st) => st.dropRewardIds.map((id) => dropMedal.get(id) - base))) === '[[1,3],[3,5],[5,6]]', `${key}: rarities by tier`);
    for (const st of en.stages) kupoStages.add(st.stageId);
  }
  check(all.index.entries.flatMap((e) => e.stages).filter((st) => !kupoStages.has(st.stageId)).every((st) => st.dropRewardIds.every((id) => id < 979900)),
    'I-418: no quest but the Kupo and EXP Medals ones uses the questDrops block');
  // I-582: every «VIP! Avatar Parts» page of khuxwiki is served in the week of its official notice: its objectives pay the parts, its map has
  // the teams and the treasures of the page
  const vap = all.index.entries.flatMap((e) => e.stages.filter((st) => st.quest === 'VIP! Avatar Parts').map((st) => [e, st]));
  const payOf = (id) => { const r = all.stageRows.find((x) => x.stageId === id); return r.submissionRewardType.map((ty, i) => `${ty}:${r.submissionItemId[i]}`).join(' '); };
  check(vap.length === 49 && vap.every(([, st]) => /^(20:\d+ ){1,3}|^20:\d+ 20:\d+ 20:\d+$/.test(`${payOf(st.stageId)} `)), `I-582: ${vap.length} VIP! Avatar Parts quests paying avatar parts`);
  check(vap.every(([, st]) => { const m = all.maps.find((x) => x.stageId === st.stageId); return m.layoutSource && m.areas[0].chests >= 3 && m.targetWith.length + m.enemies.flat().length === (st.target === "Bag O' Jewels" ? 1 : 4); }), 'I-582: teams and treasures of the khuxwiki pages');
  const choco = all.index.entries.find((e) => e.key === 'C62683');
  check(choco && choco.campaign.start === '2020-02-10' && choco.campaign.end === '2020-02-16' && payOf(choco.stageIds[0]) === '20:209159 20:209160 3:90016', `I-582: Chocolate Key (${choco && payOf(choco.stageIds[0])})`);
  check(payOf(all.index.entries.find((e) => e.key === 'C60975').stageIds[0]).includes('33:'), 'I-582: Terra Ornament A with its Spirit part');
  // I-597: the two Ninja sets are four quests with all their parts (notice 35533, khuxwiki VIP Avatar Quest (1)-(4)); the quests after the
  // old one keep their ids
  const ninja = all.index.entries.find((e) => e.key === 'C35533-2'), xeha = all.index.entries.find((e) => e.key === 'C35533');
  check(ninja && ninja.campaign.start === '2018-01-15' && ninja.campaign.end === '2018-01-21' && ninja.stageIds.map(payOf).join(' | ')
    === '20:173 20:103173 20:106173 | 20:108173 20:109173 3:90015 | 20:174 20:103174 20:106174 | 20:108174 20:109174 3:90015', `I-597: Ninja parts (${ninja && ninja.stageIds.map(payOf).join(' | ')})`);
  check(ninja && ninja.stageIds.every((id) => { const m = all.maps.find((x) => x.stageId === id); return m.layoutSource && m.target === "Bag O' Jewels" && m.enemies.flat()[0].name === "Bag O' Coins"; }), 'I-597: teams of the khuxwiki pages');
  check(xeha.stageIds.join() === '975580,975582,975583', `I-597: the other quests of the campaign keep their ids (${xeha.stageIds.join()})`);
  // every period (Task 7): stable ids of the period-4 entries, dates in the index, row counts
  check(['cid-mon', 'mog', 'evolve-legendary', 'skill-exp', 'vip-medal'].every((k) => all.index.entries.find((e) => e.key === k).stageIds[0]
    === 970000 + (real.entries.find((e) => e.key === k).evStageId - 7000) * 10), 'real build: period-4 stage ids unchanged');
  check(all.index.entries.find((e) => e.key === 'cid-vip-mon').to === '2017-04-19', 'real build: from / to in the index');
  // drops per quest (campaigns: a quest without drops in an entry with drops keeps row 1)
  const withDrops = new Set(all.index.entries.flatMap((e) => e.stages.filter((s) => s.dropRewardIds.length).map((s) => s.stageId)));
  check(all.maps.every((m) => m.targetReward > 0 && m.enemies.flat().every((x) => x.reward > 0)), 'real build: no Special map enemy on reward 0');
  check(all.maps.filter((m) => withDrops.has(m.stageId)).every((m) => m.targetReward !== 1 && (m.layoutSource || m.enemies.flat().every((x) => x.reward !== 1))), 'real build: no enemy on row 1 in a quest with drops');
  // I-505: with the teams of the khuxwiki page only as many enemies carry a Medal as the one-room map had (10-30, target included)
  const laid = all.maps.filter((m) => m.layoutSource && withDrops.has(m.stageId)), carriers = (m) => 1 + [...m.enemies.flat(), ...m.targetWith].filter((x) => x.reward !== 1).length;
  check(laid.length === 11 && laid.every((m) => carriers(m) >= 10 && carriers(m) <= 30), `real build: Medals of the laid out quests ${laid.map((m) => `${m.stageId}:${carriers(m)}`)}`);
  check(all.stageRows.every((r) => r.stageId >= 970000 && r.stageId <= 979999) && new Set(all.stageRows.map((r) => r.stageId)).size === all.stageRows.length, 'real build: stage ids unique, in range');
  check(all.stageRows.every((r) => r.stageId < 980000 && ![95100, 95200].includes(r.stageId)), 'real build: no stage 95100 / 95200, all < 980000');
  // enemy level (bench 30-10: MOG at LV 1): every map entry carries the catalogue Lv of its quest (gen_story_maps.py
  // writes it into STG [11], the card / enemy level, and into every enemy record); addLevel stays 0 so it is not added twice
  const cat = JSON.parse(fs.readFileSync(SRC, 'utf8')).quests;
  const lvOf = (name) => { const q = cat.find((c) => c.quest === name || name.startsWith(`${c.quest} (`)); return q ? parseInt(q.level, 10) : null; };
  const quests = all.index.entries.flatMap((e) => e.stages);
  const badLv = all.maps.filter((m) => m.stageId !== 970000).filter((m) => {
    const st = quests.find((s) => s.stageId === m.stageId); const lv = lvOf(st.quest);
    const old = st.mapEnemies ? 25 : lv; // VIP! Skill 2019 (Curious Room LV 25): the catalogue row holds the 2020 level
    return !(m.level > 1 && (lv === null || m.level === old));
  });
  check(!badLv.length, `real build: map level = catalogue Lv (${badLv.slice(0, 5).map((m) => `${m.stageId} ${m.level}`).join(', ')})`);
  check(all.maps.find((m) => m.stageId === 970100)?.level === 160 && lvOf("A New Keyblade: Moogle O' Glory") === 160,
    'real build: MOG 970100 at Lv 160');
  // I-278: «A New Keyblade: Moogle O' Glory» gives the keyblade on the first clear (original), so the server no longer
  // hands it out at the start as a series with no reward in the master
  for (const id of [970100, 970700]) {
    const r = all.stageRows.find((x) => x.stageId === id);
    check(r && r.validClearGetItem === 1 && JSON.stringify(r.clearGetItemType) === '[13]' && JSON.stringify(r.clearGetItemId) === '[7000]'
      && JSON.stringify(r.clearGetItemNum) === '[1]', `real build: ${id} first clear gives Moogle O' Glory 7000: ${JSON.stringify(r && [r.validClearGetItem, r.clearGetItemType, r.clearGetItemId, r.clearGetItemNum])}`);
  }
  const adRows = all.stageRows.filter((r) => r.stageBinId >= 60410 && r.stageBinId <= 60494);
  check(all.stageRows.filter((r) => r.validClearGetItem && !adRows.includes(r)).length === 2, 'real build: only the two MoG quests (and the Adamantite rows) give a clear item');
  // I-348 Adamantite Ore Challenge (when the private extract and the map import are on disk): the 2021 rows on the original maps
  if (adRows.length) {
    check(adRows.every((r) => r.useAp === 20 && r.stageKind === 2 && r.raidBoss === 0 && r.validClearGetItem === 1 && r.clearGetItemType.join() === '2' && r.clearGetItemNum.join() === '30'
      && r.submissionRequire[2] === 25 && r.submissionRewardType[0] === 3 && r.submissionItemId[0] === 90046 && r.submissionRewardType[2] === 14 && r.submissionItemNum[2] === 20),
    'real build: Adamantite rows = AP 20, first clear 30 Jewels, Dewey 6★ (90046) on objective 1, Equip the Keyblade -> 20 Avatar Coins');
    const kbIds = new Set(t('keyblade').map((k) => k.keybladeId));
    check(adRows.every((r) => kbIds.has(r.submissionId[2])), 'real build: Adamantite «Equip the %s Keyblade» names served keyblade ids');
    const lady = all.index.entries.find((e) => e.key === 'adamantite-lady-luck');
    check(lady && lady.stageIds.join() === '970910,970911,970912,970913,970914' && lady.stages.every((s) => s.mapKey === s.stageId - 970910 + 60410), 'real build: Lady Luck 970910-970914 on maps 60410-60414');
    check(!all.maps.some((m) => adRows.some((r) => r.stageId === m.stageId)), 'real build: no generated map for the Adamantite quests');
    const adAt = (from, weekday) => sp.currentEntries(all.index, { period: sp.periodOf(from, real.periods), shopFrom: from, shopTo: addD(from, 6), weekday })
      .filter((e) => e.family === 'SQ08').map((e) => e.key).join();
    check(adAt('2016-05-30') === 'adamantite-lady-luck@2016-05-27,adamantite-three-wishes@2016-05-30', `real build: Adamantite week of 2016-05-30 (${adAt('2016-05-30')})`);
    // a Shop week straddling two original weeks lists the keyblades of both (as the VIP campaign weeks)
    check(adAt('2016-06-02').split(',').length === 4, `real build: Shop week 2016-06-02 .. 06-08 (${adAt('2016-06-02')})`);
    check(adAt('2016-04-14') === '' && adAt('2018-06-01') === '', 'real build: no Adamantite before 2016-05-27 or after Ver 2.6.0');
    check(adAt('2017-04-13').split(',').length === 8 && adAt('2017-10-12').split(',').length === 9, 'real build: 8 keyblades from 2017-04-06, 9 from 2017-10-05');
  }
  check(all.stageRows.every((r) => r.addLevel === 0), 'real build: addLevel 0 on every Special stage row');
  check(all.maps.find((m) => m.stageId === 970000)?.level === 1, 'real build: training at Lv 1');
  // training (bench 30-10, «Munny 131» in CONGRATULATIONS): the client adds up the enemy rows, all at 0 on path A
  const rtr = all.maps.find((m) => m.stageId === 970000), allEnemies = [...t('enemy').filter((e) => e.enemyId !== ms.DUMMY_ENEMY_ID && e.enemyId !== ms.TRAINING_SHADOW_ID), ...all.enemyRows];
  const pathA = [rtr.targetId, ...rtr.enemies.flat().map((x) => x.enemyId)];
  check(rtr.targetId === ms.TRAINING_TARGET_ID && pathA.every((id) => { const e = allEnemies.find((x) => x.enemyId === id); return e && e.name === 'Shadow' && [...e.money, ...e.exp, ...e.lux].every((v) => v === 0); }),
    'real build: training path A enemies give no Munny, EXP or Lux');
  check(all.stageRows.find((r) => r.stageId === 970000).submissionId.join() === `${ms.TRAINING_TARGET_ID},0,${ms.TRAINING_TARGET_ID}`, 'real build: training objectives count the zero-reward target');
  check(all.enemyRows[1].hp[0] === t('enemy').find((e) => e.enemyId === 80001).hp[0] && all.enemyRows[1].attack[0] === t('enemy').find((e) => e.enemyId === 80001).attack[0], 'real build: training Shadows as strong as row 80001');
  // VIP! Skill 2019 = the original Curious Room quest (khuxwiki «Old» tab), 2020 versions unchanged
  for (const k of ['vip-skill@2019-05-27', 'vip-skill@2019-07-08']) {
    const st = all.index.entries.find((e) => e.key === k).stages[0], mp = all.maps.find((m) => m.stageId === st.stageId);
    const row = all.stageRows.find((r) => r.stageId === st.stageId);
    check(st.room === 'Curious Room' && st.target === "Bag O' Jewels" && st.attribute === 'Speed' && st.wikiLv === 25 && row.useAp === 0 && row.mapName === 'Curious Room', `real build: ${k} on the 2019 room`);
    check(mp.level === 25 && mp.targetId === 10023 && mp.enemies.length === 1 && mp.enemies[0].length === 1 && mp.enemies[0][0].name === "Bag O' Coins", `real build: ${k} map = target + Bag O' Coins`);
  }
  const v2020 = all.index.entries.find((e) => e.key === 'vip-skill@2020-09-07').stages[0];
  check(v2020.room === "White Rabbit's House" && v2020.target === 'Gift Shadow' && v2020.wikiLv === 15 && !v2020.mapEnemies, "real build: VIP! Skill 2020 keeps White Rabbit's House LV 15");
  const rt = all.maps.find((m) => m.stageId === 970000), rd = all.enemyRows[0];
  check(rt && rt.training && rt.chests.length === 5 && rd && rd.displayId === 7 && rd.validSkill === 1 && !rd.skillId.includes(2101), 'real build: training map with 5 CP chests, dummy without the heal');
  check(!t('enemy').some((e) => e.enemyId === ms.DUMMY_ENEMY_ID && e.name !== 'Training Dummy'), 'real build: enemy id of the dummy free');
  console.log(`(real build: ${all.stageRows.length} stage, ${all.evStageRows.length} evStage, ${all.rewardRows.length} reward rows, ${all.maps.length} maps; `
    + `entries per period ${[1, 2, 3, 4, 5].map((n) => live.filter((e) => e.periods.includes(n)).length).join('/')})`);
} else console.log('(local master or private catalogue missing: real build skipped)');

// I-441 (bug report 22-12, «Stroke of Midnight» with the Beast's Castle music): a world the Story reaches only after Quest 525 takes the
// music of its own story quests, not the one of the fallback row
{
  const w3 = [[950, 31], [951, 32], [952, 32]].map(([id, m]) => ({ ...story, stageId: 20000 + id, id, worldId: 3, bgmField: m, bgmBattle: m + 100, bgmBoss: m + 200 }));
  const r = ms.build(rules, catalogue, { ...master, stage: [{ ...story, bgmField: 11, bgmBattle: 111, bgmBoss: 211 }, ...w3] });
  const music = (w) => r.stageRows.filter((x) => x.worldId === w).map((x) => [x.bgmField, x.bgmBattle, x.bgmBoss].join('/'));
  check(music(3).length > 0 && music(3).every((m) => m === '32/132/232'), `world of the late story: its own music (${music(3)})`);
  check(music(1).length > 0 && music(1).every((m) => m === '11/111/211'), `world of the early story: unchanged (${music(1)})`);
}

if (errors.length) { console.error(`test-make-special: FAIL\n- ${errors.join('\n- ')}`); process.exit(1); }
console.log('test-make-special: OK');
