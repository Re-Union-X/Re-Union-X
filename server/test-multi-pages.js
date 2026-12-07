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
  assert.ok(/<a class="nm" href="[^"]+">Get &lt;Moogle&gt;<\/a>/.test(html), 'escaped name on the card');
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
  // no KEPT tab on the banner (user 07-12: the other catalogs show the kept row by its style and pill only)
  assert.ok(!html.includes('ktab') && !html.includes('>KEPT<'), 'no KEPT tab');
  assert.ok(html.includes('<div class="row pinned" id="q-evA"'), 'the kept row keeps its style');
  // Keep / Remove: on the kept and the past rows only
  assert.ok(card('evA').includes('data-pin="/web/multi/unkeep"') && card('evA').includes('Remove from Union Cross'), 'kept: Remove');
  assert.ok(!card('evB').includes('class="pk') && !card('evC').includes('class="pk'), 'now / later: no button');
  // no quest progress (user 07-12: a room's quest is random, the player cannot choose it): no count, no PROGRESS filter
  assert.ok(!html.includes('data-prog=') && !/Cleared \d+ of/.test(html), 'no quest progress');
  // filters: year tabs, SHOW (world / boss: no stage -> world mapping in our data, left out)
  assert.ok(html.includes('id="tabs"') && card('evA').includes('data-p="1"') && card('evC').includes('data-p="3"'), 'year tabs, game year of the start');
  assert.ok(html.includes('<h4>SHOW</h4>') && !html.includes('<h4>PROGRESS</h4>') && !html.includes('data-g="prog"'), 'filter groups');
  assert.ok(html.includes('id="fbtn"'), 'Filters button');
  assert.ok(html.includes('Cross Coins</small><b>1,234</b>'), 'the Cross Coin chip in the header');
  assert.ok(html.includes('<span>Union Cross Catalog</span>'), 'title');
  assert.ok(pages.catalogPage([], WEEK).includes('No Union Cross event is served yet.'), 'empty');
});

const BOARDS = { evA: [{ id: 2910050, name: 'Moogle <A>', img: '/web/multi/board-img/v1/2910050.png', nodes: 22, unlocked: 22, coinsLeft: 0, coinsTotal: 3400 },
  { id: 2910051, name: 'Moogle B', img: null, nodes: 22, unlocked: 3, coinsLeft: 3100, coinsTotal: 3400 }],
evB: [{ id: 2910060, name: 'Done', img: null, nodes: 10, unlocked: 10, coinsLeft: 0, coinsTotal: 100 }], evC: [] };
const boardsOfEvent = (e) => BOARDS[e.eventKey] || [];

// FIND matches the event name, the board names and the dates with full month names (user 07-12)
run('find_text', () => {
  const html = pages.catalogPage(EVENTS, { ...WEEK, boardsOfEvent });
  const card = (k) => html.slice(html.indexOf(`id="q-${k}"`)).split('<div class="row ')[0];
  const ds = (/data-search="([^"]*)"/.exec(card('evA')) || [])[1] || '';
  const { khuxMatch } = require('./special-pages');
  const txt = ds.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const q of ['union cross', 'moogle', 'june 2017', 'jun 26', 'july']) assert.ok(khuxMatch(q, txt), `find «${q}» in ${txt}`);
  assert.ok(!khuxMatch('evA', txt), 'no internal key');
  assert.ok(khuxMatch('namine', 'Balloon Naminé') && khuxMatch('Naminé', 'naminé'), 'accents folded');
  assert.ok(html.includes('placeholder="Event, board or month"'), 'placeholder');
});
run('card_shows_board_count', () => {
  // the progress of a row = its Cross Boards completed (user 07-12)
  const html = pages.catalogPage(EVENTS, { ...WEEK, boardsOfEvent });
  const card = (k) => html.slice(html.indexOf(`id="q-${k}"`)).split('<div class="row ')[0];
  assert.ok(card('evA').includes('<div class="pg no">1 of 2 Cross Boards completed</div>'), 'boards progress, not all done');
  assert.ok(card('evB').includes('<div class="pg">1 of 1 Cross Board completed</div>'), 'all done: gold, singular');
  assert.ok(card('evC').includes('<div class="pg no">No Cross Board</div>'), 'no boards');
  assert.ok(!pages.catalogPage(EVENTS, { ...WEEK }).includes('<div class="pg'), 'no boards in the ctx: no line');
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


// the card opens the event's detail page (user 07-12): the whole row, the banner, the name and the › link
run('row_links_to_detail', () => {
  const ev = [...EVENTS, { ...EVENTS[0], eventKey: 'evS ', banner: 'evS ', name: 'Space' }];
  const html = pages.catalogPage(ev, { ...WEEK, progress: () => ({ cleared: 0, total: 1 }) });
  const card = (k) => html.slice(html.indexOf(`id="q-${k}"`)).split('<div class="row ')[0];
  const h = '/web/multi/event/evA?from=catalog';
  assert.ok(card('evA').includes(`data-href="${h}"`), 'row data-href');
  assert.ok(card('evA').includes(`<a class="im" href="${h}">`) && card('evA').includes(`<a class="nm" href="${h}">`), 'banner and name links');
  assert.ok(card('evA').includes(`<a class="go" href="${h}" aria-label="Details">›</a>`), '› link');
  assert.ok(html.includes("getAttribute('data-href')"), 'whole-row tap script');
  assert.ok(card('evS').includes('data-href="/web/multi/event/evS%20?from=catalog"'), 'a key ending with a space is encoded exactly');
});


// the clear mission text: placeholders filled as the client does (user 07-12: «Defeat ${1:%s} x ${2:%d}!» on the detail page)
run('mission_text', () => {
  assert.strictEqual(pages.missionText('Defeat ${1:%s} x ${2:%d}!', 'Shadow', 100), 'Defeat Shadow x 100!');
  assert.strictEqual(pages.missionText('Defeat the ${1:%s} within ${2:%d :#turn:#turns}', 'Huey', 1), 'Defeat the Huey within 1 turn');
  assert.strictEqual(pages.missionText('Defeat ${1:%s} x ${2:%d}!', null, 3), 'Defeat ? x 3!');
  assert.strictEqual(pages.missionText('Defeat all enemies!', null, 0), 'Defeat all enemies!');
  assert.strictEqual(pages.missionText(null, 'x', 1), null);
});
// the «you are here» marker: the Story week's year tab is shown even when it has no Union Cross event (user 07-12)
run('here_marker_empty_year', () => {
  const html = pages.catalogPage(EVENTS, { shopFrom: '2021-09-06', progress: () => ({ cleared: 0, total: 1 }) });
  const y = require('./special-pages').gameYearOf('2021-09-06');
  assert.ok(html.includes(`data-p="${y}"><span class="here">`), 'marker on the Story year tab');
});
// user 07-12: one card per event; the merged event (make-multi.js mergeBanners) lists its other banners on its page; a save that
// kept a merged-away banner keeps the event (its key rewritten), and an old detail URL of that banner opens the event
run('merged_event_banners_and_keep', () => {
  const M = Object.assign({}, EVENTS[0], { banners: ['evA', 'evAx', 'evAd'], expert: ['evAx'] });
  const evs = [M, EVENTS[1], EVENTS[2]];
  const html = pages.catalogPage(evs, WEEK);
  assert.strictEqual((html.match(/<div class="row /g) || []).length, 3, 'one card per event');
  const d = pages.detailPage(evs, 'evA', { ...WEEK });
  assert.ok(d.includes('<h2>Banners</h2>') && d.includes('/web/multi/img/v2/evAx.png') && d.includes('/web/multi/img/v2/evAd.png'), 'other banners');
  assert.strictEqual((d.match(/Expert<\/span> · the Bonus Time rooms/g) || []).length, 1, 'the Expert one labelled');
  assert.ok(d.includes('/web/multi/img/v2/evA.png') && d.includes('class="win"') && d.includes('<b>Drops</b>'), 'every banner, with its times and drops');
  const one = pages.detailPage([EVENTS[1]], 'evB', WEEK);
  assert.ok(!one.includes('<h2>Banners</h2>') && one.includes('<h2>Rooms and drops</h2>'), 'one banner: «Rooms and drops»');
  assert.ok(pages.detailPage(evs, 'evAx', WEEK).includes('<h1>'), 'an old banner URL opens the event');
  const player = { multiKept: 'evAx' };
  let saved = 0;
  const k = pages.makeKeep({ events: () => evs, week: () => WEEK, player, savePlayer: () => { saved++; } });
  assert.strictEqual(k.keptKey(), 'evA', 'a kept merged-away banner -> the event');
  assert.ok(player.multiKept === 'evA' && saved === 1, 'the save key rewritten once');
  assert.deepStrictEqual(k.keep('evAd'), { ok: true });
  assert.strictEqual(player.multiKept, 'evA', 'Keep by a banner key stores the event key');
});
run('card_board_strip', () => {
  const html = pages.catalogPage(EVENTS, { ...WEEK, progress: () => ({ cleared: 0, total: 1 }), boardsOfEvent });
  const card = (k) => html.slice(html.indexOf(`id="q-${k}"`)).split('<div class="row ')[0];
  // the left column: the event card, the board cards under it (as the Coliseum Catalog)
  assert.ok(/<div class="lc"><a class="im"[^]*<\/a><div class="bcs w">/.test(card('evA')), 'strip under the event card');
  // many boards wrap inside the 320px column (user 07-12: a long one-line strip widened the column and pushed the text right)
  assert.ok(html.includes('.lc{flex:0 0 320px;min-width:0;') && html.includes('#rows>.row .lc .bcs.w{flex-wrap:wrap;height:auto!important;max-height:94px'), 'strip wraps in the column');
  // phones: one sideways-scrolling line so the card grid stays aligned (user 07-12)
  assert.ok(html.includes(`@media ${require('./phone-css').PHONE_MQ}{#rows>.row .lc .bcs.w{flex-wrap:wrap;gap:6px;height:94px!important`), 'phone strip: two fixed lines of 44px cards');
  // more than 12 boards: 11 cards and a «+N» tile
  const many = Array.from({ length: 17 }, (_, i) => ({ id: 100 + i, name: `B${i}`, img: null, nodes: 1, unlocked: 0 }));
  const h17 = pages.catalogPage([EVENTS[0]], { ...WEEK, boardsOfEvent: () => many });
  assert.strictEqual((h17.match(/<span class="bk"/g) || []).length, 11, '11 cards');
  assert.ok(h17.includes('<span class="bk bm" title="6 more Cross Boards: see the event page">+6</span>'), '+6 tile');
  const h12 = pages.catalogPage([EVENTS[0]], { ...WEEK, boardsOfEvent: () => many.slice(0, 12) });
  assert.ok((h12.match(/<span class="bk"/g) || []).length === 12 && !h12.includes('class="bk bm"'), '12 boards: all shown');
  assert.ok(card('evA').includes('title="Moogle &lt;A&gt;"><img width="44" height="44" src="/web/multi/board-img/v1/2910050.png"'), 'board picture');
  assert.ok(/<span class="bk" title="Moogle B"><span class="nb"><\/span><\/span>/.test(card('evA')), 'no picture: the neutral box');
  assert.ok(card('evC').includes('No Cross Board'), 'no boards');
  assert.ok(card('evA').includes('2 Cross Boards'), 'count from the list');
  // the CROSS BOARDS filter and the board mark
  assert.ok(card('evA').includes('data-boards="todo"') && card('evB').includes('data-boards="done"') && card('evC').includes('data-boards="none"'));
  assert.ok(card('evA').includes('btodo.png') && card('evB').includes('bdone.png'), 'board marks on the name');
  assert.ok(html.includes('<h4>CROSS BOARDS</h4>') && html.includes('data-g="bd"'), 'filter group');
  assert.ok(html.includes('#rows .row') && html.includes('.lc{'), 'phone card grid keeps .lc');
});

run('detail_page', () => {
  const ctx = { ...WEEK, keptKey: 'evA', boardsOfEvent, servedIds: [501, 502, 503], progress: () => ({ cleared: 1, total: 2 }),
    stageInfo: (id) => ({ objective: id === 501 ? 'Defeat the <target> enemy!' : null, cleared: id === 501 }), fromCatalog: true };
  const html = pages.detailPage(EVENTS, 'evA', ctx);
  assert.ok(html && html.includes('<h1>Union Cross · Jun 26, 2017</h1>'), 'title');
  assert.ok(html.includes('src="/web/multi/img/v2/evA.png"'), 'banner');
  assert.ok(html.includes('Kept: Union Cross plays this event') && html.includes('data-pin="/web/multi/unkeep"'), 'kept: Remove');
  assert.ok(html.includes('Jun 26, 2017 – Jul 16, 2017') && html.includes('<span class="rd">1</span> of 2 Cross Boards completed · <b>3,100</b> Cross Coins to go'), 'Event section: progress by boards');
  assert.ok(!html.includes('Room schedules') && !html.includes('room schedule'), 'no room schedules (user 07-12)');
  assert.ok(!html.includes('<h2>Quests</h2>') && !html.includes('Not cleared yet'), 'no Quests section (user 07-12: random quest)');
  assert.ok(pages.detailPage(EVENTS, 'evB', { ...WEEK, boardsOfEvent }).includes('All 1 Cross Board completed'), 'all boards done');
  assert.ok(html.includes('<h2>Cross Boards</h2>') && html.includes('Cross Coins still needed') && html.includes('3,100 Cross Coins'), 'boards table');
  assert.ok(html.includes('class="back" href="/web/multi#q-evA"'), 'BACK to the card');
  assert.ok(!pages.detailPage(EVENTS, 'evA', { ...ctx, fromCatalog: false }).includes('class="back"'), 'no BACK without from=catalog');
  const can = pages.detailPage(EVENTS, 'evA', { ...WEEK, servedIds: [] });
  assert.ok(can.includes('data-pin="/web/multi/keep/evA"') && can.includes('No Cross Board'), 'past: Keep');
  assert.ok(!pages.detailPage(EVENTS, 'evB', WEEK).includes('class="pk'), 'now: no button');
  assert.strictEqual(pages.detailPage(EVENTS, 'nope', WEEK), null, 'unknown key');
  const sp = [{ ...EVENTS[0], eventKey: 'evS ', name: 'Space' }];
  assert.ok(pages.detailPage(sp, 'evS ', WEEK).includes('<h1>Space</h1>'), 'exact key with a trailing space');
  assert.ok(pages.detailPage(sp, 'evS', WEEK).includes('<h1>Space</h1>'), 'the trimmed key finds it too');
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

// user 07-12: the Banners section tells WHEN each banner shows while the event is kept (its original week, UTC windows converted in
// the browser to the viewer's zone) and WHAT its rooms drop, and marks the banner the panel shows now
run('banners_schedule_and_drops', () => {
  const D = { eventKey: 'evD', name: 'Collect Medals', from: '2017-07-24', to: '2017-07-30', banners: ['evD', 'evW'], expert: [], rows: [
    { multiId: 31, banner: 'evD', start: '2017-07-24 07:00:00', end: '2017-07-25 06:59:59', stageStartId: [501], stageEndId: [501], weight: [100], coinId: 7 },
    { multiId: 32, banner: 'evW', start: '2017-07-26 07:00:00', end: '2017-07-27 06:59:59', stageStartId: [502], stageEndId: [502], weight: [100], coinId: 7 },
  ] };
  const sch = pages.bannerSchedule(D);
  // Wednesday 07:00 UTC .. Thursday 07:00 UTC is evW (week minutes from Monday 00:00)
  assert.ok((sch.get('evW') || []).some(([a, b]) => a === 2 * 1440 + 420 && b === 3 * 1440 + 420), JSON.stringify([...sch]));
  assert.strictEqual(pages.utcWindow(2 * 1440 + 420, 3 * 1440 + 420), 'Wed 07:00 – Thu 07:00');
  assert.strictEqual(pages.utcWindow(0, 7 * 1440), 'every day, all day');
  // the Monday banner wraps over Sunday midnight: one window Thu 07:00 – Wed 07:00
  assert.deepStrictEqual(sch.get('evD'), [[4740, 10080 + 3300]]);
  assert.strictEqual(pages.utcWindow(4740, 10080 + 3300), 'Thu 07:00 – Wed 07:00');
  assert.strictEqual(pages.utcWindow(60, 1440), 'Mon 01:00 – 24:00');
  const drops = { 501: [{ name: 'Hayner B', rare: 5, pct: 25 }], 502: [{ name: 'Pence B', rare: 5, pct: 25 }, { name: 'Sea-Salt Ice Cream', rare: 3, pct: 10 }] };
  const d = pages.detailPage([D], 'evD', { ...WEEK, servedIds: [501, 502], stageDrops: (id) => drops[id] || [],
    shownNow: () => ({ event: D, row: D.rows[1] }) });
  const block = (k) => d.slice(d.indexOf(`/web/multi/img/v2/${k}.png" alt="" loading`)).split('<div class="bn')[0];
  assert.ok(block('evD').includes('Hayner B 5★ <small>25%') && !block('evD').includes('Pence B'), 'Monday banner: Hayner B');
  assert.ok(block('evW').includes('Pence B 5★') && block('evW').includes('Sea-Salt Ice Cream 3★'), 'Wednesday banner: Pence B, Sea-Salt');
  assert.ok(d.includes('<div class="bn on">') && block('evW').includes('Shown now') && !block('evD').includes('Shown now'), 'the banner shown now');
  // user 07-12 (bench): the banner rule must size only the banner picture, not the «Shown now» icon inside the block (it was drawn 640 px wide)
  assert.ok(d.includes('.bn>img{display:block;width:640px') && !d.includes('.bn img{'), 'banner picture rule scoped to the direct child');
  // user 07-12: weekdays in English whatever the device language; the NOT ORIGINAL badge opens its paragraph, not mid-sentence
  assert.ok(d.includes("toLocaleString('en-GB', {weekday:'short'") && !d.includes('toLocaleString([]'), 'English weekdays');
  assert.ok(!/Keep one banner<\/span> instead <span class="ng">/.test(d), 'badge not mid-sentence');
  // user 07-12: the badge sits on the «Banners» title; the text says what the card / box Keep keeps
  assert.ok(/<h2>Banners<\/h2>[^]*?<span class="ng">NOT ORIGINAL<\/span>[^]*?<\/summary>/.test(d) && !/<p class="n"><span class="ng">/.test(d), 'badge on the section title');
  assert.ok(d.includes('keeps the <span class="rd">whole event</span>'), 'what the card Keep keeps');
  assert.ok(d.includes('data-s="3300" data-e="4740"') && d.includes('Intl.DateTimeFormat().resolvedOptions().timeZone'), 'UTC minutes for the local-time script');
  assert.ok(d.includes('replays its original week on your real clock'), 'how rotation works');
});

// user 07-12: «Keep this banner» on each banner of a keepable event; one keep at a time (event OR one banner); Remove clears both;
// a save without the field keeps the whole event; the catalog card names the kept banner; the page offers «Keep the whole event»
run('banner_keep', () => {
  const M = Object.assign({}, EVENTS[0], { banners: ['evA', 'evAx', 'evAd'], expert: ['evAx'] });
  const evs = [M, EVENTS[1], EVENTS[2]];
  const player = { multiKept: 'evA' }; // an older save: no multiKeptBanner
  const k = pages.makeKeep({ events: () => evs, week: () => WEEK, player, savePlayer: () => {} });
  assert.strictEqual(k.keptBanner(), null, 'old save: the whole event, no banner');
  assert.deepStrictEqual(k.keep('evA', 'evAd'), { ok: true });
  assert.ok(player.multiKept === 'evA' && player.multiKeptBanner === 'evAd' && k.keptBanner() === 'evAd', 'banner kept');
  assert.deepStrictEqual(k.keep('evA', 'evB'), { ok: false, why: 'unknown banner' }, 'a banner of another event');
  assert.strictEqual(k.keptBanner(), 'evAd', 'a refused keep changes nothing');
  assert.deepStrictEqual(k.keep('evA'), { ok: true });
  assert.strictEqual(k.keptBanner(), null, 'keeping the whole event drops the banner');
  k.keep('evA', 'evAx');
  assert.deepStrictEqual(k.unkeep(), { ok: true });
  assert.ok(player.multiKept === null && player.multiKeptBanner === null, 'Remove clears both');
  // pages
  const ctx = { ...WEEK, keptKey: 'evA', keptBanner: 'evAx' };
  const card = pages.catalogPage(evs, ctx).split('id="q-evA"')[1].split('<div class="row ')[0];
  assert.ok(card.includes('Kept: only banner 2 · Expert'), 'the card names the kept banner');
  const d = pages.detailPage(evs, 'evA', ctx);
  assert.strictEqual((d.match(/Keep this banner/g) || []).length, 2, 'Keep on the two other banners');
  assert.ok(d.includes('data-pin="/web/multi/keep/evA?banner=evAd"'), 'banner keep URL');
  assert.ok(d.includes('Kept banner</b> the panel always shows it') && d.includes('Keep the whole event') && d.includes('data-pin="/web/multi/unkeep"'), 'kept banner state');
  // user 07-12: Remove is the red catalog button (data-on 0, «Remove from Union Cross»), «Keep the whole event» the gold one with the pin
  assert.ok(/data-on="0" data-pin="\/web\/multi\/unkeep"[^>]*>Remove from Union Cross<\/a>/.test(d) && /data-on="1" data-pin="\/web\/multi\/keep\/[^"]+"[^>]*><img class="ic" src="\/web\/special\/icon\/pin.png" alt="">Keep the whole event instead/.test(d), 'distinct Keep / Remove');
  // user 07-12: a keep / remove in Banners reloads on the section and keeps the green note
  assert.ok(d.includes('kxKeep(b,kxBannersReload)') && !d.includes('location.reload();})"') && d.includes("location.hash='sec-banners'") && d.includes("sessionStorage.getItem('kxUcMsg')"), 'reload on Banners with the note');
  assert.ok(d.includes("n.id='pinmsg2'") && d.includes("b.insertBefore(n,b.firstChild)"), 'note shown at the top of the Banners section after the reload');
  assert.ok(d.includes('Keep one banner') && d.includes('NOT ORIGINAL'), 'declared not original');
  assert.ok(!d.includes('Not shown while kept'), 'old wording gone');
  const later = pages.detailPage(evs, 'evC', WEEK);
  assert.ok(!later.includes('Keep this banner'), 'no banner keep on an event that cannot be kept');
});

// make-multi.js: the Details of a multi row opens the page of its event in the catalog (user 07-12; was the catalog itself)
run('detail_url', () => {
  const pad = (a) => [...a, ...Array(10 - a.length).fill(0)];
  const src = { multi: [{ multiId: 1, coinId: 0, useAp: 0, valid: 1, stageStartId: pad([100]), stageEndId: pad([100]), weight: pad([100]),
    bannerUrl: 'https://x/img/AAA', detailUrl: 'https://old/information/detail/1/1', startTime: '2018-01-01 07:00:00', endTime: '2018-01-01 08:00:00', boardEndTime: '' }],
  multiStage: [{ multiStageId: 100, stageBinId: 0, validTimemission: 0, timemissionStartId: pad([]), timemissionEndId: pad([]) }], multiTimemission: [], multiTalk: [] };
  let out;
  const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
  try { out = require('./make-multi').build(src, { mapKeys: new Set([100]), enemyIds: new Set(), poi: null }); } finally { console.log = log; console.warn = warn; }
  assert.ok(out.rows.multi.length && out.rows.multi.every((r) => r.detailUrl === '/web/multi/event/AAA?from=catalog'), JSON.stringify(out.rows.multi.map((r) => r.detailUrl)));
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
  run('wiring_detail_page', () => {
    const e = events[0];
    const o = web(t.respondMultiWeb, `/web/multi/event/${encodeURIComponent(e.eventKey)}?from=catalog`);
    assert.strictEqual(o.code, 200);
    const html = o.body.toString('utf8');
    assert.ok(html.includes('<h2>Event</h2>') && !html.includes('<h2>Quests</h2>') && html.includes('Cross Boards completed') && html.includes('class="back"') && html.includes('<style data-phone>'), 'detail page');
    assert.strictEqual(web(t.respondMultiWeb, '/web/multi/event/no-such-event').code, 404, 'unknown event');
    assert.strictEqual(web(t.respondMultiWeb, '/web/multi/event/%E0%A4%A').code, 404, 'bad escape');
    const sp = events.find((x) => x.eventKey !== x.eventKey.trim());
    if (sp) assert.strictEqual(web(t.respondMultiWeb, `/web/multi/event/${encodeURIComponent(sp.eventKey)}`).code, 200, 'trailing-space key');
    const cat = web(t.respondMultiWeb, '/web/multi').body.toString('utf8');
    assert.ok(cat.includes(`data-href="/web/multi/event/${encodeURIComponent(e.eventKey)}?from=catalog"`), 'catalog row link');
    assert.strictEqual(web(t.respondMultiWeb, '/web/multi/board-img/v1/x.png').code, 404, 'board card: numeric ids only');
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
