// Buttons of «Your tickets» in the Banner Catalog and the catalogs opened with ?gives=<ticket> (ticket-sources.js, I-594).
//   node server/test-ticket-sources.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const SAVE = path.join(os.tmpdir(), `khux-test-ticket-sources-${process.pid}.json`); // never server/save/
try { fs.unlinkSync(SAVE); } catch { /* new */ }
process.env.KHUX_SAVE = SAVE;
process.on('exit', () => { try { fs.unlinkSync(SAVE); } catch { /* none */ } });
const src = require('./ticket-sources');
const errors = []; const check = (ok, msg) => { if (!ok) errors.push(msg); };

// reward ids -> ticket box: the donor's generic id 41 is the plain Draw Ticket, 901-903 are the seasonal ones as served (I-389)
for (const [t, id, k] of [[41, 0, 'draw'], [41, 41, 'draw'], [41, 1, 'holiday'], [41, 2, 'holiday'], [41, 3, 'holiday'], [5, 902, 'holiday'], [5, 3, null], [40, 0, 'platinum'],
  [37, 0, 'bronze'], [38, 0, 'silver'], [39, 0, 'gold'], [42, 0, 'points'], [2, 0, null]]) check(src.keyOf(t, id) === k, `type ${t} id ${id}: ${src.keyOf(t, id)}, not ${k}`);

// a small world: what is not served, removed or only of Japan is not counted
const masu = [{ masuId: 1, rewardSelect: [2, 41], rewardId: [0, 0] }, { masuId: 2, rewardSelect: [40], rewardId: [40] }];
const small = src.build({ stages: [{ stageId: 10, submissionRewardType: [2, 41], submissionItemId: [0, 1] }], sphere: [{ sphereBoardId: 100, masuId: 1 }, { sphereBoardId: 200, masuId: 2 }], sphereMasu: masu,
  events: { boardSets: { s: { boardIds: [200] } }, entries: [{ evStageId: 1, available: true, quests: [{ stageId: 10, served: true }] }, { evStageId: 2, available: true, quests: [{ stageId: 10, served: false }] },
    { evStageId: 3, available: false, quests: [{ stageId: 10, served: true }] }, { evStageId: 4, available: true, hsc: { milestones: [{ rewards: [{ type: 41, id: 0, num: 1 }] }] } },
    { evStageId: 5, available: true, boardSet: 's' }, { evStageId: 6, available: true, boards: [{ served: true, sphereBoardId: 100 }] }] },
  special: { entries: [{ evStageId: 7, stageIds: [10] }, { evStageId: 8, stageIds: [10], removed: '2019' }] },
  raids: { entries: [{ censusId: 'A', start: '2020-01-01', evStageId: 9, available: true, sphereBoardIds: [100] }, { censusId: 'B', start: '2017-01-01', evStageId: 11, available: true, jp: true, sphereBoardIds: [100] }] },
  multi: [{ eventKey: 'K', boardIds: [200] }] });
const ids = (s, k, kind) => [...((s.get(k) || {})[kind] || [])].join();
for (const [k, kind, want] of [['holiday', 'event', '1'], ['draw', 'event', '4'], ['platinum', 'event', '5'], ['draw', 'avatar', '6'], ['holiday', 'special', '7'], ['draw', 'raid', '9'], ['platinum', 'multi', 'K']]) {
  check(ids(small, k, kind) === want, `small world, ${k} ${kind}: ${ids(small, k, kind)}, not ${want}`);
}

// the real server: every button opens a page whose script shows rows, all of them in the list
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
t.respondUserCreate({ writeHead() {}, end() {} }, { name: 'Prova', unionId: 1 });
console.log = log;
const get = (url) => {
  const fn = { event: t.respondEventWeb, special: t.respondSpecialWeb, raid: t.respondRaidWeb, multi: t.respondMultiWeb, avatar: t.respondAvatarWeb, gacha: t.respondGachaWeb }[/^\/web\/(\w+)/.exec(url)[1]];
  let b = null; console.log = () => {}; try { fn({ writeHead() {}, end(x) { b = x.toString('utf8'); } }, url); } finally { console.log = log; } return b;
};
const page = get('/web/gacha/catalog'), out = [];
const links = [...page.matchAll(/class="tkb" href="([^"]+)"/g)].map((m) => m[1]);
check(links.length >= 10 && new Set(links).size === links.length, `${links.length} buttons to the catalogs`);
// the script data of a catalog page: {kxT, kxOnly} run as the page does (kxTix needs the page itself)
const pageBox = (html) => { const m = /window\.kxT=\{[\s\S]*?window\.kxOnly=function[\s\S]*?return false;\};/.exec(html); if (!m) return null; const box = { window: {} }; vm.runInNewContext(`var kxT;${m[0].replace('window.kxOnly', 'kxT=window.kxT;window.kxOnly')}`, box); return box.window; };
const row = (v) => ({ getAttribute: () => v });
for (const href of links) {
  const html = get(href), key = href.split('gives=')[1], w = pageBox(html);
  check(!!w && w.kxT.start === key && /id="kxg">/.test(html) && html.includes('>Show all</a>'), `${href}: the filter is not on from the start`);
  if (!w) continue;
  check(!t.gameCatalogOn() || html.includes(`<a class="back" href="/web/gacha/catalog#tk-${key}">`), `${href}: BACK does not go to the ticket`);
  // the group in the Filters sheet: one choice per ticket some row gives, and the page script reads, counts, shows and clears it
  const group = (/<h4>TICKETS<\/h4><div class="opts" data-g="gives">([\s\S]*?)<\/div>/.exec(html) || [])[1] || '';
  check([...group.matchAll(/data-v="(\w+)"/g)].map((m) => m[1]).join() === ['all', ...Object.keys(w.kxT.ids)].join(), `${href}: the TICKETS group of the Filters`);
  for (const js of ["s.gives!=='all'&&!kxOnly(", 'gives:s.gives', "(s.gives!=='all'?1:0)+", "tag('gives',kxT.lab[cur.gives])", "dr.gives='all'", "if(x==='gives'||x==='all')cur.gives='all'", 'kxTix(cur.gives)', 'kxT.start']) check(html.includes(js) || (js === "dr.gives='all'" && html.includes('dr=blank()')), `${href}: page script without ${js}`);
  const want = Object.keys(w.kxT.ids[key]);
  // the rows: written in the page, or packed (catalog-pages.js packCatalog: the ids in the JSON)
  const eids = new Set([...html.matchAll(/data-eid="([^"]*)"/g)].flatMap((m) => [m[1], ...m[1].split(' ')]));
  const pk = /<script id="kxrows" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  const miss = want.filter((id) => !eids.has(id) && !(pk && new RegExp(`"${id}"`).test(pk[1])));
  check(want.length > 0 && !miss.length, `${href}: ${miss.length} of ${want.length} not in the catalog (${miss.slice(0, 5)})`);
  check(w.kxOnly(row(`x ${want[0]}`), key) && want.every((id) => w.kxOnly(row(id), key)) && !w.kxOnly(row('x'), key), `${href}: kxOnly`);
  out.push(`${href} ${want.length}`);
}
// opened as usual, or with a ticket nothing gives: the filter is there but off
for (const u of ['/web/event/catalog', '/web/special/catalog?gives=nothing', '/web/raid/catalog?gives=gold', '/web/multi', '/web/avatar/catalog']) {
  const html = get(u), w = pageBox(html);
  check(!!w && w.kxT.start === 'all' && html.includes('id="kxg" style="display:none"') && html.includes('<h4>TICKETS</h4>'), `${u}: limited without a reason`);
}
// spot checks on the original data: the VIP quests of December and February, the High Score Halloween Challenge, the Time Trial
const has = (u, key, id) => (pageBox(get(u)).kxT.ids[key] || {})[id] === 1;
check(has('/web/special/catalog', 'holiday', 7771) && has('/web/special/catalog', 'holiday', 7916) && !has('/web/special/catalog', 'draw', 7771), 'VIP quests of the seasonal tickets');
check(has('/web/event/catalog', 'holiday', 22995) && has('/web/event/catalog', 'platinum', 20001) && has('/web/event/catalog', 'draw', 20412) && !has('/web/event/catalog', 'platinum', 20412)
  && !pageBox(get('/web/multi')).kxT.ids.platinum, 'events of the seasonal and Platinum Tickets');
// every line of HOW TO GET THEM starts with a capital letter or a number (owner 02-01)
const how = [...page.matchAll(/<p class="r"><span>.*?<\/span><span>(.*?)<\/span>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
check(how.length > 12 && how.every((x) => /^[A-Z0-9]/.test(x)), `lower case: ${how.filter((x) => !/^[A-Z0-9]/.test(x))}`);
// the line of a limited list shows every picture of its ticket: three for the seasonal ones, one for the others (owner 02-01)
const pics = (href) => [...get(href).split('id="kxg"')[1].split('Only the')[0].matchAll(/icon\/(\w+)\.png/g)].map((m) => m[1]).join();
check(pics('/web/event/catalog?gives=holiday') === 'holiday,spooky,moogle' && pics('/web/event/catalog?gives=platinum') === 'platinum', 'pictures of the limited list');
// BACK: the page script reads #tk-<ticket> and opens that box
const rx = /var tk0=\/(.+?)\/\.exec\(location\.hash\)/.exec(page);
check(!!rx && new RegExp(rx[1]).exec('#tk-holiday')?.[1] === 'holiday', 'BACK does not open the ticket box');
// I-596: the index of the tickets is made once, not at every opening (nor once per ticket in the Banner Catalog), and every long list is
// drawn only near the screen
const cards = require('./detail-cards');
const srcMod = require('./ticket-sources'), build0 = srcMod.build;
let builds = 0;
srcMod.build = (d) => { builds++; return build0(d); };
for (const u of ['/web/gacha/catalog', '/web/event/catalog', '/web/special/catalog', '/web/raid/catalog', '/web/multi', '/web/avatar/catalog']) {
  const html = get(u);
  check(/\.(row|b)\{content-visibility:auto/.test(html), `${u}: the whole list is drawn at once`);
  // I-600: the sections of the page stay closed when the player closed them
  const secs = (html.match(/<details class="cs" id="sec-/g) || []).length, kept = html.split(cards.REMEMBER).length - 1;
  check(secs >= 1 && kept === secs, `${u}: ${kept} of ${secs} sections remember that they are closed`);
}
srcMod.build = build0;
// the script itself: closed and open again, two pages that do not touch each other, another cookie left alone
{
  const jar = { rxstretch: '1.1' };
  const document = { get cookie() { return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '); }, set cookie(v) { const [, k, x] = /^([^=]+)=([^;]*)/.exec(v); jar[k] = x; } };
  const js = cards.REMEMBER.replace(/<\/?script>/g, '');
  const load = (pathname, id) => {
    const d = { tagName: 'DETAILS', id, open: true, addEventListener(_, f) { this.tap = () => { this.open = !this.open; f(); }; } };
    document.currentScript = { tagName: 'SCRIPT', parentNode: { tagName: 'DIV', parentNode: d } };
    new Function('document', 'location', js)(document, { pathname });
    return d;
  };
  load('/web/gacha/catalog', 'sec-about').tap(); load('/web/gacha/catalog', 'sec-tickets').tap(); load('/web/multi', 'sec-about').tap();
  check(!load('/web/gacha/catalog', 'sec-about').open && !load('/web/gacha/catalog', 'sec-tickets').open && !load('/web/multi', 'sec-about').open, 'closed sections open again');
  check(load('/web/event/catalog', 'sec-about').open, 'a section closed on another page too');
  load('/web/gacha/catalog', 'sec-about').tap();
  check(load('/web/gacha/catalog', 'sec-about').open && !load('/web/gacha/catalog', 'sec-tickets').open && jar.rxstretch === '1.1', 'open again: only that section');
}
check(builds === 0, `the index of the tickets was made again ${builds} times`);
console.log(out.join('\n'));
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('OK');
process.exit(0);
