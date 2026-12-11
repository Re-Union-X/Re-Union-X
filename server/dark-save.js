// Title screen «Save User Data» (I-018): after the KHUX tables the WW 4.3.1 client logs in to the Dark Road side (POST /dark/login)
// and records its responses for the later version (the data-carry path, I-327): steps 6-10 are /dark/tutorial/status,
// /dark/user/deck, PUT /dark/book, /dark/stage, /dark/stage/pve; step 11 sends nothing and writes the save file from the stored
// responses (client research 03-12, private tmp/i018). The generic fallback answered by path only, so GET /dark/user (action 273)
// got the PUT /dark/user schema (279: darkUser only) and the client, reading darkUserGetBp.getBpDate with no null check, crashed;
// GET /dark/material (303) needs darkUserMaterials as an array; /dark/tutorial/status went to the KHUX tutorial handler (a PUT
// would have overwritten the KHUX tutorial phase). Here every Dark Road response of the save has its own shape, every string /
// datetime field present (the client copies them with no check). Values: a fresh Dark Road player; nothing is stored.
'use strict';
const darkRes = require('./dark-resource');
const darkPack = () => darkRes.revision() > darkRes.APK_REVISION;
const battle = require('./dark-battle');

function darkResponse(method, apiPath, ctx) {
  const { ret, serverTime, userName } = ctx;
  const p = String(apiPath || '').split('?')[0].toLowerCase();
  const m = String(method || '').toUpperCase();
  if (!p.startsWith('/dark/')) return null;
  const status = { level: 1, hp: 100, attack: 10, defense: 10, magic: 10, resistMagic: 10 };
  const body = (o) => ({ ret: ret(), ...o });
  // Dark Road played (a Dark pack on this server, I-327): the player's Dark state and battles (dark-battle.js)
  if (darkPack() && ctx.dark) { const r = battle.respond(m, p, ctx.body, ctx); if (r) return body(r); }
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
  // handler, which rewrote the KHUX resource state to revision 10 and could close the server (code 3). 277 / 257 / masters:
  // server.js with dark-resource.js; 258 here, the KHUX shape, empty.
  if (p === '/dark/system/resourceev') return body({ resourceEv: [] });
  // Dark Road home data (I-327 phase 1, KHDR START after the download): a fresh Dark player, nothing stored yet. The generic
  // answer gave «200 ERROR :281» on the home load (itemshop / gacha list / mission board).
  const asset = { bp: 0, key1: 0, key2: 0, drawTicket: 0, amulet: 0, shopPoint: 0 };
  // 5.0.1 offline list (private DR_RULES_501): darkItemshop rows with payType 11 (BP) and benefitId 0, by sortId; nothing bought
  if (p === '/dark/itemshop') {
    const rows = darkRes.masterRows('darkItemshop').filter((r) => r.payType === 11 && !r.benefitId).sort((a, b) => a.sortId - b.sortId);
    // the 4.3.1 Shop shows userLimitedCount as «N left» (bench 11-12: 0 made every limited row look sold out): count - bought
    const bought = (ctx && ctx.dark && ctx.dark.shopBought) || {};
    return body({ userItemshops: rows.map((r) => ({ itemshopId: r.itemshopId, isLimitedCount: r.count ? 1 : 0,
      userLimitedCount: r.count ? Math.max(0, r.count - (bought[r.itemshopId] || 0)) : 0 })) });
  }
  if (p === '/dark/gacha/list') return body({ darkGachaLists: [] });
  // GET 281: missionBoardList [{missionBoardId, missionList:[{missionId, status, numUpper, numLower}], complateFlag, limitTime}]
  // (4.3.1 parser; the auto schema's «/dark/mission/board» shape is the reward action's, and gave «200 ERROR :281»); the
  // darkMissionBoard / darkMissionList masters are empty in 5.0.1: no boards yet
  if (p === '/dark/mission/board') return body({ missionBoardList: [] });
  // 301: the card exchange list (4.3.1 parser: four parallel arrays; the generic answer gave «200 ERROR :301»)
  if (p === '/dark/change/card') return body({ userCardIds: [], changeCardPointIds: [], shopPoints: [], battlePoints: [] });
  if (p === '/dark/mypage') return body({ tickerText: '', userPresentCount: 0, darkRankingRewardFlags: { rankingPve: 0 } });
  if (p === '/dark/user/present') return body({ userPresent: { userPresentDatas: [], presentCount: 0, presentCountMax: 0, stonePresentCount: 0, stonePresentCountMax: 0 } });
  if (p === '/dark/notice') return body({ darkUserNotice: { bookNewFlag: 0, bookRewardFlag: 0, isBookUpdate: 0, missionBoardNewFlag: 0, missionBoardRewardFlag: 0, shopNewFlag: 0 } });
  if (p === '/dark/system/information/list') return body({ popUpViewUrl: [] });
  if (p === '/dark/stage/event') return body({ eventStages: [] });
  if (m === 'GET' && p === '/dark/user/option') return body({ darkUserOption: { isNoticeEvent: 0, changeType: 0 } });
  if (m === 'GET' && p === '/dark/user/card') return body({ darkUserCards: [] });
  if (m === 'GET' && p === '/dark/material') return body({ darkUserMaterials: [] });
  if (m === 'GET' && p === '/dark/material/equip') return body({ darkUserMaterialEquips: [] });
  // GET 266 / PUT 267: the Dark Road tutorial, never the KHUX one
  // Dark tutorial (GET 266 / PUT 267, I-327): isFinished 0 makes KHDR START run the original Dark tutorial, offline, from the
  // APK index over the expansion file main.60 (rebuilt from the 5.0.1 records at the 4.3.1 offsets); the PUTs carry the phase
  // reached, kept in the player's Dark state (ctx.dark, saved with ctx.save). 1 = the online Dark side.
  if (p === '/dark/tutorial/status') {
    const t = ctx.dark ? (ctx.dark.tutorial = ctx.dark.tutorial || { phase: 0, popupFlag: 0, isFinished: 0 }) : { phase: 0, popupFlag: 0, isFinished: 0 };
    const b = ctx.body || {};
    if (m === 'PUT') {
      if (Number.isInteger(b.phase)) t.phase = b.phase;
      if (Number.isInteger(b.popupFlag) && b.popupFlag > 0) t.popupFlag = Number(BigInt(t.popupFlag || 0) | BigInt(b.popupFlag));
      if (Number.isInteger(b.isFinished)) t.isFinished = b.isFinished;
      if (ctx.save) ctx.save();
    }
    return body({ phase: t.phase, popupFlag: t.popupFlag, isFinished: t.isFinished, acquireTutorialJewel: false });
  }
  // the save build reads decks[0] with no check (0xee7e88, I-018 capture i018c): one empty deck
  if (m === 'GET' && p === '/dark/user/deck') return body({ darkUserDecks: [{ userDeckId: 1, deckCards: [] }] });
  if (m === 'PUT' && p === '/dark/book') return body({ darkBooks: [], receiveBookRewards: [], darkUserStatus: status });
  // 260 (I-327 phase 1): a fresh Dark player is at the first boss (openId 1); world stages unlock at releaseNum <= that
  // (5.0.1 offline rule, private DR_RULES_501). The 4.3.1 Home reads the world list at index 0 with no empty check (abort on
  // []), and the Dark tutorial that would have moved the player on is skipped: then the first world stage is open.
  if (m === 'GET' && p === '/dark/stage' && darkPack()) {
    const bosses = darkRes.masterRows('darkBossStage').sort((a, b) => a.openId - b.openId);
    const open = (ctx.dark && ctx.dark.bossOpen) || (bosses.length ? bosses[0].openId : 1);
    const worlds = darkRes.masterRows('darkWorldStage').filter((w) => w.worldStageId > 999999).sort((a, b) => a.worldStageId - b.worldStageId);
    const ids = worlds.filter((w) => w.releaseNum <= open).map((w) => w.worldStageId);
    return body({ worldStageIds: ids.length ? ids : worlds.slice(0, 1).map((w) => w.worldStageId), newBossStageId: open,
      bossMissionNumUpper: 0, bossMissionNumLower: 0, clearedBossStageId: 0, lastBossStageId: 0 });
  }
  if (m === 'GET' && p === '/dark/stage') {
    return body({ worldStageIds: [], newBossStageId: 0, bossMissionNumUpper: 0, bossMissionNumLower: 0, clearedBossStageId: 0, lastBossStageId: 0 });
  }
  if (m === 'GET' && p === '/dark/stage/pve') {
    return body({ pveId: 0, endDate: serverTime(), userAchievementFloor: 0, userCurrentRanking: 0, allFloorNum: 0, rankRanges: [], mvpCount: 0 });
  }
  return null;
}

module.exports = { darkResponse };
