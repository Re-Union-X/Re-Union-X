'use strict';
// I-389 (user 04-12): the seasonal currencies (Holiday Draw Ticket, Spooky Cookie, Moogle Point) are one wallet, as in the
// original, but every reward the client draws shows its own original icon: the served tables pay them as our material
// rows 901-903 (img/material/material_90N = the JP IncentiveIcon_41 revisions); the server's own tables keep type 41.
const sw = require('./seasonal-wallet');
const g = require('./gacha');
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };

// material rows
const mats = sw.MATERIAL_ROWS;
check(mats.map((r) => r.materialId).join() === '901,902,903', `material ids ${mats.map((r) => r.materialId)}`);
check(mats.map((r) => r.name).join() === 'Holiday Draw Ticket,Spooky Cookie,Moogle Point', `material names ${mats.map((r) => r.name)}`);
check(mats.every((r) => r.sell === 0 && r.description && Number.isInteger(r.category) && Number.isInteger(r.sortId)), 'material fields');
check(sw.materialOf(1) === 901 && sw.materialOf(2) === 902 && sw.materialOf(3) === 903 && sw.materialOf(0) === 0 && sw.materialOf(41) === 0, 'materialOf');
check(sw.ticketIdOf(902) === 2 && sw.ticketIdOf(5) === 0, 'ticketIdOf');

// served tables: the material table gets the rows once
const base = [{ materialId: 1, name: 'Mythril Shard' }];
const m1 = sw.servedRows('material', base);
check(m1.length === 4 && m1[3].materialId === 903 && base.length === 1, 'material rows appended, input untouched');
check(sw.servedRows('material', m1).length === 4, 'material rows not doubled');

// stage objectives: parallel arrays
const st = [{ stageId: 1, submissionRewardType: [41, 41, 41, 3], submissionItemId: [0, 1, 3, 90016], submissionItemNum: [5, 30, 20, 1] },
  { stageId: 2, submissionRewardType: [41], submissionItemId: [41], submissionItemNum: [1] }];
const s1 = sw.servedRows('stage', st);
check(s1[0].submissionRewardType.join() === '41,5,5,3' && s1[0].submissionItemId.join() === '0,901,903,90016', `stage ${JSON.stringify(s1[0])}`);
check(s1[0].submissionItemNum.join() === '5,30,20,1', 'stage counts kept');
check(s1[1] === st[1], 'stage row without seasonal rewards is the same object');
check(st[0].submissionRewardType[1] === 41 && st[0].submissionItemId[1] === 1, 'stage input untouched');

// board cells: scalar rewardSelect / rewardId
const sm = [{ masuId: 1, rewardSelect: 41, rewardId: 2, rewardNum: 10 }, { masuId: 2, rewardSelect: 41, rewardId: 0, rewardNum: 1 }];
const sm1 = sw.servedRows('sphereMasu', sm);
check(sm1[0].rewardSelect === 5 && sm1[0].rewardId === 902 && sm1[0].rewardNum === 10, `board cell ${JSON.stringify(sm1[0])}`);
check(sm1[1] === sm[1], 'Draw Ticket cell untouched');

// ranking rewards (PvP prizes): type / id arrays
const rk = [{ rankingRewardId: 1, type: [40, 41, 41, 0], id: [40, 3, 0, 0], num: [1, 50, 5, 0] }];
const rk1 = sw.servedRows('rankingReward', rk);
check(rk1[0].type.join() === '40,5,41,0' && rk1[0].id.join() === '40,903,0,0', `ranking ${JSON.stringify(rk1[0])}`);

// one reward the server sends itself (Presents): [type, id] as the client should draw it
check(sw.servedReward(41, 3).join() === '5,903' && sw.servedReward(41, 0).join() === '41,0' && sw.servedReward(3, 2).join() === '3,2', 'servedReward');

// other tables pass through
const other = [{ a: 1 }];
check(sw.servedRows('medal', other) === other, 'other tables untouched');

// one wallet: the three seasonal currencies share player.drawTickets.seasonal
check(['holiday', 'spooky', 'moogle'].every((c) => g.walletKey(c) === 'seasonal') && g.walletKey('draw') === 'draw', 'walletKey');
const old = { drawTickets: { draw: 4, holiday: 5, spooky: 2, moogle: 7 } };
const t = g.ticketsOf(old);
check(t.draw === 4 && t.seasonal === 14 && !('holiday' in t) && !('spooky' in t) && !('moogle' in t), `migration ${JSON.stringify(t)}`);
check(g.ticketsOf(old).seasonal === 14, 'migration runs once');
const fresh = {};
check(JSON.stringify(g.ticketsOf(fresh)) === '{"draw":0,"seasonal":0}', `new wallet ${JSON.stringify(fresh.drawTickets)}`);
const pay = { drawTickets: { draw: 1, seasonal: 9 } };
const moogleDeal = { payType: 8, currency: 'moogle' }, spookyDeal = { payType: 8, currency: 'spooky' };
check(g.balance(pay, moogleDeal) === 9 && g.balance(pay, spookyDeal) === 9, 'every seasonal Deal reads the one wallet');
check(g.walletName(moogleDeal) === 'drawTickets.seasonal', `walletName ${g.walletName(moogleDeal)}`);
g.addTickets(pay, 3, 4); // reward type 41 id 3 (Moogle Point)
g.addTickets(pay, 0, 2); // id 0 Draw Ticket
check(pay.drawTickets.seasonal === 13 && pay.drawTickets.draw === 3, `addTickets ${JSON.stringify(pay.drawTickets)}`);

// Special Catalog names (final review M-1 of I-348 part 4): type 41 id 1 / 3 are not «Draw Ticket»
const names = require('./special-pages').buildNames((n) => ({ stage: [{ stageId: 7, submissionRewardType: [41, 41, 41], submissionItemId: [1, 3, 0], submissionItemNum: [1, 1, 1] }] }[n] || []));
const on = names.objective(7);
check(JSON.stringify(on) === JSON.stringify(['Holiday Draw Ticket', 'Moogle Point', 'Draw Ticket']), `Special names ${JSON.stringify(on)}`);

console.log(fail ? `test-seasonal-wallet: ${fail} FAIL` : 'test-seasonal-wallet: OK');
process.exitCode = fail ? 1 : 0;
