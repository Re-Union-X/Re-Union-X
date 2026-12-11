// Title screen «Save User Data» (I-018): after the KHUX tables the WW 4.3.1 client logs in to the Dark Road side (POST /dark/login)
// and records its responses for the later version (the data-carry path, I-327): steps 6-10 are /dark/tutorial/status,
// /dark/user/deck, PUT /dark/book, /dark/stage, /dark/stage/pve; step 11 sends nothing and writes the save file from the stored
// responses (client research 03-12, private tmp/i018). The generic fallback answered by path only, so GET /dark/user (action 273)
// got the PUT /dark/user schema (279: darkUser only) and the client, reading darkUserGetBp.getBpDate with no null check, crashed;
// GET /dark/material (303) needs darkUserMaterials as an array; /dark/tutorial/status went to the KHUX tutorial handler (a PUT
// would have overwritten the KHUX tutorial phase). Here every Dark Road response of the save has its own shape, every string /
// datetime field present (the client copies them with no check). Values: a fresh Dark Road player; nothing is stored.
'use strict';

function darkResponse(method, apiPath, { ret, serverTime, userName }) {
  const p = String(apiPath || '').split('?')[0].toLowerCase();
  const m = String(method || '').toUpperCase();
  if (!p.startsWith('/dark/')) return null;
  const status = { level: 1, hp: 100, attack: 10, defense: 10, magic: 10, resistMagic: 10 };
  const body = (o) => ({ ret: ret(), ...o });
  if (m === 'GET' && p === '/dark/user') {
    return body({
      darkUser: { userId: 1, userName: String(userName || ''), nativeTagName: '', isAdult: 1 },
      darkUserStatus: status,
      darkUserAsset: { bp: 0, key1: 0, key2: 0, drawTicket: 0, amulet: 0, shopPoint: 0 },
      darkUserGetBp: { getBpDate: serverTime() },
      darkStageResumption: { worldStageId: 0, bossStageId: 0, eventStageId: 0, pveStageId: 0 },
    });
  }
  // Dark Road resource update (277 / 257 / 258, I-327): never the KHUX handlers. route() matched «system/resource*» anywhere,
  // so KHDR START with OBB files present (bench 11-12) sent PUT /dark/system/resourcesize {resourceRevision:10} to the KHUX
  // handler, which rewrote the KHUX resource state to revision 10 and could close the server (code 3). Until the Dark Road
  // pack exists: nothing to download. 257 / 258 keys are not known yet (no auto schema): the KHUX shapes, empty (size 0: the client should not ask for them).
  if (p === '/dark/system/resourcesize') return body({ size: 0 });
  if (p === '/dark/system/resourceev') return body({ resourceEv: [] });
  if (p === '/dark/system/resource') return body({ resource: { mode: 0, minVersion: 0, versions: [] } });
  if (m === 'GET' && p === '/dark/user/option') return body({ darkUserOption: { isNoticeEvent: 0, changeType: 0 } });
  if (m === 'GET' && p === '/dark/user/card') return body({ darkUserCards: [] });
  if (m === 'GET' && p === '/dark/material') return body({ darkUserMaterials: [] });
  if (m === 'GET' && p === '/dark/material/equip') return body({ darkUserMaterialEquips: [] });
  // GET 266 / PUT 267: the Dark Road tutorial, never the KHUX one
  if (p === '/dark/tutorial/status') return body({ phase: 0, popupFlag: 0, isFinished: 0, acquireTutorialJewel: false });
  // the save build reads decks[0] with no check (0xee7e88, I-018 capture i018c): one empty deck
  if (m === 'GET' && p === '/dark/user/deck') return body({ darkUserDecks: [{ userDeckId: 1, deckCards: [] }] });
  if (m === 'PUT' && p === '/dark/book') return body({ darkBooks: [], receiveBookRewards: [], darkUserStatus: status });
  if (m === 'GET' && p === '/dark/stage') {
    return body({ worldStageIds: [], newBossStageId: 0, bossMissionNumUpper: 0, bossMissionNumLower: 0, clearedBossStageId: 0, lastBossStageId: 0 });
  }
  if (m === 'GET' && p === '/dark/stage/pve') {
    return body({ pveId: 0, endDate: serverTime(), userAchievementFloor: 0, userCurrentRanking: 0, allFloorNum: 0, rankRanges: [], mvpCount: 0 });
  }
  return null;
}

module.exports = { darkResponse };
