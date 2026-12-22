// I-444: every card of the Special Catalog opens the details page on its own version. A recurring VIP set has one card per
// game year, but all the cards opened one page headed by the last week of the set (the card of Balloon Olaf & Sven, Year 4,
// opened on the Balloon Roxas banner).   node server/test-special-open-version.js
'use strict';
const assert = require('assert');
const pages = require('./special-pages');
const special = require('./special');
const { entries } = require('./game_data/special.json');
const index = { catalog: { evStageId: 7000 }, entries };
const ctx = { period: 5, vip: true, periods: special.PERIODS, weekday: 'Mon' };
const html = pages.catalogPage(index, ctx);
const cards = [...html.matchAll(/<div class="row[^"]*" id="q\d+" data-href="([^"]+)"[\s\S]*?<img [^>]*src="([^"]+)"/g)].map((m) => ({ href: m[1], img: m[2] }));
assert.ok(cards.length > 100, `cards found: ${cards.length}`);
const wrong = cards.filter((c) => {
  const id = Number(/\/quest\/(\d+)/.exec(c.href)[1]);
  const page = pages.detailPage(index, id, { ...ctx, fromCatalog: true });
  return /<img class="banner"[^>]*src="([^"]+)"/.exec(page)[1] !== c.img;
});
assert.strictEqual(wrong.length, 0, `${wrong.length} of ${cards.length} cards open another banner, e.g. ${JSON.stringify(wrong[0])}`);
// the page keeps every version once, the requested one first and with its quests open
const id = 7784, page = pages.detailPage(index, id, ctx), fam = pages.familiesOf(entries).find((f) => f.list.some((e) => e.evStageId === id));
const weeks = [...page.matchAll(/Week of the original game: «([^»]*)»/g)].map((m) => m[1]);
assert.ok(/Balloon Olaf/.test(weeks[0]), `first week: ${weeks[0]}`);
assert.strictEqual((page.match(/<div class="ver [^"]*" id="v\d+">/g) || []).length, fam.versions.length, 'every version listed once');
assert.strictEqual(new Set(weeks).size, weeks.length, 'no week twice');
assert.strictEqual((page.match(/<details class="vq cs" open>/g) || []).length, 1, 'one quest list open');
console.log(`OK: ${cards.length} cards open on their own version`);
