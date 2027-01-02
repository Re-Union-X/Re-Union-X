// Prova della logica dello Shop: node server/test-gacha.js
'use strict';
const g = require('./gacha');
const gd = require('./gacha-data');
const clock = require('./clock');
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };
const U = (y, mo, d, h = 0) => Date.UTC(y, mo - 1, d, h);

// banner sintetici con i campi del contratto del catalogo
let nextId = 10100;
const mk = (o = {}) => ({
  rowId: `B${nextId - 10000}`, drawMedalTypeId: nextId++, name: 'Banner', type: 'TIME_LIMITED', flags: [], start: '2016-12-01', end: '2016-12-15',
  unlockQuest: 200, payType: 1, currency: 'jewel', prices: [3000], lotCount: 10, rarityMix: [[5, 1], [4, 9]], epicBoost: false,
  dayLimit: 0, vipFree: false, pool: { mode: 'released' }, guarantee: { list: [], count: 0, pity: null, every: null },
  skill: null, catalogOnly: null, ...o,
});
const sizes = new Set([1, 3, 10]);
const t0 = U(2026, 10, 16, 15);
const next = clock.dayEnd(t0) + 1;

// prezzi dinamici
const first = mk({ prices: [0, 3000] });
const pl = { gacha: {} };
check(g.priceFor(first, pl) === 0, 'FIRST_FREE: 0 alla prima');
pl.gacha.count = { [first.drawMedalTypeId]: 1 };
check(g.priceFor(first, pl) === 3000, 'FIRST_FREE: prezzo pieno dopo');
const fall = mk({ prices: [3000, 2500, 2200, 1900] });
const seq = [0, 1, 2, 3, 4].map((n) => g.priceFor(fall, { gacha: { count: { [fall.drawMedalTypeId]: n } } }));
check(JSON.stringify(seq) === '[3000,2500,2200,1900,1900]', `FALLING: ${seq}`);
const free = mk({ prices: [0] });
check(g.priceFor(free, {}) === 0 && g.priceFor(free, { gacha: { count: { [free.drawMedalTypeId]: 5 } } }) === 0, 'prices [0]: sempre 0');
check(g.priceFor(mk({ prices: [] }), {}) === 1, 'senza prices: 1');

// lista provvisoria
const opt = { storyQuest: 525, storyDay: '2016-12-08', sizes, show: new Set() };
const inside = mk({ unlockQuest: 525 });
const locked = mk({ unlockQuest: 540 });
const past = mk({ start: '2016-11-20', end: '2016-11-30' });
const perm = mk({ flags: ['PERMANENT'], start: '2016-04-07', end: '2018-01-31', name: 'DAILY DEAL!' });
const onlyCat = mk({ catalogOnly: 'VIP_TWIN' });
const five = mk({ lotCount: 5 });
let s = g.shopBanners([inside, locked, past, perm, onlyCat, five], opt);
check(s.includes(inside), 'banner attivo e sbloccato: entra');
check(!s.includes(locked), 'unlockQuest 540: non entra');
check(!s.includes(past), 'finito il 30/11: non entra');
check(s.includes(perm), 'PERMANENT nella sua epoca: entra');
check(!s.includes(onlyCat) && !s.includes(five), 'catalogOnly e lotCount 5: non entrano');
check(s[0] === inside && s[1] === perm, 'ordine per start decrescente');
s = g.shopBanners([inside, locked, past, onlyCat, five], { ...opt, show: new Set([locked.rowId, past.rowId, onlyCat.rowId, five.rowId]) });
check(s.includes(locked) && s.includes(past) && !s.includes(onlyCat) && !s.includes(five), 'show: solo se drawable');
const many = Array.from({ length: 24 }, (_, i) => mk({ start: `2016-12-0${(i % 7) + 1}` }));
s = g.shopBanners(many, opt);
check(s.length === g.SHOP_MAX && g.SHOP_MAX === 20, 'al massimo SHOP_MAX');
// rotazione settimanale (I-165): finestra di 7 giorni, prima i banner tutti dentro la settimana
{
  const gd = require('./gacha-data');
  const cat = { story: [[1, 200, '2016-04-07'], [201, 250, '2016-04-21'], [251, 275, '2016-05-05']] };
  const w0 = gd.shopWindow(cat, 210, 100, null);
  const w1 = gd.shopWindow(cat, 210, 101, { day: '2016-04-21', week: 100 });
  const w2 = gd.shopWindow(cat, 210, 102, { day: '2016-04-21', week: 100 });
  check(w0.n === 2 && w0.from === '2016-04-21' && w0.to === '2016-04-27' && w1.from === '2016-04-28' && w1.to === '2016-05-04'
    && w2.from === '2016-04-21', `rotazione: due settimane che si alternano ${JSON.stringify([w0, w1, w2])}`);
  const last = gd.shopWindow(cat, 260, 5, null);
  check(last.n === 1 && last.from === '2016-05-05' && last.to === '2016-05-11', 'ultima tranche: una settimana');
  const a = mk({ start: '2016-04-22', end: '2016-04-26' }), b = mk({ start: '2016-04-01', end: '2016-06-01' });
  const r = g.shopBanners([b, a], { ...opt, storyQuest: 210, shopFrom: '2016-04-21', shopTo: '2016-04-27' });
  check(r[0] === a && r.includes(b), 'finestra: prima il banner tutto dentro la settimana');
  check(!g.shopBanners([a], { ...opt, storyQuest: 210, shopFrom: '2016-04-28', shopTo: '2016-05-04' }).length, 'finestra: fuori dalla settimana');
}
check(s.every((b, i) => i === 0 || s[i - 1].start >= b.start), 'ordine decrescente con molti banner');
// variants (24-11): a campaign row of a permanent deal (variantOf = its rowId, e.g. Top-Drawer «three times per day») takes the
// deal's place in the Shop while it is on; the deal comes back after
{
  const base = mk({ start: '2016-11-01', end: '2017-06-01', name: 'Top-Drawer Deal!' });
  const v = mk({ start: '2016-12-05', end: '2016-12-11', dayLimit: 3, variantOf: base.rowId });
  const on = g.shopBanners([base, v], { ...opt, storyDay: '2016-12-08' });
  check(on.includes(v) && !on.includes(base), `variant on: replaces its deal ${on.map((b) => b.rowId)}`);
  const off = g.shopBanners([base, v], { ...opt, storyDay: '2016-12-20' });
  check(off.includes(base) && !off.includes(v), 'variant over: the deal is back');
}
const tDraw = mk({ payType: 8, currency: 'draw', prices: [1], start: '2016-12-05' });
const tSpooky = mk({ payType: 8, currency: 'spooky', prices: [1], start: '2016-12-03' });
s = g.shopBanners([tSpooky, tDraw], opt);
check(s.includes(tDraw) && !s.includes(tSpooky), 'payType 8: una sola valuta, la prima in ordine');
check(g.drawable(inside, sizes) && g.drawable(mk({ payType: 9, currency: 'points' }), sizes) && g.drawable(mk({ payType: 4 }), sizes) && !g.drawable(mk({ payType: 3 }), sizes), 'drawable (payType 9 Draw Points since 03-11; 4/5/6 PvP tickets since PvP Part 6)');

// valute
const old = { limitedDrawTicket2: 7 };
const tk = g.ticketsOf(old);
check(JSON.stringify(tk) === '{"draw":7,"seasonal":0}' && !('limitedDrawTicket2' in old), 'migrazione di limitedDrawTicket2');
old.limitedDrawTicket2 = 3;
check(g.ticketsOf(old).draw === 7, 'migrazione una volta sola');
check(['draw', 'holiday', 'spooky', 'moogle', 'draw', 'draw'].join() === [0, 1, 2, 3, 9, undefined].map(g.ticketCurrency).join(), 'ticketCurrency: item id of reward 41');
const pw = { drawTickets: { draw: 1, holiday: 0, spooky: 4, moogle: 0 }, freeStone: 50 };
check(g.balance(pw, tSpooky) === 4 && g.balance(pw, inside) === 50, 'balance');
check(g.walletName(tSpooky) === 'drawTickets.seasonal' && g.walletName(inside) === 'freeStone' && g.walletName(mk({ payType: 7 })) === 'limitedDrawTicket1', 'walletName');
// Draw Points (payType 9): player.drawPoints, served as userPoint.limitedDrawTicket3 (client 4.3.1: the payType 9 plate reads it)
check(g.walletName(mk({ payType: 9 })) === 'drawPoints' && g.balance({ drawPoints: 250 }, mk({ payType: 9 })) === 250 && g.balance({}, mk({ payType: 9 })) === 0, 'Draw Points: wallet and balance');

// lista dello Shop
const pList = { freeStone: 0 };
let l = g.gachaListData([tSpooky, inside, first], pList, { realMs: t0, webBase: 'http://h', ...opt });
check(l.petGachaList.length === 0 && l.gachaList[0].drawMedalTypeId === 9001, 'Catalog in cima');
check(pList.gacha.listedCurrency === 'spooky', 'listedCurrency della valuta elencata');
check(pList.drawTickets && pList.drawTickets.draw === 0, 'ticketsOf nella lista');
const e = l.gachaList.find((x) => x.drawMedalTypeId === first.drawMedalTypeId);
check(e.price === 0 && e.userLimitedCount === 0 && e.isDayLimited === 0, 'piastra: price da priceFor');
check(['validAdd', 'drawMedalTypeId', 'drawType', 'sortId', 'payType', 'price', 'lotCount', 'isDayLimited', 'userLimitedCount',
  'userWarrantDisplayOfTime', 'name', 'description', 'bannerUrl', 'warrantMedalIds', 'drawTicketlimitDate'].every((k) => k in e), 'campi obbligatori');
check(e.bannerUrl === `http://h/web/gacha/img/${first.drawMedalTypeId}.png`, 'bannerUrl');
// I-138: rifiuta la lista se un campo manca o ha il tipo sbagliato (JSON.stringify toglie gli undefined).
// Tipi della piastra Catalog e di quelle del sotto-progetto 1 che funzionavano al banco.
const PLATE_TYPES = {
  validAdd: 'int', drawMedalTypeId: 'int', drawType: 'int', sortId: 'int', payType: 'int', price: 'int', lotCount: 'int',
  isDayLimited: 'int', userLimitedCount: 'int', userWarrantDisplayOfTime: 'int', name: 'string', description: 'string',
  bannerUrl: 'string', warrantMedalIds: 'array', drawTicketlimitDate: 'string',
};
const typeOf = (v) => (Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'int' : typeof v);
const ord = [mk({ start: '2016-12-02' }), mk({ start: '2016-12-07' }), perm, mk({ start: '2016-12-05' }), mk({ start: '2016-12-07' })];
const lo = JSON.parse(JSON.stringify(g.gachaListData(ord, { freeStone: 0 }, { realMs: t0, webBase: 'http://h', ...opt })));
const badPlates = lo.gachaList.flatMap((x) => Object.entries(PLATE_TYPES).filter(([k, t]) => typeOf(x[k]) !== t)
  .map(([k, t]) => `${x.drawMedalTypeId}.${k}=${JSON.stringify(x[k])} (atteso ${t})`));
check(badPlates.length === 0, `campi e tipi delle piastre: ${badPlates.join(', ')}`);
// Il client ordina le piastre per sortId crescente: Catalog prima, poi l'ordine di shopBanners.
const wantIds = [9001, ...g.shopBanners(ord, opt).map((b) => b.drawMedalTypeId)];
const bySort = [...lo.gachaList].sort((a, b) => a.sortId - b.sortId);
check(JSON.stringify(bySort.map((x) => x.drawMedalTypeId)) === JSON.stringify(wantIds), `ordine per sortId: ${bySort.map((x) => x.drawMedalTypeId)}`);
check(new Set(lo.gachaList.map((x) => x.sortId)).size === lo.gachaList.length, 'sortId distinti');
const cat = l.gachaList[0];
check(cat.payType === 3 && cat.price === 1 && cat.drawType === 1, 'Catalog innocuo (paid Jewels, I-135)');
check(l.gachaList.every((x) => x.price >= 0 && (x.payType !== 3 || x.drawMedalTypeId === 9001)), 'prezzi >= 0; payType 3 only on the Catalog plate');
// la piastra del Catalog resta a 1: a prezzo 0 il client estrarrebbe subito, senza aprire i Details
check(l.gachaList.filter((x) => x.drawMedalTypeId === 9001).every((x) => x.price === 1), 'Catalog mai a prezzo 0');
l = g.gachaListData([inside], {}, { realMs: t0, webBase: 'http://h', ...opt });
check(l.gachaList.length === 2, 'senza payType 8');
const pNone = {};
g.gachaListData([inside], pNone, { realMs: t0, webBase: 'http://h', ...opt });
check(pNone.gacha.listedCurrency === 'draw', 'listedCurrency predefinita draw');

// limiti giornalieri
const lim3 = mk({ dayLimit: 3, prices: [100] });
const pd = { freeStone: 10000 };
const dopt = { realMs: t0, freeSlots: 100, sizes, storyQuest: 525, show: new Set() };
for (let i = 0; i < 3; i++) {
  check(g.checkDraw(lim3, pd, { count: 10 }, dopt) === null, `dayLimit 3: estrazione ${i + 1}`);
  g.payDraw(lim3, pd, t0, false);
}
check(g.checkDraw(lim3, pd, { count: 10 }, dopt) === 'limite giornaliero raggiunto', 'dayLimit 3: la quarta rifiutata');
check(g.checkDraw(lim3, pd, { count: 10 }, { ...dopt, realMs: next }) === null, 'dayLimit 3: il giorno dopo');
const vip1 = mk({ vipFree: true, prices: [0] });
const vip2 = mk({ vipFree: true, prices: [0] });
const pv = { freeStone: 10 };
const plate = (pp, b, ms) => g.gachaListData([b], pp, { realMs: ms, webBase: 'http://h', ...opt }).gachaList[1];
check(plate(pv, vip1, t0).userLimitedCount === 1 && plate(pv, vip1, t0).isDayLimited === 1, 'VIP: disponibile');
check(g.checkDraw(vip1, pv, { count: 10 }, dopt) === 'VIP Draw senza il benefit VIP', 'VIP: Free Deal senza benefit (I-134)');
check(g.checkDraw(vip1, pv, { count: 10 }, { ...dopt, vip: true }) === null, 'VIP: prima estrazione');
g.payDraw(vip1, pv, t0, false);
check(pv.freeStone === 10, 'VIP: gratuita, nessun Jewel scalato');
check(g.checkDraw(vip2, pv, { count: 10 }, { ...dopt, vip: true }) === 'Free Deal gia\' usata oggi', 'VIP: seconda Free Deal rifiutata');
// una Free Deal giornaliera NON VIP condivide la stessa estrazione del giorno (decisione dell'utente 26-10)
const freeN = mk({ dayLimit: 1, prices: [0] });
check(g.isFreeDaily(freeN) && !g.isFreeDaily(mk({ dayLimit: 1, prices: [600] })) && !g.isFreeDaily(mk({ dayLimit: 1, prices: [0], totalLimit: 1 })), 'isFreeDaily');
check(g.checkDraw(freeN, pv, { count: 10 }, dopt) === 'Free Deal gia\' usata oggi', 'Free Deal non VIP: stessa estrazione del giorno gia\' usata');
check(g.checkDraw(freeN, pv, { count: 10 }, { ...dopt, realMs: next }) === null, 'Free Deal non VIP: il giorno dopo ok');
check(plate(pv, vip1, t0).userLimitedCount === 0 && plate(pv, vip2, t0).userLimitedCount === 0, 'VIP: userLimitedCount 0 per entrambi');
check(plate(pv, vip2, next).userLimitedCount === 1 && g.checkDraw(vip2, pv, { count: 10 }, { ...dopt, realMs: next, vip: true }) === null, 'VIP: il giorno dopo di nuovo 1');

// controlli dell'estrazione
const pc = { freeStone: 1000, limitedDrawTicket1: 0 };
const cheap = mk({ prices: [600], lotCount: 3 });
check(g.checkDraw(cheap, pc, { count: 3 }, dopt) === null, 'estrazione ok');
check(g.checkDraw(undefined, pc, { drawMedalTypeId: 1 }, dopt) !== null, 'banner sconosciuto');
check(g.checkDraw({ ...cheap, catalogOnly: 'VIP_TWIN' }, pc, { count: 3 }, dopt) === 'banner solo nel catalogo', 'catalogOnly');
check(g.checkDraw({ ...cheap, vipDraw: true }, pc, { count: 3 }, dopt) === 'VIP Draw senza il benefit VIP', 'VIP Draw senza benefit');
check(g.checkDraw({ ...cheap, vipDraw: true }, pc, { count: 3 }, { ...dopt, vip: true }) === null, 'VIP Draw con il benefit');
check(g.checkDraw({ ...cheap, unlockQuest: 540 }, pc, { count: 3 }, dopt) === 'banner bloccato', 'banner bloccato');
check(g.checkDraw({ ...cheap, unlockQuest: 540 }, pc, { count: 3 }, { ...dopt, show: new Set([cheap.rowId]) }) === null, 'show sblocca');
// payType 4/5/6 (PvP tickets) are drawable since PvP Part 6; 2 / 3 still are not
for (const pt of [2, 3]) check(g.checkDraw({ ...cheap, payType: pt }, pc, { count: 3 }, dopt) === `payType ${pt} non estraibile`, `payType ${pt}`);
check(g.checkDraw(mk({ prices: [3000] }), pc, { count: 10 }, dopt) !== null, 'jewel insufficienti');
check(g.checkDraw(first, { freeStone: 0 }, { count: 10 }, dopt) === null, 'FIRST_FREE: gratuita anche senza Jewel');
check(g.checkDraw(cheap, pc, { count: 3 }, { ...dopt, freeSlots: 2 }) === null, 'I-409: under capacity + 50 the draw goes, whatever the lot');
check(g.checkDraw(cheap, pc, { count: 3 }, { ...dopt, freeSlots: 0 }) !== null, 'box at capacity + 50: refused');
check(g.checkDraw(mk({ prices: [10] }), pc, { count: 10 }, { ...dopt, sizes: new Set([1, 3]) }) !== null, 'dimensione senza animazione');
check(g.checkDraw(tSpooky, { drawTickets: { draw: 5, spooky: 0 } }, { count: 10 }, dopt) !== null, 'spooky: senza cookie');
check(g.checkDraw(tSpooky, { drawTickets: { draw: 0, spooky: 1 } }, { count: 10 }, dopt) === null, 'spooky: con cookie');

// pagamento
const pp = { freeStone: 5000, drawTickets: { draw: 2, holiday: 0, spooky: 3, moogle: 0 } };
check(g.payDraw(fall, pp, t0, false) === 3000 && pp.freeStone === 2000, 'FALLING: prima 3000');
check(g.payDraw(fall, pp, t0, true) === 2500 && pp.freeStone === -500, 'FALLING: poi 2500');
check(pp.gacha.count[fall.drawMedalTypeId] === 2, 'count incrementato');
check(pp.gacha.sinceFeatured[fall.drawMedalTypeId] === 0, 'sinceFeatured azzerato con la vetrina');
g.payDraw(fall, pp, t0, false);
check(JSON.stringify(g.drawState(pp, fall)) === '{"draws":3,"sinceFeatured":1}', 'drawState');
check(g.payDraw(tSpooky, pp, t0, false) === 1 && pp.drawTickets.seasonal === 2 && pp.drawTickets.draw === 2, 'spooky: scala il portafoglio stagionale (I-389)');
check(JSON.stringify(g.drawState({}, fall)) === '{"draws":0,"sinceFeatured":0}', 'drawState vuoto');
const dpDeal = mk({ payType: 9, currency: 'points', prices: [100], lotCount: 1 });
check(g.checkDraw(dpDeal, { drawPoints: 99 }, { count: 1 }, dopt) === 'drawPoints 99 < 100', 'Draw Points: 99 are not enough');
const pdp = { drawPoints: 250, freeStone: 7 };
check(g.checkDraw(dpDeal, pdp, { count: 1 }, dopt) === null && g.payDraw(dpDeal, pdp, t0, false) === 100 && pdp.drawPoints === 150 && pdp.freeStone === 7, 'Draw Points: 100 points a draw, Jewels untouched');
const q = { limitedDrawTicket1: 3 };
g.payDraw(mk({ payType: 7, prices: [1], lotCount: 5 }), q, t0, false);
check(q.limitedDrawTicket1 === 2, 'biglietto Platinum scalato');

// campi del risultato
const r = g.drawResultFields([501, 502], [501]);
check(JSON.stringify(r) === JSON.stringify({ gachaBonus: { addType: 1, number: 0, userMedalIds: [] }, firstGetUserMedalIds: [501], userMedalIds: [501, 502], effectNumbers: [0, 0] }), 'campi del risultato');
// I-537: the gift of the window after the draw
check(JSON.stringify(g.drawResultFields([501], [], [], { type: 3, num: 3, userMedalIds: [777] }).gachaBonus) === '{"addType":3,"number":3,"userMedalIds":[777]}', 'gachaBonus of a gift Medal');
check(g.giftOf({ bonus: [] }) === null && g.giftOf({}) === null, 'giftOf: none');
check(JSON.stringify(g.giftOf({ bonus: [[3, 90126, 1, 1114], [5, 48, 2]], guarantee: { pityGift: [3, 301684, 1] } })) === '{"type":3,"id":90126,"num":1,"skillId":1114}', 'giftOf: the first bonus');
check(g.giftOf({ guarantee: { pityGift: [3, 301684, 1] } }).id === 301684, 'giftOf: the gift of the guarantee');
{
  const row = (gift) => require('./gacha-data').drawMedalTypeRow({ drawMedalTypeId: 1, name: 'x', payType: 1, price: 1, sortId: 1, bannerUrl: '', detailUrl: '', comment: '', gift });
  const a = row({ type: 3, id: 90126, num: 1, skillId: 1114, skillLv: 20 }), b = row(null);
  check([a.validAdd, a.addType, a.addId, a.addNum, a.addSkillType, a.addSkillId, a.addSkillLv].join() === '1,3,90126,1,3,1114,20', 'drawMedalType: gift with a skill');
  check([b.validAdd, b.addType, b.addId, b.addNum, b.addSkillType].join() === '0,0,0,0,0' && Object.keys(a).join() === Object.keys(b).join(), 'drawMedalType: no gift');
}
// draw result overlays (plan 2026-11-23 draw-rare-effects; research tmp/gacha_re/rare_effect/report.txt): 2 = rainbow ring
// (Draw_LimitRareMedal) on a 7-star that arrives with its guilt at the tier maximum; 1 = starburst (Draw_RareMedal), our
// approximation (user 23-11): BOOSTED copies, and on banners whose top rarity is 6 or less every 5-star or better; else 0
const fx = (o) => g.drawEffect({ rare: 5, guiltMax: false, boosted: false, topRare: 7, ...o });
check(fx({ rare: 7, guiltMax: true }) === 2, 'effect 2: 7-star at max guilt');
check(fx({ rare: 7, guiltMax: true, boosted: true }) === 2, 'effect 2 wins over boosted');
check(fx({ rare: 6, guiltMax: true }) === 0 && fx({ rare: 7 }) === 0, 'no ring below 7-star or without max guilt (7-star at +100%: none)');
check(fx({ rare: 6, boosted: true }) === 1, 'effect 1: boosted copy');
check(fx({ rare: 5, topRare: 5 }) === 1 && fx({ rare: 6, topRare: 6 }) === 1 && fx({ rare: 5, topRare: 6 }) === 1, 'effect 1: 5-star+ on a banner topping at 5/6');
check(fx({ rare: 4, topRare: 5 }) === 0 && fx({ rare: 5, topRare: 7 }) === 0, 'no starburst on 4-star nor on 5-star filler of a 7-star banner');
const r2 = g.drawResultFields([501, 502, 503], [501], [2, 1]);
check(JSON.stringify(r2.effectNumbers) === '[2,1,0]', `effectNumbers from the effects, 0 when missing: ${JSON.stringify(r2.effectNumbers)}`);
check(g.catalogRow().drawMedalTypeId === 9001 && g.catalogRow().payType === 3 && g.CATALOG_PAY_TYPE === 3 && g.catalogPlate('http://h').payType === 3 && g.catalogPlate('http://h').price === 1, 'piastra Catalog');
check(g.catalogRow().bannerUrl === `/web/gacha/img/9001-v${g.CATALOG_PLATE_STYLE}.png` && g.catalogPlate('http://h').bannerUrl === `http://h/web/gacha/img/9001-v${g.CATALOG_PLATE_STYLE}.png`, 'piastra Catalog: immagine versionata (il client la riscarica)');

// piccole correzioni del Task 6
check((() => { try { return g.shopBanners([inside], { storyQuest: 525, storyDay: '2016-12-08', sizes }).length === 1; } catch { return false; } })(), 'shopBanners senza show');
const pNan = { drawTickets: {} };
g.payDraw(tSpooky, pNan, t0, false);
check(pNan.drawTickets.seasonal === -1, 'spend su valuta assente: -1, non NaN');

// stato di un banner (spec 4.4)
check(g.RESTORED_QUEST === 979, 'RESTORED_QUEST 979 (storia fino alla 979, piano 526-979)');
const sctx = { storyQuest: 300, storyDay: '2016-05-12', sizes, show: new Set(), shown: new Set() };
const sb = (o) => mk({ endSource: 'original', unlockQuest: 200, start: '2016-05-01', end: '2016-05-30', ...o });
const inShop = sb({});
const st = (b, c = {}) => g.stateOf(b, { ...sctx, shown: new Set([inShop.drawMedalTypeId]), ...c });
check(JSON.stringify(st(inShop)) === '{"key":"now","text":"In the Shop now"}', `stato now: ${JSON.stringify(st(inShop))}`);
check(JSON.stringify(st(sb({ unlockQuest: 450 }))) === '{"key":"locked","text":"Unlocks after Story Quest 450"}', 'stato locked 450');
check(JSON.stringify(st(sb({ unlockQuest: 600 }))) === '{"key":"locked","text":"Unlocks after Story Quest 600"}', 'stato locked 600 (storia restaurata)');
check(st(sb({ unlockQuest: 980 })).text === 'Unlocks after Story Quest 980 — coming with a future update', 'stato locked oltre la 979');
check(st(sb({ catalogOnly: 'PVP_TICKETS' })).text === 'Requires PvP tickets — coming with a future update', 'stato PvP');
check(st(sb({ catalogOnly: 'DRAW_POINTS' })).text === 'Draw Points — coming with a future update', 'stato Draw Points');
check(st(sb({ catalogOnly: 'VIP_TWIN' })).text === 'VIP variant, not reproduced', 'stato VIP_TWIN');
check(st(sb({ catalogOnly: 'INCOMPLETE' })).text === 'Original details missing — not available', 'stato INCOMPLETE');
check(st(sb({ lotCount: 5 })).text === 'This draw size is not available yet', 'stato dimensione');
const notNow = sb({});
check(JSON.stringify(g.stateOf(notNow, sctx)) === '{"key":"later","text":"Not in the Shop now"}', 'stato fuori periodo');
{ // I-536: with the week it comes to the Shop, the list says the Monday (UTC); the Details page says the same day
  const W = require('./clock').weekIndex(Date.parse('2027-01-04T09:00:00Z')), rw = { ...sctx, returnWeeks: new Map([[notNow.drawMedalTypeId, W]]) };
  check(JSON.stringify(g.stateOf(notNow, rw)) === '{"key":"later","text":"In the Shop from Jan 4"}', 'state: the day it comes to the Shop');
  check(g.stateOf(inShop, { ...rw, shown: new Set([inShop.drawMedalTypeId]) }).text === 'In the Shop now', 'state: in the Shop now, no day');
}
// banner del lancio (unlockQuest 0, Task 8b): mai «Unlocks after Story Quest 0», anche a inizio storia
check(JSON.stringify(g.stateOf(sb({ unlockQuest: 0 }), { ...sctx, storyQuest: 0 })) === '{"key":"later","text":"Not in the Shop now"}', 'stato unlockQuest 0');
check(g.shopBanners([sb({ unlockQuest: 0, start: '2016-04-07', end: '2016-04-30' })], { ...sctx, storyQuest: 0, storyDay: '2016-04-07' }).length === 1, 'unlockQuest 0: in lista dalla quest 0');

// pagine
const medalNames = new Map([[1, 'Alpha'], [2, 'Beta'], [3, 'Gamma'], [301495, 'Fairy LV1'], [301496, 'Fairy LV2'], [301497, 'Fairy LV3']]);
const cb = [sb({ name: 'A <b>bold</b>' }), sb({ name: 'Second', catalogOnly: 'VIP_TWIN', start: '2016-06-01', endSource: 'estimated' }), inShop];
const cp = g.catalogPage(cb, { ...sctx, shown: new Set([inShop.drawMedalTypeId]) });
check(/\^#c\/\.test\(location\.hash\)/.test(cp) && cp.includes('sessionStorage.removeItem(KEY)'), 'catalogo: filtri ripristinati solo con hash #c, altrimenti azzerati');
check((cp.match(/loading="lazy"/g) || []).length === 3, 'catalogo: 3 immagini lazy');
check(g.PAY_ICON_KEYS.flatMap((k) => (k === 'seasonal' ? ['holiday', 'spooky', 'moogle'] : [k])).every((k) => cp.includes(`<img class="ic" src="/web/gacha/icon/${k}.png" alt="">`)) && !/[💎🎫🎟🎃👑]/u.test(cp), 'catalogo: icone originali al posto delle emoji (filtro, tag, righe)');
check(/data-v="jewel">[^<]*<img class="ic"[^>]*jewel\.png" alt="">Jewels</.test(cp) && cp.includes('class="pay"><img class="ic"'), 'catalogo: icona prima di Jewels e nella riga prezzo');
check(cp.includes('A &lt;b&gt;bold&lt;/b&gt;') && !cp.includes('<b>bold'), 'catalogo: escape del nome');
check(cp.includes('In the Shop now') && cp.includes('VIP variant, not reproduced'), 'catalogo: stati');
check(cp.includes(`/web/gacha/detail/${cb[0].drawMedalTypeId}`), 'catalogo: link ai dettagli');
check(cp.includes('<span class="rd">3 original banners</span>: tap one for its') && cp.includes('Banners unlock as you <span class="v">progress through the Story</span>; in the original game they followed the calendar.')
  && cp.includes('<span>Banner Catalog</span><span class="ng">NOT ORIGINAL</span></h1><button type="button" class="fbtn" id="fbtn">'), 'catalogo: intestazione');
check(cp.includes('(end date reconstructed)') && (cp.match(/end date reconstructed/g) || []).length === 1, 'catalogo: data fine ricostruita solo dove serve');

const exA = { pool: { 5: [1], 4: [2, 3] }, featuredIds: [1], listIds: [1], listNames: [['Alpha', 2, { 5: [1] }]], featuredNames: [['Alpha', 1, { 5: [1] }]], weighted: [] };
const bA = sb({ rarityMix: [[5, 1], [4, 2]], lotCount: 3, guarantee: { list: ['Alpha'], count: 1, pity: 7, every: 3 } });
const dp = g.detailPage(bA, exA, medalNames, sctx);
check(/rainbow ring/.test(dp) && /starburst[^<]*reconstructed/.test(dp), 'draw page declares the result effects (rainbow original, starburst reconstructed)');
check(dp.includes('Draw rates') && /reconstructed/.test(dp), 'dettagli: Draw rates e reconstructed');
check(dp.includes('<details class="cs" id="sec-draw-rates" open><summary class="csh"><img class="ic"') && dp.includes('<h2>Draw rates</h2>'), 'details: section cards (detail-cards.js)');
check(dp.includes('Medal rarities of each draw: original'), 'dettagli: composizione original');
check(dp.includes('Featured Medal guaranteed within 7 draws (original)'), 'dettagli: pity');
check(dp.includes('every 3rd draw') && dp.includes('one of the listed Medals (featured Medals twice as likely)'), 'dettagli: slot a lista con every');
check(dp.includes('Beta') && dp.includes('Gamma') && dp.includes('Alpha'), 'dettagli: medaglie');
check(dp.includes('4★</span></td><td>94%') && dp.includes('5★</span></td><td>6%'), 'dettagli: percentuali dello slot');
const bS = sb({ skill: { table: '50106', slots: 'first' } });
const dS = g.detailPage(bS, exA, medalNames, sctx);
check(dS.includes('Original rates (notice)') && dS.includes('Attack Boost II') && dS.includes('No Cost'), 'dettagli skill: tabella');
const dS2 = g.detailPage(bS, exA, medalNames, { ...sctx, skillNames: new Set(['Lux Plus']) });
check(dS2.includes('Lux Plus') && !dS2.includes('Attack Boost II'), 'dettagli skill: solo le presenti');
const bE = sb({ type: 'T_EVOLVE', payType: 4, currency: 'bronze', pool: { mode: 'evolve', evolve: [[301495, 1], [301496, 2], [301497, 3]] } });
const exE = gd.expandPool(bE, {}, bE.start);
const dE = g.detailPage(bE, exE, medalNames, sctx);
check(dE.includes('Fairy LV3') && dE.includes('10%') && dE.includes('45%'), 'dettagli evolve: livelli con percentuali');
const op = g.oddsPage([{ banner: bA, ex: exA }, { banner: bE, ex: exE, medalNames }]);
check(op.includes('Probabilities') && op.includes('Second') === false && op.includes(bA.name), 'odds: sezione per banner');
check((op.match(/class="b"/g) || []).length === 2, 'odds: una sezione per banner');
check(op.includes('Medal 1') && /Medal (3|2-3)(?!\d)/.test(op) && op.includes('every 3rd draw') && op.includes('Fairy LV3'), 'odds: righe degli slot');

// fix round 1
const d3 = g.detailPage(sb({ dayLimit: 3 }), exA, medalNames, sctx);
check(d3.includes('3 times per day') && !d3.includes('once per day'), 'dettagli: dayLimit 3');
check(g.detailPage(sb({ dayLimit: 1 }), exA, medalNames, sctx).includes('once per day'), 'dettagli: dayLimit 1');
const dF = g.detailPage(sb({ prices: [3000, 2500, 2200, 2000, 1900] }), exA, medalNames, sctx);
check(dF.includes('Price falls with each draw: 3,000 → 2,500 → 2,200 → 2,000 → 1,900 Jewels'), 'dettagli: prezzo in calo');
check(g.detailPage(sb({ prices: [0, 3000] }), exA, medalNames, sctx).includes('First draw free, then 3,000 Jewels'), 'dettagli: FIRST_FREE');
check(!g.detailPage(sb({}), exA, medalNames, sctx).includes('Price falls'), 'dettagli: prezzo unico senza riga');
const inc = sb({ catalogOnly: 'INCOMPLETE', lotCount: null, prices: [], rarityMix: undefined, name: 'Mancante', guaranteesText: 'Nota X' });
const dI = g.detailPage(inc, undefined, medalNames, sctx);
check(dI.includes('Mancante') && dI.includes('Original details missing') && dI.includes('Nota X') && !dI.includes('Draw rates') && !dI.includes('? Medals'), 'dettagli INCOMPLETE');
check(!g.catalogPage([inc], sctx).includes('? Medals'), 'catalogo INCOMPLETE: niente riga prezzo');
// I-547 (owner 29-12): the tickets the player has, one counter each at the top; the three seasonal ones are one balance, one number
{
  const player = { drawTickets: { draw: 1234, seasonal: 57 }, limitedDrawTicket1: 3, drawTicket1: 0, drawTicket2: 8, drawTicket3: 1, drawPoints: 20500 };
  const before = JSON.stringify(player), html = g.catalogPage([inc], { ...sctx, player });
  const chips = [...html.matchAll(/<div class="tk(?: w)?( z)?"[^>]*>(.*?)<\/div>/g)].map((m) => [(m[2].match(/<b>([\d,]+)/) || [])[1], (m[2].match(/<span>([^<]*)<\/span>/) || [])[1], !!m[1],
    [...m[2].matchAll(/icon\/([a-z]+)\.png/g)].map((x) => x[1]).join('+')]);
  check(JSON.stringify(chips) === JSON.stringify([['1,234', 'Draw Tickets', false, 'draw'],
    ['57', 'Holiday Draw Tickets, Spooky Cookies and Moogle Points', false, 'holiday+spooky+moogle'],
    ['3', 'Platinum Tickets', false, 'platinum'], ['1', 'Gold Tickets', false, 'gold'], ['8', 'Silver Tickets', false, 'silver'],
    ['0', 'Bronze Tickets', true, 'bronze'], ['20,500', 'Draw Points', false, 'points']]), `I-547: counters ${JSON.stringify(chips)}`);
  check(html.includes('one shared balance') && html.includes('<details class="cs" id="sec-tickets" open>') && html.indexOf('id="sec-tickets"') < html.indexOf('class="cat"'), 'I-547: the shared balance is said, above the list');
  check(JSON.stringify(player) === before, 'I-547: the page does not change the save');
  check(!g.catalogPage([inc], sctx).includes('id="sec-tickets"'), 'I-547: no player, no counters');
  // I-594 (owner 02-01-2027): each counter opens its box; quests and seasons come from / agree with the real catalogue and masters
  const cat = g.withTicketDraws(require('./game_data/gacha_catalog.json')).banners, big = { ...sctx, sizes: new Set([1, 3, 10]), player };
  const box = (html, k) => html.split(`id="tkd-${k}"`)[1].split(/id="tkd-|<\/details>/)[0];
  const early = g.catalogPage(cat, { ...big, storyQuest: 300 }), late = g.catalogPage(cat, { ...big, storyQuest: 979 });
  for (const [k, q, since] of [['draw', 835, 'March 2019'], ['holiday', 940, 'October 2020'], ['platinum', 815], ['gold', 750], ['silver', 790], ['bronze', 750], ['points', 895, 'January 2020']]) {
    check(early.includes(`data-tk="${k}"`) && new RegExp(`From Story Quest ${q} \\(${since || '[A-Z][a-z]+ 20\\d\\d'}\\) · you are at 300`).test(box(early, k)), `I-594: ${k} starts at ${q}`);
    check(box(late, k).includes('>Unlocked<') && !box(late, k).includes('you are at'), `I-594: ${k} unlocked at the end of the Story`);
    const pay = (box(late, k).match(/class="tkb" data-pay="(\w+)"/) || [])[1];
    check(late.includes(`data-v="${pay}"`) && cat.some((b) => g.payGroupOf(b) === pay), `I-594: ${k}: the button uses a real filter (${pay})`);
  }
  check(box(early, 'points').includes('keep your high Tier Medals') && !box(late, 'points').includes('keep your high Tier'), 'I-594: the warning on selling only before the Draw Points');
  check(box(early, 'holiday').includes('PvP prizes, from Story Quest 950') && !box(late, 'holiday').includes('Story Quest'), 'I-594: Moogle Points later than the others');
  const MON = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'], day = (d) => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`;
  for (const c of ['spooky', 'holiday', 'moogle']) {
    const b = cat.find((x) => x.payType === 8 && x.currency === c);
    check(g.TICKET_INFO.holiday.use.includes(`${day(b.start)} – ${day(b.end)}`), `I-594: dates of ${c}: ${day(b.start)} – ${day(b.end)}`);
  }
  const rank = require('./master_data/rankingReward.json'), prizes = new Set((Array.isArray(rank) ? rank : rank.rows).flatMap((x) => x.type));
  check([37, 38, 39, 40, 41].every((t) => prizes.has(t)), 'I-594: PvP ranking prizes give Bronze, Silver, Gold, Platinum and Draw Tickets');
  const pts = { ...inShop, payType: 9, currency: 'points' };
  check(/<div class="pay"><img class="ic" src="\/web\/gacha\/icon\/points\.png"/.test(g.catalogPage([pts], sctx)), 'I-547: a Draw Points Deal shows the Draw Points');
}
check(!g.oddsPage([{ banner: inc, ex: undefined }]).includes('Mancante'), 'odds: INCOMPLETE saltato');
check(gd.limitText({ dayLimit: 5 }) === '5 times per day' && gd.limitText({ vipFree: true }) === 'once per day' && gd.limitText({}) === '', 'limitText');

// correzione finale B: totalLimit («Available once», Ruling 28), contato su player.gacha.count
const once = mk({ prices: [0], totalLimit: 1 });
const po = { freeStone: 10 };
check(plate(po, once, t0).isDayLimited === 1 && plate(po, once, t0).userLimitedCount === 1, 'totalLimit: disponibile, isDayLimited 1');
check(g.checkDraw(once, po, { count: 10 }, dopt) === null, 'totalLimit: prima estrazione');
g.payDraw(once, po, t0, false);
check(g.checkDraw(once, po, { count: 10 }, dopt) === 'limite totale raggiunto', 'totalLimit: seconda rifiutata');
check(g.checkDraw(once, po, { count: 10 }, { ...dopt, realMs: next }) === 'limite totale raggiunto', 'totalLimit: rifiutata anche il giorno dopo');
check(po.freeStone === 10 && plate(po, once, next).userLimitedCount === 0, 'totalLimit: gratuita, 0 rimanenti');
const three = mk({ prices: [100], totalLimit: 3 });
const p3 = { freeStone: 1000 };
g.payDraw(three, p3, t0, false);
check(plate(p3, three, t0).userLimitedCount === 2, 'totalLimit 3: 2 rimanenti');
const both = mk({ prices: [100], totalLimit: 5, dayLimit: 1 });
const pb = { freeStone: 1000, gacha: { count: { [both.drawMedalTypeId]: 4 } } };
check(plate(pb, both, t0).userLimitedCount === 1, 'dayLimit e totalLimit: il minore');
g.payDraw(both, pb, t0, false);
check(g.checkDraw(both, pb, { count: 10 }, { ...dopt, realMs: next }) === 'limite totale raggiunto', 'dayLimit e totalLimit: il totale vince il giorno dopo');
check(gd.limitText({ totalLimit: 1 }) === 'once' && gd.limitText({ totalLimit: 3 }) === '3 times in total' && gd.limitText({ dayLimit: 1, totalLimit: 0 }) === 'once per day', 'limitText totalLimit');
check(g.detailPage(sb({ totalLimit: 1 }), exA, medalNames, sctx).includes('for 10 Medals, once.'), 'dettagli: once');

// correzione finale D: garanzia non riprodotta (lista o vetrina vuote alla data del banner)
const NR = 'This guarantee is not reproduced yet.';
const exNo = { ...exA, listNames: [], featuredNames: [] };
const dNL = g.detailPage(sb({ guarantee: { list: ['Alpha'], count: 1, pity: null, every: null }, guaranteesText: 'Guarantees one of the following Medals: Alpha.' }), exNo, medalNames, sctx);
check(dNL.includes(NR), 'dettagli: lista vuota alla data -> non riprodotta');
const dNP = g.detailPage(sb({ guarantee: { list: [], count: 0, pity: 10, every: null } }), exNo, medalNames, sctx);
check(dNP.includes(`Featured Medal guaranteed within 10 draws (original). ${NR}`), 'dettagli: pity senza vetrina -> non riprodotta');
check(!g.detailPage(bA, exA, medalNames, sctx).includes(NR), 'dettagli: garanzie risolte, nessun avviso');
check(!g.detailPage(sb({}), exNo, medalNames, sctx).includes(NR), 'dettagli: nessuna garanzia, nessun avviso');
check(g.oddsPage([{ banner: sb({ guarantee: { list: [], count: 0, pity: 10, every: null } }), ex: exNo }]).includes(NR), 'odds: pity non riprodotta');

// --- sotto-progetto 2b, Task 6: striscia della garanzia sulla piastra (warrantFields) ---
// con validComment 0 (ogni banner con pity, make-banners.warrantOf) il client legge i nomi di warrantMedalIds:
// una lista vuota lo manda in crash (Review Focus 4)
try {
  const WCAT = { firstRarity: { 5: '2016-04-07', 6: '2016-07-15', 7: '2018-05-25' }, story: [], subsets: {}, medals: {
    'hd axel': { date: '2016-04-07', std: true, ids: [[51, 5, '2016-04-07', 4], [71, 7, '2018-05-25', 4]] },
    wakka: { date: '2016-04-07', std: true, ids: [[15, 5, '2016-04-07', 1]] },
  } };
  const WG = (o) => ({ list: [], count: 0, pity: 5, every: null, slots: [], pityNames: ['hd axel'], pityStar: 7, pitySlot: 0, pityGift: null, ...o });
  const wb = (o) => mk({ start: '2018-06-01', end: '2018-06-30', rarityMix: [[7, 1], [5, 9]], pool: { mode: 'released', sets: [], names: [], featured: [], filter: [] }, guarantee: WG({}), ...o });
  const bw = wb({});
  const exW = gd.expandPool(bw, WCAT, '2018-06-01');
  const wf = (b, ex, s) => JSON.stringify(g.warrantFields(b, ex, { draws: s, sinceFeatured: s }));
  check(wf(bw, exW, 0) === '{"userWarrantDisplayOfTime":5,"warrantMedalIds":[71]}', `warrantFields pity 5, 0 di fila: ${wf(bw, exW, 0)}`);
  check(wf(bw, exW, 1) === '{"userWarrantDisplayOfTime":4,"warrantMedalIds":[71]}', `warrantFields 1 di fila: ${wf(bw, exW, 1)}`);
  check(wf(bw, exW, 4) === '{"userWarrantDisplayOfTime":1,"warrantMedalIds":[71]}', `warrantFields 4 di fila: ${wf(bw, exW, 4)}`);
  // pity senza bersagli alla data: striscia nascosta (0), lista mai vuota (primo id del pool)
  const bNo = wb({ guarantee: WG({ pityNames: ['nessuno'] }) });
  const exNoW = gd.expandPool(bNo, WCAT, '2018-06-01');
  const firstPool = Object.values(exNoW.pool).flat()[0];
  check(exNoW.pityIds.length === 0 && wf(bNo, exNoW, 2) === `{"userWarrantDisplayOfTime":0,"warrantMedalIds":[${firstPool}]}`, `warrantFields senza bersagli: ${wf(bNo, exNoW, 2)}`);
  // senza pity: la striscia di oggi
  const bFree = wb({ guarantee: WG({ pity: null, pityNames: [] }) });
  check(wf(bFree, gd.expandPool(bFree, WCAT, '2018-06-01'), 0) === '{"userWarrantDisplayOfTime":1,"warrantMedalIds":[]}', 'warrantFields senza pity: {1, []}');
  // pityGift (medaglia di supporto nel Present Box): conto alla rovescia sul regalo
  const bGift = wb({ guarantee: WG({ pity: 10, pityNames: [], pityStar: null, pitySlot: null, pityGift: [3, 301684, 1] }) });
  check(wf(bGift, gd.expandPool(bGift, WCAT, '2018-06-01'), 3) === '{"userWarrantDisplayOfTime":7,"warrantMedalIds":[301684]}', `warrantFields pityGift: ${wf(bGift, gd.expandPool(bGift, WCAT, '2018-06-01'), 3)}`);
  // catalogo vecchio (senza slots): la vetrina
  const bOld = wb({ guarantee: { list: [], count: 0, pity: 5, every: null }, pool: { mode: 'released', sets: [], names: [], featured: ['hd axel'], filter: [] } });
  check(wf(bOld, gd.expandPool(bOld, WCAT, '2018-06-01'), 0) === '{"userWarrantDisplayOfTime":5,"warrantMedalIds":[51,71]}', `warrantFields catalogo vecchio: ${wf(bOld, gd.expandPool(bOld, WCAT, '2018-06-01'), 0)}`);
  // nella lista: exFor da' il pool; la piastra Catalog resta {1, []}
  const wopt = { ...opt, storyDay: '2018-06-10' };
  const pw6 = { freeStone: 0, gacha: { sinceFeatured: { [bw.drawMedalTypeId]: 3 } } };
  const lw = g.gachaListData([bw, bFree], pw6, { realMs: t0, webBase: 'http://h', ...wopt, exFor: (b) => gd.expandPool(b, WCAT, '2018-06-01') });
  const pwB = lw.gachaList.find((x) => x.drawMedalTypeId === bw.drawMedalTypeId), pwF = lw.gachaList.find((x) => x.drawMedalTypeId === bFree.drawMedalTypeId);
  check(pwB && pwB.userWarrantDisplayOfTime === 2 && JSON.stringify(pwB.warrantMedalIds) === '[71]', `lista: piastra con pity ${JSON.stringify(pwB)}`);
  check(pwF && pwF.userWarrantDisplayOfTime === 1 && pwF.warrantMedalIds.length === 0, 'lista: piastra senza pity {1, []}');
  check(lw.gachaList[0].userWarrantDisplayOfTime === 1 && lw.gachaList[0].warrantMedalIds.length === 0, 'lista: piastra Catalog {1, []}');
  // fix 1: senza pool (expandFor lancia: ex undefined) o con il pool vuoto la lista resta non vuota (ids del
  // catalogo dei pityNames, poi una medaglia qualsiasi del banner) e lo slot vuoto si scrive nel log
  const wlog = [], olog = console.log;
  console.log = (...a) => wlog.push(a.join(' '));
  let fU, fE, fN;
  try {
    fU = g.warrantFields(bw, undefined, { sinceFeatured: 1 }, WCAT);
    fE = g.warrantFields(bNo, { ...exNoW, pool: {} }, { sinceFeatured: 0 }, WCAT);
    const bNames = wb({ guarantee: WG({ pityNames: ['nessuno'] }), pool: { mode: 'sets', sets: [], names: ['wakka'], featured: [], filter: [] } });
    fN = g.warrantFields(bNames, { pool: {}, pityIds: [] }, { sinceFeatured: 0 }, WCAT);
  } finally { console.log = olog; }
  check(fU.userWarrantDisplayOfTime === 0 && JSON.stringify(fU.warrantMedalIds) === '[51,71]', `warrantFields senza pool: ids del catalogo dei pityNames (${JSON.stringify(fU)})`);
  check(fN.userWarrantDisplayOfTime === 0 && JSON.stringify(fN.warrantMedalIds) === '[15]', `warrantFields senza pool ne' bersagli: una medaglia del banner (${JSON.stringify(fN)})`);
  check(fE.warrantMedalIds.length > 0 && wlog.some((x) => new RegExp(bNo.rowId).test(x)), `warrantFields pool vuoto: lista non vuota e log (${JSON.stringify(fE)} | ${wlog.join(' | ')})`);
} catch (err) { errors.push(`warrantFields: eccezione ${err.message}`); }

// Task 7: pagine dei Details e Draw Odds con garanzie v3 e potenziamenti
try {
  const g6 = (o = {}) => sb({
    name: 'B0306 sintetico', rarityMix: [[7, 1], [6, 1], [4, 8]], lotCount: 10,
    guarantee: {
      list: ['alpha'], count: 1, slot: 1, pity: 5, every: null,
      slots: [{ kind: 'tier', slot: 0, count: 1, star: 7, names: [], tierMin: null, tierMax: 4 }, { kind: 'list', slot: 1, count: 1, star: 6, names: ['alpha'], tierMin: null, tierMax: null }],
      pityNames: ['hd axel'], pityStar: 7, pitySlot: 0, pityGift: null, erratum: null, source: null, ...(o.guarantee || {}),
    },
    enhance: { preset: [], boosted: [], maxSkill: [], notReproduced: [], ...(o.enhance || {}) },
  });
  const ex6 = { pool: { 7: [1], 6: [2], 4: [3] }, featuredIds: [], listIds: [], listNames: [], featuredNames: [], weighted: [], slotNames: [[], [['alpha', 1, { 6: [2] }]]],
    pityNames: [['hd axel', 1, { 7: [1] }]], pityIds: [1], tiers: new Map(), medalInfo: new Map() };
  const d6 = g.detailPage(g6(), ex6, medalNames, sctx);
  check(d6.includes('1x 7★ Tier 4 or lower'), 'T7: riga slot Tier');
  check(d6.includes('1x one of the listed Medals (6★)'), 'T7: riga slot lista');
  check(d6.includes('Alpha (7★) guaranteed within 5 draws (original)'), `T7: riga pity v3 (${d6.replace(/<[^>]+>/g, ' ').slice(0, 600)})`);
  check(!d6.includes('not reproduced yet'), 'T7: pity v3 con bersagli non e NOT_REPRODUCED (ex.pityNames)');
  const dNo = g.detailPage(g6(), { ...ex6, pityNames: [], pityIds: [] }, medalNames, sctx);
  check(dNo.includes('This guarantee is not reproduced yet.'), 'T7: pity v3 senza bersagli alla data: non riprodotta');
  const dOld = g.detailPage(bA, { ...exA, featuredNames: [] }, medalNames, sctx);
  check(dOld.includes('This guarantee is not reproduced yet.'), 'T7: percorso vecchio senza slots invariato');
  const dBs = g.detailPage(g6({ enhance: { boosted: [{ on: { names: ['alpha'] }, str: 1000, def: 1000, chance: 'small' }] } }), ex6, medalNames, sctx);
  check(dBs.includes('Small chance of a boosted version (+1000 STR, +1000 DEF): 5% per eligible Medal (reconstructed)'), 'T7: boosted small con nomi');
  const dBt = g.detailPage(g6({ enhance: { boosted: [{ on: { star: 7, tierMin: 1, tierMax: 4 }, str: 1000, def: 1000, chance: 'small' }] } }), ex6, medalNames, sctx);
  check(dBt.includes('Small chance of a boosted version (+1000 STR, +1000 DEF, reconstructed): 5% per eligible Medal (reconstructed)'), 'T7: boosted a Tier con valori ricostruiti');
  const dBg = g.detailPage(g6({ enhance: { boosted: [{ on: { slots: [0] }, str: 2000, def: 0, chance: 'guaranteed' }] } }), ex6, medalNames, sctx);
  check(dBg.includes('boosted version guaranteed (+2000 STR)'), 'T7: boosted garantita');
  const dPs = g.detailPage(g6({ enhance: { preset: [{ on: { slots: [0] }, dots: 'max', guilt: 'max' }] } }), ex6, medalNames, sctx);
  check(dPs.includes('comes with its Special Attack Bonus maxed (original)'), 'T7: preset');
  // with presets listed and a 7-star slot, the line of the general rule (I-577) at any date; without presets no line
  check(dPs.includes('Any 7★ Medal: comes with its Special Attack Bonus maxed (original)'), 'T7: general 7-star line next to the presets');
  check(!/Any 7★ Medal/.test(g.detailPage(g6(), ex6, medalNames, sctx)), 'T7: no general 7-star line without presets');
  const dMs = g.detailPage(g6({ enhance: { maxSkill: [{ on: { names: ['zexion [+]'] }, skills: ['paralysis+ ii max'] }] } }), ex6, medalNames, sctx);
  check(/Max-level Skill/.test(dMs) && dMs.includes('Zexion [+]'), 'T7: maxSkill');
  const dEr = g.detailPage(g6({ guarantee: { erratum: 'Original text: <b>5 draws</b>' } }), ex6, medalNames, sctx);
  check(/<div class="box">[^]*Original text: &lt;b&gt;5 draws&lt;\/b&gt;/.test(dEr), 'T7: erratum in un riquadro (escape)');
  // slot Trait con la Trait Medal (I-084 parte B): nome e medaglia associata; senza numero noto il ripiego
  const trSlot = (names) => g6({ guarantee: { slots: [{ kind: 'trait', slot: 1, count: 1, star: 6, names, tierMin: null, tierMax: null }] } });
  const dTr = g.detailPage(trSlot(['trait medal #1']), { ...ex6, slotNames: [[['trait medal #1', 1, { 6: [9000001] }]]] }, medalNames, sctx);
  check(dTr.includes('1x Trait Medal #1 (6★, for Illustrated KH Riku [EX])'), `T7: riga slot Trait Medal #1 (${(dTr.match(/1x Trait[^<]*/) || [])[0]})`);
  check(g.detailPage(trSlot([]), ex6, medalNames, sctx).includes('1x Trait Medal (6★)'), 'T7: riga slot Trait senza numero');
  const dUnk = g.detailPage(trSlot(['trait medal #999']), ex6, medalNames, sctx);
  check(dUnk.includes('1x Trait Medal (6★)') && !dUnk.includes('Trait Medal #999'), 'T7: Trait Medal senza riga nel master: niente promessa del numero');
  const opTr = g.oddsPage([{ banner: trSlot(['trait medal #1']), ex: { ...ex6, slotNames: [[['trait medal #1', 1, { 6: [9000001] }]]] }, medalNames }]);
  check(opTr.includes('Trait Medal #1 (for Illustrated KH Riku [EX])'), 'T7: Draw Odds dello slot Trait Medal #1');
  for (const [k, t] of [['trait', 'Trait Medal: not reproduced where the Medal it belongs to is unknown'], ['skill', 'max-level Skill'], ['epic', 'Epic'], ['pity', 'Pity Medal'], ['traitSlots', 'Trait'], ['imitation', 'Imitation Medal']]) {
    const dn = g.detailPage(g6({ enhance: { notReproduced: [k] } }), ex6, medalNames, sctx);
    check(dn.includes(t), `T7: notReproduced ${k}`);
  }
  const dGift = g.detailPage(g6({ guarantee: { pityNames: ['dual meow wow'], pityStar: 4, pityGift: [3, 301684, 1] } }), { ...ex6, pityNames: [], pityIds: [] }, medalNames, sctx);
  check(dGift.includes('Dual Meow Wow') && dGift.includes('is given with the draw within') && !dGift.includes('not reproduced yet'), 'T7: pityGift con l\'estrazione (I-537)');
  const op6 = g.oddsPage([{ banner: g6(), ex: ex6, medalNames }]);
  check(op6.includes('Tier 4 or lower') && op6.includes('one of the listed Medals'), `T7: odds con kind (${op6.replace(/<[^>]+>/g, ' ').slice(0, 400)})`);
  // fix 1: escape, nomi del master, boosted garantita a Tier
  const mn = new Map([[1, 'Tifa & <Aerith>']]);
  const exAmp = { ...ex6, pityNames: [['tifa & aerith', 1, { 7: [1] }]], pityIds: [1], medalInfo: new Map([[1, { name: 'tifa & aerith', rare: 7 }]]) };
  const gAmp = g6({ guarantee: { pityNames: ['tifa & aerith'] }, enhance: { boosted: [{ on: { names: ['tifa & aerith'] }, str: 1000, def: 1000, chance: 'small' }] } });
  const dAmp = g.detailPage(gAmp, exAmp, mn, sctx);
  check(dAmp.includes('Tifa &amp; &lt;Aerith&gt; (7★) guaranteed within 5 draws') && !dAmp.includes('<Aerith>'), 'T7 fix1: pity con & e < escapata, nome dal master');
  check(dAmp.includes('Tifa &amp; &lt;Aerith&gt;: Small chance'), 'T7 fix1: nome del master anche nei potenziamenti');
  const oAmp = g.oddsPage([{ banner: gAmp, ex: exAmp, medalNames: mn }]);
  check(oAmp.includes('Tifa &amp; &lt;Aerith&gt; (7★) guaranteed') && !oAmp.includes('<Aerith>'), 'T7 fix1: odds escapata');
  const dFb = g.detailPage(gAmp, exAmp, new Map(), sctx);
  check(dFb.includes('Tifa &amp; Aerith (7★) guaranteed'), 'T7 fix1: senza id risolto niceName');
  const dBtg = g.detailPage(g6({ enhance: { boosted: [{ on: { star: 7, tierMin: 1, tierMax: 4 }, str: 1000, def: 1000, chance: 'guaranteed' }] } }), ex6, medalNames, sctx);
  check(dBtg.includes('boosted version guaranteed (+1000 STR, +1000 DEF, reconstructed)') && dBtg.includes('7★ Tier 1-4 Medals'), 'T7 fix1: boosted garantita a Tier');
  // 2c, casi singoli: selettore «pity» (preset e abilita' solo sulla copia della pity) e pityMode 'every'
  const gP = g6({ guarantee: { pitySlot: 2, pityStar: 6 }, enhance: { preset: [{ on: { pity: true }, dots: 5, guilt: null }], maxSkill: [{ on: { pity: true }, skills: ['attack boost vi max'] }] } });
  const exP = { ...ex6, pityNames: [['hd axel', 1, { 6: [9] }]], pityIds: [9] };
  const rOn = gd.rollDraw(gP, exP, () => 0.5, { draws: 4, sinceFeatured: 4 });
  check(rOn.pityFired && rOn.medalIds[2] === 9 && rOn.extras[2].preset?.dots === 5 && rOn.extras[2].skills?.[0] === 'attack boost vi max'
    && rOn.extras.every((x, i) => i === 2 || (!x.preset && !x.skills)), `pity: 5 pallini e abilita' solo sullo slot della pity (${JSON.stringify(rOn.extras)})`);
  const rOff = gd.rollDraw(gP, exP, () => 0.5, { draws: 0, sinceFeatured: 0 });
  check(!rOff.pityFired && rOff.extras.every((x) => !x.preset && !x.skills), 'pity: senza pity nessun potenziamento «pity»');
  check(g.detailPage(gP, exP, medalNames, sctx).includes('Guaranteed Medal (pity): comes with 5 Special Attack dots (original)'), 'pity: riga dei Details');
  // bersaglio uscito da solo (slot 0 7★ = id 1 = pityIds): azzera la pity normale, non quella «every»
  const exE = { ...ex6, pityIds: [1] };
  const rN = gd.rollDraw(g6(), exE, () => 0.5, { draws: 0, sinceFeatured: 0 });
  const rE = gd.rollDraw(g6({ guarantee: { pityMode: 'every' } }), exE, () => 0.5, { draws: 0, sinceFeatured: 0 });
  check(rN.medalIds[0] === 1 && rN.featured && !rE.featured && !rE.pityFired, `every: il bersaglio uscito da solo non azzera il contatore (${rN.featured}/${rE.featured})`);
  check(gd.rollDraw(g6({ guarantee: { pityMode: 'every' } }), exE, () => 0.5, { draws: 4, sinceFeatured: 4 }).featured, 'every: la pity scattata azzera il contatore');
  check(g.detailPage(g6({ guarantee: { pityMode: 'every' } }), ex6, medalNames, sctx).includes('guaranteed every 5 draws (original): the count does not restart'), 'every: riga dei Details');
} catch (err) { errors.push(`T7: eccezione ${err.stack}`); }

// conto alla rovescia dello Shop (shopLeaveWeeks): la settimana in cui la rotazione toglie il banner, sul catalogo vero
try {
  const cat = require('./game_data/gacha_catalog.json'), sizes = new Set([1, 3, 10]), show = new Set();
  let seen = 0;
  for (const q of [200, 525]) {
    const rot = { day: gd.storyDay(cat, q), week: 1000 };
    for (const week of [1000, 1001, 1002]) {
      const m = g.shopLeaveWeeks(cat, { storyQuest: q, week, rot, sizes, show });
      const shopAt = (w) => { const x = gd.shopWindow(cat, q, w, rot); return g.shopBanners(cat.banners, { storyQuest: q, storyDay: x.from, shopFrom: x.from, shopTo: x.to, sizes, show }).map((b) => b.drawMedalTypeId); };
      for (const [id, w] of m) {
        seen++;
        check(w > week && shopAt(week).includes(id) && !shopAt(w).includes(id), `shopLeaveWeeks ${q}/${week}: ${id} esce alla settimana ${w}`);
        for (let j = week + 1; j < w; j++) check(shopAt(j).includes(id), `shopLeaveWeeks ${q}/${week}: ${id} presente fino a ${w}`);
      }
    }
  }
  check(seen > 0, 'shopLeaveWeeks: almeno un conto alla rovescia');
  // I-536: the week each banner of the period comes (back) to the Shop: absent now and in every week before, listed in that one
  let back = 0, full = 0;
  for (const q of [100, 201, 260, 400, 560, 700, 900]) {
    const week = 2900, w0 = gd.shopWindow(cat, q, week, null), rot = { day: w0.day, week };
    const at = (w) => { const x = gd.shopWindow(cat, q, w, rot); return g.shopBanners(cat.banners, { storyQuest: q, storyDay: x.from, shopFrom: x.from, shopTo: x.to, sizes, show }).map((b) => b.drawMedalTypeId); };
    const m = g.shopReturnWeeks(cat, { storyQuest: q, week, rot, sizes, show });
    for (const b of cat.banners) {
      const id = b.drawMedalTypeId, w = m.get(id);
      let first; for (let j = 1; j < w0.n && first === undefined; j++) if (at(week + j).includes(id)) first = week + j;
      if (at(week).includes(id)) check(w === undefined, `shopReturnWeeks ${q}: ${id} is in the Shop now`);
      else check(w === first, `shopReturnWeeks ${q}: ${id} ${w} != ${first}`);
      if (w !== undefined) back++;
    }
  }
  check(back > 0, 'shopReturnWeeks: some banner comes back');
  check(g.shopLeaveWeeks(cat, { storyQuest: 200, week: 1000, rot: { day: gd.storyDay(cat, 200), week: 1000 }, sizes, show }).size === 0, 'shopLeaveWeeks: banner presenti in tutte le settimane senza conto');
} catch (err) { errors.push(`shopLeaveWeeks: eccezione ${err.stack}`); }

// conto alla rovescia ai margini di una stagione: ogni settimana simulata usa le stagionali attive a quella settimana (seasonalAt)
try {
  const cat = { story: [[1, 525, '2016-12-08'], [526, 600, '2017-01-05']] }; // 4 settimane di rotazione (12-08 .. 12-29)
  const rot = { day: '2016-12-08', week: 1000 }, wk = (w) => clock.weekStartOf(w);
  const fill = (n) => Array.from({ length: n }, (_, i) => mk({ unlockQuest: 200, start: `2016-12-${String(2 + i % 5).padStart(2, '0')}`, end: '2017-01-04' }));
  const sea = mk({ unlockQuest: 525, start: '2015-01-01', end: '2030-01-01' });
  const zeta = mk({ unlockQuest: 200, start: '2016-12-01', end: '2017-01-04' }); // il piu' vecchio: il primo a restare fuori col tetto
  const nuovo = mk({ unlockQuest: 200, start: '2016-12-15', end: '2017-01-04' }); // entra alla seconda settimana
  const base = { storyQuest: 525, week: 1000, rot, sizes, show: new Set() };
  // stagione che finisce la settimana prossima: Shop 20 = stagionale + 19; la settimana dopo entra «nuovo», ma senza stagionale c'e' posto per zeta
  let banners = [...fill(18), zeta, nuovo];
  let m = g.shopLeaveWeeks({ ...cat, banners }, { ...base, seasonal: [sea], seasonalAt: (ms) => (ms < wk(1001) ? [sea] : []) });
  check(!m.has(zeta.drawMedalTypeId), `stagione che finisce: zeta resta (esce ${m.get(zeta.drawMedalTypeId)})`);
  const vecchio = g.shopLeaveWeeks({ ...cat, banners }, { ...base, seasonal: [sea] }); // senza seasonalAt: la stagione resta (comportamento di prima)
  check(vecchio.get(zeta.drawMedalTypeId) === 1001, 'senza seasonalAt: la stagione corrente vale per tutte le settimane');
  check(!m.has(sea.drawMedalTypeId) && !vecchio.has(sea.drawMedalTypeId), 'stagionale fuori dalla mappa');
  // stagione che comincia la settimana prossima: lo Shop e' pieno senza stagionale, la stagionale spinge fuori zeta una settimana prima
  banners = [...fill(18), zeta, mk({ unlockQuest: 200, start: '2016-12-02', end: '2017-01-04' })];
  m = g.shopLeaveWeeks({ ...cat, banners }, { ...base, seasonal: [], seasonalAt: (ms) => (ms >= wk(1001) ? [sea] : []) });
  check(m.get(zeta.drawMedalTypeId) === 1001, `stagione che comincia: zeta esce alla settimana 1001 (${m.get(zeta.drawMedalTypeId)})`);
  check(!g.shopLeaveWeeks({ ...cat, banners }, { ...base, seasonal: [] }).has(zeta.drawMedalTypeId), 'senza stagione: zeta resta');
  check(!m.has(sea.drawMedalTypeId), 'stagionale futura fuori dalla mappa');
} catch (err) { errors.push(`shopLeaveWeeks stagioni: eccezione ${err.stack}`); }

// stagionali e fissato (Shop sp3, spec 4.2/6.2): ordine, doppioni, payType 8, tetto
try {
  const o3 = { storyQuest: 525, storyDay: '2016-12-08', sizes, show: new Set() };
  const rot3 = [mk({ unlockQuest: 525 }), mk({ unlockQuest: 525 }), mk({ unlockQuest: 525 })];
  const ids = (l) => l.map((b) => b.drawMedalTypeId);
  const sea = mk({ unlockQuest: 525, start: '2015-01-01', end: '2030-01-01' }), pin = mk({ unlockQuest: 525 });
  const base = ids(g.shopBanners(rot3, o3));
  check(JSON.stringify(ids(g.shopBanners([...rot3, sea], { ...o3, seasonal: [sea] }))) === JSON.stringify([sea.drawMedalTypeId, ...base]), 'stagionale prima della rotazione');
  check(JSON.stringify(ids(g.shopBanners([...rot3, sea, pin], { ...o3, seasonal: [sea], pinned: pin }))) === JSON.stringify([pin.drawMedalTypeId, sea.drawMedalTypeId, ...base]), 'ordine fissato, stagionale, rotazione (richiesta 20-10)');
  const dup = ids(g.shopBanners([...rot3, sea], { ...o3, seasonal: [sea] })).filter((x) => x === sea.drawMedalTypeId);
  check(dup.length === 1, 'stagionale anche in rotazione: una volta sola');
  const inRot = mk({ unlockQuest: 525 });
  check(ids(g.shopBanners([inRot, ...rot3], { ...o3, seasonal: [inRot] }))[0] === inRot.drawMedalTypeId && ids(g.shopBanners([inRot, ...rot3], { ...o3, seasonal: [inRot], pinned: inRot })).length === 4, 'stagionale/fissato gia in rotazione: nessun doppione');
  const spooky = mk({ unlockQuest: 525, payType: 8, currency: 'spooky' }), draw = mk({ unlockQuest: 525, payType: 8, currency: 'draw' }), holiday = mk({ unlockQuest: 525, payType: 8, currency: 'holiday' });
  let r = ids(g.shopBanners([...rot3, spooky, draw], { ...o3, seasonal: [spooky], pinned: draw }));
  check(r.includes(spooky.drawMedalTypeId) && !r.includes(draw.drawMedalTypeId), 'payType 8: la stagione batte il fissato');
  r = ids(g.shopBanners([...rot3, draw, holiday], { ...o3, pinned: draw }));
  check(r.includes(draw.drawMedalTypeId) && !r.includes(holiday.drawMedalTypeId), 'payType 8: il fissato batte la rotazione');
  // I-389: the seasonal currencies are one wallet, so their Deals may share the Shop; the Draw Ticket stays apart
  r = ids(g.shopBanners([...rot3, spooky, holiday], { ...o3, seasonal: [spooky], pinned: holiday }));
  check(r.includes(spooky.drawMedalTypeId) && r.includes(holiday.drawMedalTypeId), 'payType 8: two seasonal Deals together (one wallet)');
  const many = Array.from({ length: 25 }, () => mk({ unlockQuest: 525 }));
  const s2 = [mk({ unlockQuest: 525 }), mk({ unlockQuest: 525 })], p1 = mk({ unlockQuest: 525 });
  r = g.shopBanners([...many, ...s2, p1], { ...o3, seasonal: s2, pinned: p1 });
  check(r.length === 20 && ids(r).slice(0, 3).join() === [p1.drawMedalTypeId, ...ids(s2)].join(), `tetto 20 con stagionali e fissato (${r.length})`);
  // shopLeaveWeeks ignora stagionali e fissato
  const cat = require('./game_data/gacha_catalog.json'), q = 525, rot = { day: gd.storyDay(cat, q), week: 1000 };
  const lm = g.shopLeaveWeeks(cat, { storyQuest: q, week: 1000, rot, sizes, show: new Set() });
  const [idA, idB] = [...lm.keys()];
  const byId = (id) => cat.banners.find((b) => b.drawMedalTypeId === id);
  if (idA !== undefined && idB !== undefined) {
    const m2 = g.shopLeaveWeeks(cat, { storyQuest: q, week: 1000, rot, sizes, show: new Set(), seasonal: [byId(idA)], pinned: byId(idB) });
    check(!m2.has(idA) && !m2.has(idB), 'shopLeaveWeeks: stagionale e fissato senza conto alla rovescia');
  } else check(false, 'shopLeaveWeeks: servono due banner in uscita per la prova');
  // gachaListData: piastre nell'ordine
  const gl = g.gachaListData([...rot3, sea, pin], { gacha: {} }, { realMs: t0, webBase: '', sizes, ...o3, seasonal: [sea], pinned: pin });
  check(gl.gachaList[1].drawMedalTypeId === pin.drawMedalTypeId && gl.gachaList[2].drawMedalTypeId === sea.drawMedalTypeId, 'gachaListData: fissato e poi stagionale dopo Catalog');
  // il fissato perde la valuta payType 8 contro la stagione (precedenza stagione > fissato) anche se l'ordine lo mette per primo
  const spk = mk({ unlockQuest: 525, payType: 8, currency: 'spooky' }), drw = mk({ unlockQuest: 525, payType: 8, currency: 'draw' });
  check(!ids(g.shopBanners([...rot3, spk, drw], { ...o3, seasonal: [spk], pinned: drw })).includes(drw.drawMedalTypeId), 'fissato: perde contro la stagione con valuta diversa');
  // bollino sulla piastra del fissato: bannerUrl -kept.png, le altre invariate
  const bu = (id) => gl.gachaList.find((x) => x.drawMedalTypeId === id).bannerUrl;
  check(bu(pin.drawMedalTypeId) === `/web/gacha/img/${pin.drawMedalTypeId}-kept${g.KEPT_STYLE}.png` && bu(sea.drawMedalTypeId) === `/web/gacha/img/${sea.drawMedalTypeId}.png` && bu(rot3[0].drawMedalTypeId).endsWith(`${rot3[0].drawMedalTypeId}.png`) && !bu(rot3[0].drawMedalTypeId).includes('-kept'), 'piastra del fissato: bannerUrl -kept<stile>');
  check(g.KEPT_STYLE >= 2 && !/-kept\.png/.test(bu(pin.drawMedalTypeId)), 'piastra del fissato: URL con versione di stile (niente cache vecchia)');
  { // I-542: a seasonal ticket deal has its labelled picture; the ordinary Draw Ticket does not
    const url = (b) => g.gachaListData([b], { gacha: {} }, { realMs: t0, webBase: '', sizes, ...o3, seasonal: [] }).gachaList.find((x) => x.drawMedalTypeId === b.drawMedalTypeId).bannerUrl;
    check(url(spk).endsWith(`/${spk.drawMedalTypeId}-v${g.TICKET_LABEL_STYLE}.png`) && url(drw).endsWith(`/${drw.drawMedalTypeId}.png`), 'ticket label: versioned picture only on the seasonal deals');
  }
  check(!g.gachaListData([...rot3, sea], { gacha: {} }, { realMs: t0, webBase: '', sizes, ...o3, seasonal: [sea] }).gachaList.some((x) => x.bannerUrl.includes('-kept')), 'senza fissato: nessun -kept');
} catch (err) { errors.push(`stagionali: eccezione ${err.stack}`); }


// banner fissato (sp3 6): fissabilita', stato, pagine
try {
  const pc = { storyQuest: 300, sizes, show: new Set(), periodStart: '2016-06-01' };
  const old = (o) => mk({ unlockQuest: 200, start: '2016-05-01', end: '2016-05-30', ...o });
  const okb = old({ prices: [0, 3000] });
  check(g.pinnable(okb, pc) === true, 'pinnable: [0,3000] di un periodo passato');
  check(g.pinnable({ ...okb, vipDraw: true }, pc) === true, 'pinnable: VIP Draw fissabile come le altre (I-134)');
  check(g.pinnable(old({ prices: [0], vipFree: true, vipDraw: true }), pc) === true, 'pinnable: Free Deal VIP fissabile (limite giornaliero condiviso)');
  const seasonOf = require('./gacha-seasons').seasonOf;
  const seaRow = require('./game_data/gacha_catalog.json').banners.find((b) => seasonOf(b));
  const bad = {
    bloccato: old({ unlockQuest: 400 }), futuro: old({ start: '2016-07-01', end: '2016-07-30' }), 'periodo attuale': old({ end: '2016-06-15' }),
    'prices [0]': old({ prices: [0] }), 'prices [1]': old({ prices: [1] }),
    'Free Jewels Draw': old({ name: 'Free Jewels Draw' }), stagionale: old({ rowId: seaRow ? seaRow.rowId : 'B0057' }),
    catalogOnly: old({ catalogOnly: 'VIP_TWIN' }), dimensione: old({ lotCount: 5 }),
  };
  check(!!seaRow, 'fissato: il catalogo generato ha un banner stagionale per la prova');
  for (const [k, b] of Object.entries(bad)) check(g.pinnable(b, pc) === false, `pinnable: ${k} non fissabile`);
  check(g.pinnable(okb, { ...pc, periodStart: undefined }) === false, 'pinnable: senza periodStart no');
  check(g.isFreeLike(old({ prices: [0, 1] })) && !g.isFreeLike(okb) && g.isFreeLike(old({ name: 'Free Deal' })) && !g.isFreeLike(old({ name: 'Freedom Draw' })), 'isFreeLike');
  const pb = [okb, old({ prices: [3000] })];
  check(g.pinnedBanner(pb, { gacha: { pinned: 'B9999' } }, pc) === null, 'pinnedBanner: rowId inesistente');
  check(g.pinnedBanner(pb, { gacha: {} }, pc) === null && g.pinnedBanner(pb, {}, pc) === null, 'pinnedBanner: niente fissato');
  check(g.pinnedBanner(pb, { gacha: { pinned: okb.rowId } }, pc) === okb, 'pinnedBanner: fissabile');
  const pl2 = { gacha: { pinned: okb.rowId } };
  check(g.pinnedBanner(pb, pl2, { ...pc, periodStart: '2016-05-10' }) === null, 'pinnedBanner: non piu fissabile -> null');
  check(pl2.gacha.pinned === okb.rowId, 'pinnedBanner: il campo resta nel salvataggio');
  // stato
  check(JSON.stringify(g.stateOf(okb, { ...sctx, ...pc, pinnedRowId: okb.rowId })) === '{"key":"pinned","text":"📌 Kept in the Shop"}', 'stato pinned');
  // I-561: a kept Draw Ticket banner waits while the season's own ticket Deals are listed (one payType 8 balance in the client)
  {
    const kt = { ...okb, payType: 8, currency: 'draw' }, hol = { ...okb, rowId: 'B0758', drawMedalTypeId: 10758, payType: 8, currency: 'holiday' };
    const wx = { ...sctx, ...pc, pinnedRowId: kt.rowId, seasonal: [hol], seasonEnds: new Map([[10758, Date.UTC(2027, 0, 6, 23, 59, 59, 999)]]) };
    check(g.pinWaitsUntil(kt, wx) === Date.UTC(2027, 0, 6, 23, 59, 59, 999), 'kept ticket banner: waits for the end of the season');
    check(g.stateOf(kt, wx).key === 'pinned' && g.stateOf(kt, wx).text === '📌 Kept: in the Shop after January 6', `kept ticket banner: state ${g.stateOf(kt, wx).text}`);
    check(/after January 6/.test(g.pinNote(kt, wx)) && /Holiday Draw Tickets/.test(g.pinNote(kt, wx)), 'kept ticket banner: the message says when and why');
    // the catalog's «In the Shop now» filter leaves it out (it counts as «Unlocked, not in the Shop now»)
    const waiting = g.catalogPage([kt], wx), kept = g.catalogPage([okb], { ...wx, pinnedRowId: okb.rowId });
    check(/<div class="b pinned" [^>]*data-state="pinned"[^>]* data-wait="1"/.test(waiting) && !/<div class="b [^>]*data-wait/.test(kept), 'kept ticket banner: marked as waiting in the catalog');
    const src = /var SHOW=.*/.exec(waiting)[0] + (/function shownAs.*/.exec(waiting) || ['function shownAs(r){return r.st;}'])[0];
    const inNow = (r) => new Function('r', `${src};return !!SHOW.now[shownAs(r)];`)(r);
    check(!inNow({ st: 'pinned', wait: true }) && inNow({ st: 'pinned', wait: false }) && inNow({ st: 'now' }), 'kept ticket banner: not in «In the Shop now»');
    check(g.pinWaitsUntil(okb, wx) === null && g.pinNote(okb, wx) === null, 'kept Jewel banner: no wait');
    check(g.pinWaitsUntil(kt, { ...wx, seasonal: [{ ...hol, payType: 1, currency: 'jewel' }] }) === null, 'season without ticket Deals: no wait');
    check(g.pinWaitsUntil({ ...kt, currency: 'spooky' }, wx) === null, 'same seasonal wallet: no wait');
  }
  check(g.stateOf(okb, { ...sctx, ...pc }).text === 'Not in the Shop now — can be kept in the Shop', 'stato later fissabile');
  check(g.stateOf(bad['prices [0]'], { ...sctx, ...pc }).text === 'Not in the Shop now', 'stato later non fissabile');
  // pagine
  const dctx = { ...sctx, ...pc, skillNames: new Set(), fromCatalog: true };
  const dk = g.detailPage(okb, undefined, medalNames, dctx);
  check(dk.includes('<img class="ic" src="/web/special/icon/pin.png" alt="">Keep in the Shop') && dk.includes(`/web/gacha/pin/${okb.drawMedalTypeId}`) && dk.includes('Pinned!') && dk.includes('Leave and re-enter the Shop to see it.') && dk.includes('class="pinmsg"') && dk.includes('scrollIntoView'), 'dettagli: pulsante Keep e riquadro di conferma');
  check(!dk.includes('Replaces:'), 'dettagli: niente Replaces senza fissato');
  const dk2 = g.detailPage(okb, undefined, medalNames, { ...dctx, pinnedRowId: 'B1', pinnedName: 'Old <i>one</i>' });
  check(dk2.includes('Replaces: Old &lt;i&gt;one&lt;/i&gt;'), 'dettagli: Replaces con nome');
  const dr = g.detailPage(okb, undefined, medalNames, { ...dctx, pinnedRowId: okb.rowId });
  check(dr.includes('Remove from the Shop') && dr.includes('/web/gacha/unpin') && dr.includes('Removed.') && dr.includes('Leave and re-enter the Shop.') && dr.includes('pinmsg off') && !dr.includes('>📌 Keep in the Shop</a>'), 'dettagli: Remove');
  check(!g.detailPage(okb, undefined, medalNames, { ...dctx, fromCatalog: false }).includes('Keep in the Shop'), 'dettagli: niente pulsante fuori dal Catalog');
check(dk.includes('<a class="pk pkd" id="pinbtn"') && dk.includes('.pk{display:inline-block;margin-top:6px;border:2px solid #ffe08a'), 'details: the keep button of the other detail pages (pk, detail-cards.js KEEP_BTN_CSS) with the shared compact class on phones (DETAIL_KEEP)');
  check(!g.detailPage(bad['prices [0]'], undefined, medalNames, dctx).includes('Keep in the Shop'), 'dettagli: niente pulsante se non fissabile');
  // verdetti dei Details (finale): stagionale fuori finestra, fissabile passato
  const wk = { day: '2016-06-01', periodEnd: '2016-06-30', from: '2016-06-06', to: '2016-06-12', k: 0, n: 1 };
  const dctx2 = { ...dctx, shopWeek: wk };
  const dSea = g.detailPage({ ...okb, rowId: seaRow.rowId }, undefined, medalNames, dctx2);
  check(/Seasonal banner: it returns to the top of the Shop every year, <b>[A-Z][a-z]+ \d+ – [A-Z][a-z]+ \d+<\/b> \(UTC, real calendar\)/.test(dSea) && !dSea.includes('will not come back') && !dSea.includes('later period'), 'dettagli: stagionale, verdetto stagionale');
  check(dk2.length > 0 && g.detailPage(okb, undefined, medalNames, dctx2).includes('will not come back to the Shop, unless you keep it in the Shop with the button below.'), 'dettagli: passato fissabile dal Catalog');
  check(g.detailPage(okb, undefined, medalNames, { ...dctx2, fromCatalog: false }).includes('unless you keep it in the Shop from the Banner Catalog.'), 'dettagli: passato fissabile fuori dal Catalog');
  check(g.detailPage(bad['prices [0]'], undefined, medalNames, dctx2).includes('will not come back to the Shop. You can still') && !g.detailPage(bad['prices [0]'], undefined, medalNames, dctx2).includes('unless you keep'), 'dettagli: non fissabile senza clausola');
  // «How the Shop works» in short sentences (user 26-11, as the «Your Story is your calendar» notice): the period and its weeks, the
  // week shown now, the Monday switch; a period of one week says so
  const wk4 = { day: '2017-03-09', periodEnd: '2017-04-05', from: '2017-03-09', to: '2017-03-15', k: 0, n: 4, qFrom: 556, qTo: 570 };
  const box = g.detailPage(okb, undefined, medalNames, { ...dctx, shopWeek: wk4 });
  check(box.includes("<b>How the Shop works</b><p>On this server the Shop follows your Story, not today's date: each range of Story Quests matches a period of the original game.</p>")
    && box.includes('<p>You are at Story Quests 556-570 → the original period <b>Mar 9 – Apr 5, 2017</b> (4 weeks), so the Shop offers the banners of those weeks.</p>')
    && box.includes('<p>It shows one week at a time (now <b>Mar 9 – 15, 2017</b>) and moves to the next every Monday (08:00 UTC); after the last week it starts again.</p>')
    && box.includes('<a href="/web/notices#differences-from-the-original-game">«Differences from the original game» notice ›</a>')
    && box.includes('ran <b>before</b> your period'), 'dettagli: How the Shop works spiega il perché, con il link alla notizia');
  check(g.detailPage(okb, undefined, medalNames, dctx2).includes('(1 week), so the Shop offers the banners of those weeks.</p><p>The Shop shows that week until your Story reaches the next period.</p>'), 'dettagli: periodo di una settimana');
  check(g.spanDays('2016-12-29', '2017-01-04') === 'Dec 29, 2016 – Jan 4, 2017' && g.spanDays('2017-03-09', '2017-03-09') === 'Mar 9, 2017', 'spanDays');
} catch (err) { errors.push(`fissato: eccezione ${err.stack}`); }

// ricerca per medaglia (sp3 7.1, I-150): nomi per banner -> ids dei banner
try {
  const bA = mk({ name: 'A' }), bB = mk({ name: 'B' }), bC = mk({ name: 'C' });
  const entries = [{ banner: bA, names: ['HD Roxas', 'Sora'] }, { banner: bB, names: ['Roxas [+]'] }, { banner: bC, names: ['Xion', 'SN++  -  Master   Eraqus'] }];
  const ids = (s) => [...s].sort((a, b) => a - b);
  const both = ids([bA.drawMedalTypeId, bB.drawMedalTypeId]);
  check(JSON.stringify(ids(g.medalSearch(entries, 'roxas'))) === JSON.stringify(both), 'medalSearch: roxas trova HD Roxas e Roxas [+], non Xion');
  check(JSON.stringify(ids(g.medalSearch(entries, ' RoXaS '))) === JSON.stringify(both), 'medalSearch: maiuscole e spazi ai bordi');
  check(g.medalSearch(entries, '').size === 3 && g.medalSearch(entries, '   ').size === 3, 'medalSearch: q vuota = tutti');
  check(g.medalSearch(entries, 'master eraqus').has(bC.drawMedalTypeId) && g.medalSearch(entries, 'sn++ - master').size === 1, 'medalSearch: spazi multipli ridotti');
  check(g.medalSearch(entries, 'hd rox').size === 1 && g.medalSearch(entries, 'nessuna').size === 0, 'medalSearch: per parte del nome, nessun risultato');
  check(g.medalSearch([{ banner: bA, names: [] }], 'x').size === 0, 'medalSearch: banner senza nomi');
} catch (err) { errors.push(`ricerca: eccezione ${err.stack}`); }

// Catalog: schede per anno di gioco e pannello Filters (sp3 7.1-7.2)
try {
  const gy = (d) => g.gameYearOf(d);
  check(gy('2016-04-07') === 0 && gy('2017-04-06') === 0 && gy('2017-04-07') === 1, `gameYearOf: confine del primo anniversario (${gy('2016-04-07')},${gy('2017-04-06')},${gy('2017-04-07')})`);
  check(gy('2020-04-06') === 3 && gy('2020-04-07') === 4 && gy('2021-04-06') === 4 && gy('2021-04-07') === 5 && gy('2021-09-30') === 5, 'gameYearOf: Year 4/5 e Final months');
  check(gy('2016-01-01') === 0 && gy('2030-01-01') === 5, 'gameYearOf: fuori intervallo -> 0 / 5');
  const pg = (o) => g.payGroupOf(mk(o));
  check(pg({ payType: 1 }) === 'jewel' && pg({ payType: 7, currency: 'platinum' }) === 'platinum', 'payGroupOf: jewel, platinum');
  check(pg({ payType: 8, currency: 'draw' }) === 'draw', 'payGroupOf: Draw Ticket');
  check(['spooky', 'holiday', 'moogle'].every((c) => pg({ payType: 8, currency: c }) === 'seasonal'), 'payGroupOf: stagionali');
  check(pg({ payType: 9 }) === 'points', 'payGroupOf: Draw Points (I-547)');
  // PvP tickets (PvP Part 6): their own groups and icons
  check([4, 5, 6].map((p) => pg({ payType: p })).join() === 'bronze,silver,gold', 'payGroupOf: PvP tickets');
  check(g.isVip(mk({ flags: ['DAY_LIMITED', 'VIP'] })) && !g.isVip(mk({ flags: [] })) && !g.isVip(mk({ flags: undefined })), 'isVip: flag VIP');
  // pagina sintetica: un banner per anno piu' uno stagionale VIP e uno solo catalogo
  const yb = [sb({ start: '2016-04-07', name: 'Launch' }), sb({ start: '2017-04-07', name: 'Y2', unlockQuest: 999 }), sb({ start: '2018-05-01', payType: 8, currency: 'spooky' }),
    sb({ start: '2019-06-01', flags: ['VIP'] }), sb({ start: '2020-04-07', payType: 7, currency: 'platinum' }), sb({ start: '2021-04-07', catalogOnly: 'VIP_TWIN' }), sb({ start: '2016-12-01', payType: 9, currency: 'points' })];
  const yp = g.catalogPage(yb, { ...sctx, storyQuest: 525 });
  check(/<button type="button" class="tab on" data-y="all">/.test(yp) && (yp.match(/class="tab on"/g) || []).length === 1 && !yp.includes('class="here"'), 'catalogo: All years aperto, nessun segnaposto senza posizione');
  const yh = g.catalogPage(yb, { ...sctx, storyQuest: 525, shopFrom: '2019-06-03', shopTo: '2019-06-09' });
  check((yh.match(/class="here"/g) || []).length === 1 && /data-y="3"><span class="here"><span class="hc" title="Your Story is in this year"/.test(yh) && !/data-y="all"><span class="here"/.test(yh), 'catalogo: tag «Your Story is in this year» sull anno 4 soltanto');
  check((yh.match(/Your Story progress is here<\/span><\/span><b>/g) || []).length === 1 && !yh.includes('You are here') && !yh.includes('.here:before') && /\.tab \.here\{[^}]*inset 0 -3px 0 #f07800/.test(yh) && /\.hc\{[^}]*linear-gradient\(#ffb02e,#f07800\)/.test(yh), 'catalogo: testo esatto del tag + riga arancione, vecchia cornice/didascalia assenti');
  check(yh.includes('@media (max-width:900px) and (max-height:480px),(max-width:900px) and (min-height:481px){.tab:nth-last-child(-n+2) .here .hc{left:auto;right:0;'), 'catalogo: su telefono il tag degli ultimi tab ancorato a destra, mai fuori schermo');
  for (const t of ['All years', 'Launch year', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Final months']) check(yp.includes(`<b>${t}</b>`), `catalogo: scheda ${t}`);
  check(yp.includes('GAME YEAR <span>— each year runs from one anniversary (April 7) to the next</span>'), 'catalogo: titolo GAME YEAR');
  for (const t of ['⚙ Filters', 'FIND A MEDAL', 'Shows the banners where this Medal can be drawn.', 'PAID WITH', 'alt="">Jewels<', 'alt="">Platinum Ticket<', 'alt="">Draw Ticket<',
    'alt="">Seasonal tickets<', 'alt="">VIP<', 'alt="">Draw Points<', '>SHOW<', '>All banners<', '▶ In the Shop now', 'Unlocked, not in the Shop now', '🔒 Still locked', 'Reset filters', 'Show 7 banners', 'Clear all']) {
    check(yp.includes(t), `catalogo: testo «${t}»`);
  }
  check(!yp.includes('BANNER TYPE') && g.catalogPage(yb, { ...sctx, storyQuest: 525, spirit: true }).includes('<h4>BANNER TYPE</h4>'), 'catalogo: BANNER TYPE solo con ctx.spirit');
  check(g.KIND_OPTS.map((o) => o[0]).join() === 'all,medal,spirit', 'catalogo: opzioni BANNER TYPE');
  check(yp.includes("kind:attr(el,'data-kind')||'medal'") && yp.includes("if(s.kind!=='all'&&r.kind!==s.kind)return false;"), 'catalogo: filtro kind nel JS');
  check(yp.includes('"/web/gacha/unpin"+p'), 'catalogo: khuxSet con le rotte pet per data-k="pet"');
  check(yp.includes('/web/gacha/search?q=') && yp.includes('encodeURIComponent(') && yp.includes('Searching…'), 'catalogo: ricerca con encodeURIComponent e «Searching…»');
  const rows = [...yp.matchAll(/<div class="b [^"]*" id="c(\d+)" data-year="(\d)" data-pay="(\w+)" data-vip="([01])" data-free="[01]" data-coin="[01]" data-state="(\w+)" data-kind="medal" data-href="\/web\/gacha\/detail\/\d+\?from=catalog">/g)];
  check(rows.length === yb.length, `catalogo: data-* su ogni banner (${rows.length})`);
  const row = (b) => rows.find((r) => Number(r[1]) === b.drawMedalTypeId) || [];
  check(yp.includes("querySelectorAll('.cat .b'),function(el){el.onclick=") && yp.includes("if(t.tagName==='A'||t.tagName==='BUTTON'"), 'catalogo: tutta la riga apre i dettagli (come Raid / Event Catalog)');
  check(row(yb[0])[2] === '0' && row(yb[1])[2] === '1' && row(yb[5])[2] === '5', 'catalogo: data-year');
  check(row(yb[2])[3] === 'seasonal' && row(yb[4])[3] === 'platinum' && row(yb[6])[3] === 'points' && row(yb[3])[4] === '1' && row(yb[0])[4] === '0', 'catalogo: data-pay e data-vip');
  check(row(yb[1])[5] === 'locked' && row(yb[5])[5] === 'catalog' && row(yb[0])[5] === 'later', 'catalogo: data-state');
  check(yp.includes(`href="/web/gacha/detail/${yb[0].drawMedalTypeId}?from=catalog"`), 'catalogo: link ai dettagli con from=catalog');
  const counts = (html) => Object.fromEntries([...html.matchAll(/data-y="(\w+)"><b>[^<]+<\/b><small>[^<]*<\/small><span class="c" id="yc\w+">(\d+)<\/span>/g)].map((m) => [m[1], Number(m[2])]));
  const yc = counts(yp);
  check(JSON.stringify(yc) === '{"0":2,"1":1,"2":1,"3":1,"4":1,"5":1,"all":7}', `catalogo: conteggi per anno ${JSON.stringify(yc)}`);
  // catalogo vero: i conteggi per anno sommano al totale
  const real = require('./game_data/gacha_catalog.json').banners;
  const rc = counts(g.catalogPage(real, { ...sctx, storyQuest: 525 }));
  const sum = [0, 1, 2, 3, 4, 5].reduce((s, i) => s + (rc[i] || 0), 0);
  check(rc.all === real.length && sum === real.length, `catalogo vero: anni ${JSON.stringify(rc)} sommano a ${real.length}`);
  // schede vuote nascoste (richiesta 20-10): senza banner in un anno la scheda non c'e'; con tutti i filtri a parte
  const only = g.catalogPage([yb[0], yb[1]], { ...sctx, storyQuest: 525 });
  check(only.includes('<b>Launch year</b>') && only.includes('<b>Year 2</b>') && !only.includes('<b>Final months</b>') && !only.includes('<b>Year 3</b>') && only.includes('<b>All years</b>'), 'catalogo: scheda senza banner nascosta');
  check(g.catalogPage(real, { ...sctx, storyQuest: 525 }).includes('<b>Final months</b>') === (rc[5] > 0), 'catalogo vero: Final months solo se ha banner');
  // pulsanti Keep/Remove sulle righe (richiesta 20-10)
  const pcx = { storyQuest: 300, sizes, show: new Set(), periodStart: '2016-06-01' };
  const o1 = mk({ unlockQuest: 200, start: '2016-05-01', end: '2016-05-30', prices: [0, 3000] }), o2 = mk({ unlockQuest: 200, start: '2016-05-02', end: '2016-05-30', prices: [3000] }), no = mk({ unlockQuest: 200, start: '2016-07-01', end: '2016-07-30' });
  const cp = g.catalogPage([o1, o2, no], { ...sctx, ...pcx, pinnedRowId: o2.rowId });
  const rowHtml = (b) => cp.slice(cp.indexOf(`id="c${b.drawMedalTypeId}"`)).split('<div class="b ')[0];
  // the rows and buttons of the other catalogs (user 26-11): a side bar on every row, the shared Keep / Remove button
  check(cp.includes('.cat .b{border-left:5px solid #5d8aa6;padding-left:10px}') && cp.includes(require('./detail-cards').KEEP_BTN_CSS), 'catalogo: barra laterale e pulsante come gli altri cataloghi');
  check(rowHtml(o1).includes(`data-pin="/web/gacha/pin/${o1.drawMedalTypeId}" data-on="1"><img class="ic" src="/web/special/icon/pin.png" alt="">Keep in the Shop</button>`), 'catalogo: pulsante Keep sulla riga fissabile');
  check(rowHtml(o2).includes('data-pin="/web/gacha/unpin" data-on="0">Remove from the Shop</button>') && rowHtml(o2).includes('📌 Kept in the Shop'), 'catalogo: Remove sulla riga fissata');
  check(!rowHtml(no).includes('class="pk"'), 'catalogo: niente pulsante se non fissabile');
  check(!/<a [^>]*>(?:(?!<\/a>)[\s\S])*class="pk"/.test(cp), 'catalogo: il pulsante non sta dentro un link ai Details');
  check(cp.includes('function khuxPin(') && cp.includes('XMLHttpRequest') && !/=>|\blet\b|\bconst\b|fetch\(/.test(cp.slice(cp.indexOf('var KHUX_PIN'), cp.indexOf('</script>', cp.indexOf('var KHUX_PIN')))), 'catalogo: codice condiviso ES5');
  check(!g.catalogPage([o1], { ...sctx, storyQuest: 300 }).includes('class="pk"'), 'catalogo: senza periodStart niente pulsanti');
  // script inline (Catalog e Details): ES5 puro, niente frecce/let/const/template literal/fetch
  const dkx = g.detailPage(o1, undefined, medalNames, { ...sctx, ...pcx, skillNames: new Set(), fromCatalog: true });
  const inl = [cp, dkx].map((h) => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join(' '));
  for (const code of inl) { check(!/=>|\blet\b|\bconst\b|`|\bfetch\(/.test(code), 'script inline ES5'); try { new Function(code); } catch (e) { check(false, `script inline: sintassi ${e.message}`); } }
} catch (err) { errors.push(`catalogo per anni: eccezione ${err.stack}`); }

// I-151 sul catalogo vero (decisione dell'utente 27-11): B0447 slot 1 = una 6★ Imitation (14 Copy Medal) OPPURE
// Rai/Seifer/Fuu alla loro 7★, scelta uniforme (~18%), pity sui tre alla 5a a 7★; B0678 slot 0 = una 6★ KH III
// (29 nomi), pity alla 3a sui 20 SN-o-superiori con Pierces Defense Boost a 7★. Prima: 7★ al 100% su entrambi.
try {
  const cat = require('./game_data/gacha_catalog.json');
  const info = new Map();
  for (const [n, m] of Object.entries(cat.medals)) for (const [id, st] of m.ids) info.set(id, [n, st]);
  const lcg = (s) => () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const roll = (rid, state, slot, N = 3000) => {
    const b = cat.banners.find((x) => x.rowId === rid), ex = gd.expandPool(b, cat, b.start), rng = lcg(151), out = [];
    for (let k = 0; k < N; k++) out.push(info.get(gd.rollDraw(b, ex, rng, { ...state }).medalIds[slot]));
    return { b, out };
  };
  const THREE = ['illustrated rai', 'illustrated seifer', 'illustrated fuu'];
  const COPY = ['hd naminé', 'key art "sky"', 'key art "bonds"', 'key art "beginning"', 'hd xion', 'hd antiform sora', 'hd vanitas',
    'kh ii naminé', 'hd riku replica', 'beagle boys', 'lion pete', 'phantom', 'illustrated dusk', 'toon naminé'];
  const n447 = roll('B0447', { draws: 0, sinceFeatured: 0 }, 1).out;
  const three = n447.filter(([n]) => THREE.includes(n));
  check(three.every(([, st]) => st === 7) && n447.every(([n, st]) => THREE.includes(n) || (COPY.includes(n) && st === 6)),
    `I-151 B0447 slot 1: solo le 14 Copy 6★ o i tre a 7★ (${[...new Set(n447.map(([n, st]) => `${n} ${st}`))].slice(0, 6).join('; ')})`);
  // I-421: the original [Guaranteed] split of this slot (video 8_QkiRrRzio 17:07) is 6★ 98.2 / 7★ 1.8 (was 3 of 17 names, ~18%)
  check(Math.abs(three.length / n447.length - 0.018) < 0.008, `I-151 B0447 slot 1: i tre circa 1.8% (${(100 * three.length / n447.length).toFixed(1)}%)`);
  check(new Set(n447.filter(([n]) => COPY.includes(n)).map(([n]) => n)).size === 14, `I-151 B0447 slot 1: tutte le 14 Copy escono`);
  const p447 = roll('B0447', { draws: 4, sinceFeatured: 4 }, 1, 300);
  check(p447.b.guarantee.pity === 5 && p447.b.guarantee.pityStar === 7 && p447.b.guarantee.pitySlot === 1 && p447.out.every(([n, st]) => THREE.includes(n) && st === 7),
    `I-151 B0447 pity alla 5a: uno dei tre a 7★ sullo slot 1 (${p447.b.guarantee.pity}/${p447.b.guarantee.pityStar}/${p447.b.guarantee.pitySlot})`);
  const n678 = roll('B0678', { draws: 0, sinceFeatured: 0 }, 0).out;
  // I-421: [Guaranteed A] of the page (video vYq6p3DwqqU): the KH III list slot gives 6★ or 7★ at 50 / 50
  check(n678.every(([n, st]) => /^kh iii /.test(n) && (st === 6 || st === 7)), `I-151 B0678 slot 0: sempre una KH III 6★ o 7★ (${[...new Set(n678.filter(([n, st]) => !/^kh iii /.test(n) || (st !== 6 && st !== 7)).map(([n, st]) => `${n} ${st}`))].slice(0, 4).join('; ')})`);
  check(new Set(n678.map(([n]) => n)).size === 29, `I-151 B0678 slot 0: i 29 nomi KH III (${new Set(n678.map(([n]) => n)).size})`);
  const p678 = roll('B0678', { draws: 2, sinceFeatured: 2 }, 0, 300);
  const g678 = p678.b.guarantee;
  check(g678.pity === 3 && g678.pityStar === 7 && g678.pitySlot === 0 && g678.pityNames.length === 20 && p678.out.every(([n, st]) => g678.pityNames.includes(n) && st === 7),
    `I-151 B0678 pity alla 3a: SN o superiore a 7★ (${g678.pity}/${g678.pityStar}/${g678.pitySlot}/${g678.pityNames.length})`);
  check(roll('B0678', { draws: 1, sinceFeatured: 1 }, 0, 300).out.every(([n]) => /^kh iii /.test(n)), 'I-151 B0678: alla 2a la pity non scatta');
} catch (err) { errors.push(`I-151: eccezione ${err.stack}`); }

// I-419 (tester 10-12, «Holiday Draw Tickets Deal x10»): the SN++ pity targets of the x10 Ticket Deals 2020-21 exist only as 7★
// (mix 5★, pity «(5★)»): they keep their 7★ variant, the pity fires on the due draw and the Details no longer say «not reproduced»
try {
  const cat = gd.loadCatalog(require('path').join(__dirname, 'game_data', 'gacha_catalog.json'));
  let seed = 419;
  const rng = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const DEALS = { B0663: null, B0732: 312035, B0746: 302043, B0759: 302061, B0787: 302083, B0801: 312095 };
  for (const [rid, target] of Object.entries(DEALS)) {
    const b = cat.banners.find((x) => x.rowId === rid);
    if (!b) { errors.push(`I-419 ${rid}: banner assente`); continue; }
    const ex = gd.expandPool(b, cat, b.start), pity = b.guarantee.pity;
    check(ex.pityNames.length > 0 && ex.pityIds.length > 0, `I-419 ${rid}: pity con bersagli (${ex.pityNames.length})`);
    if (target) check(ex.pityIds.includes(target), `I-419 ${rid}: bersaglio ${target} (${ex.pityIds})`);
    const due = Array.from({ length: 50 }, () => gd.rollDraw(b, ex, rng, { draws: pity - 1, sinceFeatured: pity - 1 }));
    check(due.every((r) => r.pityFired && ex.pityIds.includes(r.medalIds[0])), `I-419 ${rid}: alla ${pity}a la pity da' il bersaglio`);
    const early = Array.from({ length: 50 }, () => gd.rollDraw(b, ex, rng, { draws: 0, sinceFeatured: 0 }));
    check(early.every((r) => !r.pityFired), `I-419 ${rid}: prima della scadenza la pity non scatta`);
    const page = g.detailPage(b, ex, new Map(), { storyQuest: 979, storyDay: b.start, sizes: new Set([1, 3, 10]), show: new Set(), shown: new Set() });
    check(!page.includes('not reproduced yet'), `I-419 ${rid}: Details senza «not reproduced»`);
  }
  // the pity rarities of banners whose target has a variant at the banner's stars are unchanged (B0678: 7★ only, as before)
  const b678 = cat.banners.find((x) => x.rowId === 'B0678'), e678 = gd.expandPool(b678, cat, b678.start);
  check(e678.pityNames.every(([, , v]) => Object.keys(v).every((r) => r === '7')), 'I-419: B0678 pity solo 7★ come prima');
} catch (err) { errors.push(`I-419: eccezione ${err.stack}`); }

// I-420 (video tbV9c2gpYKA 1:10-2:20, the in-game Draw Probabilities of the Holiday Draw Tickets Deals): 5★ 50% 6★ 40% 7★ 10%,
// SN++ - Illus. Santa Sora ~10.7 times a normal 7★, Boosted 10%; the other banners keep the reconstructed «one more star» rule
try {
  const cat = gd.loadCatalog(require('path').join(__dirname, 'game_data', 'gacha_catalog.json'));
  let seed = 420;
  const rng = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const rid of ['B0758', 'B0759']) {
    const b = cat.banners.find((x) => x.rowId === rid);
    if (!b) { errors.push(`I-420 ${rid}: banner assente`); continue; }
    check(JSON.stringify(b.rarityOdds) === '[[5,50],[6,40],[7,10]]' && b.boostPct === 10 && /tbV9c2gpYKA/.test(b.oddsSource || ''), `I-420 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    check([5, 6, 7].every((r) => (ex.pool[r] || []).length), `I-420 ${rid}: pool con 5★, 6★ e 7★`);
    check(ex.pool[7].includes(302061) && ex.idWeights && ex.idWeights[302061] === 10.69, `I-420 ${rid}: Santa Sora nel pool 7★ con peso 10.69`);
    const odds = gd.slotOdds(b, ex)[0].map((o) => `${o.rare}:${o.pct}`).join(' ');
    check(odds === '5:50 6:40 7:10', `I-420 ${rid}: slotOdds ${odds}`);
    const n = {}; let tot = 0;
    for (let k = 0; k < 4000; k++) {
      for (const id of gd.rollDraw(b, ex, Math.random, { draws: 0, sinceFeatured: 0 }, {}).medalIds) { const r = ex.medalInfo.get(id).rare; n[r] = (n[r] || 0) + 1; tot++; }
    }
    const pc = (r) => (100 * (n[r] || 0)) / tot;
    check(Math.abs(pc(5) - 50) < 2.5 && Math.abs(pc(6) - 40) < 2.5 && Math.abs(pc(7) - 10) < 1.5, `I-420 ${rid}: distribuzione ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    check(gd.boostChanceOf(b) === 0.1, `I-420 ${rid}: boosted 10%`);
    const page = g.detailPage(b, ex, new Map(), { storyQuest: 979, storyDay: b.start, sizes: new Set([1, 3, 10]), show: new Set(), shown: new Set() });
    check(page.includes('Rarity odds of this draw: original') && !page.includes('Chances of one more star: reconstructed'), `I-420 ${rid}: Details «original»`);
    check(page.includes('10% per eligible Medal (original)'), `I-420 ${rid}: Details boosted 10% original`);
  }
  // the x10 pity: «Get 7★ SN++ - Illus. Santa Sora within 10 draws!» (banner art): pityStar 7
  const b759 = cat.banners.find((x) => x.rowId === 'B0759');
  check(b759.guarantee.pityStar === 7 && b759.guarantee.pity === 10, 'I-420 B0759: pity 10 a 7★');
  // a banner without rarityOdds keeps the reconstructed rule (I-421: B0746 and B0537 deduced, B0578 original now; the
  // Free Jewels Draw B0417 of Nov. 2018 has no evidence)
  const b417 = cat.banners.find((x) => x.rowId === 'B0417'), e417 = gd.expandPool(b417, cat, b417.start);
  check(!b417.rarityOdds && gd.slotOdds(b417, e417)[0].map((o) => `${o.rare}:${o.pct}`).join(' ') === '5:96 6:4', 'I-420 B0417: regola ricostruita invariata');
  check(gd.boostChanceOf(b417) === gd.BOOST_SMALL_CHANCE, 'I-420 B0417: boosted 5% ricostruito');
  // I-421 deduced rules (11-12): A Deals 2019-03..2020-09 5★ slots 30/40/30, B 6★ slots 2020-09.. 70/30,
  // C Deals 2018-05..2019-01 80/10/10, E Free Draws 2019-20 50/40/10; A? (2019-01-12..03-14) stays reconstructed
  for (const [rid, want] of [['B0540', '[[5,30],[6,40],[7,30]]'], ['B0743', '[[6,70],[7,30]]'], ['B0430', '[[5,80],[6,10],[7,10]]'], ['B0680', '[[5,50],[6,40],[7,10]]']]) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(JSON.stringify(b.rarityOdds) === want && b.oddsDeduced === true && b.boostPct === 10 && /rule [ABCE]/.test(b.oddsSource || '') && !!b.oddsNote, `I-421 ${rid}: regola dedotta`);
  }
  check(!cat.banners.find((x) => x.rowId === 'B0449').rarityOdds && !cat.banners.find((x) => x.rowId === 'B0733').rarityOdds, 'I-421: B0449 (Supernova gennaio-febbraio 2019, nessuna pagina) e B0733 senza regola');
  // pagine originali lette 11-12 (video): coppia Supernova VIP 20/20/60 e non VIP 10/20/70, deal 2018 90/10, 7★ 85/10/5
  { const ro = (id) => JSON.stringify(cat.banners.find((x) => x.rowId === id).rarityOdds); check(ro('B0471') === '[[5,60],[6,20],[7,20]]' && ro('B0470') === '[[5,70],[6,20],[7,10]]' && ro('B0279') === '[[5,90],[6,10]]' && ro('B0361') === '[[5,85],[6,10],[7,5]]', 'I-421: pagine originali 2018 / inizio 2019'); }
} catch (err) { errors.push(`I-420: eccezione ${err.stack}`); }

// I-421: Ticket Draw Sept. 2020 (video D7TqRPBGpCI 0:45) original 50/40/10; Imitation Medal Deal May 2020 (video 8_QkiRrRzio
// ~16:25, [General]) original 80/10/10 on the slots that are not guaranteed; the other Ticket Draws / Deals of 2020-21 deduced
try {
  const cat = gd.loadCatalog(require('path').join(__dirname, 'game_data', 'gacha_catalog.json'));
  const page = (b, ex) => g.detailPage(b, ex, new Map(), { storyQuest: 979, storyDay: b.start, sizes: new Set([1, 3, 10]), show: new Set(), shown: new Set() });
  const dist = (b, ex, n = 3000, only = null) => {
    const c = {}; let tot = 0;
    for (let k = 0; k < n; k++) {
      gd.rollDraw(b, ex, Math.random, { draws: 0, sinceFeatured: 0 }, {}).medalIds.forEach((id, i) => {
        if (only && !only(i)) return;
        const r = ex.medalInfo.get(id).rare; c[r] = (c[r] || 0) + 1; tot++;
      });
    }
    return (r) => (100 * (c[r] || 0)) / tot;
  };
  const DED = 'Rarity odds deduced from the Ticket Draws of Sept. 2020 and Holiday 2020 (same format), whose original odds are known.';
  const FEAT = { B0731: 'sn++ - halloween sora', B0732: 'sn++ - halloween sora', B0745: 'sn++ - kh ii king mickey', B0746: 'sn++ - kh ii king mickey',
    B0786: 'sn++ - illus. marluxia', B0787: 'sn++ - illus. marluxia', B0800: 'sn++ - kh iii anti-aqua', B0801: 'sn++ - kh iii anti-aqua' };
  for (const rid of ['B0711', 'B0712', 'B0662', 'B0663', 'B0731', 'B0732', 'B0745', 'B0746', 'B0786', 'B0787', 'B0800', 'B0801']) {
    const b = cat.banners.find((x) => x.rowId === rid);
    if (!b) { errors.push(`I-421 ${rid}: banner assente`); continue; }
    // Spooky Cookies B0731/B0732: own page found (video mxzhlXwxr-M 2:09), original; their featured weight stays deduced
    // Ticket Draw Jan. 2021 B0786/B0787: own page found (video --0rYjTeRO0 88-90 s), original; featured weight stays deduced
    // Ticket Draw May 2020 B0662/B0663: own page found (video R0JCh0OvdZk 478 s), original
    const deduced = !['B0711', 'B0712', 'B0731', 'B0732', 'B0786', 'B0787', 'B0662', 'B0663'].includes(rid);
    const SRC = { B0711: /D7TqRPBGpCI/, B0712: /D7TqRPBGpCI/, B0731: /mxzhlXwxr-M/, B0732: /mxzhlXwxr-M/, B0786: /--0rYjTeRO0/, B0787: /--0rYjTeRO0/,
      B0662: /R0JCh0OvdZk/, B0663: /R0JCh0OvdZk/ };
    check(JSON.stringify(b.rarityOdds) === '[[5,50],[6,40],[7,10]]' && b.boostPct === 10 && !!b.oddsDeduced === deduced
      && (deduced ? /DEDUCED/.test(b.oddsSource) : SRC[rid].test(b.oddsSource)), `I-421 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    check([5, 6, 7].every((r) => (ex.pool[r] || []).length), `I-421 ${rid}: pool con 5★, 6★ e 7★`);
    const fw = FEAT[rid] ? (b.oddsWeights.find(([p]) => p === FEAT[rid]) || [])[1] : null;
    check(FEAT[rid] ? fw === 10.69 && /featured weight deduced from Holiday 2020/.test(b.oddsSource) : !b.oddsWeights.some(([, w]) => w > 1), `I-421 ${rid}: pesi`);
    const pc = dist(b, ex, b.lotCount === 1 ? 20000 : 2000);
    check(Math.abs(pc(5) - 50) < 2.5 && Math.abs(pc(6) - 40) < 2.5 && Math.abs(pc(7) - 10) < 1.5, `I-421 ${rid}: distribuzione ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    const pg = page(b, ex);
    // Moogle Points B0800/B0801: deduced with their own note (the 130-draw count against, and why it is not trusted)
    if (rid === 'B0800' || rid === 'B0801') check(/38\.5 \/ 43\.8 \/ 17\.7/.test(b.oddsNote || '') && /May 2020/.test(b.oddsNote || ''), `I-421 ${rid}: nota del conteggio`);
    check(deduced ? pg.includes(b.oddsNote || DED) && pg.includes('10% per eligible Medal (deduced)') && !pg.includes('Rarity odds of this draw: original')
      : pg.includes('Rarity odds of this draw: original') && pg.includes('10% per eligible Medal (original)'), `I-421 ${rid}: testo Details`);
  }
  // SN Falling Price Deal B0526 (June 2019, video IWWnB1Z-Ta0): [General] 7★ 30 / 6★ 40 / 5★ 30 on the 7 general slots,
  // [Guaranteed A] 7★ 50 / 6★ 50 on the 3 list slots (was: always 7★), the pity (Stoppers 7★ 100%) unchanged
  const b526 = cat.banners.find((x) => x.rowId === 'B0526');
  check(JSON.stringify(b526.rarityOdds) === '[[5,30],[6,40],[7,30]]' && JSON.stringify(b526.listOdds) === '[[6,50],[7,50]]'
    && !b526.oddsDeduced && /IWWnB1Z-Ta0/.test(b526.oddsSource) && /IWWnB1Z-Ta0/.test(b526.listOddsSource), 'I-421 B0526: campi del catalogo');
  const e526 = gd.expandPool(b526, cat, b526.start);
  const pc526 = dist(b526, e526, 3000, (i) => i > 2);
  check(Math.abs(pc526(5) - 30) < 2.5 && Math.abs(pc526(6) - 40) < 2.5 && Math.abs(pc526(7) - 30) < 2.5,
    `I-421 B0526: slot generali ${pc526(5).toFixed(1)}/${pc526(6).toFixed(1)}/${pc526(7).toFixed(1)}`);
  const listNames = new Set(b526.guarantee.slots[0].names);
  let g6 = 0, g7 = 0, gOff = 0;
  for (let k = 0; k < 6000; k++) {
    const ids = gd.rollDraw(b526, e526, Math.random, { draws: 0, sinceFeatured: 0 }, {}).medalIds;
    for (const i of [0, 1, 2]) {
      const m = e526.medalInfo.get(ids[i]);
      if (!listNames.has(m.name)) gOff++;
      if (m.rare === 7) g7++; else if (m.rare === 6) g6++;
    }
  }
  const p526 = (100 * g7) / (g6 + g7);
  check(Math.abs(p526 - 50) < 2.5 && !gOff, `I-421 B0526: slot garantiti 6★ ${(100 - p526).toFixed(1)} / 7★ ${p526.toFixed(1)}, sempre dalla lista`);
  const odds526 = gd.slotOdds(b526, e526)[1];
  check(odds526.length === 2 && odds526.every((o) => o.pct === 50 && o.list), 'I-421 B0526: slotOdds degli slot garantiti');
  const pity526 = gd.rollDraw(b526, e526, Math.random, { draws: 2, sinceFeatured: 2 }, {}).medalIds;
  check(e526.medalInfo.get(pity526[0]).rare === 7, 'I-421 B0526: la pity (Stoppers) resta 7★');
  check(page(b526, e526).includes('Rarity odds of this draw: original'), 'I-421 B0526: Details «original»');
  // SN Falling Price Deal B0545 (July 2019, video oDmxq79g1OA 90.5 s): [General] 30/40/30 on the 7 general slots, Boosted 10%;
  // the guaranteed list slots and the pity unchanged (sections not seen)
  const b545 = cat.banners.find((x) => x.rowId === 'B0545');
  check(JSON.stringify(b545.rarityOdds) === '[[5,30],[6,40],[7,30]]' && b545.boostPct === 10 && !b545.listOdds && !b545.oddsDeduced
    && /oDmxq79g1OA/.test(b545.oddsSource), 'I-421 B0545: campi del catalogo');
  const e545 = gd.expandPool(b545, cat, b545.start);
  const pc545 = dist(b545, e545, 3000, (i) => i > 2);
  check(Math.abs(pc545(5) - 30) < 2.5 && Math.abs(pc545(6) - 40) < 2.5 && Math.abs(pc545(7) - 30) < 2.5,
    `I-421 B0545: slot generali ${pc545(5).toFixed(1)}/${pc545(6).toFixed(1)}/${pc545(7).toFixed(1)}`);
  check(page(b545, e545).includes('Rarity odds of this draw: original'), 'I-421 B0545: Details «original»');
  // Falling Price Deal B0736 (Oct. 2020, video XXapYOCTTXU 341.5 s): [General] 7★ 30 / 6★ 70 / 5★ 0 on the 7 general slots
  const b736 = cat.banners.find((x) => x.rowId === 'B0736');
  check(JSON.stringify(b736.rarityOdds) === '[[6,70],[7,30]]' && !b736.oddsDeduced && /XXapYOCTTXU/.test(b736.oddsSource), 'I-421 B0736: campi del catalogo');
  const e736 = gd.expandPool(b736, cat, b736.start);
  const pc736 = dist(b736, e736, 3000, (i) => i > 2);
  check(pc736(5) === 0 && Math.abs(pc736(6) - 70) < 2.5 && Math.abs(pc736(7) - 30) < 2.5,
    `I-421 B0736: slot generali ${pc736(5).toFixed(1)}/${pc736(6).toFixed(1)}/${pc736(7).toFixed(1)}`);
  // B0447 Imitation Medal Deal Jan. 2019 (video 8_QkiRrRzio: [General] ~16:25, [Guaranteed] 17:07): free slots 80/10/10, the
  // own list slot (slot 1) 6★ 98.2 / 7★ 1.8, the 7★ tier slot (slot 0) Illustrated Rai / Seifer / Fuu as before
  const b447 = cat.banners.find((x) => x.rowId === 'B0447');
  check(JSON.stringify(b447.rarityOdds) === '[[5,80],[6,10],[7,10]]' && JSON.stringify(b447.listOdds) === '[[6,98.2],[7,1.8]]'
    && b447.boostPct === 10 && !b447.oddsDeduced && /8_QkiRrRzio/.test(b447.oddsSource) && /17:07/.test(b447.listOddsSource), 'I-421 B0447: campi del catalogo');
  const e447 = gd.expandPool(b447, cat, b447.start);
  const pcFree = dist(b447, e447, 4000, (i) => i > 1);
  check(Math.abs(pcFree(5) - 80) < 3 && Math.abs(pcFree(6) - 10) < 2.5 && Math.abs(pcFree(7) - 10) < 2.5, `I-421 B0447: slot liberi ${pcFree(5).toFixed(1)}/${pcFree(6).toFixed(1)}/${pcFree(7).toFixed(1)}`);
  const rai = new Set(['illustrated rai', 'illustrated seifer', 'illustrated fuu']);
  let n7 = 0, n6 = 0, bad7 = 0, slot0 = 0;
  for (let k = 0; k < 20000; k++) {
    const ids = gd.rollDraw(b447, e447, Math.random, { draws: 0, sinceFeatured: 0 }, {}).medalIds;
    const m1 = e447.medalInfo.get(ids[1]);
    if (m1.rare === 7) { n7++; if (!rai.has(m1.name)) bad7++; } else if (m1.rare === 6) n6++;
    const m0 = e447.medalInfo.get(ids[0]);
    if (m0.rare === 7) slot0++;
  }
  const p7 = (100 * n7) / (n6 + n7);
  check(Math.abs(p7 - 1.8) < 0.5 && !bad7, `I-421 B0447: slot garantito 6★ ${(100 - p7).toFixed(1)} / 7★ ${p7.toFixed(1)} (7★ solo Rai/Seifer/Fuu)`);
  check(slot0 === 20000, 'I-421 B0447: slot 0 sempre 7★ (sezione non letta: invariato)');
  const odds447 = gd.slotOdds(b447, e447)[1];
  check(odds447.length === 2 && odds447.find((o) => o.rare === 6).pct === 98.2 && odds447.find((o) => o.rare === 7).pct === 1.8, 'I-421 B0447: slotOdds dello slot garantito');
  check(page(b447, e447).includes('Rarity odds of this draw: original'), 'I-421 B0447: Details «original»');
  // Ticket Draw Mar.-Apr. 2019 B0488/B0489 (video S48XkCG8tOI 6:13-6:25): original 5★ 50 / 6★ 42 / 7★ 8, no per-Medal weights
  for (const rid of ['B0488', 'B0489']) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(JSON.stringify(b.rarityOdds) === '[[5,50],[6,42],[7,8]]' && b.boostPct === 10 && !b.oddsDeduced && !b.oddsWeights
      && /S48XkCG8tOI/.test(b.oddsSource), `I-421 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    check([5, 6, 7].every((r) => (ex.pool[r] || []).length), `I-421 ${rid}: pool con 5★, 6★ e 7★`);
    const pc = dist(b, ex, b.lotCount === 1 ? 20000 : 2000);
    check(Math.abs(pc(5) - 50) < 2.5 && Math.abs(pc(6) - 42) < 2.5 && Math.abs(pc(7) - 8) < 1.5, `I-421 ${rid}: distribuzione ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    check(page(b, ex).includes('Rarity odds of this draw: original'), `I-421 ${rid}: testo Details`);
  }
  // Ticket Draw June-July 2019 B0536/B0537: 50/42/8 deduced from B0488 (count of 200 draws in video OEWHGnz8Asg consistent)
  const DED19 = 'Rarity odds deduced from the Ticket Draw of March-April 2019 (same format, original odds known), consistent with two counts of 200 draws of this banner (49.0 / 42.5 / 8.5 and 53.5 / 46.5 for 5★ vs 6★+).';
  for (const rid of ['B0536', 'B0537']) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(JSON.stringify(b.rarityOdds) === '[[5,50],[6,42],[7,8]]' && b.boostPct === 10 && b.oddsDeduced === true && b.oddsNote === DED19
      && /OEWHGnz8Asg/.test(b.oddsSource) && /RFEqDElTn3Q/.test(b.oddsSource), `I-421 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    const pc = dist(b, ex, b.lotCount === 1 ? 20000 : 2000);
    check(Math.abs(pc(5) - 50) < 2.5 && Math.abs(pc(6) - 42) < 2.5 && Math.abs(pc(7) - 8) < 1.5, `I-421 ${rid}: distribuzione ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    const pg = page(b, ex);
    check(pg.includes(DED19) && !pg.includes('Rarity odds of this draw: original'), `I-421 ${rid}: testo Details`);
  }
  // Ticket Draw Mar. 8-24 2019 B0478 (video P85tU_qiTzM 0:45): original 5★ 45 / 6★ 40 / 7★ 15 (Boosted share not shown: rule kept)
  // Ticket Draw Aug.-Sept. 2019 B0577/B0578 (video 6yWcpPD4j14 1136 s): original 5★ 50 / 6★ 40 / 7★ 10, Boosted 10%
  for (const [rid, want, vid, boost] of [['B0478', [45, 40, 15], 'P85tU_qiTzM', null], ['B0577', [50, 40, 10], '6yWcpPD4j14', 10],
    ['B0578', [50, 40, 10], '6yWcpPD4j14', 10]]) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(JSON.stringify(b.rarityOdds) === JSON.stringify([[5, want[0]], [6, want[1]], [7, want[2]]]) && (b.boostPct ?? null) === boost
      && !b.oddsDeduced && !b.oddsWeights && new RegExp(vid).test(b.oddsSource), `I-421 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    check([5, 6, 7].every((r) => (ex.pool[r] || []).length), `I-421 ${rid}: pool con 5★, 6★ e 7★`);
    const pc = dist(b, ex, b.lotCount === 1 ? 20000 : 2000);
    check(Math.abs(pc(5) - want[0]) < 2.5 && Math.abs(pc(6) - want[1]) < 2.5 && Math.abs(pc(7) - want[2]) < 1.5,
      `I-421 ${rid}: distribuzione ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    check(page(b, ex).includes('Rarity odds of this draw: original'), `I-421 ${rid}: testo Details`);
  }
  // --- 10-12 evening: pages found by the parallel Chrome searches ---
  const firstStar = (b, ex, slot, n, filter = () => true) => {
    const c = {};
    for (let k = 0; k < n; k++) {
      const ids = gd.rollDraw(b, ex, Math.random, { draws: 0, sinceFeatured: 0 }, {}).medalIds;
      const m = ex.medalInfo.get(ids[slot]);
      if (filter(m)) { c[m.rare] = (c[m.rare] || 0) + 1; c[m.name] = (c[m.name] || 0) + 1; }
    }
    return c;
  };
  // Defense Breaker Deal B0678 (Jun 2020, vYq6p3DwqqU): [General] 30/40/30 on the 4 general slots, [Guaranteed A] 7★ 50 / 6★ 50
  const b678 = cat.banners.find((x) => x.rowId === 'B0678');
  check(JSON.stringify(b678.rarityOdds) === '[[5,30],[6,40],[7,30]]' && JSON.stringify(b678.listOdds) === '[[6,50],[7,50]]'
    && /vYq6p3DwqqU/.test(b678.oddsSource), 'I-421 B0678: campi del catalogo');
  const e678 = gd.expandPool(b678, cat, b678.start);
  const pc678 = dist(b678, e678, 4000, (i) => i > 0);
  check(Math.abs(pc678(5) - 30) < 2.5 && Math.abs(pc678(6) - 40) < 2.5 && Math.abs(pc678(7) - 30) < 2.5,
    `I-421 B0678: slot generali ${pc678(5).toFixed(1)}/${pc678(6).toFixed(1)}/${pc678(7).toFixed(1)}`);
  // Imitation Medal Deal B0667 (May 2020, Pi37EIoC6I0 / A7NZwhVaJJk): [General] 7★ 45 / 6★ 55, own list slot 50/50, Stoppers 7★
  const b667 = cat.banners.find((x) => x.rowId === 'B0667');
  check(JSON.stringify(b667.rarityOdds) === '[[6,55],[7,45]]' && JSON.stringify(b667.listOdds) === '[[6,50],[7,50]]' && b667.boostPct === 10
    && b667.guarantee.pityStar === 7 && /Pi37EIoC6I0/.test(b667.oddsSource), 'I-421 B0667: campi del catalogo');
  const e667 = gd.expandPool(b667, cat, b667.start);
  const pc667 = dist(b667, e667, 4000, (i) => i > 0);
  check(pc667(5) === 0 && Math.abs(pc667(6) - 55) < 2.5 && Math.abs(pc667(7) - 45) < 2.5,
    `I-421 B0667: slot generali ${pc667(5).toFixed(1)}/${pc667(6).toFixed(1)}/${pc667(7).toFixed(1)}`);
  const pity667 = gd.rollDraw(b667, e667, Math.random, { draws: 4, sinceFeatured: 4 }, {}).medalIds;
  check(e667.medalInfo.get(pity667[b667.guarantee.pitySlot]).rare === 7, 'I-421 B0667: la pity (Stoppers) e 7★');
  // Imitation Medal Deal B0750 (Nov 2020, wDJvxaNCGSU): [General] 7★ 30 / 6★ 70 (Toon Naminé weight 2), [Guaranteed B] Toon Naminé 5/3
  const b750 = cat.banners.find((x) => x.rowId === 'B0750');
  check(JSON.stringify(b750.rarityOdds) === '[[6,70],[7,30]]' && JSON.stringify(b750.oddsWeights) === '[["sn++ - toon naminé",2]]'
    && JSON.stringify(b750.listWeights) === '[["sn++ - toon naminé",1.6667]]' && b750.listWeightsSlot === 2 && /wDJvxaNCGSU/.test(b750.oddsSource), 'I-421 B0750: campi del catalogo');
  const e750 = gd.expandPool(b750, cat, b750.start);
  const gen750 = new Set(b750.guarantee.slots.flatMap(gd.slotsOfReservation ? gd.slotsOfReservation : (s) => Array.from({ length: s.count || 1 }, (_, k) => s.slot + k)));
  const pc750 = dist(b750, e750, 3000, (i) => !gen750.has(i));
  check(pc750(5) === 0 && Math.abs(pc750(6) - 70) < 2.5 && Math.abs(pc750(7) - 30) < 2.5,
    `I-421 B0750: slot generali ${pc750(5).toFixed(1)}/${pc750(6).toFixed(1)}/${pc750(7).toFixed(1)}`);
  const sB = b750.guarantee.slots.find((s) => s.slot === 2);
  const cB = firstStar(b750, e750, sB.slot, 20000);
  const toon = Object.entries(cB).filter(([k]) => /toon naminé/i.test(k)).reduce((t, [, v]) => t + v, 0);
  check(toon / 20000 > 0.15 && toon / 20000 < 0.20, `I-421 B0750: Toon Naminé nello slot B ${(100 * toon / 20000).toFixed(1)}% (atteso ~17%)`);
  const wA = e750.slotNames[0].find(([n]) => n === 'sn++ - toon naminé')[1], wB = e750.slotNames[1].find(([n]) => n === 'sn++ - toon naminé')[1];
  check(wB === 1.6667 && wA !== 1.6667, `I-421 B0750: il peso della pagina solo sullo slot B (A ${wA}, B ${wB})`);
  // SN++ - KH III Pooh B0645 (Feb 2020, apwjLAdwTAw): [General] 30/40/30 on the 9 general slots; the guaranteed slot Piglet / Rabbit
  // 45.045% each, Pooh 0.819% (weights 55 / 55 / 1)
  const b645 = cat.banners.find((x) => x.rowId === 'B0645');
  check(JSON.stringify(b645.rarityOdds) === '[[5,30],[6,40],[7,30]]' && /apwjLAdwTAw/.test(b645.oddsSource)
    && JSON.stringify(b645.listWeights) === '[["sn++ - kh iii piglet",55],["sn++ - kh iii rabbit",55],["sn++ - kh iii pooh",1]]', 'I-421 B0645: campi del catalogo');
  const e645 = gd.expandPool(b645, cat, b645.start);
  const pc645 = dist(b645, e645, 3000, (i) => i > 0);
  check(Math.abs(pc645(5) - 30) < 2.5 && Math.abs(pc645(6) - 40) < 2.5 && Math.abs(pc645(7) - 30) < 2.5,
    `I-421 B0645: slot generali ${pc645(5).toFixed(1)}/${pc645(6).toFixed(1)}/${pc645(7).toFixed(1)}`);
  const c645 = firstStar(b645, e645, 0, 20000);
  const n645 = (re) => Object.entries(c645).filter(([k]) => re.test(k)).reduce((t, [, v]) => t + v, 0) / 200;
  check(Math.abs(n645(/piglet/i) - 49.5) < 2 && Math.abs(n645(/rabbit/i) - 49.5) < 2 && n645(/pooh/i) < 2,
    `I-421 B0645: slot garantito Piglet ${n645(/piglet/i).toFixed(1)} / Rabbit ${n645(/rabbit/i).toFixed(1)} / Pooh ${n645(/pooh/i).toFixed(1)}`);
  // one-day Illus. KH III Falling Price Deals B0704-B0706 (Sep 1 2020, XmpdI4z__-A): 8 general 30/40/30 + 2 guaranteed 6★ (list, Trait #231)
  for (const rid of ['B0704', 'B0705', 'B0706']) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(JSON.stringify(b.rarityMix) === '[[6,2],[5,8]]' && JSON.stringify(b.rarityOdds) === '[[5,30],[6,40],[7,30]]' && /XmpdI4z__-A/.test(b.oddsSource)
      && JSON.stringify(b.guarantee.slots.map((s) => [s.kind, s.slot, s.count || 1, s.star])) === '[["list",0,1,6],["trait",1,1,6]]', `I-421 ${rid}: struttura e campi`);
    const ex = gd.expandPool(b, cat, b.start);
    const pc = dist(b, ex, 3000, (i) => i > 1);
    check(Math.abs(pc(5) - 30) < 2.5 && Math.abs(pc(6) - 40) < 2.5 && Math.abs(pc(7) - 30) < 2.5, `I-421 ${rid}: slot generali ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    const pg = page(b, ex);
    check(pg.includes('Rarity odds of this draw: original') && pg.includes('which of the three it belongs to is not known'), `I-421 ${rid}: testo Details`);
  }
  // Supernova - KH III Kairi B0440 (standard) / B0441 (VIP) (Dec. 28 2018 - Jan. 6 2019, t6eBFfczTGY): [General] 80/10/10 and 70/10/20
  for (const [rid, want] of [['B0440', [80, 10, 10]], ['B0441', [70, 10, 20]]]) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(JSON.stringify(b.rarityOdds) === JSON.stringify([[5, want[0]], [6, want[1]], [7, want[2]]]) && b.boostPct === 10
      && JSON.stringify(b.oddsWeights) === '[["sn - kh iii kairi a",34]]' && /t6eBFfczTGY/.test(b.oddsSource), `I-421 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    const pc = dist(b, ex, 3000, (i) => i > 1);
    check(Math.abs(pc(5) - want[0]) < 2.5 && Math.abs(pc(6) - want[1]) < 2 && Math.abs(pc(7) - want[2]) < 2, `I-421 ${rid}: slot generali ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    check(page(b, ex).includes('VIP or standard'), `I-421 ${rid}: nota VIP / standard`);
  }
  // --- 10-12 night: Upright Power B0697, KH III Falling Price B0551 / B0552 / B0509, Key Art #21 B0590 / B0591, Free Draw B0511 ---
  const genSlots = (b) => {
    const g = new Set(b.guarantee.slots.flatMap((s) => Array.from({ length: s.count || 1 }, (_, k) => s.slot + k)));
    return (i) => !g.has(i);
  };
  for (const [rid, vid] of [['B0697', '9MyBD7sXLrA'], ['B0552', 'GrmHwEGAc5c'], ['B0551', 'dlUjkOQZ7G0'], ['B0509', 'X9gde9cn8SU'],
    ['B0590', 'yo9H6JEzt2U'], ['B0591', 'yo9H6JEzt2U']]) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(JSON.stringify(b.rarityOdds) === '[[5,30],[6,40],[7,30]]' && !b.oddsDeduced && new RegExp(vid).test(b.oddsSource), `I-421 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    const pc = dist(b, ex, 3000, genSlots(b));
    check(Math.abs(pc(5) - 30) < 2.5 && Math.abs(pc(6) - 40) < 2.5 && Math.abs(pc(7) - 30) < 2.5,
      `I-421 ${rid}: slot generali ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)}`);
    check(page(b, ex).includes('Rarity odds of this draw: original'), `I-421 ${rid}: testo Details`);
  }
  // B0552: [Guaranteed A] 7★ 50 / 6★ 50 on the KH III list slots, [Guaranteed B] Trait Medal #127 (6★) unchanged, Terra weight 2
  const b552 = cat.banners.find((x) => x.rowId === 'B0552'), e552 = gd.expandPool(b552, cat, b552.start);
  check(JSON.stringify(b552.listOdds) === '[[6,50],[7,50]]' && JSON.stringify(b552.oddsWeights) === '[["sn - kh iii terra",2]]', 'I-421 B0552: listOdds e peso di Terra');
  const sA = b552.guarantee.slots.find((s) => s.kind === 'list'), sT = b552.guarantee.slots.find((s) => s.kind === 'trait');
  const cA = firstStar(b552, e552, sA.slot, 6000);
  check(Math.abs(100 * (cA[7] || 0) / 6000 - 50) < 3 && Math.abs(100 * (cA[6] || 0) / 6000 - 50) < 3, `I-421 B0552: slot A ${(100 * (cA[6] || 0) / 6000).toFixed(1)}/${(100 * (cA[7] || 0) / 6000).toFixed(1)}`);
  const cT = firstStar(b552, e552, sT.slot, 300);
  check((cT[6] || 0) === 300 && (cT['trait medal #127'] || 0) === 300, `I-421 B0552: slot B sempre Trait Medal #127 6★ (${JSON.stringify(cT).slice(0, 80)})`);
  // B0511 Free 10-Medal Draw (May 2019, i1p-w09mU8U): 5★ 50 / 6★ 40 / 7★ 10, attribution note
  const b511 = cat.banners.find((x) => x.rowId === 'B0511'), e511 = gd.expandPool(b511, cat, b511.start);
  check(JSON.stringify(b511.rarityOdds) === '[[5,50],[6,40],[7,10]]' && /i1p-w09mU8U/.test(b511.oddsSource), 'I-421 B0511: campi del catalogo');
  const pc511 = dist(b511, e511, 2000);
  check(Math.abs(pc511(5) - 50) < 2.5 && Math.abs(pc511(6) - 40) < 2.5 && Math.abs(pc511(7) - 10) < 1.5, `I-421 B0511: ${pc511(5).toFixed(1)}/${pc511(6).toFixed(1)}/${pc511(7).toFixed(1)}`);
  check(page(b511, e511).includes('very likely'), 'I-421 B0511: nota sull abbinamento');
  // --- 10-12 late: archived in-game Draw Probabilities pages (archive.org) + videos ---
  const want = {
    B0481: [30, 40, 30, /information\/draw\/663/], B0518: [30, 40, 30, /draw\/699/], B0517: [30, 40, 30, /draw\/700/],
    B0384: [85, 10, 5, /draw\/566/], B0394: [80, 10, 10, /draw\/575/], B0397: [80, 10, 10, /draw\/578/], B0428: [80, 10, 10, /draw\/609/],
    B0298: [90, 10, 0, /draw\/562/], B0354: [90, 10, 0, /draw\/500/], B0524: [30, 40, 30, /6tLKLBqS37w/], B0682: [30, 40, 30, /DFo_N7FWuzo/],
    B0542: [30, 40, 30, /HmlA-uYwOy4/], B0495: [30, 40, 30, /04U3D0qlfPM/], B0752: [0, 70, 30, /S2aUJCFgoKk/],
  };
  for (const [rid, [w5, w6, w7, src]] of Object.entries(want)) {
    const b = cat.banners.find((x) => x.rowId === rid);
    check(b.rarityOdds && !b.oddsDeduced && src.test(b.oddsSource), `I-421 ${rid}: campi del catalogo`);
    const ex = gd.expandPool(b, cat, b.start);
    const pc = dist(b, ex, 3000, genSlots(b));
    check(Math.abs(pc(5) - w5) < 2.5 && Math.abs(pc(6) - w6) < 2.5 && Math.abs(pc(7) - w7) < 2,
      `I-421 ${rid}: slot generali ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)} (atteso ${w5}/${w6}/${w7})`);
  }
  // [Guaranteed A] 7★ 50 / 6★ 50 on the list slots of B0481 / B0517 / B0518 / B0682 (was: always 7★)
  for (const rid of ['B0481', 'B0517', 'B0518', 'B0682']) {
    const b = cat.banners.find((x) => x.rowId === rid), ex = gd.expandPool(b, cat, b.start);
    const s = b.guarantee.slots.find((x) => x.kind === 'list');
    const c = firstStar(b, ex, s.slot, 4000);
    check(Math.abs(100 * (c[7] || 0) / 4000 - 50) < 4 && Math.abs(100 * (c[6] || 0) / 4000 - 50) < 4,
      `I-421 ${rid}: slot A ${(100 * (c[6] || 0) / 4000).toFixed(1)}/${(100 * (c[7] || 0) / 4000).toFixed(1)}`);
  }
  // featured weights read on the archived pages, attribution notes
  check(JSON.stringify(cat.banners.find((x) => x.rowId === 'B0384').oddsWeights) === '[["kh iii riku [ex+]",51.68]]', 'I-421 B0384: peso di KH III Riku [EX+]');
  check(JSON.stringify(cat.banners.find((x) => x.rowId === 'B0428').oddsWeights) === '[["sn - kh iii kairi a",34]]', 'I-421 B0428: peso di Kairi');
  const b728 = cat.banners.find((x) => x.rowId === 'B0728'), e728 = gd.expandPool(b728, cat, b728.start);
  const pc728 = dist(b728, e728, 1000, genSlots(b728));
  check(pc728(7) > 99 && page(b728, e728).includes('not proven'), `I-421 B0728: slot generali 7★ ${pc728(7).toFixed(1)} e nota`);
  for (const rid of ['B0521', 'B0522']) {
    const b = cat.banners.find((x) => x.rowId === rid), ex = gd.expandPool(b, cat, b.start);
    const pc = dist(b, ex, 20000); // 2,000 draws missed the 3 % margin by chance now and then
    check(Math.abs(pc(5) - 50) < 3 && Math.abs(pc(6) - 40) < 3 && Math.abs(pc(7) - 10) < 2 && page(b, ex).includes('which one was opened'),
      `I-421 ${rid}: ${pc(5).toFixed(1)}/${pc(6).toFixed(1)}/${pc(7).toFixed(1)} e nota`);
  }
  // I-563: the picture tells the two kinds of guaranteed slot apart, as in all 11 original pages read: with «+» («KHIII Medal+») 6★ 50 /
  // 7★ 50, without «+» («7★ x1», «Supernova Medal x1», «Get 1 of 10 SN medals») always 7★ (B0542, B0645: [Guaranteed A] 7★ 100%)
  const EXACT7 = ['B0501', 'B0512', 'B0513', 'B0544', 'B0546', 'B0547', 'B0566', 'B0567', 'B0568', 'B0492', 'B0510', 'B0525', 'B0550', 'B0555',
    'B0562', 'B0564', 'B0569', 'B0572', 'B0576', 'B0589', 'B0592', 'B0594', 'B0621', 'B0629'];
  for (const rid of EXACT7) {
    const b = cat.banners.find((x) => x.rowId === rid), ex = gd.expandPool(b, cat, b.start), names = new Set(b.guarantee.slots[0].names);
    let bad = 0;
    for (let k = 0; k < 300; k++) {
      const m = ex.medalInfo.get(gd.rollDraw(b, ex, Math.random, { draws: 0, sinceFeatured: 0 }, {}).medalIds[0]);
      if (m.rare !== 7 || !names.has(m.name)) bad++;
    }
    const o = gd.slotOdds(b, ex)[0];
    check(!bad && o.length === 1 && o[0].rare === 7 && o[0].pct === 100, `I-563 ${rid}: guaranteed 7★, ${bad} of 300 draws without it, odds ${JSON.stringify(o)}`);
  }
  { // B0629 prints both: «New Enemy Medal x1» and «KHIII Medal+ x3»
    const b = cat.banners.find((x) => x.rowId === 'B0629'), o = gd.slotOdds(b, gd.expandPool(b, cat, b.start));
    check([1, 2, 3].every((i) => o[i].length === 2 && o[i].every((x) => x.pct === 50)), `I-563 B0629: the three Medal+ slots stay 50/50 ${JSON.stringify(o[1])}`);
  }
} catch (err) { errors.push(`I-421: eccezione ${err.stack}`); }

if (errors.length) { console.log(`ERRORI (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1); }
console.log('OK: gacha');
