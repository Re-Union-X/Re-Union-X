// «Endgame» start save (I-388, user 04-12 / 09-12): every story quest 1-979 cleared, with all three objectives, through the
// server's own /stage/clear, so the rewards arrive as for a real player (first-clear items, objective rewards, keyblades,
// titles, Jewels); the campaign gifts of the story reached go to the Presents at login. User 09-12:
// - medals: only the starting ones (the medals the story would give are removed, so the player builds their own collection);
// - Proud Mode, events, raids, Coliseum, Union Cross, daily / weekly missions: from zero (not played);
// - Jewels: only those the story pays.
// Lux: the client computes a quest's Lux (enemy rows hold 6 values per enemy, combined by the client): the save gets the Lux
// of a real 1-979 playthrough instead (REF_LUX, the author's story save provefine.json), in one addBattleLux (level-up
// Avatar Coins and AP paid). Enemy Munny, drops and chests are not taken (client-side / random, mostly medals); map
// material spots are read by the client from the map files, not here.
//
//   node server/make-endgame-save.js [destination]   (default server/save/endgame.json)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'save', 'endgame.json'));
const SAVE = path.join(os.tmpdir(), `khux-endgame-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* new */ }
process.env.KHUX_SAVE = SAVE;
for (const k of ['KHUX_KB_FREE', 'KHUX_KB_ALL', 'KHUX_MEDALS_ALL', 'KHUX_NEWCOMER', 'KHUX_VIP', 'KHUX_REAL_NOW', 'KHUX_SERVER_TIME']) delete process.env[k];
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, setHeader() {}, end(x) { b = x ? JSON.parse(x.toString('utf8')) : null; } }, ...a)); return b; };

const master = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, 'master_data', n + '.json'), 'utf8'));
const REF_LUX = 122772497;
const story = master('stage').filter((r) => r.stageKind === 1).sort((a, b) => a.stageId - b.stageId);

// the avatar the tutorial's editor sends unchanged: without it the home screen had no player model (user 09-12)
call(t.respondUserCreate, { name: 'Player', unionId: 1, updateAvatarData: { gender: 1, hairPartsId: 40001, hairColorPartsId: 50001, facePartsId: 20001, bodyPartsId: 1, skinPartsId: 30001, accessoriesPartsIds: [109001] } });
const p = t.player;
const startMedals = new Set((p.medals || []).map((m) => m.userMedalId));
for (const st of story) {
  p.currentStageId = st.stageId;
  p.stageInProgress = true;
  const n = Math.min(3, st.validSubmission || 0);
  call(t.respondStageClear, { getPoint: { exp: 0, lux: 0, money: 0 }, clearMissionIds: [1, 2, 3].slice(0, n), getEnemyDropItems: [], getMaterials: [], getTreasures: [], burst: 0 });
}
quiet(() => t.addBattleLux(REF_LUX));
p.currentStageId = 0;
p.stageInProgress = false;
// past the story = past the tutorial: phase 995 (TUTORIAL_LAST_PHASE). At 0, x3 [ex tres] answered «Let's play KINGDOM HEARTS Union
// Cross!» and sent a new Endgame save to KHUX first (phone 12-12; the KHUX home sets 995 itself on the first visit)
p.tutorialPhase = 995;
// the medals the story gave are dropped (user 09-12): the starting ones stay, with their deck slots
const before = p.medals.length;
p.medals = p.medals.filter((m) => startMedals.has(m.userMedalId));
// (the 3 starting deck medals are implicit, userMedalIds 1-3: startingInventory; their state stays)
for (const k of Object.keys(p.medalState || {})) if (Number(k) > 3 && !startMedals.has(Number(k))) delete p.medalState[k];
// the campaign gifts of the story reached (I-234) into the Presents now, as at the first login
quiet(() => t.checkCampaignGifts());
quiet(() => t.savePlayer && t.savePlayer());
fs.writeFileSync(OUT, JSON.stringify(p));
try { fs.unlinkSync(SAVE); } catch { /* gone */ }
const cleared = Object.keys(p.stageScores || {}).length;
log(`endgame save -> ${OUT}`);
log(`story stages cleared ${cleared}/${story.length}; Lux ${p.lux} (level ${t.luxRankFor(p.lux)}), Jewels ${p.freeStone}, Munny ${p.money}, Avatar Coins ${p.spherePoint || 0}`);
log(`medals ${p.medals.length} (removed ${before - p.medals.length} from the story); keyblades ${(p.keyblades || []).length + 1} (Starlight implicit); titles ${(p.titles || []).length}; materials ${Object.keys(p.materials || {}).length}; presents ${(p.presents || []).length} (medals in them ${(p.presents || []).filter((x) => x.itemType === 3 || x.type === 3).length})`);
