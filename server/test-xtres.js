// I-391: x3 [ex tres] routes (routes-xtres.js) and master tables (make-xtres.js), on synthetic rows.
//   node server/test-xtres.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const routesXtres = require('./routes-xtres');
const makeXtres = require('./make-xtres');
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

const GAMES = [
  { gameId: 100, groupId: 100, sortId: 1, challenge: 1, name: 'Game One', modeName: '', explanation: 'One.', helpUrl: 'http://x', targetScore: 100, bgm: 0, status: 1 },
  { gameId: 300, groupId: 300, sortId: 3, challenge: 1, name: 'Game Three', modeName: 'Game A', explanation: 'Three.', helpUrl: 'http://x', targetScore: 50, bgm: 0, status: 1 },
  { gameId: 301, groupId: 300, sortId: 4, challenge: 1, name: 'Game Three', modeName: 'Game B', explanation: '未入力', helpUrl: '', targetScore: 0, bgm: 0, status: 1 },
  { gameId: 900, groupId: 900, sortId: 2, challenge: 1, name: 'Off', modeName: '', explanation: 'Off.', helpUrl: '', targetScore: 10, bgm: 0, status: 0 },
];

function setup(player = {}) {
  const sent = [], presents = [];
  let saves = 0;
  const deps = { player, savePlayer: () => { saves++; }, send: (res, code, body) => { sent.push(body); return body; },
    ret: () => ({ isMaintenance: false }), serverTime: () => '2020-01-01 00:00:00',
    masterRows: (n) => (n === 'lsiGame' ? GAMES : n === 'xtresMisc' ? makeXtres.MISC : []),
    addPresent: (type, id, num, comment) => presents.push({ type, id, num, comment }),
    userObject: () => ({ userId: 1 }), userDetailData: () => ({}), userAvatarData: () => ({}), random: () => 0.5, log: () => {}, communityUrl: 'http://x/web/xtres/community' };
  const x = routesXtres(deps);
  const call = (kind, p, body) => { x.handle(kind, {}, p, body); return sent[sent.length - 1]; };
  return { x, call, sent, presents, player, saves: () => saves };
}

run('routes', () => {
  const r = routesXtres.routeXtres;
  assert.strictEqual(r('/xtres/top'), 'xtrestop');
  assert.strictEqual(r('/ranking/lsi/party'), 'lsiranking');
  assert.strictEqual(r('/system/serverstatus'), 'serverstatus');
  assert.strictEqual(r('/ranking/lux'), null);
});
run('top_keys', () => {
  const { call } = setup();
  const b = call('xtrestop', '/xtres/top');
  assert.strictEqual(typeof b.tickerText, 'string');
  assert.deepStrictEqual(b.keybladeChallenge, { isValid: 1, isOpen: 0, endDate: '2099-12-31 23:59:59' });
  assert.deepStrictEqual(call('boardnotice', '/board/notice'), { ret: { isMaintenance: false }, newApplicationUsers: [], newFollowRooms: [] });
});
run('game_list_sorted_active', () => {
  const { call } = setup();
  const b = call('lsigame', '/lsi/game');
  assert.deepStrictEqual(b.lsiGames.map((g) => g.lsiGameId), [100, 300, 301]);
  const g = b.lsiGames[0];
  assert.deepStrictEqual(Object.keys(g), ['lsiGameId', 'lsiGroupId', 'lsiName', 'lsiGameModeName', 'lsiTargetScore', 'lsiTotalScore', 'lsiHighScores', 'lsiIsClear']);
  assert.deepStrictEqual(g.lsiHighScores, [0, 0, 0]);
  assert.strictEqual(g.lsiIsClear, 0);
  assert.strictEqual(b.lsiGames[2].lsiIsClear, 1, 'no target = clear');
  assert.strictEqual(b.lsiIsAllClear, 0);
});
run('clear_totals_highs_first_clear_once', () => {
  const s = setup();
  let b = s.call('lsiclear', '/lsi/game/clear', { lsiGameId: 100, lsiGetScore: 40, st: 1 });
  assert.deepStrictEqual([b.lsiTotalScore, b.lsiHighScores, b.lsiIsFirstClear], [40, [40, 0, 0], 0]);
  b = s.call('lsiclear', '/lsi/game/clear', { lsiGameId: 100, lsiGetScore: 70 });
  assert.deepStrictEqual([b.lsiTotalScore, b.lsiHighScores, b.lsiIsFirstClear], [110, [70, 40, 0], 1]);
  assert.deepStrictEqual(s.presents, [{ type: 2, id: 0, num: 600, comment: 'Classic Kingdom: Game One' }]);
  b = s.call('lsiclear', '/lsi/game/clear', { lsiGameId: 100, lsiGetScore: 5 });
  b = s.call('lsiclear', '/lsi/game/clear', { lsiGameId: 100, lsiGetScore: 90 });
  assert.deepStrictEqual([b.lsiTotalScore, b.lsiHighScores, b.lsiIsFirstClear], [205, [90, 70, 40], 0]);
  assert.strictEqual(s.presents.length, 1);
  assert.deepStrictEqual(s.player.lsi[100], { total: 205, highs: [90, 70, 40], clear: 1 });
  assert.strictEqual(b.lsiGames.find((g) => g.lsiGameId === 100).lsiIsClear, 1);
  assert.strictEqual(s.saves(), 4);
});
run('all_clear', () => {
  const s = setup({ lsi: { 100: { total: 100, highs: [100], clear: 1 } } });
  const b = s.call('lsiclear', '/lsi/game/clear', { lsiGameId: 300, lsiGetScore: 50 });
  assert.strictEqual(b.lsiIsFirstClear, 1);
  assert.strictEqual(s.presents[0].comment, 'Classic Kingdom: Game Three (Game A)');
  assert.strictEqual(b.lsiIsAllClear, 1);
});
run('clear_bad_input', () => {
  const s = setup();
  let b = s.call('lsiclear', '/lsi/game/clear', { lsiGameId: 555, lsiGetScore: 10 });
  assert.strictEqual(b.lsiIsFirstClear, 0);
  assert.strictEqual(s.player.lsi, undefined);
  b = s.call('lsiclear', '/lsi/game/clear', { lsiGameId: 100, lsiGetScore: -5 });
  assert.strictEqual(b.lsiTotalScore, 0);
});
run('ranking_single_player', () => {
  const s = setup({ lsi: { 100: { total: 300, highs: [200, 100], clear: 1 } } });
  let b = s.call('lsiranking', '/ranking/lsi', { lsiGameId: 100 });
  assert.strictEqual(b.lsiRanking.rankingStatus, 2);
  assert.deepStrictEqual(b.lsiRanking.rankingDatas.map((e) => [e.score, e.rank]), [[200, 1]]);
  assert.deepStrictEqual(Object.keys(b.lsiRanking.rankingDatas[0]), ['userData', 'userAvatar', 'score', 'rank']);
  b = s.call('lsiranking', '/ranking/lsi/party', { lsiGameId: 100 });
  assert.deepStrictEqual(b.lsiRanking.rankingDatas, []);
  b = s.call('lsiranking', '/ranking/lsi', { lsiGameId: 300 });
  assert.deepStrictEqual(b.lsiRanking.rankingDatas, [], 'never played = empty');
  s.call('lsistart', '/lsi/game/start', { lsiGameId: 100 });
  b = s.call('lsiranking', '/ranking/lsi/own', {});
  assert.strictEqual(b.lsiRanking.rankingDatas[0].score, 200, 'no id = the game last started');
});
run('code_and_community_off', () => {
  const { call } = setup();
  assert.deepStrictEqual(call('lsicode', '/lsi/code'), { ret: { isMaintenance: false }, platform: 0, productCode: '' });
  const st = call('serverstatus', '/system/serverstatus').ret;
  assert.strictEqual(st.isCommunicationMaintenance, true);
  assert.strictEqual(st.error, '', 'error must be a string for the client to read viewUrl');
  assert.strictEqual(st.viewUrl, 'http://x/web/xtres/community');
  assert.strictEqual(routesXtres.routeXtres('/web/xtres/community'), 'xtrescommunity');
  assert.ok(Number.isInteger(call('lsistart', '/lsi/game/start', { lsiGameId: 100 }).seed));
});
run('make_xtres_tables', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xtres-'));
  const src = path.join(dir, 'lsiGame');
  fs.writeFileSync(src, JSON.stringify(GAMES));
  const n = makeXtres.main(dir, src);
  assert.deepStrictEqual(n, { lsiGame: 4, xtresMisc: 3 });
  const rows = JSON.parse(fs.readFileSync(path.join(dir, 'lsiGame.json'), 'utf8'));
  assert.ok(rows.every((r) => r.helpUrl === ''), 'the test rows have no original help page name');
  assert.strictEqual(rows.find((r) => r.gameId === 301).explanation, 'Three.', 'placeholder -> group explanation');
  const misc = JSON.parse(fs.readFileSync(path.join(dir, 'xtresMisc.json'), 'utf8'));
  assert.deepStrictEqual(misc.map((m) => m.miscId), [1, 2000, 2001]);
  // source missing: the rows written before stay
  assert.deepStrictEqual(makeXtres.main(dir, path.join(dir, 'none')), { lsiGame: 4, xtresMisc: 3 });
  fs.rmSync(dir, { recursive: true, force: true });
});

run('help_page', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xtres-help-'));
  fs.writeFileSync(path.join(dir, 'classic_FF.html'), '<html><head><link href="./css/a.css"></head><body><div><img src="./img/x.png" alt="GAME ONE" /><br /><h1>Do it!</h1><p>Press <<span class="alert04">UP</span>>.</p></div></body></html>');
  let out = null;
  const res = { writeHead: () => {}, end: (b) => { out = b.toString('utf8'); } };
  const x = routesXtres({ player: {}, savePlayer: () => {}, send: () => {}, ret: () => ({}), serverTime: () => '', masterRows: () => [], addPresent: () => {}, helpDir: dir, log: () => {} });
  assert.strictEqual(routesXtres.routeXtres('/web/xtres/help/classic_ff.html'), 'xtreshelp');
  x.handle('xtreshelp', res, '/web/xtres/help/classic_ff.html', {});
  assert.ok(out.includes('Do it!') && out.includes('GAME ONE') && !out.includes('<img') && !out.includes('css/a.css'));
  x.handle('xtreshelp', res, '/web/xtres/help/classic_zz.html', {});
  assert.ok(out.includes('not available'));
  assert.strictEqual(makeXtres.helpUrlOf('http://help.sp.kingdomhearts.com/extress/classic_FF.html?=time2018090701'), 'http://api-s.sp.kingdomhearts.com/web/xtres/help/classic_FF.html');
  assert.strictEqual(makeXtres.helpUrlOf(''), '');
  fs.rmSync(dir, { recursive: true, force: true });
});

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log('all ok');
