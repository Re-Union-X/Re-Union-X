// Special catalogue page test: node server/test-special-pages.js
'use strict';
const pages = require('./special-pages');
const special = require('./special');
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };
const PERIODS = [1, 2, 3, 4, 5].map((n) => ({ n, name: `Period ${n}`, from: `20${15 + n}-01-01`, to: `20${15 + n}-12-31` }));
const e = (key, evStageId, o) => ({ key, evStageId, name: `N-${key}`, family: key, periods: [1], days: 'all', vip: false,
  replacedBy: null, removed: '', campaign: null, stageIds: [evStageId * 10], useAp: [5], ...o });
const index = {
  catalog: { evStageId: 7000 },
  entries: [
    e('kb', 7101, { periods: [2], days: ['Tue'] }),
    e('kb2', 7102, { periods: [1], family: 'SQ13', stages: [{ quest: 'Quest Two', dropRewardIds: [1] }] }),
    e('repl', 7103, { periods: [1, 2], replacedBy: 'kb' }),
    e('gone', 7104, { periods: [1], removed: 'no-use' }),
    e('later', 7105, { periods: [5] }),
    e('vipq', 7106, { periods: [3], vip: true, days: [], family: 'SQ22' }),
    e('cid', 7107, { periods: [2], family: 'SQ12' }),
    e('camp', 7108, { periods: [3, 4], campaign: { start: '2016-01-01', end: '2016-02-01' } }),
  ],
};
const names = { drop: (rid) => (rid === 1 ? ['Huey Ver. A', 'Mythril Shard'] : []), objective: (sid) => (sid === 71020 ? ['Cid Ver. B'] : []) };
const html = pages.catalogPage(index, { period: 4, pinnedKey: 'kb', vip: false, periods: PERIODS, names, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon' });
// round 13: the row (quest or campaign) that holds the element id="q<id>"
function itemOf(h, id) { const s0 = h.indexOf(`id="q${id}"`); if (s0 < 0) return ''; const a = h.lastIndexOf('<div class="row', s0); return h.slice(a, h.indexOf('</div>' + String.fromCharCode(10), s0)); }
check(!/class="(tl|tp|vr|vc)[ "]/.test(html), 'no timeline or version chips in the list (round 13)');
check(!html.includes('class="now"') && html.includes('data-p="all"><b>All years</b><small>2016–2021</small>') && html.includes('<b>Launch year</b><small>Apr 2016 → 1st 🎂</small>'), 'tabs = the Shop game years, no Now mark (user 06-11)');
// user 27-11: «All years» selected on opening; the pin on the tab of the Story week's game year (shopFrom 2016-01-11 = Launch year), none without a position
check(/<button type="button" class="tab on" data-p="all">/.test(html) && (html.match(/class="tab on"/g) || []).length === 1, 'All years is the selected tab on opening');
check((html.match(/class="here"/g) || []).length === 1 && /data-p="0"><span class="here"><span class="hc" title="Your Story is in this year" aria-label="Your Story is in this year"><svg/.test(html) && !/data-p="all"><span class="here"/.test(html), 'the tag on Launch year only');
check(/<\/svg>Your Story progress is here<\/span><\/span><b>Launch year<\/b>/.test(html) && !html.includes('You are here') && !html.includes('.here:before') && /\.tab \.here\{[^}]*inset 0 -3px 0 #f07800/.test(html), 'exact tag text before Launch year, orange underline hook, old caption and frame gone');
check(!pages.catalogPage(index, { period: 4, pinnedKey: 'kb', vip: false, periods: PERIODS, names, weekday: 'Mon' }).includes('class="here"'), 'no position: no pin');
const row = (id) => itemOf(html, id);
check(row(7105) && !row(7105).includes('data-pin') && row(7105).includes('Reached later in the Story'), 'later: no pin, text');
check(row(7103).includes('Replaced by N-kb in the original game') && row(7103).includes('data-pin'), 'replaced: can be kept, original replacement named (user 11-12)');
check(row(7104).includes('>Not built<') && !row(7104).includes('data-pin'), 'removed');
// Part 7 Task 7: player-facing text never says «restored» (project rule), the catalogue and the details of a removed quest
check(!/restored/i.test(html), 'no «restored» in the Special Catalog');
check(row(7101).includes('Remove from Special') && row(7101).includes('data-pin="/web/special/unpin"'), 'pinned');
check(row(7102).includes('Keep in Special') && row(7102).includes('/web/special/icon/pin.png') && row(7102).includes('Replaces: N-kb') && row(7102).includes('data-pin="/web/special/pin/7102"'), 'pinnable');
check(row(7101).includes('/web/special/img/v' + require('./special').SPECIAL_IMG_VERSION + '/7101.png'), 'image');
// Task 13: tabs, filters sheet, data attributes, half-size banners
check(html.includes('class="tab on" data-p="all"'), 'All tab default');
for (const y of [0, 1, 3]) check(html.includes('data-p="' + y + '"') && html.includes('id="tc' + y + '"'), 'tab ' + y); check(![2, 4, 5].some((y) => html.includes('data-p="' + y + '"')), 'no tab for a game year where nothing started');
check(html.includes('id="tc0">6<') && html.includes('id="tc1">1<') && html.includes('id="tc3">1<') && html.includes('id="tcall">8<'), 'tab counts by start year (6 in the launch year, 8 total)');
const attr = (id, a) => { const r = row(id), m = new RegExp(a + '="([^"]*)"').exec(r.slice(0, r.indexOf('>') + 1)); return m ? m[1] : null; };
for (const id of [7101, 7102, 7103, 7104, 7105, 7106, 7107, 7108]) check(['data-periods', 'data-type', 'data-show', 'data-search'].every((a) => attr(id, a) !== null), 'row attrs ' + id);
check(attr(7106, 'data-type').split(' ').includes('vip'), 'VIP');
check(attr(7102, 'data-search').toLowerCase().includes('huey') && attr(7102, 'data-search').toLowerCase().includes('mythril') && attr(7102, 'data-search').toLowerCase().includes('quest two'), 'search has drop names');
check(attr(7107, 'data-search') === 'N-cid', 'search plain name (as written)');
check(attr(7102, 'data-periods') === '0' && attr(7101, 'data-periods') === '0' && attr(7106, 'data-periods') === '1' && attr(7105, 'data-periods') === '3' && attr(7108, 'data-periods') === '0', 'data-periods = the game year of the start only (24-11)');
// 24-11: one grid by start date, a date line on every card, no VIP Campaigns section
check(['7102', '7103', '7104', '7108', '7101', '7107', '7106', '7105'].join() === (html.match(/<div class="row[^"]*" id="q(\d+)"/g) || []).map((x) => /q(\d+)/.exec(x)[1]).join(), 'cards by start date');
check(row(7101).includes('<div class="d">Tuesdays · Launch year → Year 2</div>') && row(7105).includes('<div class="d">Year 4 → Year 5</div>') && row(7108).includes('<div class="d">Jan 1, 2016 – Feb 1, 2016</div>'), 'date lines: days, game years; campaign: its weeks');
check(!html.includes('id="camps"') && !html.includes('class="yc') && !html.includes('class="ml"') && !/\byr\b|ycs|\$\('yrs'\)/.test(html), 'no VIP Campaigns section, year chips or month labels');
check(attr(7107, 'data-type') === 'daily' && attr(7106, 'data-type').split(' ').includes('vip') && attr(7108, 'data-type') === 'camp' && attr(7101, 'data-type') === 'weekday', 'types');
check(attr(7101, 'data-show') === 'kept' && attr(7102, 'data-show') === 'can' && attr(7103, 'data-show') === 'can' && attr(7104, 'data-show') === 'removed' && attr(7105, 'data-show') === 'later' && attr(7106, 'data-show') === 'can' && attr(7108, 'data-show') === 'now', 'shows');
check(html.includes('id="sum"') && html.includes('>7 quests</span> · 1 campaign · all years, no filters') && html.includes('id="fbtn"'), 'summary and filters button');
check(html.includes('id="sheet"') && html.includes('data-g="type"') && html.includes('data-g="show"') && html.includes('id="fq"') && html.includes('id="freset"') && html.includes('id="fok"'), 'filters sheet');
check(html.includes('FIND') && html.includes('TYPE') && html.includes('SHOW') && html.includes('Daily Cid') && html.includes('Later in the Story'), 'sheet groups');
check(row(7102).includes('width="320"') && row(7102).includes('height="70"') && html.includes('.im{'), 'half-size banner');
const rowFor = (id) => row(id).includes('khuxClick');
check(rowFor(7102) && rowFor(7101), 'pin buttons kept');
const nonames = pages.catalogPage(index, { period: 4, pinnedKey: '', periods: PERIODS });
check(nonames.includes('data-search="N-kb2 | Quest Two"'), 'works without names');
const built = pages.buildNames((n) => ({ reward: [{ rewardId: 5, type: [3, 5, 2], id: [9, 8, 0] }], medal: [{ medalId: 9, name: 'Huey' }], material: [{ materialId: 8, name: 'Mythril' }],
  enemy: [{ enemyId: 77, name: 'Huey' }],
  stage: [{ stageId: 3, validSubmission: 2, submissionName: ['Defeat %s x %d', 'Defeat the ${1:%s} within ${2:%d :#turn:#turns}', ''], submissionIdType: [1, 1, 0],
    submissionId: [77, 77, 0], submissionNum: [2, 1, 0], submissionRewardType: [5, 14, 0], submissionItemId: [8, 0, 0], submissionItemNum: [4, 5, 0] }] }[n] || []));
check(built.drop(5).join() === 'Huey,Mythril,Jewels' && built.objective(3).join() === 'Mythril,Avatar Coin' && built.drop(99).length === 0, 'buildNames');
// 03-11: Spirit part rewards (type 33) by their petParts name
const builtP = pages.buildNames((n) => ({ petParts: [{ petPartsId: 402091, name: "Goofy's Hat" }],
  stage: [{ stageId: 4, submissionRewardType: [2, 33, 3], submissionItemId: [0, 402091, 9] }], medal: [{ medalId: 9, name: 'Moogle' }] }[n] || []));
check(builtP.objective(4).join() === "Jewels,Goofy's Hat,Moogle", `buildNames: Spirit part (${builtP.objective(4)})`);
const none = pages.catalogPage(index, { period: 4, pinnedKey: '', vip: false, periods: PERIODS });
check(!none.includes('Replaces:'), 'no Replaces without a pin');
// final review: the status of a current-period entry comes from special.currentEntries (the quests of this Shop week)
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('open', 7201, { periods: [4] }),
    e('notyet', 7202, { periods: [4], from: '2016-03-01' }),
    e('campnow', 7203, { periods: [4], campaign: { start: '2016-01-11', end: '2016-01-17' } }),
    e('camplater', 7204, { periods: [4], campaign: { start: '2016-02-01', end: '2016-02-07' } }),
    e('vipnow', 7205, { periods: [4], vip: true, days: 'all', family: 'SQ22' }),
  ] };
  const ctx = { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon' };
  const h = pages.catalogPage(ix, { ...ctx, vip: false });
  const r = (id) => itemOf(h, id);
  const sh = (id) => (/data-show="([^"]*)"/.exec(r(id)) || [])[1];
  check(r(7201).includes('Open today') && sh(7201) === 'now', 'current entry: open now');
  // user 01-12: a later week of the current period reads as the later periods and the other catalogues (no month)
  check(r(7202).includes('>Reached later in the Story<') && !r(7202).includes('Coming in') && sh(7202) === 'later', `entry outside its from/to: ${sh(7202)}`);
  check(r(7203).includes('This week · VIP only — locked') && sh(7203) === 'now', 'campaign of this week: in the tab (VIP)');
  check(r(7204).includes('>Reached later in the Story<') && !r(7204).includes('This week') && sh(7204) === 'later', `campaign of another week: ${sh(7204)}`);
  // the locked VIP banner is still in the Special tab (isLock 1): it stays under «In Special now»
  check(r(7205).includes('VIP only — locked') && !r(7205).includes('Open today') && sh(7205) === 'now', 'current VIP entry without VIP: locked');
  const hv = pages.catalogPage(ix, { ...ctx, vip: true });
  const rv = itemOf(hv, 7205);
  check(rv.includes('Open today') && !rv.includes('locked'), 'current VIP entry with VIP: open now');
  check((h.match(/data-show="now"/g) || []).length === 3, `SHOW «In Special now»: ${(h.match(/data-show="now"/g) || []).length} rows`);
}
// polish 31-10 (user feedback): chip icons, status bars and pills, details page
{
  const sheet = html.slice(html.indexOf('id="sheet"'), html.indexOf('class="foot"'));
  const chip = (g, v) => { const box = sheet.slice(sheet.indexOf(`data-g="${g}"`)); const s0 = box.indexOf(`data-v="${v}"`); return s0 < 0 ? '' : box.slice(box.lastIndexOf('<button', s0), box.indexOf('</button>', s0)); };
  const TYPE_ICON = { weekday: 'weekday', daily: 'daily', vip: 'vip', mog: 'mog', skill: 'skill', camp: 'camp' };
  for (const [v, k] of Object.entries(TYPE_ICON)) check(chip('type', v).includes(`/web/special/icon/${k}.png`), `TYPE chip ${v}: icon ${k}`);
  const SHOW_ICON = { can: 'pin', now: 'now', kept: 'pin', replaced: 'replaced', removed: 'removed', later: 'later' };
  for (const [v, k] of Object.entries(SHOW_ICON)) check(chip('show', v).includes(`/web/special/icon/${k}.png`) && chip('show', v).includes(`st-${v}`), `SHOW chip ${v}: icon ${k}, class st-${v}`);
  check(!/\p{Extended_Pictographic}/u.test(sheet.replace(/<div class="search">[\s\S]*?<\/div>/, '')), 'no emoji in the chips');
  check(!html.includes('📌'), 'no pin emoji in the page');
  check(/\.o\.st-now\.on\{[^}]*#2e9e3e/.test(html) && /\.o\.st-kept\.on\{[^}]*#b8860b/.test(html) && /\.o\.st-can\.on\{[^}]*#1a6fa8/.test(html), 'SHOW chips coloured like the pills');
  check((pages.SPECIAL_ICON_KEYS || []).join() === 'weekday,daily,vip,mog,skill,camp,lock,removed,pin,replaced,later,now,medal,avatar,jewel,material,unlocked,done,todo,bdone,btodo,jp,tbeg,tint,tadv,tleg,tepic,tone,ap,lux,bonus,raid,booster,ticket,vipcoin', `icon keys ${pages.SPECIAL_ICON_KEYS}`);
  const cls = (id) => (/class="([^"]*)"/.exec(itemOf(html, id)) || [])[1];
  check(cls(7101) === 'row pinned' && cls(7102) === 'row can' && cls(7103) === 'row can' && cls(7104) === 'row off' && cls(7105) === 'row off' && cls(7108) === 'row cr locked', `row classes ${[7101, 7102, 7103, 7104, 7105, 7108].map(cls)}`);
  check(row(7101).includes('class="s s-pinned"') && row(7102).includes('class="s s-can"') && row(7105).includes('class="s s-off"') && row(7108).includes('class="s s-locked"'), 'status pills');
  check(/\.row\{[^}]*border-left:5px solid/.test(html) && /\.row\.now\{border-left-color:#2e9e3e/.test(html) && /\.row\.pinned\{border-left-color:#b8860b/.test(html) && /\.row\.can\{border-left-color:#1a6fa8/.test(html), 'side bars');
  check(/\.row\.off \.im img,\.row\.off \.th img\{[^}]*opacity/.test(html) && /\.row\.locked \.im img\{[^}]*opacity/.test(html), 'dimmed banners');
  check(row(7102).includes('href="/web/special/quest/7102?from=catalog"') && (row(7102).match(/ href="\/web\/special\/quest\/7102/g) || []).length === 3, 'banner, name and «›» open the details');
  const ix = { catalog: { evStageId: 7000 }, entries: [e('vipnow', 7205, { periods: [4], vip: true, days: 'all', family: 'SQ22' })] };
  const hl = pages.catalogPage(ix, { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon', vip: false });
  check(/class="row locked"/.test(hl) && hl.includes('class="s s-locked"') && hl.includes('/web/special/icon/lock.png'), 'VIP locked: grey bar, padlock pill');
  // details page
  const stageInfo = (sid) => (sid === 71020 ? { objectives: [{ text: 'Defeat Shadow x 3', reward: 'Cid Ver. B x1' }, { text: 'Complete without having to continue', reward: 'Munny x100' }] } : null);
  const dn = { ...names, stage: stageInfo };
  const ctxD = { period: 4, pinnedKey: 'kb', vip: false, periods: PERIODS, names: dn, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon', fromCatalog: true };
  const ix2 = { catalog: { evStageId: 7000 }, entries: [...index.entries.slice(0, 1),
    e('kb2', 7102, { periods: [1, 2], family: 'SQ13', useAp: [12], stages: [{ stageId: 71020, quest: 'Quest Two', target: 'King Pretender', wikiLv: 80, world: 'Agrabah', room: 'Bazaar', dropRewardIds: [1] }] })] };
  const d = pages.detailPage(ix2, 7102, ctxD);
  check(typeof d === 'string' && d.includes('<title>N-kb2</title>') && d.includes('/web/special/img/v' + require('./special').SPECIAL_IMG_VERSION + '/7102.png'), 'details: title and banner');
  check(d.includes('every day</span> of the week') && d.includes('Period 1') && d.includes('Period 2') && d.includes('Jan 1, 2016'), 'details: days and periods with dates');
  check(d.includes('class="s s-can"') && d.includes('data-pin="/web/special/pin/7102"') && d.includes('khuxPin') && d.includes('Replaces: N-kb'), 'details: pill and pin button');
  check(d.includes('class="pk pkd" data-id="7102"'), 'details: the shared compact keep button (phone-css.js DETAIL_KEEP)');
  // quest blocks (detail-cards.js questBlock, user 26-11): stat chips, Objectives and Drops tables with lined-up first columns; Drops
  // with amount and rate, NOT ORIGINAL in its heading and the reconstructed note as a plain sentence
  const dq = pages.detailPage(ix2, 7102, ctxD);
  check(dq.includes('<div class="qb"><h3 class="qh">Quest Two</h3><div class="qs"><span class="st"><small>AP</small><b><span class="v">12</span></b></span>') && d.includes('<table class="tt qtt ob">'), 'details: quest block, stat chips, objectives');
  check(dq.includes('</svg>Where</small><b>Agrabah · Bazaar</b>') && dq.includes('<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff7a5c"') && !/camp\.png" alt="">Where/.test(dq), 'details: Where with a map pin, not a present');
  check(dq.includes('Drops<span class="ng">NOT ORIGINAL</span></h4><p class="n">The original drop data is lost. These drops and their rates are reconstructed.</p><table class="tt qtt dt">')
    && dq.includes('<span class="tn">Huey Ver. A</span>') && !dq.includes('reconstructed: the original'), 'details: Drops table with the badge');
  const dr = pages.detailPage(ix2, 7102, { ...ctxD, names: { ...dn, dropRows: (rid) => (rid === 1 ? [{ type: 3, name: 'Huey', num: 1, odds: 2500 }, { type: 5, name: 'Mythril Shard', num: 2, odds: 1000 }] : []) } });
  check(dr.includes('/web/special/icon/medal.png" alt=""><span class="tn">Huey</span></td><td><span class="v">x1</span></td><td><span class="rd">25%</span></td>')
    && dr.includes('/web/special/icon/material.png') && dr.includes('<span class="rd">10%</span>'), 'details: drops with icon, amount and rate');
  check(pages.buildNames((n) => ({ reward: [{ rewardId: 5, type: [3, 5], id: [9, 8], num: [1, 3], odds: [500, 9500] }], medal: [{ medalId: 9, name: 'M' }], material: [{ materialId: 8, name: 'S' }] }[n] || [])).dropRows(5)
    .map((x) => `${x.name}/${x.num}/${x.odds}`).join(',') === 'M/1/500,S/3/9500', 'buildNames dropRows');
  check(/<details class="cs" id="sec-versions?" open><summary class="csh"><img class="ic"/.test(d) && /<details class="cs" id="sec-periods?" open>/.test(d) && d.includes('<details class="vq cs"'), 'details: section cards (detail-cards.js)');
  check(d.includes('Quest Two') && /AP[\s\S]{0,80}12/.test(d) && d.includes('80') && d.includes('King Pretender') && d.includes('Agrabah'), 'details: quest name, AP, level, target, world');
  check(d.includes('Defeat Shadow x 3') && d.includes('Cid Ver. B x1') && d.includes('Munny x100'), 'details: objectives with rewards');
  check(d.includes('Huey Ver. A') && d.includes('Mythril Shard') && /reconstructed/.test(d), 'details: drops, reconstructed note');
  check(d.includes('class="back" href="/web/special/catalog#q7102"'), 'details: BACK to the catalogue');
  check(!pages.detailPage(ix2, 7102, { ...ctxD, fromCatalog: false }).includes('class="back"'), 'details: no BACK without from=catalog');
  check(pages.detailPage(ix2, 9999, ctxD) === null && pages.detailPage(ix2, 7000, ctxD) === null, 'details: unknown id -> null');
  const dv = pages.detailPage({ catalog: { evStageId: 7000 }, entries: [e('vipq', 7106, { periods: [3], vip: true, days: ['Mon', 'Wed'], family: 'SQ22' })] }, 7106, ctxD);
  check(dv.includes('VIP only') && dv.includes('Mon, Wed'), 'details: VIP only, days');
  const st = built.stage(3);
  check(st && st.objectives.length === 2 && st.objectives[0].text === 'Defeat Huey x 2' && st.objectives[0].reward === 'Mythril x4'
    && st.objectives[1].text === 'Defeat the Huey within 1 turn' && st.objectives[1].reward === 'Avatar Coin x5', `buildNames.stage ${JSON.stringify(st)}`);
  // round 18 (VIP! Skill): a medal reward with an assigned skill shows it, «Scrooge (ATK B X Max & Lux++ LV 20) x1»
  const bs = pages.buildNames((n) => ({ medal: [{ medalId: 90126, name: 'Scrooge' }], skill: [{ skillId: 1209, name: 'ATK B X Max & Lux++' }],
    stage: [{ stageId: 4, validSubmission: 2, submissionName: ['Complete without having to continue', 'Complete without having to continue'],
      submissionRewardType: [3, 3, 0], submissionItemId: [90126, 90126, 0], submissionItemNum: [1, 1, 0], submissionSkillId: [1209, 0, 0], submissionSkillLv: [20, 0, 0] }] }[n] || []));
  check(bs.stage(4).objectives[0].reward === 'Scrooge (ATK B X Max & Lux++ LV 20) x1' && bs.stage(4).objectives[1].reward === 'Scrooge x1'
    && bs.objective(4).join() === 'Scrooge (ATK B X Max & Lux++ LV 20),Scrooge', `buildNames: skill of a medal reward ${JSON.stringify(bs.stage(4))}`);
}
// round 2: the catalogue lists every Daily Cid variant; only today's is «In Special now», the others say their day
{
  const ix = { catalog: { evStageId: 7000 }, entries: ['Mon', 'Tue'].map((d, i) => e('cid-' + d, 7501 + i, { periods: [4], days: [d], family: 'SQ12', resetGroup: 'cid' })) };
  const h = pages.catalogPage(ix, { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon', vip: true });
  const r = (id) => itemOf(h, id);
  check(r(7501).includes('data-show="now"') && r(7501).includes('Open today'), 'Cid of today: now');
  check(r(7502).includes('data-show="other"') && r(7502).includes('Opens on Tuesday') && !r(7502).includes('Open today'), `Cid of another day: ${r(7502).slice(0, 300)}`);
}
// round 13 (user 31-10: round 12 too confusing): one minimal row per quest (banner, title, ONE status line, at most ONE
// button, «›»); versions, days and rewards on the quest's details page
{
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('vip-power', 7301, { name: 'EXP & Evolve Medals: Power', periods: [1, 2], vip: true, from: '2016-06-16', banner: 'up-power.png' }),
    e('exp-power', 7302, { name: 'EXP & Evolve Medals: Power', periods: [3, 4, 5], days: ['Tue'], banner: 'power.png' }),
    ...DAYS.map((d, i) => e('cid-vip-' + d, 7311 + i, { name: `Daily Challenge: Cid (${FULL[i]})`, periods: [1, 2], days: [d], vip: true, family: 'SQ12', resetGroup: 'cid-vip',
      from: '2016-05-19', to: '2017-04-19', replacedBy: 'cid-' + d, banner: 'vipcid.png' })),
    ...DAYS.map((d, i) => e('cid-' + d, 7321 + i, { name: `Daily Challenge: Cid (${FULL[i]})`, periods: [2, 3, 4], days: [d], family: 'SQ12', resetGroup: 'cid', from: '2017-04-20', banner: 'cid.png' })),
    e('mon', 7341, { name: 'Monday Quest', periods: [4], days: ['Mon'] }),
    e('vipq', 7342, { name: 'VIP Quest', periods: [4], vip: true, family: 'SQ22' }),
    e('kept', 7343, { name: 'Kept Quest', periods: [2] }),
    e('old', 7344, { name: 'Old Quest', periods: [1, 2] }),
    e('later', 7345, { name: 'Later Quest', periods: [5] }),
    e('repl', 7346, { name: 'Replaced Quest', periods: [1], replacedBy: 'old' }),
    e('gone', 7347, { name: 'Gone Quest', periods: [1], removed: 'no-use' }),
    e('c1', 7351, { name: 'Key Art #9 VIP Quests!', periods: [2], vip: true, campaign: { start: '2017-06-12', end: '2017-06-18' }, family: 'SQ21' }),
    e('c2', 7352, { name: 'Winter Board', periods: [4], vip: true, campaign: { start: '2019-03-04', end: '2019-03-10' }, family: 'SQ21' }),
  ] };
  const c4 = { period: 4, pinnedKey: 'kept', periods: PERIODS, shopFrom: '2019-03-04', shopTo: '2019-03-10', weekday: 'Tue', vip: false, unlockQuestOf: () => 946 };
  const h = pages.catalogPage(ix, c4);
  const rows = h.split('<div class="row').slice(1).map((x) => x.slice(0, x.indexOf('</div>' + String.fromCharCode(10))));
  const rowOf = (t) => rows.filter((x) => x.includes(`>${t}</a>`));
  const line = (x) => (/<span class="s s-[a-z]+">(?:<img[^>]*>)?([^<]*)<\/span>/.exec(x) || [])[1];
  const one = (t) => { const r = rowOf(t); return r.length === 1 ? r[0] : ''; };
  // no timeline / version / day chips in the list, one status line, at most one button, «›», one row per quest
  check(rows.length === 11 + 2, `cards: ${rows.length} (11 quest versions + 2 campaigns)`);
  check(rows.every((x) => !/class="(tl|tp|vr|vc|ch)[ "]/.test(x) && (x.match(/<span class="s s-/g) || []).length === 1 && (x.match(/class="pk"/g) || []).length <= 1 && x.includes('class="go"')),
    'rows: no timeline or chips, one status line, at most one button, «›»');
  check(rowOf('EXP &amp; Evolve Medals: Power').length === 2 && rowOf('Daily Challenge: Cid').length === 2 && rowOf('Daily Challenge: Cid')[1].includes('data-eid="7321 7322 7323 7324 7325 7326 7327"'), 'one card per version (24-11), the days of a version inside');
  const ver = (t, i) => rowOf(t)[i] || '';
  // status lines (best version)
  check(line(ver('EXP &amp; Evolve Medals: Power', 1)) === 'Open today (Tue)' && line(ver('EXP &amp; Evolve Medals: Power', 0)) === 'Old quest — can be kept · needs VIP to play', `Power: ${line(ver('EXP &amp; Evolve Medals: Power', 1))}`);
  check(ver('EXP &amp; Evolve Medals: Power', 0).includes('<div class="d">Launch year → Year 2 · VIP</div>') && ver('EXP &amp; Evolve Medals: Power', 1).includes('<div class="d">Tuesdays · Year 2 → Year 5 · Free</div>')
    && ver('EXP &amp; Evolve Medals: Power', 1).includes('data-periods="1"'), 'version cards: their days, game years and Free / VIP, in the year they started');
  check(line(ver('Daily Challenge: Cid', 1)) === 'Open today (Tue)' && line(ver('Daily Challenge: Cid', 0)).startsWith('Old quest — can be kept'), 'Cid: the free version open today, the replaced VIP one can be kept (user 11-12)');
  check(line(one('Monday Quest')) === 'Opens on Monday' && one('Monday Quest').startsWith(' locked'), `opens on Monday: ${line(one('Monday Quest'))}`);
  check(line(one('VIP Quest')) === 'VIP only — locked', 'VIP only — locked');
  check(line(one('Kept Quest')) === 'Kept in Special' && one('Kept Quest').includes('Remove from Special'), 'kept + Remove');
  check(line(one('Old Quest')) === 'Old quest — can be kept' && one('Old Quest').includes('data-pin="/web/special/pin/7344"') && one('Old Quest').includes('Replaces: Kept Quest'), 'can be kept + Keep + Replaces');
  check(line(one('Later Quest')) === 'Unlocks at Story Quest 946', 'unlocks at Story Quest 946');
  check(line(one('Replaced Quest')) === 'Old quest — can be kept' && one('Replaced Quest').includes('Replaced by Old Quest in the original game'), 'replaced: can be kept (user 11-12)');
  check(line(one('Gone Quest')) === 'Not built', 'not built');
  // buttons: none where the keepable version is ambiguous or absent
  check(!rowOf('Daily Challenge: Cid').some((x) => x.includes('class="pk"')) && !one('Monday Quest').includes('class="pk"'), 'no button without a direct action');
  check(ver('EXP &amp; Evolve Medals: Power', 0).includes('data-pin="/web/special/pin/7301"') && !ver('EXP &amp; Evolve Medals: Power', 1).includes('class="pk"'), 'the keepable version: Keep on its card');
  // the card opens the quest's details page (banner, title, «›», and the card itself)
  const pw = ver('EXP &amp; Evolve Medals: Power', 1);
  // I-444: on the version of the card (its own entry), not on the quest's first entry
  check((pw.match(/ href="\/web\/special\/quest\/7302\?from=catalog"/g) || []).length === 3 && pw.includes('data-href="/web/special/quest/7302?from=catalog"'), 'row links to its version of the quest');
  check(/location\.href=attr\(r\.el,'data-href'\)/.test(h) && /if\(t\.tagName==='A'\)return/.test(h), 'script: tap on the row opens the details, links and buttons keep theirs');
  check(['7301', '7302', '7311', '7327', '7351'].every((id) => (h.match(new RegExp(` id="q${id}"`, 'g')) || []).length === 1), 'one q<id> anchor per entry (BACK)');
  const ids = (h.match(/ id="[^"]+"/g) || []); check(ids.length === new Set(ids).size, 'unique element ids');
  // campaigns: the same minimal cards in the one grid, by date
  const crs = rows.filter((x) => x.startsWith(' cr '));
  // user 01-12: a past campaign week is kept from its card too (the Special Catalog showed no Keep button at all: the
  // only keepable entries of period 2, the period-1 VIP campaigns, had their button dropped in the list)
  check(crs.length === 2 && crs.every((x) => x.includes('width="320" height="70"')), 'campaign cards: like the quest cards');
  check(crs[0].includes('data-pin="/web/special/pin/7351"') && !crs[1].includes('class="pk"'), 'past campaign card: Keep (without VIP); the campaign of this week: none');
  check(crs[0].includes('<div class="d">Jun 12, 2017 – Jun 18, 2017</div>') && crs[0].includes('data-periods="1"') && rows.indexOf(crs[0]) === rows.findIndex((x) => x.includes('id="q7302"')) - 1, 'campaign dates, between the versions by start date');
  // tabs / summary
  check(h.includes('<span class="n1">11 quests</span> · 2 campaigns · all years, no filters') && h.includes('id="tcall">13<') && h.includes('id="tc2">3<') && !h.includes('id="tc4"'), `summary and tabs: ${(/<div class="sum"[^>]*>(.*?)<\/div>/.exec(h) || [])[1]} ${(h.match(/id="tc[^"]+">\d+</g) || []).join(' ')}`);
  // the quest's details page: the requested version, then the others newest first (I-444), their own Keep buttons, day text
  const q = pages.detailPage(ix, 7311, { ...c4, fromCatalog: true });
  check(q && q.includes('<title>Daily Challenge: Cid</title>') && q.includes('<h1>Daily Challenge: Cid</h1>'), 'details: one page for the quest');
  const vers = (q.match(/<div class="ver [^"]*" id="v\d"><h3>[^<]*<\/h3>/g) || []).map((x) => />([^<]*)<\/h3>/.exec(x)[1]);
  check(vers.length === 2 && /^2017–\d{4} · Free$/.test(vers[1]) && vers[0] === '2016–2017 · VIP', `requested version first: ${vers}`);
  check(q.includes('One quest per day: Mon, Tue, Wed, Thu, Fri, Sat, Sun.') && (q.match(/<div class="mem"/g) || []).length === 14, 'days as text; one line per day where the days differ or can be kept (both versions, user 11-12)');
  check(/id="m7322"><b>Tue<\/b><span class="s s-now">/.test(q) && /id="m7321"><b>Mon<\/b><span class="s s-other">/.test(q), 'each day with its own status');
  const qp = pages.detailPage(ix, 7302, { ...c4, fromCatalog: true });
  check(qp.indexOf('2016–2017 · VIP') > qp.indexOf('2018–2020 · Free') && /id="v1"[\s\S]*data-pin="\/web\/special\/pin\/7301"/.test(qp), 'Power: the VIP version (older, second) with its own Keep');
  check(/<details class="vq cs" open><summary class="csh"><img class="ic" src="\/web\/special\/icon\/skill.png" alt=""><span class="cst">Quests · 2018–2020 · Free<\/span><span class="chev">/.test(qp) && /<details class="vq cs"><summary class="csh"><img class="ic"[^>]*><span class="cst">Quests · 2016–2017 · VIP<\/span>/.test(qp), 'quests per version, newest open');
  check(qp.includes('class="back" href="/web/special/catalog#q7302"'), 'BACK to the row');
  check(pages.detailPage(ix, 7351, c4).includes('Week of Jun 12, 2017'), 'campaign details: its week');

  // REWARDS on rows
  const nm = { drop: (rid) => (rid === 1 ? ['Huey', 'Mythril'] : []), objective: () => [],
    dropTypes: (rid) => (rid === 1 ? [3, 5] : []), objectiveTypes: (sid) => (sid === 78140 ? [2, 20, 20] : []) };
  const hr = pages.catalogPage({ catalog: { evStageId: 7000 }, entries: [
    e('exp', 7813, { name: 'EXP Medals', periods: [4], days: ['Tue'], stages: [{ quest: 'EXP', dropRewardIds: [1] }] }),
    e('ava', 7814, { name: 'VIP! Jewels & Avatar Parts', periods: [4], vip: true, family: 'SQ22', stageIds: [78140] }),
  ] }, { ...c4, names: nm });
  const reward = (id) => (/data-reward="([^"]*)"/.exec(itemOf(hr, id)) || [])[1] || '';
  check(reward(7813).split(' ').includes('medal') && reward(7813).split(' ').includes('material'), `EXP quest: medals and materials (${reward(7813)})`);
  check(reward(7814).split(' ').includes('avatar') && reward(7814).split(' ').includes('jewel') && !reward(7814).includes('medal'), `avatar VIP quest: avatar parts, jewels (${reward(7814)})`);
  const sheet = hr.slice(hr.indexOf('id="sheet"'), hr.indexOf('class="foot"'));
  check(sheet.includes('REWARDS') && ['medal', 'avatar', 'jewel', 'material'].every((k) => sheet.includes(`data-v="${k}"`) && sheet.includes(`/web/special/icon/${k}.png`)), 'REWARDS chips with icons');
  check(/r\.rw/.test(hr) && /s\.reward/.test(hr), 'script filters by reward');
  const bn = pages.buildNames((n) => ({ reward: [{ rewardId: 5, type: [3, 5, 2], id: [9, 8, 0] }], stage: [{ stageId: 3, submissionRewardType: [20, 14, 0], submissionItemId: [1, 0, 0] }] }[n] || []));
  check(bn.dropTypes(5).join() === '3,5,2' && bn.objectiveTypes(3).join() === '20,14' && bn.dropTypes(99).length === 0, 'buildNames reward types');
  // real local index: 40 quest rows, 153 campaign rows (C22565 of Part 10d, 31 of I-582, 1 of I-597)
  let real = null; try { real = require('./game_data/special.json'); } catch { /* no local index */ }
  if (real) {
    const sp = require('./special');
    const hh = pages.catalogPage(real, { period: 4, pinnedKey: '', periods: sp.PERIODS, shopFrom: '2020-06-01', shopTo: '2020-06-07', weekday: 'Tue' });
    const nCamp = real.entries.filter((en) => en.campaign && !en.weekOf).length;
    // round 17: the week versions of a recurring VIP set (weekOf) join their set's row
    const fams = new Set(real.entries.filter((en) => !(en.campaign && !en.weekOf) && en.periods).map((en) => en.name.replace(/\s*\((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\)\s*$/, '').replace(/\s+\d+$/, '')));
    const crs = hh.split('<div class="row cr ').slice(1);
    check(nCamp === 153 && crs.length < nCamp && crs.reduce((t, x) => t + +(/data-nv="(\d+)"/.exec(x) || [0, 0])[1], 0) === nCamp, `real campaigns: ${crs.length} rows for ${nCamp} weeks`);
    // 24-11: a card per version, the weeks of a VIP set one card per game year
    const gy = require('./gacha').gameYearOf, fv = pages.familiesOf(real.entries).filter((f) => !f.campaign);
    const want = fv.reduce((t, f) => t + f.versions.filter((v) => !v[0].campaign).length + new Set(f.versions.filter((v) => v[0].campaign).map((v) => gy(v[0].campaign.start))).size, 0);
    check(fv.length === fams.size && (hh.match(/<div class="row (?!cr )/g) || []).length === want, `real quest cards ${(hh.match(/<div class="row (?!cr )/g) || []).length} = ${want} (families ${fams.size})`);
    const realIds = (hh.match(/ id="[^"]+"/g) || []); check(realIds.length === new Set(realIds).size, 'real page: unique ids');
  }
}
// round 3 (b): «Replaced by» with the same name says what tells them apart
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('cid-vip-mon', 7030, { name: 'Daily Challenge: Cid (Monday)', periods: [1, 2], vip: true, days: ['Mon'], family: 'SQ12', replacedBy: 'cid-mon', to: '2017-04-19' }),
    e('cid-mon', 7001, { name: 'Daily Challenge: Cid (Monday)', periods: [2, 3, 4], days: ['Mon'], family: 'SQ12', from: '2017-04-20' }),
    e('other', 7002, { name: 'Other', periods: [1], replacedBy: 'newer' }),
    e('newer', 7003, { name: 'Newer', periods: [3] }),
  ] };
  const h = pages.catalogPage(ix, { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon' });
  check(h.includes('Replaced by Daily Challenge: Cid (Monday) — free from Apr 20, 2017'), 'same name: «— free from <date>»');
  check(h.includes('Replaced by Newer in the original game'), 'different name: plain «Replaced by»');
  const ix2 = { catalog: { evStageId: 7000 }, entries: [e('a', 7010, { name: 'Same', periods: [1], replacedBy: 'b' }), e('b', 7011, { name: 'Same', periods: [3] })] };
  check(pages.catalogPage(ix2, { period: 4, periods: PERIODS }).includes('Replaced by Same — from Period 3'), 'same name, no date: first period name');
}
// round 4 (bench k5): «Replaced by» only for an entry already in the past (its last period before the current one);
// a replaced entry of the current period has the normal current status
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('cid-tue', 7601, { name: 'Cid T', periods: [2, 3, 4], days: ['Tue'], family: 'SQ12', resetGroup: 'cid', replacedBy: 'dwq' }),
    e('cid-wed', 7602, { name: 'Cid W', periods: [2, 3, 4], days: ['Wed'], family: 'SQ12', resetGroup: 'cid', replacedBy: 'dwq' }),
    e('dwq', 7603, { name: 'Day of the Weekly Quest', periods: [5], days: ['Tue'] }),
  ] };
  const ctx4 = { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Tue', vip: false };
  const h4 = pages.catalogPage(ix, ctx4), h5 = pages.catalogPage(ix, { ...ctx4, period: 5 });
  const r = (h, id) => itemOf(h, id);
  check(r(h4, 7601).includes('data-show="now"') && r(h4, 7601).includes('Open today') && !r(h4, 7601).includes('Replaced by'), `current replaced entry, today: ${r(h4, 7601).slice(0, 200)}`);
  check(r(h4, 7602).includes('data-show="other"') && r(h4, 7602).includes('Opens on Wednesday') && !r(h4, 7602).includes('Replaced by'), 'current replaced entry, other day: listed on its day');
  check(r(h5, 7601).includes('data-show="can"') && r(h5, 7601).includes('Replaced by Day of the Weekly Quest in the original game'), 'past replaced entry: can be kept, original replacement named (user 11-12)');
  const d4 = pages.detailPage(ix, 7601, ctx4);
  check(d4.includes('s-now') && !d4.includes('Replaced by'), 'details: current replaced entry not «replaced»');
}
// round 5: «later» rows name the Story quest that unlocks them (ctx.unlockQuestOf, built by server.js)
{
  const ix = { catalog: { evStageId: 7000 }, entries: [e('l5', 7701, { periods: [5] }), e('l9', 7702, { periods: [5], name: 'Never' })] };
  const ctxU = { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon', unlockQuestOf: (en) => (en.key === 'l5' ? 946 : null) };
  const h = pages.catalogPage(ix, ctxU);
  const r = (id) => itemOf(h, id);
  check(r(7701).includes('Unlocks at Story Quest 946') && r(7701).includes('data-show="later"'), 'later row: unlocking quest');
  check(r(7702).includes('Not reached in this version of the Story') && r(7702).includes('data-show="later"'), 'later row never reached');
  const d = pages.detailPage(ix, 7701, ctxU);
  check(d.includes('Unlocks at Story Quest 946') && d.includes('Story Quest 946'), 'details: unlocking quest');
  check(pages.catalogPage(ix, { ...ctxU, unlockQuestOf: undefined }).includes('Reached later in the Story'), 'no lookup: generic text');
}
// round 8: a current weekday quest on another day follows the Special tab (special.lockOf): locked today, or open with VIP
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('mon', 7901, { name: 'Mon Quest', periods: [4], days: ['Mon'] }),
    e('tue', 7902, { name: 'Tue Quest', periods: [4], days: ['Tue'] }),
    e('mw', 7903, { name: 'MW Quest', periods: [4], days: ['Mon', 'Wed'] }),
    e('g1', 7904, { name: 'Fam (Monday)', periods: [4], days: ['Mon'], banner: 'fam.png' }),
    e('g2', 7905, { name: 'Fam (Wednesday)', periods: [4], days: ['Wed'], banner: 'fam.png' }),
  ] };
  const c = { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Tue' };
  const h = pages.catalogPage(ix, { ...c, vip: false }), hv = pages.catalogPage(ix, { ...c, vip: true });
  const r = (hh, id) => itemOf(hh, id);
  check(r(h, 7901).includes('Opens on Monday') && r(h, 7901).includes('class="s s-locked"') && r(h, 7901).includes('/web/special/icon/lock.png')
    && r(h, 7901).includes('data-show="now"') && !r(h, 7901).includes('Open today'), `Mon quest on Tue without VIP: ${r(h, 7901).slice(0, 160)}`);
  check(/class="row locked"/.test(r(h, 7901)), 'grey bar');
  check(r(h, 7903).includes('Opens on Mon, Wed'), 'two days');
  check(r(hv, 7901).includes('Open today with VIP') && r(hv, 7901).includes('/web/special/icon/vip.png') && /class="row vipnow"/.test(r(hv, 7901)) && r(hv, 7901).includes('data-show="now"'), 'Mon quest on Tue with VIP');
  check(r(h, 7902).includes('Open today (Tue)') && r(hv, 7902).includes('Open today (Tue)'), 'own day: open');
  const grp = itemOf(h, 7904);
  check(/data-mcls="locked locked"/.test(grp) && grp.includes('class="s s-locked"'), `group chips locked today: ${grp.slice(0, 200)}`);
  const d = pages.detailPage(ix, 7901, { ...c, vip: false });
  check(d.includes('Opens on Monday') && !d.includes('Open today'), 'details page');
}
// round 9 (+ ruling: a kept member takes over the group row): one rank for the group's best member, on the server and in the page script (regroup after a pin)
{
  const rk = pages.khuxRank, page = new Function(`${pages.RANK_JS};return khuxRank;`)();
  const cases = [['now', 'now'], ['now', 'vipnow'], ['now', 'locked'], ['kept', 'pinned'], ['can', 'can'], ['other', 'other'], ['replaced', 'off'], ['later', 'off'], ['removed', 'off']];
  check(cases.every(([a, b]) => rk(a, b) === page(a, b)), 'same rank in node and in the page');
  check(cases.every((c, i) => i === 0 || rk(...cases[i - 1]) < rk(...c)), `rank order ${cases.map((c) => rk(...c))}`);
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('o1', 7951, { name: 'Old (Monday)', periods: [1], days: ['Mon'], banner: 'old.png' }),
    e('o2', 7952, { name: 'Old (Tuesday)', periods: [1], days: ['Tue'], banner: 'old.png', removed: 'no-use' }),
    e('kp', 7953, { name: 'Kept One', periods: [2] }),
  ] };
  const h = pages.catalogPage(ix, { period: 4, pinnedKey: 'kp', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Tue' });
  const g = itemOf(h, 7951);
  check(g.includes('<div class="rp">Replaces: Kept One</div>') && g.indexOf('class="rp"') < g.indexOf('class="pk"'), 'group with one keepable member: «Replaces» before its pin button');
  check(/data-mcls="can [a-z]+"/.test(g) && /data-mpill="[^"]*Old quest/.test(g), 'rows carry the status class and line of every entry');
  check(h.includes('function khuxRank(') && h.includes('function paint(') && h.includes('khuxRank(r.ss[j],r.mc[j])'), 'page script: rank, regroup, chip icons');
}
// round 11: FIND matches at word starts, item name by item name (khuxMatch, shared with the page)
{
  const m = pages.khuxMatch, page = new Function(`${pages.MATCH_JS};return khuxMatch;`)();
  const cases = [['key', 'Fantasia Mickey A', false], ['key', 'Key Art #3', true], ['key', 'Keyblade Materials', true],
    ['key art', 'Key Art #19', true], ['key art', 'Keyblade Materials: Olympia', false], ['key', 'Monkey', false],
    ['KEY  art', 'key art #19', true], ['#19', 'Key Art #19', true], ['art #1', 'Key Art #19', true], ['olympia', 'Keyblade Materials: Olympia', true],
    ["donald's", "Donald's Hat", true], ['', 'anything', true]];
  for (const [q, n, want] of cases) check(m(q, n) === want && page(q, n) === want, `khuxMatch(${q}, ${n}) = ${m(q, n)} (want ${want})`);
  check(h0().includes('function khuxMatch(') && /split\(' \| '\)/.test(h0()), 'page script matches per item name');
  check(h0().includes('class="mt"') && h0().includes('Matches') && h0().includes('id="none"') && h0().includes("'No '+wq+' match your filters'"), '«Matches:» line and «No quests match» message');
}
function h0() { return html; }
// round 14 (user 31-10): VIP campaigns in the same minimal rows; weeks with the same art merged; a year selector
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('ka9', 7401, { name: 'Key Art #9 VIP Quests!', periods: [2], vip: true, family: 'SQ21', campaign: { start: '2017-06-12', end: '2017-06-18' }, banner: 'Special - VIP Key Art 9 Challenge banner KHUX.png' }),
    e('ka9b', 7402, { name: 'Key Art #9 Pt.2 & Combo VIP Quests!', periods: [2], vip: true, family: 'SQ21', campaign: { start: '2017-06-19', end: '2017-06-25' }, banner: 'Special - VIP Key Art 9 Challenge 2 banner KHUX.png' }),
    e('brooms', 7403, { name: 'VIP Magic Broom Quests!', periods: [2], vip: true, family: 'SQ21', campaign: { start: '2017-07-03', end: '2017-07-09' }, banner: 'Special - VIP Brooms banner KHUX.png' }),
    e('kept', 7404, { name: 'Kept Campaign', periods: [2], vip: true, family: 'SQ21', campaign: { start: '2016-11-07', end: '2016-11-13' }, banner: 'k.png' }),
    e('now', 7405, { name: 'This Week Campaign', periods: [4], vip: true, family: 'SQ21', campaign: { start: '2019-03-04', end: '2019-03-10' }, banner: 'n.png' }),
    e('future', 7406, { name: 'Future Campaign', periods: [5], vip: true, family: 'SQ21', campaign: { start: '2020-03-02', end: '2020-03-08' }, banner: 'f.png' }),
  ] };
  const c = { period: 4, pinnedKey: 'kept', periods: PERIODS, shopFrom: '2019-03-04', shopTo: '2019-03-10', weekday: 'Tue', vip: false, unlockQuestOf: () => 951 };
  const h = pages.catalogPage(ix, c), hv = pages.catalogPage(ix, { ...c, vip: true });
  const camps = h.slice(h.indexOf('id="quests"'), h.indexOf('<div class="ov"'));
  const rows = camps.split('<div class="row cr').slice(1).map((x) => x.slice(0, x.indexOf('</div>' + String.fromCharCode(10))));
  const line = (x) => (/<span class="s s-[a-z]+">(?:<img[^>]*>)?([^<]*)<\/span>/.exec(x || '') || [])[1];
  const rowOf = (t, list = rows) => list.find((x) => x.includes(`>${t}</a>`)) || '';
  check(rows.length === 5, `campaign rows: ${rows.length}`);
  check(rows.every((x) => x.includes('width="320" height="70"') && x.includes('class="go"') && (x.match(/<span class="s s-/g) || []).length === 1), 'same row as the quests: half-size banner, one status line, «›»');
  const ka = rowOf('Key Art #9 VIP Quests');
  check(ka && ka.includes('2 weeks · Jun 12, 2017 – Jun 25, 2017') && ka.includes('data-eid="7401 7402"') && ka.includes('data-nv="2"'), `merged Key Art #9 row: ${ka.slice(0, 160)}`);
  check(line(ka) === 'June 2017 · can be kept · needs VIP to play' && /^ can"/.test(ka), `past: ${line(ka)}`);
  // Keep on the card of a past week without VIP (user 01-12); none where several weeks of the card can be kept (the details
  // page has one per week); Remove on the kept one
  check(rowOf('VIP Magic Broom Quests!').includes('data-pin="/web/special/pin/7403"') && rowOf('VIP Magic Broom Quests!').includes('Keep in Special'), 'past VIP campaign week without VIP: Keep');
  check(!ka.includes('class="pk"') && rowOf('Kept Campaign').includes('Remove from Special') && !rowOf('This Week Campaign').includes('class="pk"') && !rowOf('Future Campaign').includes('class="pk"'), 'Keep only on the single keepable week, Remove on the kept one');
  check(line(rowOf('Kept Campaign')) === 'Kept in Special', 'kept');
  check(line(rowOf('This Week Campaign')) === 'This week · VIP only — locked' && line(rowOf('This Week Campaign', hv.slice(hv.indexOf('id="quests"')).split('<div class="row cr').slice(1))) === 'This week · VIP', 'this week, without and with VIP');
  check(line(rowOf('Future Campaign')) === 'Unlocks at Story Quest 951' && /^ off"/.test(rowOf('Future Campaign')), `future: ${line(rowOf('Future Campaign'))}`);
  // 24-11: no year selector or month labels; by date in the one grid, each in the game year of its start
  check(!h.includes('class="yc') && !h.includes('class="ml"') && !h.includes('id="camps"') && !camps.includes('<details'), 'no year chips, month labels, section');
  check(rows.map((x) => /class="nm"[^>]*>([^<]*)/.exec(x)[1]).join('|') === 'Kept Campaign|Key Art #9 VIP Quests|VIP Magic Broom Quests!|This Week Campaign|Future Campaign'
    && rows.map((x) => /data-periods="([^"]*)"/.exec(x)[1]).join() === '0,1,1,2,3', 'by date, game year of the start');
  check(!/\byr\b|ycs/.test(h) && /if\(h&&h\.scrollIntoView\)h\.scrollIntoView\(\)/.test(h), 'script: no year filter; BACK scrolls to the card');
  // filters and search still find campaigns
  check(rows.every((x) => ['data-type', 'data-show', 'data-search', 'data-periods', 'data-reward'].every((a) => x.includes(a + '="'))) && ka.includes('Key Art #9 Pt.2 &amp; Combo VIP Quests!'), 'filter and search attributes (both week titles)');
  // details page: each week a version with its own Keep button
  const d = pages.detailPage(ix, 7402, { ...c, fromCatalog: true });
  const vers = (d.match(/<div class="ver [^"]*" id="v\d"><h3>[^<]*<\/h3>/g) || []).map((x) => />([^<]*)<\/h3>/.exec(x)[1]);
  check(d.includes('<title>Key Art #9 VIP Quests</title>') && vers.join() === 'Week of Jun 19, 2017,Week of Jun 12, 2017', `details weeks: ${vers}`);
  check(d.includes('data-pin="/web/special/pin/7401"') && d.includes('data-pin="/web/special/pin/7402"'), 'each week its own Keep button');
  check(d.includes('class="back" href="/web/special/catalog#q7402"') && (h.match(/ id="q7402"/g) || []).length === 1, 'BACK to the row');
  check(pages.familiesOf(ix.entries).filter((x) => x.campaign).length === 5, 'familiesOf merges consecutive weeks of the same art');
}
// round 17: a recurring VIP set with week versions (weekOf) is ONE quest row with the set's entry and every week as a
// version (newest first on the details page); not a campaign row; each week version has its own Keep button
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('vm', 7021, { name: 'VIP! Medal Quest', periods: [3, 4], vip: true, days: 'all', family: 'SQ22', from: '2019-03-04', banner: 'Special - VIP SN++ - KH III Goofy banner KHUX.png' }),
    e('camp', 7501, { name: 'Some Campaign', periods: [3], vip: true, family: 'SQ21', campaign: { start: '2019-01-07', end: '2019-01-13' }, banner: 'c.png' }),
    e('vm@2019-03-04', 7700, { name: 'VIP! Medal Quest', periods: [3], vip: true, family: 'SQ22', weekOf: 'vm', weekTitle: 'Get one 7★ KH III Sora!', campaign: { start: '2019-03-04', end: '2019-03-17' }, banner: 'Special - VIP SN++ - KH III Goofy banner KHUX.png' }),
    e('vm@2019-04-22', 7703, { name: 'VIP! Medal Quest', periods: [3], vip: true, family: 'SQ22', weekOf: 'vm', weekTitle: '7★ Illustrated KH II Sora & Riku (EX)', campaign: { start: '2019-04-22', end: '2019-04-28' }, banner: 'Special - VIP SN++ - KH III Goofy banner KHUX.png' }),
    e('vm@2020-06-01', 7724, { name: 'VIP! Medal Quest', periods: [4], vip: true, family: 'SQ22', weekOf: 'vm', weekTitle: 'SN++ - KH III Cid', campaign: { start: '2020-06-01', end: '2020-06-07' }, banner: 'Special - VIP SN++ - KH III Goofy banner KHUX.png' }),
  ] };
  const c = { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2020-06-01', shopTo: '2020-06-07', weekday: 'Tue', vip: true };
  const fams = pages.familiesOf(ix.entries);
  const vf = fams.find((f) => f.title === 'VIP! Medal Quest');
  check(fams.length === 2 && vf && !vf.campaign && vf.list.length === 4 && vf.versions.length === 4 && vf.key === 7021, `one quest row for the set: ${fams.map((f) => `${f.title}:${f.list.length}/${f.versions && f.versions.length}`)}`);
  const h = pages.catalogPage(ix, c);
  // 24-11: the set's own version is a card; its weeks one card per game year («N weeks · first – last»)
  const r = itemOf(h, 7021), w1 = itemOf(h, 7700), w3 = itemOf(h, 7703), w2 = itemOf(h, 7724);
  check(r && r.includes('data-eid="7021"') && w1.includes('data-eid="7700"') && w1.includes('<div class="d">Mar 4 – Mar 17, 2019</div>') && w1.includes('data-periods="2"') && w3.includes('data-periods="3"')
    && w2.includes('data-eid="7724"') && w2.includes('<div class="d">Week of Jun 1, 2020</div>') && w2.includes('data-periods="4"'), `catalogue: the set and its weeks per year (${w1.slice(0, 200)})`);
  check([r, w1, w2].every((x) => !x.startsWith('<div class="row cr') && !(/data-type="([^"]*)"/.exec(x) || [, ''])[1].split(' ').includes('camp') && (/data-type="([^"]*)"/.exec(x) || [, ''])[1].split(' ').includes('vip')), 'week versions are VIP, not campaigns');
  check(h.includes('>4 quests</span> · 1 campaign'), 'summary: the cards of the set are quests, the campaign stays a campaign');
  check(w2.includes('This week · VIP'), `card status: this week's version (${w2.slice(w2.indexOf('<span class="s'), w2.indexOf('<span class="s') + 120)})`);
  const d = pages.detailPage(ix, 7703, c);
  const vers = (d.match(/<div class="ver [^"]*" id="v\d"><h3>[^<]*<\/h3>/g) || []).map((x) => />([^<]*)<\/h3>/.exec(x)[1]);
  check(vers.join('|') === 'Week of Apr 22, 2019|Week of Jun 1, 2020|Mar 4 – Mar 17, 2019|2019 · VIP only', `details: the requested week, the others newest first, then the set's entry (${vers.join('|')})`);
  check(d.includes('SN++ - KH III Cid') && d.includes('Get one 7★ KH III Sora!'), 'details: the original week titles');
  const dp = pages.detailPage(ix, 7703, { ...c, period: 5, shopFrom: '2020-11-16', shopTo: '2020-11-22' });
  check(['7700', '7703', '7724'].every((id) => dp.includes(`data-pin="/web/special/pin/${id}"`)), 'details: a Keep button per past week version');
  // user 01-12: a week version of the CURRENT period is keepable once its week is over in the Story (same period); the
  // current week is not; the set's own (fixed) entry keeps the period rule
  const lateWk = { ...c, period: 4, shopFrom: '2020-06-08', shopTo: '2020-06-14' };
  const wPast = itemOf(pages.catalogPage(ix, lateWk), 7724);
  check(wPast.includes('data-pin="/web/special/pin/7724"') && wPast.includes('can be kept'), `past week of the current period: Keep (${wPast.slice(wPast.indexOf('<span class="s'), wPast.indexOf('<span class="s') + 120)})`);
  check(!w2.includes('data-pin="/web/special/pin/7724"'), 'the current week: no Keep');
  check(!pages.detailPage(ix, 7021, lateWk).includes('data-pin="/web/special/pin/7021"'), 'fixed entry of the current period: no Keep');
}
// round 15 (user 31-10): «In Special now» = exactly the banners of the Special tab (special.specialEvents for the same
// ctx, the KEPT one included); new «Unlocked, not in Special now» = reached by the Story (not later, not removed) and not
// in the tab. Like the Shop's «In the Shop now» / «Unlocked, not in the Shop now».
{
  check(SHOW_OPTS_OF(html).now === 'In Special now' && SHOW_OPTS_OF(html).unl === 'Unlocked, not in Special now', `SHOW chips: ${JSON.stringify(SHOW_OPTS_OF(html))}`);
  check(/class="o st-unl" data-v="unl">/.test(html) && html.includes('/web/special/icon/unlocked.png'), 'chip «Unlocked, not in Special now» with its icon');
  check(/\.o\.st-unl\.on\{[^}]*#1a6fa8/.test(html), 'chip colour like the Shop (blue)');
  check(/SHOWSET=\{"now":\["now","kept"\],"unl":\["can","replaced","other"\]\}/.test(html) && /SHOWSET\[s\.show\]/.test(html), 'script: the two chips cover several statuses');
  check(pages.SHOW_SETS.now.join() === 'now,kept' && pages.SHOW_SETS.unl.join() === 'can,replaced,other', 'shared status sets');
  // entry -> its status in the page (one per entry, from the rows' data-eid / data-show)
  const statusesOf = (h) => {
    const m = new Map();
    for (const r of h.split('<div class="row').slice(1)) {
      const ids = (/data-eid="([^"]*)"/.exec(r) || [])[1].split(' '), ss = (/data-show="([^"]*)"/.exec(r) || [])[1].split(' ');
      ids.forEach((id, j) => m.set(+id, ss[j]));
    }
    return m;
  };
  const sets = (h) => { const st = statusesOf(h), now = [], unl = [];
    for (const [id, s] of st) { if (pages.SHOW_SETS.now.includes(s)) now.push(id); if (pages.SHOW_SETS.unl.includes(s)) unl.push(id); }
    return { st, now: now.sort((a, b) => a - b), unl: unl.sort((a, b) => a - b) }; };
  const tabIds = (ix, c) => special.specialEvents({ ...ix, catalog: { stageIds: [970000], useAp: [0], ...ix.catalog } }, { imgBase: '', dayEndStr: 'D', weekEndStr: 'W', ...c })
    .map((x) => x.eventStageId).filter((id) => id !== ix.catalog.evStageId).sort((a, b) => a - b);
  // fixture: kept, current (today, other day, VIP), Daily Cid days, campaigns of this and another week, past, later, removed
  const fx = { catalog: { evStageId: 7000 }, entries: [
    e('tue', 7601, { periods: [4], days: ['Tue'] }), e('mon', 7602, { periods: [4], days: ['Mon'] }), e('vipq', 7603, { periods: [4], vip: true, family: 'SQ22' }),
    e('cid-tue', 7604, { name: 'C (Tuesday)', periods: [4], days: ['Tue'], family: 'SQ12', resetGroup: 'cid' }), e('cid-wed', 7605, { name: 'C (Wednesday)', periods: [4], days: ['Wed'], family: 'SQ12', resetGroup: 'cid' }),
    e('campnow', 7606, { periods: [4], vip: true, campaign: { start: '2019-03-04', end: '2019-03-10' } }), e('camplater', 7607, { periods: [4], vip: true, campaign: { start: '2019-05-06', end: '2019-05-12' } }),
    e('kept', 7608, { periods: [2] }), e('old', 7609, { periods: [1, 2] }), e('repl', 7610, { periods: [1], replacedBy: 'old' }),
    e('later', 7611, { periods: [5] }), e('gone', 7612, { periods: [1], removed: 'no-use' }), e('notyet', 7613, { periods: [4], from: '2019-06-01' }),
  ] };
  for (const vip of [false, true]) {
    const c = { period: 4, pinnedKey: 'kept', periods: PERIODS, shopFrom: '2019-03-04', shopTo: '2019-03-10', weekday: 'Tue', vip };
    const s = sets(pages.catalogPage(fx, c));
    check(s.now.join() === tabIds(fx, c).join(), `fixture vip=${vip}: «In Special now» ${s.now} = tab ${tabIds(fx, c)}`);
    // user 01-12: the later weeks of the period (7607, 7613) are «later» rows, not reached by the Story
    check(s.unl.join() === '7605,7609,7610', `fixture vip=${vip}: «Unlocked, not in Special now» ${s.unl}`);
    check(s.st.get(7611) === 'later' && s.st.get(7612) === 'removed', 'later and removed in neither');
  }
  // real local index, story in period 4, Tuesday, without and with VIP
  let real = null; try { real = require('./game_data/special.json'); } catch { /* no local index */ }
  if (real) {
    const pin = real.entries.find((en) => special.pinnable(en, 4).ok && !en.campaign);
    for (const vip of [false, true]) {
      const c = { period: 4, pinnedKey: pin.key, periods: special.PERIODS, shopFrom: '2020-06-02', shopTo: '2020-06-08', weekday: 'Tue', vip };
      const s = sets(pages.catalogPage(real, c)), tab = tabIds(real, c);
      check(s.now.join() === tab.join(), `real vip=${vip}: «In Special now» ${s.now.length} entries vs tab ${tab.length}: ${s.now.filter((x) => !tab.includes(x))} / ${tab.filter((x) => !s.now.includes(x))}`);
      const reached = [...s.st].filter(([, x]) => x !== 'later' && x !== 'removed').map(([id]) => id).sort((a, b) => a - b);
      check(s.unl.join() === reached.filter((id) => !tab.includes(id)).join(), `real vip=${vip}: «Unlocked, not in Special now» = reached minus tab`);
    }
  }
}
function SHOW_OPTS_OF(h) { const box = h.slice(h.indexOf('data-g="show"'), h.indexOf('class="foot"')); return Object.fromEntries([...box.matchAll(/data-v="([a-z]+)">(?:<img[^>]*>)?([^<]*)</g)].map((m) => [m[1], m[2]])); }
// round 15 (+ user bug): the KEPT banner is in the tab -> «In Special now», never «Unlocked, not in Special now»; also a
// kept campaign and a kept single day of a quest with one quest per day
{
  const sts = (h) => { const m = new Map(); for (const r of h.split('<div class="row').slice(1)) { const ids = (/data-eid="([^"]*)"/.exec(r) || [])[1].split(' '), ss = (/data-show="([^"]*)"/.exec(r) || [])[1].split(' '); ids.forEach((id, j) => m.set(+id, ss[j])); } return m; };
  const fx = { catalog: { evStageId: 7000 }, entries: [
    e('d-mon', 7701, { name: 'Days (Monday)', periods: [1], days: ['Mon'], banner: 'd.png' }), e('d-tue', 7702, { name: 'Days (Tuesday)', periods: [1], days: ['Tue'], banner: 'd.png' }),
    e('oldcamp', 7703, { name: 'Old Campaign', periods: [2], vip: true, campaign: { start: '2017-06-12', end: '2017-06-18' } }),
  ] };
  for (const [key, id] of [['d-mon', 7701], ['oldcamp', 7703]]) {
    for (const vip of [false, true]) {
      const c = { period: 4, pinnedKey: key, periods: PERIODS, shopFrom: '2019-03-04', shopTo: '2019-03-10', weekday: 'Tue', vip };
      const h = pages.catalogPage(fx, c), st = sts(h);
      const tab = special.specialEvents({ ...fx, catalog: { stageIds: [970000], useAp: [0], ...fx.catalog } }, { imgBase: '', dayEndStr: 'D', weekEndStr: 'W', ...c }).map((x) => x.eventStageId).filter((x) => x !== 7000);
      check(tab.join() === String(id) && pages.SHOW_SETS.now.includes(st.get(id)) && !pages.SHOW_SETS.unl.includes(st.get(id)), `kept ${key} (vip=${vip}): tab ${tab}, status ${st.get(id)}`);
      check([...st].filter(([x]) => x !== id).every(([, s]) => !pages.SHOW_SETS.now.includes(s)), `kept ${key}: nothing else «In Special now»`);
    }
  }
  // the row of the kept day shows «Kept in Special» (its best entry) and counts under «In Special now»
  const h = pages.catalogPage(fx, { period: 4, pinnedKey: 'd-mon', periods: PERIODS, shopFrom: '2019-03-04', shopTo: '2019-03-10', weekday: 'Tue' });
  const row = itemOf(h, 7701);
  check(/^<div class="row pinned"/.test(row) && row.includes('Kept in Special') && /data-show="kept can"/.test(row), `kept day: row ${row.slice(0, 120)}`);
}
// round 16 (bench rev 221): with SHOW «In Special now» the campaign rows of other years stayed visible (and the
// summary said «0 campaigns»). The page script runs in headless Edge when it is installed: apply a SHOW filter, then
// every row that is really displayed (computed style) must match it and the counts must agree (24-11: one grid by date,
// year tabs). Skipped without Edge.
{
  const cp = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
  const EDGE = process.env.KHUX_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  if (!fs.existsSync(EDGE)) console.log('(headless Edge not found: browser checks of the catalogue skipped)');
  else {
    // the Shop week is Dec 30, 2019 - Jan 5, 2020: its campaign starts in 2019 while the week's first day is in 2019 too,
    // and an old campaign (2017) and a kept quest; story in period 4
    const fx = { catalog: { evStageId: 7000 }, entries: [
      e('tue', 7801, { name: 'Tue Quest', periods: [4], days: ['Tue'] }), e('kept', 7802, { name: 'Kept Quest', periods: [3] }),
      e('old', 7803, { name: 'Old Quest', periods: [2] }), e('later', 7804, { name: 'Later Quest', periods: [5] }),
      e('cnow', 7811, { name: 'Year End Campaign', periods: [4], vip: true, campaign: { start: '2019-12-30', end: '2020-01-05' }, banner: 'y.png' }),
      e('cold', 7812, { name: 'Old Campaign', periods: [2], vip: true, campaign: { start: '2017-08-07', end: '2017-08-13' }, banner: 'o.png' }),
      e('cold2', 7813, { name: 'Older Campaign', periods: [2], vip: true, campaign: { start: '2017-09-04', end: '2017-09-10' }, banner: 'p.png' }),
      e('cnext', 7814, { name: 'Next Year Campaign', periods: [4], vip: true, campaign: { start: '2020-02-03', end: '2020-02-09' }, banner: 'n.png' }),
    ] };
    const c = { period: 4, pinnedKey: 'kept', periods: PERIODS, shopFrom: '2020-01-02', shopTo: '2020-01-08', weekday: 'Tue', vip: false };
    const tab = special.specialEvents({ ...fx, catalog: { stageIds: [970000], useAp: [0], ...fx.catalog } }, { imgBase: '', dayEndStr: 'D', weekEndStr: 'W', ...c })
      .map((x) => x.eventStageId).filter((x) => x !== 7000).sort((a, b) => a - b);
    const probe = `<script>window.addEventListener('load',function(){var R={};
function shown(el){while(el&&el.nodeType===1){if(getComputedStyle(el).display==='none')return false;el=el.parentNode;}return true;}
function rows(cr){return [].filter.call(document.querySelectorAll('.row'),function(r){return (r.className.indexOf(' cr')>=0)===cr&&shown(r);});}
function ids(list){var o=[];list.forEach(function(r){o.push(r.getAttribute('data-eid'));});return o.join(',');}
function state(tag){R[tag]={q:ids(rows(false)),c:ids(rows(true)),sum:document.getElementById('sum').textContent,tc3:document.getElementById('tc3').textContent};}
function show(v){document.getElementById('fbtn').click();document.querySelector('.opts[data-g="show"] [data-v="'+v+'"]').click();document.getElementById('fok').click();}
function tab(p){document.querySelector('.tab[data-p="'+p+'"]').click();}
state('start');show('now');state('now');tab(3);state('now3');tab('all');show('unl');state('unl');
var p=document.createElement('pre');p.id='probe';p.textContent=JSON.stringify(R);document.body.appendChild(p);});</script>`;
    const file = path.join(os.tmpdir(), `khux-r16-${process.pid}.html`);
    fs.writeFileSync(file, pages.catalogPage(fx, c).replace('</body>', probe + '</body>'));
    let R = null;
    try {
      const out = cp.execFileSync(EDGE, ['--headless=new', '--disable-gpu', '--dump-dom', 'file:///' + file.replace(/\\/g, '/')], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
      const m = /<pre id="probe">([^<]*)<\/pre>/.exec(out);
      R = m ? JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) : null;
      if (!R) errors.push('headless Edge: the page script did not finish (no probe)');
    } catch (err) { errors.push('headless Edge failed: ' + err.message); }
    try { fs.unlinkSync(file); } catch { /* gone */ }
    if (R) {
      check(tab.join() === '7801,7802,7811', `fixture tab ${tab}`);
      // 24-11: one grid by start date, a year tab = what started in that game year
      check(R.start.q === '7803,7802,7801,7804' && R.start.c === '7812,7813,7811,7814', `start: every card by date ${JSON.stringify(R.start)}`);
      check(R.now.q === '7802,7801' && R.now.c === '7811' && /^2 quests · 1 campaign /.test(R.now.sum), `«In Special now»: only tab cards displayed ${JSON.stringify(R.now)}`);
      check(R.now3.q === '' && R.now3.c === '7811' && R.now3.tc3 === '1', `«In Special now» in Year 4: ${JSON.stringify(R.now3)}`);
      check(R.unl.q === '7803' && R.unl.c === '7812,7813', `«Unlocked, not in Special now»: ${JSON.stringify(R.unl)}`);
    }
  }
}
// PROGRESS filter (user 03-11): a row is Completed when every quest it lists that can still be played (removed entries and
// past replaced ones aside) has all its stages done (ctx.stageDone, the crown rule); a gold crown after its name
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('d1', 7201, { name: 'Done Quest', periods: [2], stageIds: [72010, 72011] }),
    e('d2', 7202, { name: 'Half Quest', periods: [2], stageIds: [72020, 72021] }),
    e('n1', 7203, { name: 'Never Quest', periods: [2] }),
    e('fm', 7204, { name: 'Fam Quest (Monday)', periods: [2], days: ['Mon'], banner: 'f.png' }),
    e('ft', 7205, { name: 'Fam Quest (Tuesday)', periods: [2], days: ['Tue'], banner: 'f.png' }),
    e('ok', 7206, { name: 'Mixed Quest', periods: [3] }), e('okgone', 7207, { name: 'Mixed Quest', periods: [1], removed: 'no-use' }),
    e('okold', 7208, { name: 'Mixed Quest', periods: [1], replacedBy: 'ok', vip: true }),
    e('gone', 7209, { name: 'Gone Quest', periods: [1], removed: 'no-use' }),
    e('cdone', 7210, { name: 'Done Campaign', periods: [2], vip: true, campaign: { start: '2017-08-07', end: '2017-08-13' }, banner: 'c.png' }),
  ] };
  const done = new Set([72010, 72011, 72020, 72040, 72060, 72100]);
  const c = { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2016-01-11', shopTo: '2016-01-17', weekday: 'Mon', stageDone: (sid) => done.has(sid) };
  const h = pages.catalogPage(ix, c);
  const at = (id, a) => { const r = itemOf(h, id), m = new RegExp(a + '="([^"]*)"').exec(r.slice(0, r.indexOf('>') + 1)); return m ? m[1] : null; };
  const want = { 7201: '1', 7202: '0', 7203: '0', 7204: '0', 7206: '1', 7209: '0', 7210: '1' };
  for (const [id, v] of Object.entries(want)) check(at(id, 'data-done') === v, `data-done ${id}: ${at(id, 'data-done')} (want ${v})`);
  const crown = '/web/special/icon/done.png';
  check(itemOf(h, 7201).includes(crown) && itemOf(h, 7206).includes(crown) && itemOf(h, 7210).includes(crown), 'crown on completed rows');
  check(!itemOf(h, 7202).includes(crown) && !itemOf(h, 7203).includes(crown) && !itemOf(h, 7204).includes(crown), 'no crown on incomplete rows');
  check((itemOf(h, 7201).match(/class="s s-/g) || []).length === 1, 'still one status line');
  check(h.includes('data-g="prog"') && /data-v="done">(?:<img[^>]*done\.png[^>]*>)Completed</.test(h) && /data-v="todo">(?:<img[^>]*todo\.png[^>]*>)Incomplete</.test(h) && h.includes('PROGRESS'), 'PROGRESS chips with icons');
  const h0 = pages.catalogPage(ix, { ...c, stageDone: undefined });
  check(!itemOf(h0, 7201).includes(crown), 'no lookup: no crown');
  check(!/data-done="1"/.test(h0), 'no lookup: nothing completed');
  check(pages.SPECIAL_ICON_KEYS.includes('done') && pages.SPECIAL_ICON_KEYS.includes('todo'), 'icon keys done / todo served');
}
// user 30-11: a later week of the CURRENT period (campaign) and a quest of the current period whose `from` is after this
// Shop week also name the Story quest that unlocks them (the same ctx.unlockQuestOf as the later periods)
{
  const ix = { catalog: { evStageId: 7000 }, entries: [
    e('wk', 7601, { name: 'Later Week Campaign', periods: [4], vip: true, family: 'SQ21', campaign: { start: '2019-06-03', end: '2019-06-09' }, banner: 'w.png' }),
    e('fq', 7602, { name: 'Later From Quest', periods: [4], from: '2019-05-06' }),
    e('wn', 7603, { name: 'Unreached Week', periods: [4], vip: true, family: 'SQ21', campaign: { start: '2019-09-02', end: '2019-09-08' }, banner: 'u.png' }),
  ] };
  const q = (en) => ({ wk: 951, fq: 941, wn: null })[en.key];
  const c = { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2019-03-04', shopTo: '2019-03-10', weekday: 'Tue', vip: false, unlockQuestOf: q };
  const h = pages.catalogPage(ix, c);
  const line = (id) => (/<span class="s s-[a-z]+">(?:<img[^>]*>)?([^<]*)<\/span>/.exec(itemOf(h, id)) || [])[1];
  // user 01-12: the wording, pill and filter of the Event / Raid Catalogs' later rows (event-pages.js laterStatus)
  check(line(7601) === 'Unlocks at Story Quest 951', `later week of the period: ${line(7601)}`);
  check(line(7602) === 'Unlocks at Story Quest 941', `later quest of the period: ${line(7602)}`);
  check(line(7603) === 'Not reached in this version of the Story', `unreached week: ${line(7603)}`);
  check([7601, 7602, 7603].every((id) => /^<div class="row( cr)? off"/.test(itemOf(h, id)) && itemOf(h, id).includes('data-show="later"') && itemOf(h, id).includes('<span class="s s-off"><img')), 'later pill (off, later icon), SHOW later');
  const d = pages.detailPage(ix, 7601, { ...c, fromCatalog: true });
  check(d.includes('it opens when you reach Story Quest 951'), 'details: the why names the Story quest');
  const h0 = pages.catalogPage(ix, { ...c, unlockQuestOf: undefined });
  check(/>Reached later in the Story<\/span>/.test(h0) && !h0.includes('Coming in'), 'no lookup: the generic text');
}
// user 01-12: a past VIP quest (not a campaign) can be kept without the VIP benefit; its pill says it needs VIP to play
{
  const ix = { catalog: { evStageId: 7000 }, entries: [e('oldvip', 7701, { name: 'Old VIP Quest', periods: [2], vip: true, family: 'SQ22', days: [] })] };
  const h = pages.catalogPage(ix, { period: 4, pinnedKey: '', periods: PERIODS, shopFrom: '2019-03-04', shopTo: '2019-03-10', weekday: 'Tue', vip: false });
  const r = itemOf(h, 7701);
  check(r.includes('data-pin="/web/special/pin/7701"') && r.includes('Old quest — can be kept · needs VIP to play'), `past VIP quest without VIP: Keep + VIP pill: ${r.slice(0, 200)}`);
}
// user 01-12 («why no Keep buttons?»): the real index with the Story in period 2 (b429: Shop week 2017-06-15) lists the
// period-1 VIP campaigns as keepable, with their Keep button on the card
{
  let real = null; try { real = require('./game_data/special.json'); } catch { /* no local index */ }
  if (real) {
    const h = pages.catalogPage(real, { period: 2, pinnedKey: '', periods: special.PERIODS, shopFrom: '2017-06-15', shopTo: '2017-06-21', weekday: 'Thu', vip: false });
    const can = h.split('<div class="row').slice(1).filter((x) => /data-show="[^"]*\bcan\b/.test(x));
    // since the weeks of the current period are keepable too (user 01-12), merged cards of several past weeks (data-nv > 1)
    // appear: as round 14 they carry no button, their details page has one Keep per week
    const multi = (x) => Number((/data-nv="(\d+)"/.exec(x) || [, 1])[1]) > 1;
    check(can.length > 0 && can.every((x) => x.includes('class="pk"') || multi(x)), `real period 2: ${can.length} keepable cards, ${can.filter((x) => x.includes('class="pk"')).length} with Keep`);
    const ctx2 = { period: 2, pinnedKey: '', periods: special.PERIODS, shopFrom: '2017-06-15', shopTo: '2017-06-21', weekday: 'Thu', vip: false };
    check(can.filter(multi).every((x) => { const ids = /data-eid="([^"]*)"/.exec(x)[1].split(' '); const d = pages.detailPage(real, Number(ids[0]), ctx2); return ids.every((id) => d.includes(`data-pin="/web/special/pin/${id}"`)); }), 'real period 2: merged keepable cards, a Keep per week on the details page');
  }
}
// I-348 Adamantite Ore Challenge: the daily entry is not opened by VIP on another day (vipUnlock false), its weeks of the weekly
// rotation are free week versions (no VIP wording, never kept on their own: the daily entry is), its drops are the original rows
{
  const ad = e('ad', 7091, { periods: [2], days: ['Thu'], family: 'SQ08', vipUnlock: false, name: 'Adamantite Ore Challenge (Lady Luck)',
    stages: [{ stageId: 970910, quest: 'Lady Luck Pt. 1', wikiLv: 120, world: 'Daybreak Town', room: 'Boardwalk', dropRewardIds: [1], originalDrops: true }], stageIds: [970910] });
  const wk = (start, end) => e(`ad@${start}`, 7110, { periods: [1], days: 'all', family: 'SQ08', name: ad.name, replacedBy: 'ad', weekOf: 'ad', weekTitle: `${ad.name} Pt. 1`,
    campaign: { start, end }, stages: ad.stages, stageIds: [970910] });
  const ixA = { catalog: { evStageId: 7000 }, entries: [ad, wk('2016-05-27', '2016-06-05')] };
  const P2 = special.PERIODS;
  // period 2, Monday, VIP: the Thursday quest stays locked
  const hA = pages.catalogPage(ixA, { period: 2, pinnedKey: '', vip: true, periods: P2, names, shopFrom: '2016-10-03', shopTo: '2016-10-09', weekday: 'Mon' });
  const rA = itemOf(hA, 7091);
  check(rA.includes('Opens on Thursday') && !rA.includes('Open today with VIP'), `Adamantite: locked on another day even with VIP (${rA.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)})`);
  const dA = pages.detailPage(ixA, 7091, { period: 2, pinnedKey: '', vip: true, periods: P2, names, shopFrom: '2016-10-03', shopTo: '2016-10-09', weekday: 'Mon', fromCatalog: true });
  check(/VIP benefit does not open/.test(dA) && !/or every day with the VIP benefit/.test(dA), 'Adamantite details: the VIP exception said, not the generic VIP line');
  check(dA.includes('Drops</h4>') && !dA.includes('Drops<span class="ng">NOT ORIGINAL</span>') && !/drop data is lost/.test(dA) && /original drops/i.test(dA), 'Adamantite details: original drops, no NOT ORIGINAL badge');
  // the week of 2016-05-27 in period 1: «This week», free, no VIP words
  const hW = pages.catalogPage(ixA, { period: 1, pinnedKey: '', vip: false, periods: P2, names, shopFrom: '2016-05-27', shopTo: '2016-06-02', weekday: 'Fri' });
  const rW = itemOf(hW, 7110);
  check(rW.includes('This week') && !/VIP/.test(rW.replace(/<[^>]+>/g, ' ')), `Adamantite week: this week, no VIP words (${rW.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)})`);
  // period 3 (after Ver 2.6.0): the week is not keepable on its own, its text points to the daily quest
  const dW = pages.detailPage(ixA, 7110, { period: 3, pinnedKey: '', vip: false, periods: P2, names, shopFrom: '2018-06-01', shopTo: '2018-06-07', weekday: 'Fri', fromCatalog: true });
  check(!dW.includes('data-pin="/web/special/pin/7110"') && !/needs VIP|VIP benefit/.test(dW.replace(/<[^>]+>/g, ' ').replace(/Weekly Missions/g, '')), 'Adamantite week: no Keep of its own, no VIP wording');
  check(dW.includes('data-pin="/web/special/pin/7091"'), 'Adamantite: the daily quest is kept (Keep on its version)');
  // not built (no private extract / map): its own text, not «no use»
  const dN = pages.detailPage({ catalog: { evStageId: 7000 }, entries: [{ ...ad, removed: 'no-source', stages: [], stageIds: [] }] }, 7091, { period: 2, periods: P2, names, fromCatalog: true });
  check(dN && /not built/i.test(dN) && !/no use/.test(dN), 'Adamantite not built: its own reason');
}
if (errors.length) { console.log('FAIL\n' + errors.join('\n')); process.exit(1); }
// user 07-12: on a catalogue list with the BACK bar the Keep note floats above the bar (it scrolled under it)
{ const css = require('./special-pages').CSS; if (!css.includes('body.hb>.pinmsg{bottom:78px;z-index:6}')) { console.log('FAIL back bar note'); process.exitCode = 1; } }

console.log('test-special-pages: OK');
