// x3 [ex tres] single player (I-391 / I-327): the x3 top and Classic Kingdom (the Classic Kingdom mini-games), actions
// 235 GET /xtres/top, 226 GET /board/notice, 218 GET /lsi/game, 219 POST /lsi/game/start, 220 POST /lsi/game/clear,
// 221/222/223 GET /ranking/lsi(/own|/party), 238 GET + 239 POST /lsi/code, 156 GET /system/serverstatus.
// Client facts (docs/notes/xtres.md): every key below is read by the client; a missing one = «200 ERROR :<action>».
// - /xtres/top keybladeChallenge: isValid 1 shows «Limited-Time Challenge»; isOpen 0 = the product code (a KINGDOM HEARTS III
//   Keyblade for PS4 / Xbox One) is never issued: the button shows «The product code will be added in a later update.»;
//   endDate far away hides the «Issue within» label.
// - Community (rooms and chat with other players) cannot work alone: /system/serverstatus answers
//   ret.isCommunicationMaintenance true, the client shows its maintenance popup and stays on the x3 top. The Home button sends
//   the same request but ignores that flag (it goes back to the title).
// - Scores (original notice «Requirements Halved», Jan 2019): a game's total = the sum of every play; the first time the total
//   reaches the target score the player gets xtresMisc 2001 Jewels (600) in the Presents; the 3 best plays are the high scores.
// State: player.lsi = { [gameId]: { total, highs: [3 best], clear: 0|1 } } (absent = never played).
'use strict';

const HIGHS = 3;
const FAR_END = '2099-12-31 23:59:59';
const JEWELS_MISC = 2001;
const DEFAULT_JEWELS = 600;
const TICKER = 'Welcome to x3 [ex tres]! Play the Classic Kingdom games and reach each target score to earn Jewels.';
const COMMUNITY_PAGE = '/web/xtres/community';
// the page of the Community maintenance popup: the client opens ret.viewUrl in it (read only when ret.error is a string)
const COMMUNITY_HTML = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<style>body{margin:0;background:#0b2a5c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;'
  + 'min-height:100vh;text-align:center}div{max-width:80%;font-size:5vw;line-height:1.4}b{color:#ffd54a}</style></head><body><div>'
  + '<b>Community</b> is not available.<br><br>Its rooms and chat were shared with other players, and this version is played alone.'
  + '<br><br>Classic Kingdom and the other x3 features work as usual.</div></body></html>';
// «How to Play» of a Classic Kingdom game: lsiGame.helpUrl points here (make-xtres.js). The original pages
// (help.sp.kingdomhearts.com/extress/classic_XX.html) are a local reference copy of their archived text
// (deps.helpDir, never versioned); their pictures and style sheets were not archived: our style, the game name as title.
const HELP_RE = /^\/web\/xtres\/help\/(classic_[a-z]{2})\.html$/i;
const HELP_CSS = 'body{margin:0;background:#2b2b2b;color:#f2f2f2;font-family:sans-serif;font-size:3.4vw;line-height:1.4;padding:3vw 4vw}'
  + 'h1{font-size:4.4vw;margin:0 0 2vw;color:#fff}.title{font-size:3.2vw;letter-spacing:.15em;color:#bbb;text-transform:uppercase;margin-bottom:2vw}'
  + '.alert04{color:#ffd54a;font-weight:bold}p{margin:0}';
const LSI_KEYS = { '/ranking/lsi': 'lsiRanking', '/ranking/lsi/own': 'lsiRanking', '/ranking/lsi/party': 'lsiRanking' };

function routeXtres(p) {
  if (p === '/xtres/top') return 'xtrestop';
  if (p === '/board/notice') return 'boardnotice';
  if (p === '/lsi/game') return 'lsigame';
  if (p === '/lsi/game/start') return 'lsistart';
  if (p === '/lsi/game/clear') return 'lsiclear';
  if (LSI_KEYS[p]) return 'lsiranking';
  if (p === '/lsi/code') return 'lsicode';
  if (p === '/system/serverstatus') return 'serverstatus';
  if (p === COMMUNITY_PAGE) return 'xtrescommunity';
  if (HELP_RE.test(p)) return 'xtreshelp';
  return null;
}

// deps: player, savePlayer, masterRows, send, ret, serverTime, addPresent, userObject, userDetailData, userAvatarData,
// random (optional, tests), log
function routesXtres(deps) {
  const { player, savePlayer, masterRows, send, ret, serverTime, addPresent } = deps;
  const log = deps.log || console.log;
  const random = deps.random || Math.random;
  let lastGame = null; // the game last started or cleared: a ranking request without lsiGameId shows it

  const games = () => (masterRows('lsiGame') || []).filter((g) => g.status === 1).sort((a, b) => a.sortId - b.sortId || a.gameId - b.gameId);
  const gameOf = (id) => games().find((g) => g.gameId === Number(id)) || null;
  const rec = (id) => ((player.lsi || {})[id]) || { total: 0, highs: [], clear: 0 };
  const highs = (r) => [...r.highs, ...Array(HIGHS).fill(0)].slice(0, HIGHS);
  const isClear = (g, r) => (g.targetScore > 0 ? (r.clear ? 1 : 0) : 1);
  const jewels = () => {
    const row = (masterRows('xtresMisc') || []).find((m) => m.miscId === JEWELS_MISC);
    return row ? row.value : DEFAULT_JEWELS;
  };

  function element(g) {
    const r = rec(g.gameId);
    return { lsiGameId: g.gameId, lsiGroupId: g.groupId, lsiName: g.name, lsiGameModeName: g.modeName || '',
      lsiTargetScore: g.targetScore, lsiTotalScore: r.total, lsiHighScores: highs(r), lsiIsClear: isClear(g, r) };
  }
  function gameBody() {
    const list = games();
    const goals = list.filter((g) => g.targetScore > 0);
    return { lsiGames: list.map(element), lsiIsAllClear: goals.length && goals.every((g) => rec(g.gameId).clear) ? 1 : 0 };
  }

  const top = (res) => send(res, 200, { ret: ret(), tickerText: TICKER,
    keybladeChallenge: { isValid: 1, isOpen: 0, endDate: FAR_END } });
  const boardNotice = (res) => send(res, 200, { ret: ret(), newApplicationUsers: [], newFollowRooms: [] });
  const game = (res) => send(res, 200, { ret: ret(), ...gameBody() });
  const start = (res, body) => {
    if (gameOf(body && body.lsiGameId)) lastGame = Number(body.lsiGameId);
    return send(res, 200, { ret: ret(), seed: Math.floor(random() * 0x7fffffff) });
  };

  // one play: {lsiGameId, lsiGetScore, st}; st (seed check) is ignored
  function clear(res, body) {
    const g = gameOf(body && body.lsiGameId);
    const score = Math.max(0, Math.floor(Number(body && body.lsiGetScore) || 0));
    if (!g) {
      log(`[xtres] clear: unknown game ${body && body.lsiGameId}`);
      return send(res, 200, { ret: ret(), lsiTotalScore: 0, lsiHighScores: highs({ highs: [] }), lsiIsFirstClear: 0, ...gameBody() });
    }
    lastGame = g.gameId;
    player.lsi = player.lsi || {};
    const r = { ...rec(g.gameId) };
    r.total += score;
    r.highs = [...r.highs, score].sort((a, b) => b - a).slice(0, HIGHS);
    const first = g.targetScore > 0 && !r.clear && r.total >= g.targetScore;
    if (first) {
      r.clear = 1;
      addPresent(2, 0, jewels(), `Classic Kingdom: ${g.name}${g.modeName ? ` (${g.modeName})` : ''}`);
    }
    player.lsi[g.gameId] = r;
    savePlayer();
    log(`[xtres] ${g.gameId} ${g.name}: +${score} = ${r.total} / ${g.targetScore}${first ? ' FIRST CLEAR' : ''}`);
    return send(res, 200, { ret: ret(), lsiTotalScore: r.total, lsiHighScores: highs(r), lsiIsFirstClear: first ? 1 : 0, ...gameBody() });
  }

  // single player: the overall and own rankings hold the player alone (score = best play), the party one is empty
  function ranking(res, p, body) {
    const now = serverTime();
    const g = gameOf(body && body.lsiGameId) || gameOf(lastGame);
    const best = g ? highs(rec(g.gameId))[0] : 0;
    const rows = p.endsWith('/party') || !best ? [] : [{ userData: { user: deps.userObject(now), userDetail: deps.userDetailData() },
      userAvatar: deps.userAvatarData(), score: best, rank: 1 }];
    return send(res, 200, { ret: ret(), lsiRanking: { rankingDatas: rows, rankingStatus: 2, rankingTermStart: '2017-01-01 00:00:00', rankingTermEnd: FAR_END } });
  }

  const code = (res) => send(res, 200, { ret: ret(), platform: 0, productCode: '' });
  const serverStatus = (res) => send(res, 200, { ret: { ...ret(), error: '', viewUrl: deps.communityUrl || '', isCommunicationMaintenance: true } });
  const communityPage = (res) => {
    const buf = Buffer.from(COMMUNITY_HTML, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length });
    res.end(buf);
    return true;
  };

  function helpPage(res, p) {
    const fs = require('fs'), path = require('path');
    const name = (p.match(HELP_RE) || [])[1];
    let html = null;
    try { html = fs.readFileSync(path.join(deps.helpDir || '', name.replace(/^classic_(..)$/i, (m, g) => `classic_${g.toUpperCase()}`) + '.html'), 'utf8'); } catch { /* missing */ }
    let body;
    if (html) {
      const inner = (html.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, html])[1];
      const alt = (inner.match(/<img[^>]*alt="([^"]*)"/i) || [])[1] || '';
      body = `<div class="title">${alt}</div>` + inner.replace(/<img[^>]*>(<br \/>)?/gi, '');
    } else {
      body = '<h1>How to Play</h1><p>The help page of this game is not available.</p>';
    }
    const buf = Buffer.from(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${HELP_CSS}</style></head><body>${body}</body></html>`, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length });
    res.end(buf);
    return true;
  }

  function handle(kind, res, p, body) {
    if (kind === 'xtrestop') return top(res);
    if (kind === 'boardnotice') return boardNotice(res);
    if (kind === 'lsigame') return game(res);
    if (kind === 'lsistart') return start(res, body);
    if (kind === 'lsiclear') return clear(res, body);
    if (kind === 'lsiranking') return ranking(res, p, body);
    if (kind === 'lsicode') return code(res);
    if (kind === 'serverstatus') return serverStatus(res);
    if (kind === 'xtrescommunity') return communityPage(res);
    if (kind === 'xtreshelp') return helpPage(res, p);
    return false;
  }

  return { handle, gameBody, clear, ranking };
}

module.exports = routesXtres;
module.exports.routeXtres = routeXtres;
module.exports.TICKER = TICKER;
module.exports.COMMUNITY_PAGE = COMMUNITY_PAGE;
module.exports.HELP_RE = HELP_RE;
