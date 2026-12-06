// Union Cross Catalog (I-056, plan 2026-12-04-union-cross-part1 Task 6): multi-pages.js (one card per event of
// game_data/multi_events.json, its banner and dates, the KEPT tab top left on the kept card, year / show / progress filters,
// Keep of a past event only, one kept at a time), the Game Catalog hub card, then the server.js wiring (skipped without
// server/master_data and game_data/multi_events.json).
//   node server/test-multi-pages.js
'use strict';
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const pages = require('./multi-pages');
const hub = require('./game-catalog-pages');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack}`); } };

const row = (multiId, start, end, a, b) => ({ multiId, start, end, stageStartId: [a], stageEndId: [b], weight: [100], useAp: 0, coinId: 0 });
const EVENTS = [
  { eventKey: 'evA', banner: 'evA', from: '2017-06-26', to: '2017-07-16', rows: [row(1, '2017-06-26 07:00:00', '2017-07-16 23:59:59', 501, 502)] },
  { eventKey: 'evB', banner: 'evB', from: '2018-01-01', to: '2018-01-14', rows: [row(2, '2018-01-01 07:00:00', '2018-01-14 23:59:59', 503, 503)] },
  { eventKey: 'evC', banner: 'evC', from: '2019-05-06', to: '2019-05-19', rows: [row(3, '2019-05-06 07:00:00', '2019-05-19 23:59:59', 504, 505)] },
];
const WEEK = { storyDay: '2018-01-08', shopFrom: '2018-01-08', shopTo: '2018-01-14' };

run('state_of', () => {
  assert.strictEqual(pages.stateOf(EVENTS[0], WEEK), 'can', 'ended before the Story week');
  assert.strictEqual(pages.stateOf(EVENTS[0], { ...WEEK, keptKey: 'evA' }), 'kept');
  assert.strictEqual(pages.stateOf(EVENTS[1], WEEK), 'now', 'in the Story week');
  assert.strictEqual(pages.stateOf(EVENTS[2], WEEK), 'later');
  assert.strictEqual(pages.stateOf(EVENTS[2], { ...WEEK, keptKey: 'evC' }), 'later', 'a future event is never kept');
});

run('title_is_the_event_name', () => {
  // make-multi.js names the events from the khuxwiki list by date; an event with no name keeps «Union Cross · <first day>»
  assert.strictEqual(pages.titleOf({ ...EVENTS[0], name: 'Get Moogle Avatar Parts!' }), 'Get Moogle Avatar Parts!');
  assert.strictEqual(pages.titleOf(EVENTS[0]), 'Union Cross · Jun 26, 2017');
  const html = pages.catalogPage([{ ...EVENTS[0], name: 'Get <Moogle>' }], { ...WEEK, progress: () => ({ cleared: 0, total: 1 }) });
  assert.ok(html.includes('<span class="nm">Get &lt;Moogle&gt;</span>'), 'escaped name on the card');
});

run('stages_of', () => {
  assert.deepStrictEqual(pages.stagesOf(EVENTS[2], [501, 504, 505, 506]), [504, 505]);
  assert.deepStrictEqual(pages.stagesOf(EVENTS[0], [503]), []);
});

run('catalog_page', () => {
  const progress = (e) => (e.eventKey === 'evA' ? { cleared: 2, total: 2 } : { cleared: 0, total: 1 });
  const html = pages.catalogPage(EVENTS, { ...WEEK, keptKey: 'evA', progress, wallet: { label: 'Cross Coins', value: 1234 } });
  const rows = [...html.matchAll(/<div class="row ([a-z]+)[^"]*" id="q-([^"]+)" data-eid="([^"]+)"/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepStrictEqual(rows, [['pinned', 'evA', 'evA'], ['now', 'evB', 'evB'], ['off', 'evC', 'evC']], 'one card per event, oldest first, by state');
  const card = (k) => html.slice(html.indexOf(`id="q-${k}"`)).split('<a class="go"')[0].split('<div class="row ')[0];
  assert.ok(card('evA').includes(`<img width="320" height="70" src="/web/multi/img/v${pages.MULTI_IMG_VERSION}/evA.png"`), 'banner by eventKey');
  // the catalogue's own banner (multi_img/catalog.png, user 06-12): a valid picture key
  assert.ok(pages.CATALOG_KEY === 'catalog' && pages.KEY_RE.test(pages.CATALOG_KEY), 'catalogue banner key');
  assert.ok(/onerror="kxNi\(this\)"/.test(card('evA')), 'a missing banner never breaks the page');
  assert.ok(card('evA').includes('Jun 26, 2017 – Jul 16, 2017'), 'dates');
  // KEPT tab top LEFT on the kept card (user rule: never moved right)
  assert.ok(card('evA').includes('<span class="ktab">KEPT</span>'), 'KEPT tab on the card');
  assert.ok(/\.ktab\{[^}]*left:0[^}]*\}/.test(html) && !/\.ktab\{[^}]*right:/.test(html), 'KEPT tab at the top left');
  assert.ok(/\.row\.pinned \.ktab\{display:block\}/.test(html), 'shown only on the kept row (follows a keep / remove)');
  // Keep / Remove: on the kept and the past rows only
  assert.ok(card('evA').includes('data-pin="/web/multi/unkeep"') && card('evA').includes('Remove from Union Cross'), 'kept: Remove');
  assert.ok(!card('evB').includes('class="pk') && !card('evC').includes('class="pk'), 'now / later: no button');
  // progress line and data
  assert.ok(card('evA').includes('data-prog="done"') && card('evA').includes('Cleared 2 of 2 quests'));
  assert.ok(card('evB').includes('data-prog="todo"') && card('evB').includes('Cleared 0 of 1 quest'));
  // filters: year tabs, SHOW, PROGRESS (world / boss: no stage -> world mapping in our data, left out)
  assert.ok(html.includes('id="tabs"') && card('evA').includes('data-p="1"') && card('evC').includes('data-p="3"'), 'year tabs, game year of the start');
  assert.ok(html.includes('<h4>SHOW</h4>') && html.includes('<h4>PROGRESS</h4>') && html.includes('data-g="prog"'), 'filter groups');
  assert.ok(html.includes('id="fbtn"'), 'Filters button');
  assert.ok(html.includes('Cross Coins</small><b>1,234</b>'), 'the Cross Coin chip in the header');
  assert.ok(html.includes('<span>Union Cross Catalog</span>'), 'title');
  assert.ok(pages.catalogPage([], WEEK).includes('No Union Cross event is served yet.'), 'empty');
});

run('card_shows_board_count', () => {
  const boardsOf = (e) => ({ evA: 6, evB: 1, evC: 0 }[e.eventKey]);
  const html = pages.catalogPage(EVENTS, { ...WEEK, progress: () => ({ cleared: 0, total: 1 }), boardsOf });
  const card = (k) => html.slice(html.indexOf(`id="q-${k}"`)).split('<div class="row ')[0];
  assert.ok(card('evA').includes('6 Cross Boards'), 'six boards');
  assert.ok(/1 Cross Board(?!s)/.test(card('evB')), 'one board, singular');
  assert.ok(!card('evC').includes('Cross Board'), 'no coin or no boards: nothing shown');
  assert.ok(!pages.catalogPage(EVENTS, { ...WEEK }).includes('Cross Boards</'), 'no boardsOf in the ctx: no count');
  // the server rule: coin of the rows, else eventCoin, else the week coin of the Story week of the first row, else none
  const B = { coins: { '17001': [1, 2, 3, 4, 5, 6] }, weekCoin: { '2017-06-26': '17001' }, eventCoin: {} };
  const r = require('./routes-multi-boards');
  assert.strictEqual(r.boardCountOf({ event: { eventKey: 'x', rows: [{ coinId: 17001, start: '2017-07-05 07:00:00' }] }, boards: B }), 6);
  assert.strictEqual(r.boardCountOf({ event: { eventKey: 'y', rows: [{ coinId: 0, start: '2017-06-28 07:00:00' }] }, boards: B }), 6, 'week coin (week key 06-26)');
  assert.strictEqual(r.boardCountOf({ event: { eventKey: 'z', rows: [{ coinId: 0, start: '2017-07-05 07:00:00' }] }, boards: B }), 0, 'coinless, no week coin');
  assert.strictEqual(r.boardCountOf({ event: { eventKey: 'z', rows: [] }, boards: null }), 0, 'no file');
  // weekCoin keys are Story week starts on any weekday (real file: Thursday / Wednesday / Friday)
  const T = { coins: { '17001': [1, 2, 3], '17002': [4, 5] }, weekCoin: { '2017-06-22': '17001', '2017-06-29': '17002' }, eventCoin: {} };
  const cl = (d) => ({ eventKey: 'c', rows: [{ coinId: 0, start: `${d} 07:00:00` }] });
  assert.strictEqual(r.boardCountOf({ event: cl('2017-06-26'), boards: T }), 3, 'Monday after the Thursday key');
  assert.strictEqual(r.boardCountOf({ event: cl('2017-06-22'), boards: T }), 3, 'the key day itself');
  assert.strictEqual(r.boardCountOf({ event: cl('2017-06-28'), boards: T }), 3, 'before the next key: the previous one');
  assert.strictEqual(r.boardCountOf({ event: cl('2017-07-03'), boards: T }), 2, 'next key');
  assert.strictEqual(r.boardCountOf({ event: cl('2017-07-10'), boards: T }), 0, 'past the 7 days of the last key');
  assert.strictEqual(r.boardCountOf({ event: cl('2017-06-20'), boards: T }), 0, 'before every key');
});

run('catalog_facts', () => {
  assert.deepStrictEqual(pages.catalogFacts(EVENTS, { ...WEEK, keptKey: 'evA' }), { events: 3, kept: pages.titleOf(EVENTS[0]), keptId: 'evA' });
  assert.deepStrictEqual(pages.catalogFacts(EVENTS, { ...WEEK, keptKey: 'evC' }), { events: 3, kept: null, keptId: null }, 'a future key is not kept');
});

run('keep_rules', () => {
  const player = {}; let saves = 0;
  const k = pages.makeKeep({ events: () => EVENTS, week: () => WEEK, player, savePlayer: () => { saves++; } });
  assert.deepStrictEqual(k.keep('evC'), { ok: false, why: 'later' }, 'a future event is refused');
  assert.deepStrictEqual(k.keep('evB'), { ok: false, why: 'now' }, 'the event of the Story week is refused');
  assert.deepStrictEqual(k.keep('nope'), { ok: false, why: 'unknown event' });
  assert.strictEqual(player.multiKept, undefined);
  assert.deepStrictEqual(k.keep('evA'), { ok: true });
  assert.strictEqual(player.multiKept, 'evA');
  assert.strictEqual(k.keptKey(), 'evA');
  // keep replaces: a second past event takes its place
  const more = [...EVENTS.slice(0, 1), { ...EVENTS[0], eventKey: 'evA2', banner: 'evA2', from: '2017-07-17', to: '2017-07-30' }, ...EVENTS.slice(1)];
  const k2 = pages.makeKeep({ events: () => more, week: () => WEEK, player, savePlayer: () => { saves++; } });
  assert.deepStrictEqual(k2.keep('evA2'), { ok: true });
  assert.strictEqual(player.multiKept, 'evA2', 'one kept, replaced');
  assert.deepStrictEqual(k2.unkeep(), { ok: true });
  assert.strictEqual(player.multiKept, null);
  assert.strictEqual(saves, 3);
  // a kept key that is no longer past (Story moved back, or the event left the schedule) is not served as kept
  player.multiKept = 'evC';
  assert.strictEqual(k.keptKey(), null);
});

run('hub_card', () => {
  assert.ok(hub.KEYS.includes('multi'), 'the hub lists the Union Cross Catalog');
  const html = hub.hubPage([{ key: 'multi', title: 'Union Cross Catalog', href: '/web/multi', img: '/web/multi/img/v1/evA.png', line: 'x', count: '3 events',
    kept: 'Union Cross · Jun 26, 2017', keptNone: 'No event kept', wallet: { label: 'Cross Coins', value: 7 } }]);
  assert.ok(/id="c-multi" data-href="\/web\/multi">[^]*Union Cross Catalog[^]*3 events[^]*Kept: Union Cross · Jun 26, 2017[^]*Cross Coins<\/small><b>7<\/b>/.test(html));
});

// make-multi.js: the Details of a multi row opens this catalog
run('detail_url', () => {
  const pad = (a) => [...a, ...Array(10 - a.length).fill(0)];
  const src = { multi: [{ multiId: 1, coinId: 0, useAp: 0, valid: 1, stageStartId: pad([100]), stageEndId: pad([100]), weight: pad([100]),
    bannerUrl: 'https://x/img/AAA', detailUrl: 'https://old/information/detail/1/1', startTime: '2018-01-01 07:00:00', endTime: '2018-01-01 08:00:00', boardEndTime: '' }],
  multiStage: [{ multiStageId: 100, stageBinId: 0, validTimemission: 0, timemissionStartId: pad([]), timemissionEndId: pad([]) }], multiTimemission: [], multiTalk: [] };
  let out;
  const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
  try { out = require('./make-multi').build(src, { mapKeys: new Set([100]), enemyIds: new Set(), poi: null }); } finally { console.log = log; console.warn = warn; }
  assert.ok(out.rows.multi.length && out.rows.multi.every((r) => r.detailUrl === '/web/multi'), JSON.stringify(out.rows.multi.map((r) => r.detailUrl)));
});

// ---- server.js wiring (scratch save, the real master_data / multi_events.json) ----
function wiring() {
  const REAL = process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data');
  const EV = path.join(__dirname, 'game_data', 'multi_events.json');
  if (!fs.existsSync(path.join(REAL, 'multi.json')) || !fs.existsSync(EV) || !fs.existsSync(path.join(__dirname, 'game_data', 'special.json'))) { console.log('wiring: skipped (no master_data / multi_events.json)'); return; }
  const events = JSON.parse(fs.readFileSync(EV, 'utf8')).events || [];
  if (!events.length) { console.log('wiring: skipped (no Union Cross event)'); return; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-test-multi-pages-'));
  process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
  process.env.KHUX_SAVE = path.join(tmp, 'save.json');
  const log = console.log, warn = console.warn;
  const quiet = (fn) => { console.log = () => {}; console.warn = () => {}; try { return fn(); } finally { console.log = log; console.warn = warn; } };
  const { _test: t } = quiet(() => require('./server'));
  const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
  const web = (fn, url) => { const o = { code: 0, body: '', type: '' }; quiet(() => fn({ writeHead(c, h) { o.code = c; o.type = (h || {})['Content-Type']; }, end(x) { o.body = x; } }, url)); return o; };
  const post = (url) => { const o = { code: 0, body: null }; quiet(() => t.respondMultiPost({ writeHead(c) { o.code = c; }, end(x) { o.body = JSON.parse(x.toString('utf8')); } }, url)); return o; };
  const p = t.player;
  call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
  // a Story far enough (quest 900) that the 2017 events are past
  const q = t.masterRows('stage').find((r) => r.stageKind === 1 && r.id === 900);
  p.stageScores = { ...(p.stageScores || {}), [q.stageId]: 1 };
  p.multiPoint = 4321;

  run('wiring_routes', () => {
    assert.strictEqual(t.route('/web/multi'), 'multiweb');
    assert.strictEqual(t.route('/web/multi/keep/abc'), 'multiweb');
    const o = web(t.respondMultiWeb, '/web/multi');
    assert.strictEqual(o.code, 200);
    const html = o.body.toString('utf8');
    assert.strictEqual([...html.matchAll(/<div class="row [^"]*" id="q-/g)].length, events.length, 'one card per event');
    assert.ok(html.includes('<style data-phone>'), 'phone layout');
    assert.ok(html.includes('Cross Coins</small><b>4,321</b>'), 'wallet');
  });
  run('wiring_keep', () => {
    const future = events[events.length - 1];
    assert.strictEqual(post(`/web/multi/keep/${encodeURIComponent(future.eventKey)}`).code, 409, 'future refused');
    const a = post(`/web/multi/keep/${encodeURIComponent(events[0].eventKey)}`);
    assert.deepStrictEqual([a.code, a.body], [200, { ok: true }]);
    assert.strictEqual(p.multiKept, events[0].eventKey);
    assert.strictEqual(post(`/web/multi/keep/${encodeURIComponent(events[1].eventKey)}`).code, 200);
    assert.strictEqual(p.multiKept, events[1].eventKey, 'keep replaces');
    const html = web(t.respondMultiWeb, '/web/multi').body.toString('utf8');
    assert.ok(new RegExp(`<div class="row pinned[^"]*" id="q-${events[1].eventKey}"`).test(html), 'the kept card');
    // the hub: the card, the kept event, the Cross Coins
    const h = web(t.respondGameCatalogWeb, '/web/catalog').body.toString('utf8');
    if (t.gameCatalogOn()) {
      assert.ok(/id="c-multi" data-href="\/web\/multi">[^]*?Union Cross Catalog[^]*?<div class="ct">[\d,]+ events<\/div><div class="pg"><img[^>]*>Kept: [^<]+[^]*?Cross Coins<\/small><b>4,321<\/b>/.test(h), 'hub card');
      // the kept event by its name (make-multi.js names the events from the khuxwiki list)
      assert.ok(h.includes(`Kept: ${require('./special-pages').esc(pages.titleOf(events[1]))}`), 'hub card: the kept event name');
      assert.ok(h.includes('id="k-multi"') && h.includes('data-pin="/web/multi/unkeep"'), 'Kept now row');
    }
    assert.deepStrictEqual(post('/web/multi/unkeep').body, { ok: true });
    assert.strictEqual(p.multiKept, null);
    assert.strictEqual(post('/web/multi/keep/..%2Fx').code, 404);
  });
  run('wiring_image', () => {
    assert.strictEqual(web(t.respondMultiWeb, '/web/multi/img/v1/../x.png').code, 404);
    const o = web(t.respondMultiWeb, `/web/multi/img/v1/${events[0].eventKey}.png`);
    assert.ok(o.code === 404 || o.type === 'image/png', 'a picture or 404, never a crash');
  });
  run('wiring_served_multi_urls', () => {
    // the master multi rows hold paths (make-multi.js): served with the http address, as evStage / drawMedalType
    const rows = t.servedMasterRows('multi', Date.now());
    const rel = t.masterRows('multi').filter((r) => String(r.detailUrl).startsWith('/') || String(r.bannerUrl).startsWith('/'));
    assert.ok(rows.length && rows.every((r) => /^https?:\/\//.test(r.detailUrl) || r.detailUrl === ''), rows[0] && rows[0].detailUrl);
    assert.ok(!rel.length || rows.every((r) => !String(r.bannerUrl).startsWith('/')), 'bannerUrl absolute');
  });
}
wiring();

if (failed) { console.log(`test-multi-pages: ${failed} FAILED`); process.exit(1); }
console.log('test-multi-pages: OK');
