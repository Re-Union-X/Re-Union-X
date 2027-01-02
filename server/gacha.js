// Shop > Draw: lista, estrazione e pagine WebView (docs/notes/shop.md; spec 2026-10-16-shop-banner-design.md 9.4-9.7).
// GET /gacha/list (azione 75): gachaList[] (campi tutti obbligatori) e petGachaList[]
// (obbligatorio anche vuoto: senza, «200 ERROR :75»). Il client la richiede a ogni apertura dello Shop
// e dopo ogni estrazione; la chiusura della WebView di Details NON la richiede.
// POST /gacha/draw (azione 76): corpo {drawMedalTypeId, count = lotCount}; il client controlla prima
// jewel/biglietti e 1 posto nel box, poi apre la scena e rilegge GET /user/stone: i jewel li scala il
// server qui. Risposta in server.js (respondGachaDraw).
// Lista PROVVISORIA (fino al sotto-progetto 3): i banner del catalogo estraibili, sbloccati dalla storia
// (unlockQuest) e attivi alla data del punto della storia (i PERMANENT con le loro date originali), piu'
// quelli di `show` (rowId); al massimo SHOP_MAX, i piu' recenti prima. Prezzi dinamici (9.4: mai 0,
// FIRST_FREE/FALLING dal contatore del giocatore); Free Deal VIP: una sola gratuita al giorno fra tutte
// (9.5); payType 4/5/6 solo nel catalogo (9.6); payType 9 = Draw Points (player.drawPoints, dal 03-11); payType 8 = valute stagionali separate in
// player.drawTickets, mai due valute insieme nella lista (9.7).
'use strict';
const clock = require('./clock');
const { DETAIL_KEEP } = require('./phone-css'); // the compact Keep / Remove of the detail pages on phones
const cards = require('./detail-cards'); // section cards and colour roles of the detail pages
const gd = require('./gacha-data');
const { seasonOf, windowText, mmdd } = require('./gacha-seasons');
const BOOST_PCT = gd.BOOST_SMALL_CHANCE * 100;
const { SKILL_TABLES } = gd;

// Versione dello stile del bollino «KEPT IN SHOP»: sta nell'URL (<id>-kept<N>.png) cosi' il client non riusa le vecchie immagini
const KEPT_STYLE = 2;
// I-542 (owner 29-12): the deals paid with a seasonal ticket carry the label «PAY WITH [ticket] ...» in their picture
// (recon/tools/ticket_banner_label.py): the client draws the ordinary Draw Ticket beside every payType 8 price. Version in the URL
// (<id>-v<N>.png), as for the Catalog plate, so that the client downloads the new picture
const TICKET_LABEL_STYLE = 1;
const imgStyleOf = (b) => b.imgStyle || (b.payType === 8 && SEASONAL_CURRENCIES.has(b.currency) ? TICKET_LABEL_STYLE : 0);
// Versione della grafica della piastra «Banner Catalog» (recon/tools/make_shop_art.py catalog_banner): sta nell'URL
// (9001-v<N>.png, il file resta 9001.png) cosi' il client, che tiene le immagini per URL, scarica quella nuova
const CATALOG_PLATE_STYLE = 4; // 4: square gold frame (user 04-11)
const CATALOG_PLATE_URL = `/web/gacha/img/${gd.CATALOG_ID}-v${CATALOG_PLATE_STYLE}.png`;
// I-135 (user 05-11): the Catalog plate pays with payType 3 = PAID Jewels (userStone.payStone, always 0 here: the server
// never grants or sells paid Jewels), so its button stays grey and the Gold Ticket art (payType 6, Star7_Ticket_39) is
// the original again. Before 05-11: payType 6 with our banner-list icon in place of Star7_Ticket_39.
const CATALOG_PAY_TYPE = 3;
// Tutorial draw (tester report 12-11, I-266): the guided Shop step of the tutorial expects a drawType 5 plate. The original
// masters (1.1.3 and the late WW one) have «Jewel Draw» id 10, drawType 5, single draw, 300 Jewels, sortId 9000 (and a
// 3000 Jewel id 11, not needed by the guide). The draw table lived on the original server: user 12-11, it guarantees
// KH II King Mickey (3★, 33043 here). Listed while the tutorial window is open (story before quest 34, the
// setClearQuest of tutorialMisc) and the draw has not been made (totalLimit 1). The guide's arrow always points at the
// SECOND plate of the list (A54 12-11: first in the list, the arrow was on the Banner Catalog below it): so the plate
// comes right after the Catalog (list sortId TUTORIAL_LIST_SORT, between the Catalog's 1 and the first banner's 10).
const TUTORIAL_BANNER = Object.freeze({ drawMedalTypeId: 10, rowId: 'TUTORIAL', name: 'Jewel Draw', drawType: 5, payType: 1,
  lotCount: 1, prices: Object.freeze([300]), totalLimit: 1, unlockQuest: 0, medalId: 33043, sortId: 9000,
  // imgStyle: version in the plate URL (/web/gacha/img/10-v<N>.png, file 10.png). The client caches every banner image by
  // URL, so a new picture needs a new URL: 2 = the original «Strengthen your equipment!» banner (12-11; 1 was our placeholder)
  imgStyle: 2 });
const TUTORIAL_LAST_QUEST = 34, TUTORIAL_LIST_SORT = 5;
const tutorialOpen = (player, storyQuest) => storyQuest < TUTORIAL_LAST_QUEST && drawCount(player, TUTORIAL_BANNER) < 1;
function tutorialRow() {
  return gd.drawMedalTypeRow({ drawMedalTypeId: TUTORIAL_BANNER.drawMedalTypeId, name: TUTORIAL_BANNER.name, drawType: 5,
    payType: TUTORIAL_BANNER.payType, price: TUTORIAL_BANNER.prices[0], sortId: TUTORIAL_BANNER.sortId,
    bannerUrl: `/web/gacha/img/${TUTORIAL_BANNER.drawMedalTypeId}.png`, detailUrl: '', comment: '' });
}
const SHOP_MAX = 20; // fino a 19 banner nella stessa settimana dell originale (2020-09-10); prima 8 (I-165)
// payType 8: player.drawTickets[currency]; payType 9 Draw Points (Draw Points Deal): player.drawPoints, served as
// userPoint.limitedDrawTicket3 (client 4.3.1: the payType 9 plate reads limitedDrawTicket3 with icon 42; points from selling
// Attack Medals of Tier >= 2, medal.sellTicket = Tier, server.js respondMedalSell)
// payType 4/5/6: the Bronze / Silver / Gold Tickets of the PvP prizes (userPoint.drawTicket1-3, PvP Part 6)
const WALLET = { 1: 'freeStone', 4: 'drawTicket1', 5: 'drawTicket2', 6: 'drawTicket3', 7: 'limitedDrawTicket1', 9: 'drawPoints' };
// PvP Part 6 (user 01-12): the Ticket Draws of N40755 (Bronze B0309 LV 1-3, Gold B0311 LV 5-8, Silver B0392 LV 4-8; the
// catalogue keeps them catalogOnly PVP_TICKETS) become drawable, listed in every week after their story unlock, with uniform
// levels (no original odds: ours, declared in the Notice); the Platinum Ticket Draw B0456 stays listed after its 2020-10-20 end
// (Platinum prizes of the rotated 2019-20 weeks). B0312 (Silver LV 3-8, until 2018-09-13) stays off.
const TICKET_DRAWS = new Set(['B0309', 'B0311', 'B0392']);
const ALWAYS_LISTED = new Set([...TICKET_DRAWS, 'B0456']);
// I-142: the two Blue Fairy Deals (Jewels, 2018) listed Blue Fairy names absent from catalog.medals, so the Shop dropped them
// (NO_MEDALS): built from the medal ids (Blue Fairy LV n = 301494 + n) with the notices' guaranteed first medal (N43464 B0370:
// LV 3-8, one LV 5; N46658 B0418: LV 5 and up, one LV 8). The «10 purchases = one LV 8» of B0370 is not reproduced.
const BLUE_FAIRY = (lv) => 301494 + lv;
const BLUE_FAIRY_DEALS = { B0370: { from: 3, first: BLUE_FAIRY(5) }, B0418: { from: 5, first: BLUE_FAIRY(8) } };
function withTicketDraws(catalog) {
  const banners = (catalog.banners || []).map((b) => {
    const deal = BLUE_FAIRY_DEALS[b.rowId];
    if (deal) {
      const evolve = Array.from({ length: 9 - deal.from }, (_, i) => [BLUE_FAIRY(deal.from + i), deal.from + i]);
      // the Details page shows the catalogue text: say the 10-purchase guarantee of B0370 is not reproduced (final review)
      const honest = (t) => (t && /If bought 10 times/.test(t) ? t.replace(/(If bought 10 times[^.]*\.)/, '$1 (Not reproduced on this server.)') : t);
      return { ...b, guaranteesText: honest(b.guaranteesText), notes: honest(b.notes), pool: { ...b.pool, mode: 'evolve', evolve, first: deal.first } };
    }
    if (TICKET_DRAWS.has(b.rowId)) return { ...b, catalogOnly: null, alwaysListed: true, pool: { ...b.pool, uniform: true } };
    if (ALWAYS_LISTED.has(b.rowId)) return { ...b, alwaysListed: true };
    return b;
  });
  return { ...catalog, banners };
}
const TICKET_CURRENCIES = ['draw', 'holiday', 'spooky', 'moogle'];
// Item id of a type 41 reward (Draw Ticket) -> payType 8 currency: 0 Draw Ticket, 1 Holiday Draw Ticket, 2 Spooky Cookie,
// 3 Moogle Point. The original had one currency renamed by the event: the three seasonal ones share one wallet (I-389,
// user 04-12: player.drawTickets.seasonal); the Deal's currency only names it and picks its icon.
const ticketCurrency = (itemId) => TICKET_CURRENCIES[Number(itemId) || 0] || 'draw';
const SEASONAL_WALLET = new Set(['holiday', 'spooky', 'moogle']);
const walletKey = (currency) => (SEASONAL_WALLET.has(currency) ? 'seasonal' : currency);
const VIP_FREE = 'vipFree'; // chiave del limite condiviso delle Free Deal (spec 9.5; nome storico dei salvataggi)
// Free Deal giornaliera: gratuita (tutti i prezzi 0) con una estrazione al giorno, VIP o no, senza limite totale. Tutte
// insieme danno UNA sola estrazione al giorno (decisione dell'utente 26-10, non originale: si sceglie su quale), fissate
// o no; prima valeva solo per le Free Deal VIP.
const isFreeDaily = (b) => !!b.vipFree || (b.dayLimit === 1 && !b.totalLimit && (b.prices || []).length > 0 && b.prices.every((x) => x === 0));

// Contatori delle valute payType 8 {draw, seasonal}: crea player.drawTickets, migra limitedDrawTicket2 una volta e (I-389)
// somma i tre contatori stagionali di prima (holiday, spooky, moogle) nel portafoglio unico.
function ticketsOf(player) {
  if (!player.drawTickets) {
    player.drawTickets = { draw: player.limitedDrawTicket2 || 0, seasonal: 0 }; // limitedDrawTicket2: salvataggi del sotto-progetto 1
    delete player.limitedDrawTicket2;
  }
  const t = player.drawTickets;
  for (const c of SEASONAL_WALLET) if (c in t) { t.seasonal = (t.seasonal || 0) + (Number(t[c]) || 0); delete t[c]; }
  if (!('seasonal' in t)) t.seasonal = 0;
  return t;
}
// reward type 41 with item id `itemId`: into its wallet
function addTickets(player, itemId, n) { const t = ticketsOf(player), k = walletKey(ticketCurrency(itemId)); t[k] = (t[k] || 0) + n; }
const walletName = (b) => (b.payType === 8 ? `drawTickets.${walletKey(b.currency)}` : WALLET[b.payType]);
function balance(player, b) {
  if (b.payType === 8) return ticketsOf(player)[walletKey(b.currency)] || 0;
  return player[WALLET[b.payType]] || 0;
}
function spend(player, b, n) {
  if (b.payType === 8) { const t = ticketsOf(player), k = walletKey(b.currency); t[k] = (t[k] || 0) - n; }
  else player[WALLET[b.payType]] = (player[WALLET[b.payType]] || 0) - n;
}
// player.gacha = {day, used: {id: n, vipFree: n}, count: {id: n}, sinceFeatured: {id: n}, listedCurrency}
const gstate = (player) => (player.gacha ||= {});
const drawCount = (player, b) => gstate(player).count?.[b.drawMedalTypeId] || 0;
// Prezzo della prossima estrazione: lo scalino di prices per le estrazioni gia' fatte. 0 = gratuita: il client estrae
// subito senza la conferma, come nell'originale (utente 07-11); 1 senza prices.
function priceFor(b, player) {
  const p = b.prices || [];
  return p.length ? Math.max(0, p[Math.min(drawCount(player, b), p.length - 1)]) : 1;
}
const DRAWABLE_PAY = [1, 4, 5, 6, 7, 8, 9];
const drawable = (b, sizes) => !b.catalogOnly && DRAWABLE_PAY.includes(b.payType) && sizes.has(b.lotCount);
// Prima quest della storia da cui un banner estraibile spende il biglietto di una missione Limited (sp3 5): rewardType 40
// Platinum Ticket (payType 7), 41 Draw Ticket (payType 8, valuta draw), 42 Draw Points (payType 9: also the first quest from
// which selling Medals gives Draw Points, server.js drawPointsUnlocked). Infinity se nessun banner lo spende.
function ticketUnlockQuest(banners, rewardType, sizes) {
  const spends = rewardType === 40 ? (b) => b.payType === 7 : rewardType === 41 ? (b) => b.payType === 8 && b.currency === 'draw'
    : rewardType === 42 ? (b) => b.payType === 9 : () => false;
  return banners.filter((b) => drawable(b, sizes) && spends(b)).reduce((m, b) => Math.min(m, b.unlockQuest), Infinity);
}
// Banner fissabile nello Shop (sp3 6.1): vecchio (finito prima dell'inizio del periodo della tranche, ctx.periodStart),
// sbloccato, estraibile, ne' Free Deal / gratuite (tutti i prezzi <= 1, vipFree, nome «Free...») ne' stagionale.
const isFreeLike = (b) => (b.prices || []).every((x) => x <= 1) || !!b.vipFree || /^Free\b/i.test(b.name || '');
function pinnable(b, ctx) {
  if (!ctx.periodStart || b.catalogOnly || !drawable(b, ctx.sizes)) return false;
  if (b.unlockQuest > ctx.storyQuest && !ctx.show?.has(b.rowId)) return false;
  // le VIP Draw si fissano come le altre (decisione dell'utente 26-10): col lucchetto finche' manca il benefit VIP.
  // Anche le Free Deal giornaliere (decisione dell'utente 26-10): fissate o no, tutte insieme danno una sola estrazione al
  // giorno (isFreeDaily, VIP_FREE), quindi fissarne una dopo l'altra non ne aggiunge.
  return (b.end || '2099-12-31') < ctx.periodStart && (!isFreeLike(b) || isFreeDaily(b)) && !seasonOf(b);
}
// I-561: the Shop shows one payType 8 balance (shopBanners), and the season's Deals come before the kept banner: a kept Draw Ticket
// banner is left out while the season lists Deals of another wallet. -> end of that season (real ms), null when it is not waiting.
function pinWaitsUntil(b, ctx) {
  if (b.payType !== 8) return null;
  const other = (ctx?.seasonal || []).filter((s) => s.payType === 8 && walletKey(s.currency) !== walletKey(b.currency));
  const ends = other.map((s) => ctx.seasonEnds?.get(s.drawMedalTypeId)).filter(Number.isFinite);
  return ends.length ? Math.max(...ends) : null;
}
const WALLET_NAMES = { draw: 'Draw Tickets', holiday: 'Holiday Draw Tickets', spooky: 'Spooky Cookies', moogle: 'Moogle Points' };
const seasonDay = (ms) => mmdd(new Date(ms).toISOString().slice(5, 10));
function pinNote(b, ctx) {
  const end = pinWaitsUntil(b, ctx);
  if (end === null) return null;
  const s = ctx.seasonal.find((x) => x.payType === 8 && walletKey(x.currency) !== walletKey(b.currency));
  return `It comes to the Shop after ${seasonDay(end)}: the Shop shows one kind of ticket at a time, and now it is ${WALLET_NAMES[s.currency] || 'the seasonal ticket'}.`;
}
function pinnedText(b, ctx) {
  const end = pinWaitsUntil(b, ctx);
  return end === null ? '📌 Kept in the Shop' : `📌 Kept: in the Shop after ${seasonDay(end)}`;
}
// Il banner di player.gacha.pinned se e' ancora fissabile (altrimenti null; il campo resta nel salvataggio).
function pinnedBanner(banners, player, ctx) {
  const id = player?.gacha?.pinned;
  const b = id && banners.find((x) => x.rowId === id);
  return b && pinnable(b, ctx) ? b : null;
}
const activeOn = (b, day) => b.start <= day && day <= (b.end || '2099-12-31');

// shopFrom/shopTo: settimana della rotazione (gacha-data.shopWindow, I-165): entra ogni banner attivo in almeno un
// giorno della finestra; senza finestra, il solo storyDay (comportamento di prima, test)
// seasonal (banner delle stagioni attive, gia' in ordine, sp3 4.2) e pinned (banner fissato, 6.2) stanno in cima, prima
// della rotazione; ordine di visualizzazione (richiesta dell'utente 20-10): fissato, stagionali, rotazione. La precedenza
// per la valuta payType 8 e il tetto restano stagione > fissato > rotazione (si decide chi sopravvive, poi si ordina); un banner presente anche nella rotazione compare una volta sola (al posto della stagione/del fissato)
// payType 8 currency of a Shop list (shopBanners keeps one): the balance the client shows on that plate (I-235)
const listedCurrency = (list) => list.find((b) => b.payType === 8)?.currency || 'draw';

function shopBanners(banners, { storyQuest, storyDay, shopFrom, shopTo, sizes, show = new Set(), seasonal = [], pinned = null }) {
  const inside = (b) => (b.start >= shopFrom && (b.end || '2099-12-31') <= shopTo ? 1 : 0);
  const inWindow = (b) => !!b.alwaysListed || (shopFrom ? b.start <= shopTo && (b.end || '2099-12-31') >= shopFrom : activeOn(b, storyDay));
  const top = [...seasonal, ...(pinned ? [pinned] : [])].filter((b, i, a) => a.findIndex((x) => x.drawMedalTypeId === b.drawMedalTypeId) === i);
  const topIds = new Set(top.map((b) => b.drawMedalTypeId));
  const pick0 = banners.filter((b) => !topIds.has(b.drawMedalTypeId) && drawable(b, sizes)
    && ((b.unlockQuest <= storyQuest && inWindow(b)) || show.has(b.rowId)));
  // a campaign row of a permanent deal (variantOf: the Top-Drawer Deal drawn three times per day, 2018) takes its place while on
  const shadowed = new Set([...top, ...pick0].map((b) => b.variantOf).filter(Boolean));
  const pick = pick0.filter((b) => !shadowed.has(b.rowId))
    // con la finestra, prima i banner che stanno tutti dentro la settimana (non avranno un'altra occasione: con lo Shop
    // pieno restavano fuori), poi i piu' recenti
    .sort((a, b) => (shopFrom ? inside(b) - inside(a) : 0) || (a.start < b.start ? 1 : a.start > b.start ? -1 : a.drawMedalTypeId - b.drawMedalTypeId));
  // the always-listed draws (PvP Ticket Draws, Platinum; user 01-12 «every week») keep their places at the end: the rotation
  // fills the rest (final review: as the oldest rows they were the first cut by SHOP_MAX)
  const always = pick.filter((b) => b.alwaysListed), rest = pick.filter((b) => !b.alwaysListed);
  const room = Math.max(0, SHOP_MAX - always.length);
  let currency = null;
  const out = [];
  for (const b of [...top, ...rest]) {
    if (out.length >= room) break;
    // never two payType 8 WALLETS together (the plate shows one balance); the seasonal Deals share one wallet (I-389)
    if (b.payType === 8) { if (currency && currency !== walletKey(b.currency)) continue; currency = walletKey(b.currency); }
    out.push(b);
  }
  for (const b of always) if (out.length < SHOP_MAX) out.push(b);
  const k = pinned ? out.findIndex((b) => b.drawMedalTypeId === pinned.drawMedalTypeId) : -1;
  if (k > 0) out.unshift(...out.splice(k, 1));
  return out;
}

// Conto alla rovescia sotto il pulsante (richiesta dell'utente 19-10; etichetta originale Plate_Limit del client,
// displayTimeLeft != 0 della riga drawMedalType -> tempo fino a endDate). Per ogni banner dello Shop
// della settimana `week`: la prima settimana reale in cui la rotazione (gd.shopWindow) lo toglie dallo Shop, entro il
// periodo della tranche (n settimane); null se resta in tutte (nessun conto alla rovescia).
// -> Map drawMedalTypeId -> indice della settimana reale in cui esce (clock.weekStartOf = lunedi' 08:00 UTC).
// seasonal: stagionali della settimana `week`; seasonalAt (opzionale): ms reali -> stagionali attive in quel momento, usata
// per le settimane future (inizio settimana, clock.weekStartOf) cosi' una stagione che comincia o finisce nel periodo
// cambia posti liberi e valuta payType 8 della simulazione; senza, le stagionali restano quelle di `week`.
function shopLeaveWeeks(catalog, { storyQuest, week, rot: rot0, sizes, show, seasonal = [], seasonalAt = null, pinned = null }) {
  const w0 = gd.shopWindow(catalog, storyQuest, week, rot0);
  const rot = rot0 && rot0.day === w0.day ? rot0 : { day: w0.day, week }; // come storyCtx: la rotazione parte da qui
  const fixed = new Set([...seasonal, ...(pinned ? [pinned] : [])].map((b) => b.drawMedalTypeId));
  const at = (w) => {
    const x = gd.shopWindow(catalog, storyQuest, w, rot);
    const sea = w > week && seasonalAt ? seasonalAt(clock.weekStartOf(w)) : seasonal;
    for (const b of sea) fixed.add(b.drawMedalTypeId);
    return new Set(shopBanners(catalog.banners, { storyQuest, storyDay: x.from, shopFrom: x.from, shopTo: x.to, sizes, show, seasonal: sea, pinned }).map((b) => b.drawMedalTypeId));
  };
  const n = w0.n;
  // stagionali (di ogni settimana simulata) e fissato non escono con la rotazione (la stagione ha il suo conto alla rovescia): fuori dalla mappa
  const nowAll = at(week), nexts = [];
  for (let j = 1; j < n; j++) nexts.push(at(week + j)); // riempie `fixed` con le stagionali di tutte le settimane
  const now = new Set([...nowAll].filter((id) => !fixed.has(id))), out = new Map();
  nexts.forEach((next, i) => { for (const id of now) if (!out.has(id) && !next.has(id)) out.set(id, week + i + 1); });
  return out;
}

// I-536: the week each banner absent from the Shop now is listed in the rest of the period's rotation, with the same choice as the
// Shop list (a banner the full Shop would leave out gets none). Same options as shopLeaveWeeks. -> Map drawMedalTypeId -> week index
function shopReturnWeeks(catalog, { storyQuest, week, rot: rot0, sizes, show, seasonal = [], seasonalAt = null, pinned = null }) {
  const w0 = gd.shopWindow(catalog, storyQuest, week, rot0), rot = rot0 && rot0.day === w0.day ? rot0 : { day: w0.day, week };
  const at = (w) => {
    const x = gd.shopWindow(catalog, storyQuest, w, rot), sea = w > week && seasonalAt ? seasonalAt(clock.weekStartOf(w)) : seasonal;
    return shopBanners(catalog.banners, { storyQuest, storyDay: x.from, shopFrom: x.from, shopTo: x.to, sizes, show, seasonal: sea, pinned }).map((b) => b.drawMedalTypeId);
  };
  const now = new Set(at(week)), out = new Map();
  for (let j = 1; j < w0.n; j++) for (const id of at(week + j)) if (!now.has(id) && !out.has(id)) out.set(id, week + j);
  return out;
}
// «Jan 4»: the real Monday (08:00 UTC) a week of the Shop begins
const mondayText = (week) => { const d = new Date(clock.weekStartOf(week)); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };

// Piastra «Banner Catalog» (spec 4.1): paid Jewels (CATALOG_PAY_TYPE 3, payStone always 0) price 1; the list greys the button (catalogPlate);
// a /gacha/draw for it is refused (no banner 9001 in the catalogue, payType 3 not in DRAWABLE_PAY); Details opens
// the catalogue (detailUrl del master).
function catalogRow() {
  return gd.drawMedalTypeRow({ drawMedalTypeId: gd.CATALOG_ID, name: 'Banner Catalog', payType: CATALOG_PAY_TYPE, price: 1, sortId: 1,
    bannerUrl: CATALOG_PLATE_URL, detailUrl: '/web/gacha/catalog', comment: 'Open Details to browse all banners' });
}

// sortId: il client raggruppa le piastre in una mappa per sortId della lista (non quello del master,
// che non legge) e le mostra per sortId crescente, poi drawMedalTypeId: un numero intero diverso per ogni piastra
// (senza, JSON.stringify lo toglie e il client rifiuta la lista: «200 ERROR:75», I-138).
function plate(b, webBase, userLimitedCount, price, sortId, warrant = warrantFields({}), kept = false) {
  return {
    validAdd: 0, drawMedalTypeId: b.drawMedalTypeId, drawType: b.drawType || 1, sortId, payType: b.payType, price,
    lotCount: b.lotCount, isDayLimited: b.dayLimit || b.vipFree || b.totalLimit ? 1 : 0, userLimitedCount,
    userWarrantDisplayOfTime: warrant.userWarrantDisplayOfTime,
    name: b.name, description: b.name, bannerUrl: `${webBase}/web/gacha/img/${b.drawMedalTypeId}${kept ? `-kept${KEPT_STYLE}` : imgStyleOf(b) ? `-v${imgStyleOf(b)}` : ''}.png`, // -kept: stessa immagine con il bollino «KEPT IN SHOP»
    warrantMedalIds: warrant.warrantMedalIds, drawTicketlimitDate: '2030-12-31 23:59:59',
  };
}

// Striscia della garanzia sulla piastra (sotto-progetto 2b, ricerca §2). Senza pity: la striscia di oggi
// (userWarrantDisplayOfTime 1 con warrantDisplayOfTime 1 del master: compare il comment). Con pity il master ha
// warrantDisplayOfTime = pity e validComment 0 (make-banners.warrantOf): il client scrive «<nome> guaranteed in N
// tries!» con N = userWarrantDisplayOfTime e i nomi di warrantMedalIds, che con validComment 0 NON puo' essere
// vuota (crash, Review Focus 4). N = estrazioni che mancano alla pity (pity - sinceFeatured, mai sotto 1);
// warrantMedalIds = i bersagli alla stella promessa (ex.pityIds; catalogo vecchio senza slots: la vetrina), la
// medaglia del pityGift (Present Box), oppure, se la pity non ha bersagli alla data, 0 (striscia nascosta) e il
// primo id del pool, solo perche' la lista non sia vuota. Senza pool (ex undefined: expandFor ha lanciato, log in
// server.js) o con il pool vuoto (log qui, una riga per banner) gli id vengono dal catalogo: prima le varianti dei
// pityNames, poi una medaglia qualsiasi del banner (vetrina, nomi, liste, sotto-set), infine la prima del catalogo.
// I-153 (analisi in docs/notes/shop.md#i153): con piu' nomi il client unisce «<important>nome</important>» con «, »
// e «, or » prima dell'ultimo (testi 106180302/305/306) e il testo ha un limite di 1024 byte
// (con «<xml>%s</xml>»): oltre J = 963 byte la striscia esce «A guaranteed in !». Un id per nome
// (nameOf = nome della riga medal del master servito; il client toglie gia' i doppioni, si tiene il primo, come lui);
// J <= WARRANT_LIST_MAX: lista dei nomi (validComment 0); oltre, make-banners.warrantOf scrive validComment 1 e un
// testo di categoria; guardWarrant nasconde la striscia se un master vecchio ha ancora validComment 0 oltre il limite.
const WARRANT_LIST_MAX = 900; // margine sotto il limite duro (un «&» escapato costerebbe 4 byte in piu')
const WARRANT_HARD_MAX = 963; // limite del client per N fino a 99: J <= 965 - cifre di N
const utf8Bytes = (s) => Buffer.byteLength(String(s), 'utf8');
const nameGetter = (nameOf) => (typeof nameOf === 'function' ? nameOf : nameOf instanceof Map ? (id) => nameOf.get(id) : null);
// un id per nome, il primo nell'ordine dato (senza nameOf: gli id come sono); un id senza riga medal resta
function warrantDedupe(ids, nameOf) {
  const get = nameGetter(nameOf);
  if (!get) return [...ids];
  const seen = new Set();
  return ids.filter((id) => {
    const n = get(id), k = n === undefined ? `#${id}` : `=${n}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
// J = byte UTF-8 della lista unita dal client: 1 nome = il nome; k >= 2 nomi distinti = somma(23 + byte(nome))
// + 2·(k-2) + 5 (23 = «<important></important>», «, » fra i nomi, «, or » prima dell'ultimo); 0 senza nameOf
function warrantStripBytes(ids, nameOf) {
  const get = nameGetter(nameOf);
  if (!get) return 0;
  const names = [...new Set((ids || []).map(get).filter((n) => n !== undefined))];
  if (names.length < 2) return names.length ? utf8Bytes(names[0]) : 0;
  return names.reduce((sum, n) => sum + 23 + utf8Bytes(n), 0) + 2 * (names.length - 2) + 5;
}

const NO_WARRANT = { userWarrantDisplayOfTime: 1, warrantMedalIds: [] };
const warrantWarned = new Set();
function bannerMedalIds(b, catalog) {
  const medals = catalog?.medals || {}, g = b.guarantee || {}, p = b.pool || {};
  const ids = (names) => names.flatMap((n) => (medals[n]?.ids || []).map(([id]) => id));
  const pity = ids(g.pityNames || []);
  if (pity.length) return [...new Set(pity)].sort((x, y) => x - y);
  const names = [...(p.featured || []), ...(p.names || []), ...(g.list || []), ...(g.slots || []).flatMap((x) => x.names || []),
    ...(p.sets || []).flatMap((k) => catalog?.subsets?.[k]?.names || []), ...Object.keys(medals)];
  const any = ids(names)[0];
  return any ? [any] : [];
}
function warrantFields(b, ex, state = {}, catalog = null, nameOf = null) {
  const g = b.guarantee || {};
  if (!g.pity) return { ...NO_WARRANT, warrantMedalIds: [] };
  const left = Math.max(1, g.pity - (state.sinceFeatured || 0));
  if (g.pityGift) return { userWarrantDisplayOfTime: left, warrantMedalIds: [g.pityGift[1]] };
  const targets = (ex?.pityIds || []).length ? ex.pityIds : Array.isArray(g.slots) ? [] : ex?.featuredIds || [];
  if (targets.length) return { userWarrantDisplayOfTime: left, warrantMedalIds: warrantDedupe(targets, nameOf) };
  const any = Object.values(ex?.pool || {}).flat()[0];
  if (any) return { userWarrantDisplayOfTime: 0, warrantMedalIds: [any] };
  const ids = bannerMedalIds(b, catalog);
  if ((ex || !ids.length) && !warrantWarned.has(b.drawMedalTypeId)) {
    warrantWarned.add(b.drawMedalTypeId);
    console.log(`  [gacha] ${b.rowId} ${b.name}: striscia della pity senza pool${ids.length ? `, warrantMedalIds dal catalogo (${ids.slice(0, 3).join(',')})` : ' e nessuna medaglia nel catalogo: warrantMedalIds vuota'}`);
  }
  return { userWarrantDisplayOfTime: 0, warrantMedalIds: ids };
}

// Difesa (final review 2b, M2): validComment viene dal master servito (drawMedalType.json, make-banners.js), la
// pity dal catalogo vivo. Se i due non sono allineati (catalogo rigenerato senza make-banners, o il contrario) una riga
// con validComment 0 puo' incontrare NO_WARRANT: lista vuota = crash del client. Allora striscia nascosta
// (userWarrantDisplayOfTime 0) e una medaglia per la lista: la vetrina alla data (ex.featuredIds), poi gli id del
// catalogo (bannerMedalIds), il primo id del pool, infine safeMedalId del master; una riga di log per banner.
// I-153: con validComment 0 e J > WARRANT_HARD_MAX (master non rigenerato dopo I-153) striscia nascosta e un solo id,
// una riga di log per banner; con validComment 1 e pity il client non legge warrantMedalIds (il
// comment mostra solo userWarrantDisplayOfTime): basta il primo id.
const commentWarned = new Set();
const stripWarned = new Set();
function guardWarrant(w, b, ex, catalog, validComment, safeMedalId, nameOf = null) {
  const list = w.warrantMedalIds || [];
  if (validComment === 0 && list.length && warrantStripBytes(list, nameOf) > WARRANT_HARD_MAX) {
    if (!stripWarned.has(b.drawMedalTypeId)) {
      stripWarned.add(b.drawMedalTypeId);
      console.log(`  [gacha] ${b.rowId} ${b.name}: striscia della pity di ${warrantStripBytes(list, nameOf)} byte con validComment 0 `
        + `(oltre ${WARRANT_HARD_MAX}, I-153: master da rigenerare con make-banners.js): striscia nascosta, warrantMedalIds [${list[0]}]`);
    }
    return { userWarrantDisplayOfTime: 0, warrantMedalIds: [list[0]] };
  }
  if (validComment === 1 && b.guarantee?.pity && list.length > 1) return { ...w, warrantMedalIds: [list[0]] };
  if (validComment !== 0 || list.length) return w;
  const pick = (ex?.featuredIds || [])[0] ?? bannerMedalIds(b, catalog)[0] ?? Object.values(ex?.pool || {}).flat()[0] ?? safeMedalId;
  const ids = pick != null ? [pick] : [];
  if (!commentWarned.has(b.drawMedalTypeId)) {
    commentWarned.add(b.drawMedalTypeId);
    console.log(`  [gacha] ${b.rowId} ${b.name}: validComment 0 nel master ma nessun bersaglio della pity nel catalogo `
      + `(master e catalogo da rigenerare insieme): striscia nascosta, warrantMedalIds [${ids.join(',')}]`);
  }
  return { userWarrantDisplayOfTime: 0, warrantMedalIds: ids };
}

function catalogPlate(webBase) {
  // isDayLimited 1 + userLimitedCount 0 = the client's own «no draws left» state (as an already used DAILY DEAL!):
  // grey button, the tap does nothing and sends no request, no «Chances left today» strip; Details still opens
  // (I-135, benched 05-11 on save i135g)
  return { ...plate({ drawMedalTypeId: gd.CATALOG_ID, payType: CATALOG_PAY_TYPE, lotCount: 1, name: 'Banner Catalog' }, webBase, 0, 1, 1),
    isDayLimited: 1, userLimitedCount: 0, bannerUrl: `${webBase}${CATALOG_PLATE_URL}` };
}

// Limiti giornalieri: al cambio di giorno (clock.dayIndex) si azzera solo «used».
function usedToday(player, key, realMs) {
  const g = gstate(player);
  return g.day === clock.dayIndex(realMs) ? g.used?.[key] || 0 : 0;
}
function dayLeft(player, b, realMs) {
  if (isFreeDaily(b)) return Math.max(0, 1 - usedToday(player, VIP_FREE, realMs));
  if (!b.dayLimit) return 0;
  return Math.max(0, b.dayLimit - usedToday(player, b.drawMedalTypeId, realMs));
}
// Estrazioni rimaste per la piastra (userLimitedCount): il minore fra limite del giorno e limite totale
// (totalLimit su player.gacha.count, Ruling 28); 0 se il banner non ha limiti (isDayLimited 0).
function drawsLeft(player, b, realMs) {
  const left = [];
  if (isFreeDaily(b) || b.dayLimit) left.push(dayLeft(player, b, realMs));
  if (b.totalLimit) left.push(Math.max(0, b.totalLimit - drawCount(player, b)));
  return left.length ? Math.min(...left) : 0;
}

// exFor(banner) -> expandPool del banner alla data del giocatore (server.js expandFor) e catalog (ripiego senza pool):
// per la striscia della garanzia; validCommentOf(banner) = validComment della riga drawMedalType servita, safeMedalId =
// ultimo ripiego per warrantMedalIds (guardWarrant), nameOf(medalId) = nome della riga medal servita (I-153: un id per
// nome e lunghezza della striscia)
function gachaListData(banners, player, { realMs, webBase, sizes, storyQuest, storyDay, shopFrom, shopTo, show, seasonal, pinned, exFor, catalog, validCommentOf, safeMedalId, nameOf, tutorial = false }) {
  ticketsOf(player);
  const list = shopBanners(banners, { storyQuest, storyDay, shopFrom, shopTo, sizes, show, seasonal, pinned });
  gstate(player).listedCurrency = listedCurrency(list);
  const warrantOfList = (b) => {
    const ex = exFor?.(b);
    return guardWarrant(warrantFields(b, ex, drawState(player, b), catalog, nameOf), b, ex, catalog, validCommentOf?.(b), safeMedalId, nameOf);
  };
  // Catalog sortId 1, poi 10, 20, ... nell'ordine di shopBanners (i piu' recenti prima, spec 4.3).
  return {
    gachaList: [catalogPlate(webBase), ...(tutorial ? [plate(TUTORIAL_BANNER, webBase, drawsLeft(player, TUTORIAL_BANNER, realMs),
      priceFor(TUTORIAL_BANNER, player), TUTORIAL_LIST_SORT)] : []), ...list.map((b, i) => plate(b, webBase, drawsLeft(player, b, realMs), priceFor(b, player), 10 * (i + 1),
      warrantOfList(b), !!pinned && b.drawMedalTypeId === pinned.drawMedalTypeId))],
    petGachaList: [],
  };
}

function checkDraw(banner, player, body, { realMs, freeSlots, sizes, storyQuest, show, vip = false }) {
  if (!banner) return `banner ${body?.drawMedalTypeId} sconosciuto`;
  if (banner.catalogOnly) return 'banner solo nel catalogo';
  if ((banner.vipDraw || banner.vipFree) && !vip) return 'VIP Draw senza il benefit VIP'; // il client mostra il lucchetto (I-134)
  if (!DRAWABLE_PAY.includes(banner.payType)) return `payType ${banner.payType} non estraibile`;
  if (banner.unlockQuest > storyQuest && !show?.has(banner.rowId)) return 'banner bloccato';
  if (!sizes.has(banner.lotCount)) return `animazione per ${banner.lotCount} medaglie assente`;
  if (Number(body?.count) !== banner.lotCount) console.log(`  [gacha] count ${body?.count} diverso da lotCount ${banner.lotCount}: vale lotCount`);
  if (banner.totalLimit && drawCount(player, banner) >= banner.totalLimit) return 'limite totale raggiunto';
  if (isFreeDaily(banner) && dayLeft(player, banner, realMs) < 1) return 'Free Deal gia\' usata oggi';
  if (!isFreeDaily(banner) && banner.dayLimit && dayLeft(player, banner, realMs) < 1) return 'limite giornaliero raggiunto';
  const price = priceFor(banner, player);
  if (balance(player, banner) < price) return `${walletName(banner)} ${balance(player, banner)} < ${price}`;
  // freeSlots: room left up to the storage capacity + 50 (the original client allows exceeding it by 50; I-334). The client sends the
  // draw while it is still under capacity + 50, whatever the lot (I-409, tester 08-12: 3044 / 3000 and a 10-draw answered «200 ERROR
  // :76»): refused only once that line is reached, like the client
  if (freeSlots < 1) return `box: ${freeSlots} posti per ${banner.lotCount} medaglie`;
  return null;
}

// Paga l'estrazione e aggiorna i contatori; gotFeatured = uscita una medaglia in vetrina (pity).
function payDraw(banner, player, realMs, gotFeatured) {
  const price = priceFor(banner, player);
  spend(player, banner, price);
  const g = gstate(player), id = banner.drawMedalTypeId;
  (g.count ||= {})[id] = (g.count[id] || 0) + 1;
  (g.sinceFeatured ||= {})[id] = gotFeatured ? 0 : (g.sinceFeatured[id] || 0) + 1;
  if (isFreeDaily(banner) || banner.dayLimit) {
    const day = clock.dayIndex(realMs);
    if (g.day !== day) { g.day = day; g.used = {}; }
    const key = isFreeDaily(banner) ? VIP_FREE : id;
    (g.used ||= {})[key] = (g.used[key] || 0) + 1;
  }
  return price;
}

const drawState = (player, b) => ({ draws: drawCount(player, b), sinceFeatured: gstate(player).sinceFeatured?.[b.drawMedalTypeId] || 0 });

// Draw result overlay of one drawn medal (effectNumbers, plan 2026-11-23 draw-rare-effects; research
// tmp/gacha_re/rare_effect/report.txt; the client reads only this number, FUN_00c6f68c): 2 = Draw_LimitRareMedal (rainbow ring),
// a 7-star that arrives with its guilt at the tier maximum (about 9 original videos, none against); 1 = Draw_RareMedal
// (starburst), rule not recovered: our approximation (user 23-11, declared in the Notices) = a BOOSTED copy, or a 5-star or
// better on a banner whose top rarity is 6 or less (2016: every 5-star; Nov 2017 All Epics: every tile); else 0.
const EFFECTS_TEXT = 'Result effects: the rainbow ring on a 7★ Medal that arrives with its Special Attack Bonus at the maximum is original; '
  + 'the gold starburst is reconstructed (its original rule is lost): BOOSTED Medals, and 5★ or better on draws whose top rarity is 6★ or less.';
function drawEffect({ rare, guiltMax, boosted, topRare }) {
  if (rare === 7 && guiltMax) return 2;
  if (boosted || (topRare <= 6 && rare >= 5)) return 1;
  return 0;
}

// I-537: the gift the window after the draw shows (MedalInfo_DrowBonus_ver131.json + Draw_Bonus.lwf, served since resources 357): the
// first bonus of the banner, else the gift of its guarantee. One per banner: the client reads its type, id and number in the
// drawMedalType row (validAdd, addType, addId, addNum, addSkill*). null = the banner has none
function giftOf(banner) {
  const row = (banner.bonus || [])[0] || banner.guarantee?.pityGift;
  if (!Array.isArray(row) || !row[0] || !row[1]) return null;
  return { type: row[0], id: row[1], num: row[2] || 1, skillId: row[3] || 0 };
}

// gachaBonus: addType 1 = no window; any other type opens it, type 3 (Medal) only with the ids of the Medals just given, which
// the client looks up in its own list
// effectNumbers: drawEffect of each medal (1/2 open Draw_RareMedal / Draw_LimitRareMedal, served since resources 160), 0 missing
function drawResultFields(userMedalIds, firstIds, effects = [], gift = null) {
  const gachaBonus = gift ? { addType: gift.type, number: gift.num, userMedalIds: gift.userMedalIds || [] } : { addType: 1, number: 0, userMedalIds: [] };
  return { gachaBonus, firstGetUserMedalIds: firstIds, userMedalIds, effectNumbers: userMedalIds.map((_, i) => effects[i] || 0) };
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAY = { 1: 'Jewels', 4: 'Bronze Tickets', 5: 'Silver Tickets', 6: 'Gold Tickets', 7: 'Platinum Tickets', 8: 'Draw Tickets', 9: 'Draw Points' };
const CURRENCY_NAME = { spooky: 'Spooky Cookies', moogle: 'Moogle Points', holiday: 'Holiday Draw Tickets', draw: 'Draw Tickets' };
// payType sconosciuto: ripiega su Jewels (1) o Tickets, senza lanciare; payType 8: valuta del banner
const unitOf = (b) => (b.payType === 8 ? CURRENCY_NAME[b.currency] || PAY[8] : PAY[b.payType] || (b.payType === 1 ? 'Jewels' : 'Tickets'));
const priceText = (b, price) => (price === 0 ? 'Free' : `${price} ${price === 1 ? unitOf(b).replace(/s$/, '') : unitOf(b)}`);
const num = (n) => n.toLocaleString('en-US');
// Riga sui gradini di prezzo (FIRST_FREE o in calo a ogni estrazione); '' se il prezzo e' unico.
function priceSteps(b) {
  const p = b.prices || [];
  if (p.length < 2) return '';
  if (p[0] === 0) return `<p class="n">First draw free, then ${num(p[1])} ${unitOf(b)}.</p>`;
  return `<p class="n">Price falls with each draw: ${p.map(num).join(' → ')} ${unitOf(b)}.</p>`;
}
const priceLine = (b) => (b.catalogOnly === 'INCOMPLETE' ? ''
  : `${esc(priceText(b, firstPrice(b)))}, ${b.lotCount ?? '?'} Medal${b.lotCount === 1 ? '' : 's'}`);
const firstPrice = (b) => ((b.prices || []).length ? Math.max(0, b.prices[0]) : 1);
// Stile delle pagine originali (reference\shop_odds_details\NOTE.md: notice 46003 da Wayback e screenshot di Draw
// Odds): fondo #043654, testo bianco spaziato, titoli «■» azzurri #00d4ed, frasi chiave arancio/giallo, tabelle con
// bordi bianchi e intestazione #365e76, sezioni gialle «6★Medals» con «↑PAGE TOP», nomi colorati per attributo.
// Narrow screens (phones in portrait, <= 700 CSS px): the in-game landscape WebView (~830 px) never matches, so the approved
// wide look is unchanged. Shared narrow design of the catalogue pages: single column, body text >= 15 px, tap targets
// >= 44 px, buttons full width, tables kept inside the page width (cells wrap), Medal lists in 2 columns.
const PAGE_NARROW_CSS = '@media (max-width:700px) and (min-height:481px){body{padding:6px 12px 40px;overflow-wrap:break-word}h1{font-size:21px;line-height:1.35}'
  + '.s{font-size:15px;line-height:1.6;padding:2px 12px}.b.now,.b.pinned{padding-left:10px}'
  + '.btn{display:block;box-sizing:border-box;width:100%;min-height:44px;padding:9px 14px;text-align:center;line-height:1.3}'
  + 'table{width:100%;font-size:15px;table-layout:auto}th,td{padding:4px 4px;overflow-wrap:break-word}th{overflow-wrap:normal}'
  + '.ml{columns:2;column-gap:14px}.why{padding:6px 10px}.top a{display:inline-block;padding:8px 0}'
  + '.pinmsg{font-size:19px}.back{padding:9px 26px 10px}}';
// side: HTML accanto al titolo, a destra (pulsante «⚙ Filters» del Catalog); head: the whole header in place of the title (the Banner
// Catalog, detail-cards.js catalogHead, user 26-11)
function page(title, body, cls = '', side = '', head = '') {
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>body{margin:0;background:#043654;color:#fff;font:17px/1.8 sans-serif;letter-spacing:.4px;padding:6px 18px 40px}'
    + 'h1{font-size:22px;margin:8px 0 4px;color:#fff}h2{color:#00d4ed;font-size:18px;margin:20px 0 6px}h2:before{content:"\\25A0  "}'
    + 'h3{color:#ffcd4a;font-size:19px;margin:16px 0 4px}a{color:#00d4ed}p{margin:4px 0 8px}'
    + 'img{width:100%;max-width:640px;height:auto;display:block;margin:8px 0}'
    + '.b{border-bottom:2px solid #9fb7c6;padding:10px 0 16px}hr{border:0;border-top:2px solid #9fb7c6;margin:20px 0}'
    + '.n{color:#b9cfdc;font-size:15px}.s{display:inline-block;background:#1a6fa8;border-radius:12px;padding:0 12px;font-size:14px;margin:4px 0}'
    + '.s-now{background:#2e9e3e;font-weight:bold}.s-now:before{content:"\\25B6  "}.s-later{background:#1a6fa8}.s-pinned{background:#b8860b;font-weight:bold}.b.pinned{border-left:5px solid #b8860b;padding-left:10px}.s-locked{background:#5a6470;color:#e0e6ea}.s-locked:before{content:"\\1F512  "}.s-size,.s-catalog{background:transparent;border:1px solid #8aa3b3;color:#b9cfdc}.b.now{border-left:5px solid #2e9e3e;padding-left:10px}.b.locked img{opacity:.55;filter:grayscale(.6)}'
    + '.k{color:#ffa500;font-weight:bold}.y{color:#ffcd4a;font-weight:bold}'
    + 'table{width:97%;margin:6px auto 10px;border-collapse:collapse;table-layout:fixed;font-size:85%}'
    + 'th,td{border:1px solid #fff;padding:4px 8px;text-align:center;vertical-align:middle}th{background:#365e76;font-weight:normal}'
    + 'td.l{text-align:left}ul{margin:4px 0 8px;padding-left:22px}li{margin:3px 0}'
    + '.ml{columns:3;column-gap:18px;list-style:none;padding:0;font-size:15px;line-height:1.6}.ml li{break-inside:avoid}'
    + '.p{color:#ff4a74}.g{color:#5cd94a}.m{color:#62a7ff}.f{font-weight:bold;text-decoration:underline}'
    + '.why{border-left:4px solid #8aa3b3;background:#0a4466;padding:6px 12px;margin:8px 0 4px;font-size:15px;line-height:1.6}'
    + '.why ol{margin:4px 0;padding-left:22px}.why li{margin:2px 0}.why .v{margin:8px 0 2px;padding:6px 10px;background:#0d5a86;border-radius:6px;color:#ffcd4a}.why .v b{color:#fff}.why.now{border-color:#2e9e3e}.why.locked{border-color:#7d8894}.why.later{border-color:#1a6fa8}'
    + '.bar{position:fixed;left:0;right:0;bottom:0;padding:10px 16px;background:linear-gradient(rgba(2,24,40,0),rgba(2,24,40,.92) 35%)}'
    + '.back{display:inline-block;padding:7px 26px 8px;border-radius:10px;border:2px solid #9fd4ff;color:#fff;text-decoration:none;'
    + 'font:italic bold 20px sans-serif;letter-spacing:1px;background:linear-gradient(#5aa8ff,#2556c8 55%,#1b3f9c);'
    + 'box-shadow:0 2px 0 #0b2a66,inset 0 1px 0 rgba(255,255,255,.5);text-shadow:0 1px 2px #0a2a6a}'
    + '.back span{display:inline-block;margin-left:12px;width:14px;height:9px;border:3px solid #fff;border-left:0;border-radius:0 8px 8px 0;vertical-align:1px;position:relative}.back span:after{content:"";position:absolute;left:-7px;bottom:-8px;border-style:solid;border-width:6px 9px 6px 0;border-color:transparent #fff transparent transparent}'
    + 'body.hb{padding-bottom:90px}'
    + '.pin{margin:10px 0}.btn{display:inline-block;padding:7px 22px;border-radius:10px;border:2px solid #ffe08a;color:#fff;text-decoration:none;font:bold 18px sans-serif;background:linear-gradient(#e0a020,#a8700a)}'
    + '.btn[data-on="0"]{border-color:#ffb0b0;background:linear-gradient(#ff5a5a,#d81e2e 55%,#9c1020)}' // «Remove from the Shop» rosso come OK, diverso dal «Keep» arancio (utente 26-10)
    + '.pinmsg{display:none;border:3px solid #5cd94a;background:#0d4a2a;border-radius:10px;padding:10px 14px;margin:10px 0;text-align:center;font:bold 22px/1.3 sans-serif;color:#fff;box-shadow:0 0 12px rgba(92,217,74,.5)}'
    + '.pinmsg small{display:block;font:15px/1.4 sans-serif;color:#e6f5ea;margin-top:5px}.pinmsg.off{border-color:#ffa500;background:#5a3a08;box-shadow:0 0 12px rgba(255,165,0,.5)}.pinmsg.err{border-color:#ff4a74;background:#5a1224;box-shadow:none}'
    + '.top{text-align:right;font-size:15px}.box{border:2px solid #ffcd4a;padding:6px 10px;margin:8px 0}' + PAGE_NARROW_CSS + '</style></head><body' + (cls ? ` class="${cls}"` : '') + '>'
    + (head ? `<style>${cards.HEAD_CSS}</style>${head}` : side ? `<div class="hdr"><h1>${esc(title)}</h1>${side}</div>` : `<h1>${esc(title)}</h1>`) + `${body}</body></html>`;
}

// Ultima quest della storia restaurata (spec 4.4): oltre, i banner restano bloccati «in attesa dell'aggiornamento».
const RESTORED_QUEST = 979; // 525 fino al 21-10; poi le missioni 526-979 (I-009)
const FUTURE = ' — coming with a future update';
const CATALOG_ONLY_TEXT = {
  PVP_TICKETS: `Requires PvP tickets${FUTURE}`, DRAW_POINTS: `Draw Points${FUTURE}`,
  VIP_TWIN: 'VIP variant, not reproduced', INCOMPLETE: 'Original details missing — not available',
  // messo da server.js (sanitizeBanners): uno slot senza medaglie, es. le Blue Fairy che arrivano col PvP
  NO_MEDALS: `Medals not available yet${FUTURE}`,
};
// Stato di un banner per catalogo e dettagli. ctx = {storyQuest, sizes, show, shown}: shown = drawMedalTypeId nella lista dello Shop.
function stateOf(b, ctx) {
  if (b.catalogOnly) return { key: 'catalog', text: CATALOG_ONLY_TEXT[b.catalogOnly] || 'Not available' };
  if (b.unlockQuest > ctx.storyQuest && !ctx.show?.has(b.rowId)) {
    return { key: 'locked', text: `Unlocks after Story Quest ${b.unlockQuest}${b.unlockQuest > RESTORED_QUEST ? FUTURE : ''}` };
  }
  if (!ctx.sizes.has(b.lotCount)) return { key: 'size', text: 'This draw size is not available yet' };
  if (ctx.pinnedRowId === b.rowId && pinnable(b, ctx)) return { key: 'pinned', text: pinnedText(b, ctx) };
  if (ctx.shown?.has(b.drawMedalTypeId)) return { key: 'now', text: 'In the Shop now' };
  const back = ctx.returnWeeks?.get(b.drawMedalTypeId);
  if (back !== undefined) return { key: 'later', text: `In the Shop from ${mondayText(back)}` };
  return { key: 'later', text: `Not in the Shop now${pinnable(b, ctx) ? ' — can be kept in the Shop' : ''}` };
}

const dates = (b) => `${esc(b.start)} to ${esc(b.end || 'open end')}${b.end && b.endSource !== 'original' ? ' (end date reconstructed)' : ''}`;
const r2 = (x) => Math.round(x * 10000) / 100;
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
const rar = (o) => `${o.rare}★ ${o.pct}%`;

// «<=4» -> «4 or lower», «>=5» -> «5 or higher» (etichette di slotOdds)
const tierWords = (t) => String(t).replace(/^<=(\d+)$/, '$1 or lower').replace(/^>=(\d+)$/, '$1 or higher');
// Tabella «Medal | Rarity | Probability» (o i livelli di un banner evolve), condivisa da dettagli e Draw Odds; le
// posizioni consecutive con le stesse probabilita' diventano una riga sola («Medal 2-10»).
function oddsTable(banner, ex, medalNames) {
  if (banner.pool?.mode === 'evolve') {
    return '<table><tr><th>Medal</th><th>Probability</th></tr>'
      + (ex.weighted || []).map(([id, w]) => `<tr><td class="l">${esc(medalNames?.get(id) || `#${id}`)}</td><td>${r2(w)}%</td></tr>`).join('') + '</table>';
  }
  const every = banner.guarantee?.every;
  const rows = gd.slotOdds(banner, ex).map((s) => {
    const lead = s[0]?.list ? `${every ? `every ${ordinal(every)} draw: ` : ''}one of the listed Medals ${s[0].own
      ? '(each at its own rarity, all equally likely)' : '(featured Medals twice as likely)'}` : ''; // own: I-151
    const kind = s[0]?.kind === 'epic' ? `Epic Medal, ${s[0].n} equally likely` : s[0]?.kind === 'tier' ? `Tier ${tierWords(s[0].tier)}` : s[0]?.kind === 'trait' ? (s[0].names ? s[0].names.map(traitLabel).join(' or ') : 'Trait Medal slot') : s[0]?.kind === 'pity' ? 'guaranteed Medal slot' : '';
    return { what: [kind, lead].filter(Boolean).join(', '), odds: s };
  });
  const groups = [];
  rows.forEach((r, i) => {
    const last = groups[groups.length - 1];
    if (last && last.what === r.what && JSON.stringify(last.odds) === JSON.stringify(r.odds)) last.to = i + 1;
    else groups.push({ ...r, from: i + 1, to: i + 1 });
  });
  return '<table><tr><th style="width:26%">Medal</th><th>Rarity</th><th style="width:22%">Probability</th></tr>' + groups.map((g) => {
    const label = `Medal ${g.from}${g.to > g.from ? `-${g.to}` : ''}`;
    const span = g.odds.length > 1 ? ` rowspan="${g.odds.length}"` : '';
    return g.odds.map((o, k) => `<tr>${k ? '' : `<td${span}>${label}${g.what ? `<div class="n">${esc(g.what)}</div>` : ''}</td>`}`
      + `<td><span class="y">${o.rare}★</span></td><td>${o.pct}%</td></tr>`).join('');
  }).join('') + '</table>';
}

function skillSection(banner, skillNames) {
  const spec = banner.skill;
  const rows = (SKILL_TABLES[spec?.table] || []).filter(([n]) => !skillNames || skillNames.has(n));
  if (!rows.length) return '';
  const who = spec.slots === 'first' ? 'the first Medal of the draw' : 'every Medal of the draw';
  return `<h2>Skills</h2><p class="n">Original rates (notice). Chance of each skill on ${who}; other Medals have no skill.</p>`
    + `<table><tr><th>Skill</th><th style="width:30%">Probability</th></tr>${rows.map(([n, pct]) => `<tr><td class="l">${esc(n)}</td><td>${pct}%</td></tr>`).join('')}</table>`;
}

// Garanzia scritta ma senza medaglie estraibili alla data del banner (lista o vetrina vuote in expandPool):
// i dettagli lo dicono invece di promettere una garanzia che non scatta (correzione finale D).
const NOT_REPRODUCED = 'This guarantee is not reproduced yet.';
// I-420: banners whose in-game Draw Probabilities page is known (catalogue rarityOdds, from footage of the time)
const ODDS_ORIGINAL = 'Rarity odds of this draw: original (the in-game Draw Probabilities page, seen in a video of the time).';
// I-421: banners of the same format whose own page was not found (catalogue oddsDeduced)
const ODDS_DEDUCED = 'Rarity odds deduced from the Ticket Draws of Sept. 2020 and Holiday 2020 (same format), whose original odds are known.';
// an original table may carry a note too (oddsNote, e.g. the page shared by three one-day deals, B0704-B0706)
const oddsNote = (banner) => (banner.oddsDeduced ? banner.oddsNote || ODDS_DEDUCED : banner.oddsNote ? `${ODDS_ORIGINAL} ${banner.oddsNote}` : ODDS_ORIGINAL);
// v3 (slots): i bersagli sono ex.pityNames (o il regalo pityGift, che non dipende dal pool); percorso vecchio: ex.featuredNames.
const hasSlotsOf = (banner) => Array.isArray(banner.guarantee?.slots);
const pityHasTargets = (banner, ex) => !ex || (hasSlotsOf(banner)
  ? !!banner.guarantee.pityGift || (ex.pityNames || []).length > 0 : (ex.featuredNames || []).length > 0);
// nomi del catalogo in minuscolo -> «HD Axel», «Illustrated Kairi [EX]»
const UPPER_WORDS = new Set(['hd', 'ex', 'sp', 'sn', 'dx', 'ii', 'iii', 'iv']);
const niceName = (n) => String(n).replace(/[A-Za-z0-9+]+/g, (w) => (UPPER_WORDS.has(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)));
// nome del catalogo -> nome del master (medal.json) via gli id di ex (medalInfo, pityNames, slotNames); senza id, niceName
function namer(ex, medalNames) {
  const ids = new Map();
  for (const [id, info] of ex?.medalInfo || []) if (!ids.has(info.name)) ids.set(info.name, id);
  for (const [n, , v] of [...(ex?.pityNames || []), ...(ex?.slotNames || []).flat()]) {
    const id = Object.values(v || {}).flat()[0];
    if (id != null && !ids.has(n)) ids.set(n, id);
  }
  return (n) => (ids.has(n) && medalNames?.get(ids.get(n))) || niceName(n);
}
const niceList = (a, nm = niceName) => (a || []).map(nm).join(', ');
const pityText = (banner, ex, medalNames) => {
  const g = banner.guarantee;
  const who = hasSlotsOf(banner) && (g.pityNames || []).length ? `${niceList(g.pityNames, namer(ex, medalNames))}${g.pityStar ? ` (${g.pityStar}★)` : ''}` : 'Featured Medal';
  if (hasSlotsOf(banner) && g.pityGift) return esc((banner.bonus || []).length ? `${who} is sent to your Present Box (original: included in the draw) within ${g.pity} draws.` : `${who} is given with the draw within ${g.pity} draws.`);
  // pityMode 'every' (B0584, B0770): il notice dice che il contatore non si azzera se il bersaglio esce da solo
  if (g.pityMode === 'every') return esc(`${who} guaranteed every ${g.pity} draws (original): the count does not restart when one of these Medals comes out earlier.${pityHasTargets(banner, ex) ? '' : ` ${NOT_REPRODUCED}`}`);
  return esc(`${who} guaranteed within ${g.pity} draws (original).${pityHasTargets(banner, ex) ? '' : ` ${NOT_REPRODUCED}`}`);
};
// v3: una riserva a lista con nomi scritti ma nessuna medaglia estraibile alla data (ex.slotNames[j] vuoto)
const listLost = (banner, ex) => !!ex && (hasSlotsOf(banner)
  ? banner.guarantee.slots.some((s, j) => s.kind === 'list' && (s.names || []).length && !(ex.slotNames?.[j] || []).length)
  : (banner.guarantee?.list || []).length && !(ex.listNames || []).length);

// Righe dei Details per le garanzie v3 e i potenziamenti (catalogo version 3); vuoto senza guarantee.slots/enhance.
const tierRange = (s) => (s.tierMin == null && s.tierMax == null ? '' : s.tierMin == null ? ` Tier ${s.tierMax} or lower`
  : s.tierMax == null ? ` Tier ${s.tierMin} or higher` : s.tierMin === s.tierMax ? ` Tier ${s.tierMin}` : ` Tier ${s.tierMin}-${s.tierMax}`);
function onText(on, nm) {
  if (on?.pity) return 'Guaranteed Medal (pity)';
  if (on?.slots) return `Medal ${on.slots.map((i) => i + 1).join(', ')}`;
  if (on?.names) return niceList(on.names, nm);
  if (on && ('star' in on || 'tierMin' in on)) {
    return `${on.star ? `${on.star}★` : 'Any'}${tierRange(on)} Medals${on.excludePrime ? ' (not Prime)' : ''}`;
  }
  return 'Eligible Medals';
}
// Trait Medal #N -> «Trait Medal #N (for <medaglia>)» (server/trait_medals.json, I-084 parte B)
const TRAIT_FOR = new Map(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'trait_medals.json'), 'utf8')).map((e) => [e.n, e.name]));
const traitKnown = (n) => TRAIT_FOR.has(Number((/^trait medal #(\d+)$/.exec(n) || [])[1]));
function traitLabel(n) {
  const m = /^trait medal #(\d+)$/.exec(n);
  const name = m && TRAIT_FOR.get(Number(m[1]));
  return m ? `Trait Medal #${m[1]}${name ? ` (for ${name})` : ''}` : niceName(n);
}
const NOT_REPRODUCED_KINDS = {
  trait: 'Trait Medal: not reproduced where the Medal it belongs to is unknown (numbers missing from the surviving lists), a regular Medal of the same rarity instead.',
  traitSlots: 'Trait Medal slots: not reproduced, regular Medals of the same rarity instead.',
  skill: 'Guaranteed max-level Skill: not reproduced for Skills that do not exist in this restoration.',
  epic: 'Epic-only draw: not reproduced, the full set of Medals is drawn.',
  pity: 'Pity Medal: not reproduced, the target Medal is not available in this restoration.',
  imitation: 'Imitation Medal bonus: not reproduced.',
};
const RULE_LINE = 'Any 7★ Medal: comes with its Special Attack Bonus maxed (original)'; // gacha-data.maxGuiltRule
function guaranteeSection(banner, ex, medalNames) {
  const nm = namer(ex, medalNames);
  const g = banner.guarantee || {}, e = banner.enhance || {}, out = [];
  for (const s of g.slots || []) {
    const n = s.count || 1;
    if (s.kind === 'epic') out.push(`${n}x Epic Medal, Tier 3 or higher (original guarantee; every Epic Medal equally likely, reconstructed)`);
    else if (s.kind === 'tier') out.push(`${n}x ${s.star}★${tierRange(s)}${(s.names || []).length ? ` (or ${niceList(s.names, nm)})` : ''}`);
    else if (s.kind === 'trait' && (s.names || []).some(traitKnown)) out.push(`${n}x ${s.names.map((t) => traitLabel(t).replace(' (for ', ` (${s.star}★, for `)).join(' or ')}`);
    else if (s.kind === 'trait') out.push(`${n}x Trait Medal (${s.star}★)`);
    else out.push(`${n}x one of the listed Medals (${s.star}★${s.up && gd.UPGRADE?.[s.star] ? `, ${Math.round(gd.UPGRADE[s.star] * 100)}% chance of ${s.star + 1}★, reconstructed` : ''})`);
  }
  // I-472: 6★ Medals of the 5★ slots before 15 July 2016
  if ((ex?.earlySix || []).length) out.push(`${niceList(ex.earlySix, nm)}: 6★ only, can come out of any 5★ slot (reconstructed)`);
  // testo per voce (2c/G10): prima ogni preset diceva «Special Attack Bonus maxed», anche con 1-3 o 0 pallini
  const presetText = (p) => (p.guilt === 'max' ? 'comes with its Special Attack Bonus maxed'
    : p.dots === 'max' ? 'comes with all Special Attack dots filled'
      : Array.isArray(p.dots) ? `comes with ${p.dots[0]} to ${p.dots[1]} Special Attack dots`
        : `comes with ${p.dots} Special Attack dot${p.dots === 1 ? '' : 's'}`);
  for (const p of e.preset || []) out.push(`${onText(p.on, nm)}: ${presetText(p)} (original)`);
  // with presets listed, the general rule of the drawn 7-stars, so that a preset on one slot does not suggest the opposite
  if ((e.preset || []).length && (banner.rarityMix || []).some(([r]) => r >= 7)) out.push(RULE_LINE);
  for (const b of e.boosted || []) {
    const stats = [b.str ? `+${b.str} STR` : '', b.def ? `+${b.def} DEF` : ''].filter(Boolean).join(', ');
    const rec = b.on && ('star' in b.on || 'tierMin' in b.on) ? ', reconstructed' : ''; // valori nostri: la frase non li dava
    out.push(b.chance === 'guaranteed' ? `${onText(b.on, nm)}: boosted version guaranteed (${stats}${rec})`
      : `${onText(b.on, nm)}: Small chance of a boosted version (${stats}${rec}): ${Math.round(gd.boostChanceOf(banner) * 100)}% per eligible Medal (${banner.boostPct == null ? 'reconstructed' : banner.oddsDeduced ? 'deduced' : 'original'})`);
  }
  for (const m of e.maxSkill || []) out.push(`${onText(m.on, nm)}: Max-level Skill (${m.skills.map(niceName).join(', ')})`);
  for (const k of e.notReproduced || []) if (NOT_REPRODUCED_KINDS[k]) out.push(NOT_REPRODUCED_KINDS[k]);
  const box = g.erratum ? `<div class="box">${esc(g.erratum)}</div>` : '';
  return `${out.length ? `<h2>Guarantees and bonuses</h2><ul>${out.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${box}`;
}

// classe di colore dell'attributo (medal.attribute: 1 Power, 2 Speed, 3 Magic), come i nomi nei notice originali
const ATTR_CLASS = { 1: 'p', 2: 'g', 3: 'm' };
// cosa vuol dire lo stato del banner (richiesta dell'utente 19-10: «Not in the Shop now» non si capiva)
const STATE_WHY = {
  now: 'You can draw from this banner in the Shop now.',
  locked: 'Clear the Story Quest above to reach the date of this banner. In the original game banners followed the calendar; here they follow your progress in the Story.',
};
// «Not in the Shop now» con la rotazione settimanale (I-165): passi brevi con le date vere del periodo e della
// settimana mostrata, poi la risposta per questo banner in evidenza (HTML, testi gia' sicuri)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const niceDay = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`;
// the notice that explains the Story calendar (routes-info-album.js RULES_NOTICE, «Your Story is your calendar»; #<slug of its title>)
const SHOP_NOTICE_LINK = '/web/notices#differences-from-the-original-game';
// «Mar 9 – 15, 2017», «Mar 9 – Apr 5, 2017», «Dec 29, 2016 – Jan 4, 2017»
function spanDays(from, to) {
  if (from === to) return niceDay(from);
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${niceDay(from)} – ${niceDay(to)}`;
  const [m1, d1] = [MONTHS[Number(from.slice(5, 7)) - 1], Number(from.slice(8, 10))], [m2, d2] = [MONTHS[Number(to.slice(5, 7)) - 1], Number(to.slice(8, 10))];
  return m1 === m2 ? `${m1} ${d1} – ${d2}, ${to.slice(0, 4)}` : `${m1} ${d1} – ${m2} ${d2}, ${to.slice(0, 4)}`;
}
const ordinalWeek = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')}`;
function laterWhy(banner, w, ctx) {
  const sea = seasonOf(banner);
  if (sea) return `<p class="v">Seasonal banner: it returns to the top of the Shop every year, <b>${windowText(sea)}</b> (UTC, real calendar), when it is the most recent unlocked edition of its season.</p>`;
  if (!w) return esc('This banner is not in the Shop this week.');
  const end = banner.end || '2099-12-31';
  let verdict;
  if (end < w.day) verdict = 'This banner ran <b>before</b> your period, so it will not come back to the Shop'
    + (pinnable(banner, ctx || {}) ? (ctx.fromCatalog ? ', unless you keep it in the Shop with the button below' : ', unless you keep it in the Shop from the Banner Catalog') : '') + '. You can still see its Medals and rates here.';
  else if (banner.start > w.periodEnd) verdict = 'This banner comes in a <b>later period</b>: keep going in the Story.';
  else {
    for (let d = 1; d <= w.n && !verdict; d++) {
      const k = (w.k + d) % w.n;
      const from = new Date(Date.parse(w.day + 'T00:00:00Z') + 7 * k * 86400000).toISOString().slice(0, 10);
      const to = new Date(Math.min(Date.parse(from) + 6 * 86400000, Date.parse(w.periodEnd))).toISOString().slice(0, 10);
      // returnWeeks (I-536): the weeks where the Shop has room for it; without it (tests) the dates alone
      const back = ctx?.returnWeeks?.get(banner.drawMedalTypeId), on = back === undefined ? '' : `, ${mondayText(back)}`;
      if (ctx?.returnWeeks ? back === clock.weekIndex(ctx.realMs) + d : banner.start <= to && end >= from) verdict = `It comes to the Shop <b>${d === 1 ? `next Monday${on}` : `in ${d} weeks (on a Monday${on})`}</b>, when the Shop shows ${niceDay(from)} - ${niceDay(to)}.`;
    }
    verdict ||= 'It is in your period, but the Shop is full in its weeks.';
  }
  // the box in short sentences, as the «Your Story is your calendar» part of the notices (routes-info-album.js RULES_NOTICE, user
  // 26-11: the period's weeks start on its first day, the switch is every real Monday)
  // why a Story range gives dates (user 26-11): the Shop follows the Story, each range of Story Quests is a period of the original game;
  // the notice that explains it in full is linked («Your Story is your calendar» in «Differences from the original game»)
  const at = w.qFrom ? `You are at Story Quests ${w.qFrom}-${w.qTo}` : 'Your Story is in this period';
  const weeks = `${w.n} week${w.n === 1 ? '' : 's'}`;
  return '<b>How the Shop works</b>'
    + '<p>On this server the Shop follows your Story, not today\'s date: each range of Story Quests matches a period of the original game.</p>'
    + `<p>${at} → the original period <b>${spanDays(w.day, w.periodEnd)}</b> (${weeks}), so the Shop offers the banners of those weeks.</p>`
    + (w.n > 1 ? `<p>It shows one week at a time (now <b>${spanDays(w.from, w.to)}</b>) and moves to the next every Monday (08:00 UTC); after the last week it starts again.</p>`
      : '<p>The Shop shows that week until your Story reaches the next period.</p>')
    + `<p class="n">Details: <a href="${SHOP_NOTICE_LINK}">«Differences from the original game» notice ›</a></p>`
    + `<p class="v">${verdict}</p>`;
}
// Codice condiviso (ES5, XMLHttpRequest: WebView di Android 9) dei pulsanti «Keep in the Shop» / «Remove from the Shop»
// di Details e Catalog: l'elemento porta data-pin (URL del POST) e data-on (1 = fissa, 0 = toglie); khuxPin manda il
// POST, mostra nel riquadro `box` la conferma ben visibile (scorrendo fino a lei) e chiama onOk(fissato).
const PIN_JS = 'var KHUX_PIN={1:["Pinned!","Leave and re-enter the Shop to see it.","pinmsg"],0:["Removed.","Leave and re-enter the Shop.","pinmsg off"]};'
  + 'function khuxSet(el,id,pinned){var p=el.getAttribute("data-k")==="pet"?"pet":"";el.setAttribute("data-pin",pinned?"/web/gacha/unpin"+p:"/web/gacha/pin"+p+"/"+id);el.setAttribute("data-on",pinned?"0":"1");el.innerHTML=pinned?"Remove from the Shop":"<img class=\\"ic\\" src=\\"/web/special/icon/pin.png\\" alt=\\"\\">Keep in the Shop";}'
  + 'function khuxSay(box,cls,head,sub){box.className=cls;box.innerHTML="";var b=document.createElement("div"),s=document.createElement("small");b.textContent=head;s.textContent=sub;box.appendChild(b);box.appendChild(s);box.style.display="block";if(box.scrollIntoView)box.scrollIntoView(false);}'
  + 'function khuxPin(el,box,onOk){var on=el.getAttribute("data-on")==="1",m=KHUX_PIN[on?1:0],x=new XMLHttpRequest();x.open("POST",el.getAttribute("data-pin"));'
  + 'x.onload=function(){if(x.status===200){var r={};try{r=JSON.parse(x.responseText)||{};}catch(e){}khuxSay(box,m[2],m[0],on&&r.note||m[1]);if(onOk)onOk(on,on&&r.state);}else khuxSay(box,"pinmsg err","Could not change the Shop","This banner cannot be kept.");};'
  + 'x.onerror=function(){khuxSay(box,"pinmsg err","Could not reach the server","Try again.");};x.send("");return false;}';
// Pulsante dei Details (solo dal Catalog): dopo il POST sparisce e al suo posto compare il riquadro di conferma.
function pinButton(banner, ctx) {
  if (!ctx?.fromCatalog || !pinnable(banner, ctx)) return '';
  const pinned = ctx.pinnedRowId === banner.rowId;
  const url = pinned ? '/web/gacha/unpin' : `/web/gacha/pin/${banner.drawMedalTypeId}`;
  const repl = !pinned && ctx.pinnedRowId && ctx.pinnedName ? `<div class="n">Replaces: ${esc(ctx.pinnedName)}</div>` : '';
  return `<div class="pin">${repl}<a class="pk${DETAIL_KEEP}" id="pinbtn" href="#" data-pin="${url}" data-on="${pinned ? 0 : 1}" `
    + `onclick="return khuxPin(this,document.getElementById('pinmsg'),function(){document.getElementById('pinbtn').style.display='none';})">${pinned ? 'Remove from the Shop' : `${cards.KEEP_LABEL_ICON}Keep in the Shop`}</a><div id="pinmsg" class="pinmsg"></div></div>`
    + `<script>${PIN_JS}</script>`;
}
// VIP Draw (I-134): il pass a pagamento dell'originale qui si guadagna con le missioni settimanali (vip-benefit.js)
// Free Deal giornaliere: una sola estrazione al giorno fra tutte (isFreeDaily)
const FREE_DAILY_TEXT = 'Free Deal: all Free Deals share one free draw a day, kept in the Shop or not: choose which one to draw (not original: each Free Deal had its own daily draw).';
const VIP_DRAW_TEXT = 'VIP Draw: needs the VIP benefit. Complete all Weekly Missions of a week to get it for the rest of that week and the whole next week (in the original it came with a paid weekly pass).';
function detailPage(banner, ex, medalNames, ctx) {
  const evolve = banner.pool?.mode === 'evolve';
  const st = stateOf(banner, ctx);
  const pity = banner.guarantee?.pity ? `<p class="k">★ ${pityText(banner, ex, medalNames)}</p>` : '';
  const garanzie = !evolve && ex && banner.rarityMix?.length ? guaranteeSection(banner, ex, medalNames) : '';
  const gtext = [banner.guaranteesText, listLost(banner, ex) ? NOT_REPRODUCED : ''].filter(Boolean).map(esc).join(' ');
  const rated = !!(ex && banner.rarityMix?.length) && banner.catalogOnly !== 'INCOMPLETE';
  const featured = new Set(ex?.pityIds || []);
  const attr = ctx?.medalAttr;
  const pool = evolve || !rated ? '' : Object.entries(ex.pool).sort((a, b) => b[0] - a[0]).map(([r, ids]) => {
    const byName = new Map();
    for (const id of ids) {
      const n = medalNames.get(id) || `#${id}`;
      if (!byName.has(n)) byName.set(n, { cls: ATTR_CLASS[attr?.get(id)] || '', f: false });
      if (featured.has(id)) byName.get(n).f = true;
    }
    const names = [...byName.keys()].sort();
    return `<h3>${r}★Medals (${names.length})</h3><ul class="ml">${names.map((n) => {
      const v = byName.get(n);
      const cls = [v.cls, v.f ? 'f' : ''].filter(Boolean).join(' ');
      return `<li${cls ? ` class="${cls}"` : ''}>${esc(n)}</li>`;
    }).join('')}</ul>`;
  }).join('');
  const lim = gd.limitText(banner);
  const head = priceLine(banner) ? `<p class="k">★ ${priceLine(banner).replace(', ', ' for ')}${lim ? `, ${lim}` : ''}.</p>${priceSteps(banner)}` : '';
  const legend = attr ? '<p class="n">Names: <span class="p">Power</span>, <span class="g">Speed</span>, <span class="m">Magic</span>'
    + `${featured.size ? ', <span class="f">guaranteed Medal</span>' : ''}.</p>` : '';
  const rates = rated ? `<h2>Draw rates</h2><p class="n">${banner.rarityOdds ? oddsNote(banner) : 'Medal rarities of each draw: original. Chances of one more star: reconstructed for this restoration.'}</p>`
    + `<p class="n">${esc(EFFECTS_TEXT)}</p>`
    + `${oddsTable(banner, ex, medalNames)}${pity}${garanzie}${skillSection(banner, ctx.skillNames)}${evolve ? '' : `<hr><h2>Medals in this draw</h2>${legend}`}${pool}` : '';
  const vip = (banner.vipDraw ? `<p class="k">★ ${esc(VIP_DRAW_TEXT)}</p>` : '') + (isFreeDaily(banner) ? `<p class="k">★ ${esc(FREE_DAILY_TEXT)}</p>` : '');
  const back = ctx?.fromCatalog ? `<div class="bar"><a class="back" href="/web/gacha/catalog#c${banner.drawMedalTypeId}">BACK<span></span></a></div>` : '';
  return page(banner.name, `<img src="/web/gacha/img/${banner.drawMedalTypeId}.png" alt="">${head}${vip}`
    + `<span class="s s-${st.key}">${esc(st.text)}</span>${st.key === 'pinned' && pinNote(banner, ctx) ? `<div class="why later">${esc(pinNote(banner, ctx))}</div>` : st.key === 'later' ? `<div class="why later">${laterWhy(banner, ctx?.shopWeek, ctx)}</div>` : STATE_WHY[st.key] ? `<div class="why ${st.key}">${esc(STATE_WHY[st.key])}</div>` : ''}${pinButton(banner, ctx)}`
    // the sections as cards (detail-cards.js, user 26-11; a heading inside the notice box stays where it is)
    + cards.cardSections(`<h2>Campaign Period</h2><p>Original banner: ${cards.cyan(dates(banner))}.</p>${gtext ? `<h2>Deal Details</h2><p>${gtext}</p>` : ''}`)
    + `${cards.cardSections(`${ctx?.noticeSection || ''}${rates}`)}${back}<style>${cards.CARD_CSS}${cards.KEEP_BTN_CSS}</style>`, back ? 'hb' : '');
}

function oddsPage(entries) {
  const list = entries.filter(({ banner, ex }) => ex && banner.rarityMix?.length);
  const toc = list.length > 1 ? `<p>${list.map(({ banner }, i) => `<a href="#b${i}">${esc(banner.name)}</a>`).join(' / ')}</p>` : '';
  return page('Probabilities', '<a id="top"></a>' + toc
    + '<p class="n">Medal rarities of each draw are original; the chances of one more star are reconstructed for this restoration. Percentages are rounded.</p>'
    + list.map(({ banner, ex, medalNames }, i) => `<div class="b" id="b${i}"><h3>[${esc(banner.name)}]</h3>`
      + `${banner.guarantee?.pity ? `<p class="k">★ ${pityText(banner, ex, medalNames)}</p>` : ''}`
      + `${banner.rarityOdds ? `<p class="n">${oddsNote(banner)}</p>` : ''}${oddsTable(banner, ex, medalNames)}${list.length > 1 ? '<div class="top"><a href="#top">↑PAGE TOP</a></div>' : ''}</div>`).join(''));
}

// Ricerca per medaglia del Catalog (sp3 7.1): entries = [{ banner, names: [nome di medaglia] }] (pool espanso piu' nomi delle
// garanzie); confronto senza maiuscole, con gli spazi multipli ridotti, per parte del nome. q vuota = tutti i banner.
const searchKey = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
function medalSearch(entries, q) {
  const key = searchKey(q);
  return new Set(entries.filter((e) => !key || (e.names || []).some((n) => searchKey(n).includes(key))).map((e) => e.banner.drawMedalTypeId));
}

// Catalog per anno di gioco e pannello Filters (sp3 7.1-7.2). Anno di un banner = data di inizio; gli anni vanno da un
// anniversario (7 aprile, uscita del gioco nel 2016) al giorno prima del successivo: 0 = Launch year ... 5 = Final months
// (dal 2021-04-07); date fuori intervallo ripiegano su 0 / 5.
function gameYearOf(start) {
  const s = String(start || '');
  const i = Number(s.slice(0, 4)) - 2016 - (s.slice(5, 10) < '04-07' ? 1 : 0);
  return Number.isFinite(i) ? Math.max(0, Math.min(5, i)) : 0;
}
const GAME_YEARS = [0, 1, 2, 3, 4, 5].map((i) => ({
  name: i === 0 ? 'Launch year' : i === 5 ? 'Final months' : `Year ${i + 1}`,
  sub: i === 0 ? 'Apr 2016 → 1st 🎂' : i === 5 ? '5th 🎂 → end' : `${ordinal(i)} 🎂 → ${ordinal(i + 1)} 🎂`,
  phrase: i === 0 ? 'the launch year' : i === 5 ? 'the final months' : `Year ${i + 1}`,
  dates: i === 5 ? 'Apr 7, 2021 – end' : `Apr 7, ${2016 + i} – Apr 6, ${2017 + i}`,
}));
// «Your Story progress is here» on the year tabs of every catalog (user 27-11, design A4): the game year of the player's Story week
// (ctx.shopFrom, the Shop week of storyCtx()) carries an orange tag sticking out above the tab and an orange line under it, never
// «All years»; no known position (no shopFrom) = no marker, and a year without a tab has none
const HERE_TITLE = 'Your Story is in this year';
const HERE_TEXT = 'Your Story progress is here';
const hereYear = (ctx) => (ctx && /^\d{4}-\d\d-\d\d/.test(ctx.shopFrom || '') ? gameYearOf(ctx.shopFrom) : null);
// the tab row of a catalog with a marker gets room above for the tag (class « hr» on .tabs)
const hereRow = (ctx) => (hereYear(ctx) === null ? '' : ' hr');
// the marker is a child overlay of the tab (the line = its inset shadow), so it survives the className rewrites of the pages
const hereMark = (ctx, i) => (hereYear(ctx) === Number(i) ? `<span class="here"><span class="hc" title="${HERE_TITLE}" aria-label="${HERE_TITLE}">${cards.LOCATION_ICON}${HERE_TEXT}</span></span>` : '');
const HERE_CSS = '.tab{position:relative;overflow:visible}.tabs.hr{padding-top:19px}'
  + '.tab .here{position:absolute;left:0;top:0;right:0;bottom:0;box-shadow:inset 0 -3px 0 #f07800;pointer-events:none}'
  + '.tab .here .hc{position:absolute;left:50%;bottom:100%;-webkit-transform:translateX(-50%);transform:translateX(-50%);display:block;box-sizing:border-box;height:15px;line-height:15px;padding:0 9px 0 5px;white-space:nowrap;'
  + 'background:linear-gradient(#ffb02e,#f07800);color:#fff;font-size:11px;font-weight:bold;letter-spacing:0;text-shadow:0 1px 1px #8a3c00;border-radius:6px 6px 0 0;box-shadow:0 -1px 3px rgba(0,0,0,.5);pointer-events:auto}'
  + '.tab .here .ic{display:inline-block;width:12px;height:12px;vertical-align:-2px;margin:0 3px 0 0}'
  // phones (user 27-11): the tag of the last two tabs is anchored to the right edge of its tab (it grows to the left), so it never leaves
  // the screen; the other tabs and large screens keep it centred over the tab
  + '@media (max-width:900px) and (max-height:480px),(max-width:900px) and (min-height:481px){.tab:nth-last-child(-n+2) .here .hc{left:auto;right:0;-webkit-transform:none;transform:none}}';
// PAID WITH (spec 7.2, revisione del 20-10): Jewels = payType 1, Platinum = 7, Draw Ticket = 8 con valuta draw, Seasonal =
// 8 con spooky/holiday/moogle, Other = 4/5/6/9 (e ogni payType sconosciuto). VIP e' a parte (flag del banner, qualunque moneta).
const SEASONAL_CURRENCIES = new Set(['spooky', 'holiday', 'moogle']);
function payGroupOf(b) {
  if (b.payType === 1) return 'jewel';
  if (b.payType === 7) return 'platinum';
  if (b.payType === 9) return 'points';
  if (b.payType >= 4 && b.payType <= 6) return ['bronze', 'silver', 'gold'][b.payType - 4]; // PvP tickets (PvP Part 6)
  if (b.payType === 8) return b.currency === 'draw' ? 'draw' : SEASONAL_CURRENCIES.has(b.currency) ? 'seasonal' : 'other';
  return 'other';
}
const isVip = (b) => !!b.vipDraw || (b.flags || []).includes('VIP');
// icone originali delle valute (JP 4.3.1, servite da /web/gacha/icon/<chiave>.png; recon/tools/shop_icons.py le prepara).
// Se non si caricano l'<img> resta un quadrato vuoto di misura fissa: l'impaginazione non cambia.
const PAY_ICON_KEYS = ['jewel', 'platinum', 'draw', 'seasonal', 'vip', 'bronze', 'silver', 'gold', 'points'];
const payIcon = (k) => `<img class="ic" src="/web/gacha/icon/${k}.png" alt="">`;
const SEASONAL_ICON_KEYS = [...SEASONAL_CURRENCIES]; // own ticket picture on each row (I-542); «seasonal» stays on the filter
const PAY_ICON = Object.fromEntries(PAY_ICON_KEYS.map((k) => [k, `${payIcon(k)} `]));
const PAY_OPTS = [['all', 'All'], ['jewel', `${payIcon('jewel')}Jewels`], ['platinum', `${payIcon('platinum')}Platinum Ticket`], ['draw', `${payIcon('draw')}Draw Ticket`], ['seasonal', `${['holiday', 'spooky', 'moogle'].map(payIcon).join('')}Seasonal tickets`], ['bronze', `${payIcon('bronze')}Bronze Ticket`], ['silver', `${payIcon('silver')}Silver Ticket`], ['gold', `${payIcon('gold')}Gold Ticket`], ['vip', `${payIcon('vip')}VIP`], ['free', 'Free Deals'], ['points', `${payIcon('points')}Draw Points`]];
// SHOW: «In the Shop now» comprende il fissato; «Unlocked, not in the Shop now» = later e size; i banner solo catalogo
// (stato catalog) compaiono solo con «All banners»
// BANNER TYPE (user request 03-11): medal banners or Spirit Blind Box deals (pet-draw-pages.catalogSection, rows
// data-kind="spirit" in a .ksec section that hides when none of its rows is shown); only when ctx.spirit (KHUX_PET_DRAW)
const KIND_OPTS = [['all', 'All'], ['medal', 'Medals'], ['spirit', 'Spirit parts']];
// DRAW BONUS (I-330, user 03-12): the deals that gave Limited VIP Coins with each draw (vipCoinsOf), with the original coin icon
const GIVES_OPTS = [['all', 'All'], ['vipcoin', '<img class="ic" src="/web/special/icon/vipcoin.png" alt="">Limited VIP Coins']];
const SHOW_OPTS = [['all', 'All banners'], ['now', '▶ In the Shop now'], ['unl', 'Unlocked, not in the Shop now'], ['lock', '🔒 Still locked']];
// date della riga: «Apr 7 – Apr 13, 2016», «Dec 16, 2016 – Jan 6, 2017» (come le bozze)
function niceRange(b) {
  if (!b.end) return `${niceDay(b.start)} – open end`;
  const from = b.start.slice(0, 4) === b.end.slice(0, 4) ? niceDay(b.start).replace(/, \d{4}$/, '') : niceDay(b.start);
  return `${from} – ${niceDay(b.end)}${b.endSource !== 'original' ? ' (end date reconstructed)' : ''}`;
}
// the Medal Gallery block (I-242) under the intro of the Banner Catalog: medal-gallery.js entryHtml / ENTRY_CSS, required when
// the page is built (medal-gallery.js -> special-pages.js -> gacha.js: a require at load time would be circular)
const MEDAL_GALLERY_HREF = '/web/medals/gallery?from=catalog';
const medalGallery = () => require('./medal-gallery');
const CATALOG_CSS = 'img.ic{display:inline-block;width:1.3em;height:1.3em;max-width:none;vertical-align:middle;margin:-.15em .25em 0 0;border:0}'
  + '.hdr{display:flex;align-items:center;justify-content:space-between;gap:10px}'
  + '.fbtn,.ok{border:0;color:#fff;background:linear-gradient(#f08a3a,#d4541c);border-radius:18px;padding:5px 16px;font:bold 15px sans-serif;box-shadow:0 2px 0 #8a3510;cursor:pointer;white-space:nowrap}'
  + '.dot{display:inline-block;background:#fff;color:#d4541c;border-radius:10px;padding:0 7px;margin-left:6px;font-size:13px;line-height:1.5}.dot:empty{display:none}'
  + '.gy{color:#00d4ed;font-size:13px;letter-spacing:.5px;margin:10px 0 3px;line-height:1.4}.gy span{color:#b9cfdc;letter-spacing:0}'
  + '.tabs{display:flex;gap:3px}.tab{flex:1 1 0;min-width:0;border:0;font-family:inherit;cursor:pointer;text-align:center;background:#0d4a70;border-radius:7px 7px 0 0;padding:4px 1px 3px;line-height:1.15;color:#b9cfdc;letter-spacing:0}'
  + '.tab b{display:block;font-size:11.5px;color:#fff}.tab small{display:block;font-size:9px}.tab .c{display:block;color:#ffa500;font-weight:bold;font-size:12px}'
  + '.tab.on{background:linear-gradient(#25c4d8,#0a8fa3);color:#e9fbff}.tabline{height:3px;background:#0a8fa3;margin-bottom:8px}' + HERE_CSS
  + '.sum{background:#06283e;border-radius:6px;padding:6px 10px;margin:0 0 6px;font-size:15px;line-height:1.7}.sum .n1{color:#ffa500;font-weight:bold}'
  + '.tag{display:inline-block;background:#0d5f86;border:1px solid #39a7cf;border-radius:14px;padding:0 4px 0 10px;margin:3px 4px 0 0;font-size:14px;line-height:1.6}'
  + '.tag a{display:inline-block;background:#043654;border-radius:10px;width:20px;text-align:center;margin-left:5px;color:#fff;text-decoration:none}.clear{font-size:14px;margin-left:3px;color:#5fe0f0;font-weight:bold}'
  // a side bar on every row (the Raid / Event Catalog rows: neutral, green now, gold kept), so pictures and buttons line up (user 26-11)
  + '.cat .b{border-left:5px solid #5d8aa6;padding-left:10px}.cat .b{display:flex;gap:12px;align-items:center;padding-top:8px;padding-bottom:8px;border-bottom:1px solid #2f5d78}.cat .b.hide{display:none}'
  + cards.LIST_CSS('.cat .b')
  + '.cat .im{flex:0 0 46%;max-width:300px}.cat .im img{margin:0;border-radius:4px}.cat .info{flex:1;min-width:0;line-height:1.4}'
  + '.cat .nm{color:#fff;font-weight:bold;text-decoration:none}.cat .n,.cat .pay{font-size:14px}.pay{color:#ffcd4a}.cat .s{font-size:13px;margin:3px 0 0}'
  + '.dim{display:none;position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(1,12,20,.68);z-index:5}'
  + '.sheet{display:none;position:fixed;left:10px;right:10px;top:52px;max-width:560px;margin:0 auto;max-height:calc(100% - 64px);overflow:auto;box-sizing:border-box;'
  + 'background:#0b3d5c;border:2px solid #39a7cf;border-radius:10px;padding:10px 14px;box-shadow:0 6px 18px rgba(0,0,0,.6);z-index:6;line-height:1.5}'
  + 'body.fo .dim,body.fo .sheet{display:block}.shd{display:flex;justify-content:space-between;align-items:center}.shd b{font-size:18px}'
  + '.x{background:#043654;border:1px solid #39a7cf;border-radius:50%;width:30px;height:30px;color:#fff;font-size:15px;cursor:pointer;padding:0}'
  + '.sheet h4{margin:10px 0 4px;color:#00d4ed;font-size:13px;letter-spacing:1px}'
  + '.search{display:flex;align-items:center;background:#fff;border-radius:18px;padding:2px 12px;color:#7a8a96}'
  + '.search input{flex:1;min-width:0;border:0;outline:0;font:16px sans-serif;color:#222;background:transparent;padding:4px 6px}'
  // the Keep / Remove button of the other catalogs (detail-cards.js KEEP_BTN_CSS, user 26-11; «Remove from the Shop» red, user 26-10)
  + cards.KEEP_BTN_CSS
  + '.cat .pinmsg{font-size:16px;padding:6px 8px;margin:6px 0 0}.cat .pinmsg small{font-size:13px}'
  + '.hint{color:#9fb7c6;font-size:13px;margin:3px 0 0 4px}.opts{display:flex;flex-wrap:wrap;gap:6px}'
  + '.o{border:1px solid #5d8aa6;border-radius:16px;padding:3px 12px;font:14px sans-serif;color:#d9e6ee;background:#083048;cursor:pointer}'
  + '.o.on{background:#00a6bb;border-color:#7beaf7;color:#fff;font-weight:bold}.o.st-now.on{background:#2e9e3e;border-color:#7be08a}'
  + '.o.st-unl.on{background:#1a6fa8;border-color:#62a7ff}.o.st-lock.on{background:#5a6470;border-color:#9aa4ae}'
  + '.foot{display:flex;justify-content:space-between;align-items:center;margin-top:14px}.ok{padding:6px 20px}.ok:disabled{opacity:.6;cursor:default}.reset{color:#b9cfdc;font-size:14px}'
  // narrow screens (<= 700 px, see PAGE_NARROW_CSS): full-width Filters button under the title, year tabs in one row that
  // scrolls sideways, filter options in one column, banner rows as stacked cards (picture, name, state, full-width button)
  + '@media (max-width:700px) and (min-height:481px){.hdr{flex-wrap:wrap;gap:4px 10px}.hdr h1{flex:1 1 auto}'
  + '.hdr .fbtn{flex:1 1 100%;min-height:46px;font-size:17px;border-radius:12px;margin:2px 0 6px}.dot{font-size:15px}'
  + '.gy{font-size:15px}.tabs{display:block;overflow-x:auto;white-space:nowrap;-webkit-overflow-scrolling:touch;font-size:0;padding-bottom:2px}'
  + '.tab{display:inline-block;vertical-align:bottom;min-width:92px;min-height:50px;margin-right:3px;padding:5px 9px;white-space:nowrap}'
  + '.tab b{font-size:15px}.tab small{font-size:12px}.tab .c{font-size:14px}'
  + '.sum{font-size:15px}.tag{font-size:15px;line-height:2}.tag a{width:28px;line-height:28px;margin-left:6px}.clear{display:inline-block;font-size:15px;padding:6px 2px}'
  + '.cat .b{display:block;background:#06314c;border:1px solid #2f5d78;border-radius:10px;padding:8px 10px 12px;margin:0 0 12px}'
  + '.cat .b.now{border-left:5px solid #2e9e3e}.cat .b.pinned{border-left:5px solid #b8860b}'
  + '.cat .im{display:block;max-width:none}.cat .im img{width:100%;height:auto;max-width:none}.cat .info{margin-top:6px;line-height:1.45}'
  + '.cat .nm{display:block;font-size:18px}.cat .n,.cat .pay{font-size:15px}.cat .s{font-size:15px;margin:6px 0 0}'
  + '.pk{display:block;box-sizing:border-box;width:100%;min-height:44px;margin-top:8px;font-size:16px;padding:8px 12px}'
  + '.cat .pinmsg{font-size:17px}.cat .pinmsg small{font-size:15px}'
  + '.sheet{left:6px;right:6px;top:6px;max-height:calc(100% - 12px);padding:10px 12px 14px}.shd b{font-size:20px}.x{width:44px;height:44px;font-size:18px}'
  + '.sheet h4{font-size:15px;margin:14px 0 6px}.hint{font-size:15px}.search{padding:2px 12px;min-height:44px}.search input{font-size:17px;padding:10px 6px}'
  + '.opts{display:block}.o{display:block;box-sizing:border-box;width:100%;min-height:44px;margin:0 0 6px;padding:8px 14px;border-radius:10px;font-size:16px;text-align:left}'
  + '.foot{flex-direction:column-reverse;align-items:stretch;gap:2px;position:sticky;bottom:-14px;background:#0b3d5c;padding:8px 0 2px;margin-top:10px}.ok{min-height:48px;font-size:17px;border-radius:12px}.reset{display:block;text-align:center;font-size:15px;padding:12px 0}}';
// Filtro tutto lato pagina (ES5, nessuno script esterno). cur = filtri applicati, dr = bozza del pannello (la X la
// scarta, «Show N banners» la applica). Ricerca per medaglia: /web/gacha/search?q= (encodeURIComponent: un «+» crudo
// diventerebbe uno spazio) con 300 ms di attesa dopo l'ultimo tasto e «Searching…» finche' non risponde; risultati in
// cache per testo. Filtri ricordati in sessionStorage (facoltativo, spec 7.2) perche' BACK dai Details ritrovi la lista.
const CATALOG_JS = `(function(){
var Y=__YEARS__,LAB={pay:__PAY__,show:__SHOW__,kind:__KIND__,gives:__GIVES__};
var SHOW={now:{now:1,pinned:1},unl:{later:1,size:1},lock:{locked:1}};
function shownAs(r){return r.st==='pinned'&&r.wait?'later':r.st;}
var HINT='Shows the banners where this Medal can be drawn.',KEY='khuxCatalog';
function $(id){return document.getElementById(id);}
function attr(el,a){return el&&el.getAttribute?el.getAttribute(a):null;}
var rows=[].map.call(document.querySelectorAll('.cat .b'),function(el){return {el:el,id:el.id.slice(1),y:attr(el,'data-year'),pay:attr(el,'data-pay'),vip:attr(el,'data-vip')==='1',free:attr(el,'data-free')==='1',coin:attr(el,'data-coin')==='1',st:attr(el,'data-state'),wait:attr(el,'data-wait')==='1',kind:attr(el,'data-kind')||'medal'};});
var cur={y:'all',kind:'all',pay:'all',gives:'all',show:'all',q:'',ids:null},dr=null,cache={},timer=null,xhr=null,busy=false,err=false;
function copy(s){return {y:s.y,kind:s.kind,pay:s.pay,gives:s.gives,show:s.show,q:s.q,ids:s.ids};}
function match(r,s,anyYear){
if(!anyYear&&s.y!=='all'&&r.y!==s.y)return false;
if(s.kind!=='all'&&r.kind!==s.kind)return false;
if(s.pay==='vip'?!r.vip:s.pay==='free'?!r.free:(s.pay!=='all'&&r.pay!==s.pay))return false;
if(s.gives==='vipcoin'&&!r.coin)return false;
if(s.show!=='all'&&!SHOW[s.show][shownAs(r)])return false;
return !s.q||!s.ids||!!s.ids[r.id];}
function count(s){var n=0;for(var i=0;i<rows.length;i++)if(match(rows[i],s))n++;return n;}
function nf(s){return (s.kind!=='all'?1:0)+(s.pay!=='all'?1:0)+(s.gives!=='all'?1:0)+(s.show!=='all'?1:0)+(s.q?1:0);}
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function plural(n){return n+' banner'+(n===1?'':'s');}
function tag(g,l){return '<span class="tag">'+l+'<a href="#" data-x="'+g+'" aria-label="Remove">×</a></span>';}
function save(){try{sessionStorage.setItem(KEY,JSON.stringify({y:cur.y,kind:cur.kind,pay:cur.pay,gives:cur.gives,show:cur.show,q:cur.q,ids:cur.ids?Object.keys(cur.ids):null}));}catch(e){}}
function render(){
var c={all:0},n=0,i,r,on;for(i=0;i<6;i++)c[i]=0;
for(i=0;i<rows.length;i++){r=rows[i];if(match(r,cur,true)){c.all++;c[r.y]++;}
on=match(r,cur);if(on)n++;r.el.className=r.el.className.replace(/ hide/g,'')+(on?'':' hide');}
[].forEach.call(document.querySelectorAll('.tab'),function(t){var y=attr(t,'data-y');t.className='tab'+(y===cur.y?' on':'');$('yc'+y).textContent=c[y];});
var k=nf(cur),y=cur.y,h='<span class="n1">'+plural(n)+'</span>';
if(y!=='all')h+=' from <b>'+Y[y].phrase+'</b> ('+Y[y].dates+')';
if(!k)h+=y==='all'?' · all years, no filters':' · no filters';
else{h+=y==='all'?' match:':' match your filters:';
if(cur.kind!=='all')h+=' '+tag('kind',LAB.kind[cur.kind]);
if(cur.pay!=='all')h+=' '+tag('pay',LAB.pay[cur.pay]);
if(cur.gives!=='all')h+=' '+tag('gives',LAB.gives[cur.gives]);
if(cur.show!=='all')h+=' '+tag('show',LAB.show[cur.show]);
if(cur.q)h+=' '+tag('q','🔍 &quot;'+esc(cur.q)+'&quot;');
h+=' <a href="#" class="clear" data-x="all">Clear all</a>';}
$('sum').innerHTML=h;$('fdot').textContent=k?k:'';
[].forEach.call(document.querySelectorAll('.ksec'),function(x){x.style.display=x.querySelector('.b:not(.hide)')?'':'none';});save();}
function sync(){
[].forEach.call(document.querySelectorAll('.sheet .opts'),function(box){var g=attr(box,'data-g');[].forEach.call(box.children,function(o){o.className=o.className.replace(/ on/g,'')+(attr(o,'data-v')===dr[g]?' on':'');});});
var b=$('fok'),wait=!!dr.q&&!dr.ids;b.disabled=wait;
b.textContent=busy?'Searching…':wait?'Show banners':'Show '+plural(count(dr));
$('fh').textContent=busy?'Searching…':err?'Could not reach the server. Try again.':HINT;}
function stop(){clearTimeout(timer);if(xhr){var x=xhr;xhr=null;x.abort();}busy=false;err=false;}
function find(q){var x=xhr=new XMLHttpRequest();x.open('GET','/web/gacha/search?q='+encodeURIComponent(q));
x.onload=function(){if(xhr!==x)return;xhr=null;busy=false;var ids={},ok=x.status===200;
if(ok){try{JSON.parse(x.responseText).ids.forEach(function(i){ids[i]=1;});}catch(e){ok=false;}}
if(ok){cache[q]=ids;if(dr&&dr.q===q)dr.ids=ids;}else err=true;if(dr)sync();};
x.onerror=function(){if(xhr!==x)return;xhr=null;busy=false;err=true;if(dr)sync();};x.send();}
function openF(){dr=copy(cur);stop();$('fq').value=dr.q;if(document.body.className.indexOf('fo')<0)document.body.className+=' fo';sync();}
function closeF(){stop();dr=null;document.body.className=document.body.className.replace(/ ?fo/g,'');}
$('fbtn').onclick=openF;$('fx').onclick=closeF;$('dim').onclick=closeF;
$('fq').oninput=function(){var q=this.value.replace(/\\s+/g,' ').replace(/^ | $/g,'');stop();dr.q=q;
if(!q)dr.ids=null;else if(cache[q])dr.ids=cache[q];else{dr.ids=null;busy=true;timer=setTimeout(function(){find(q);},300);}sync();};
$('fq').onkeydown=function(e){if(e.keyCode===13)this.blur();};
[].forEach.call(document.querySelectorAll('.sheet .opts'),function(box){box.onclick=function(e){var v=attr(e.target,'data-v');if(!v||!dr)return;dr[attr(box,'data-g')]=v;sync();};});
$('freset').onclick=function(e){e.preventDefault();stop();dr.kind='all';dr.pay='all';dr.gives='all';dr.show='all';dr.q='';dr.ids=null;$('fq').value='';sync();};
$('fok').onclick=function(){if(!dr||this.disabled)return;var s=dr;s.y=cur.y;closeF();cur=s;render();};
var tks=[].slice.call(document.querySelectorAll('.tk,.tkd'));
[].forEach.call(document.querySelectorAll('.tk'),function(t){t.onclick=function(){var on=t.className.indexOf(' on')<0,d=$('tkd-'+attr(t,'data-tk'));
tks.forEach(function(x){x.className=x.className.replace(/ on$/,'');});var hp=document.querySelector('.tkh');if(hp)hp.className='tkh'+(on?' hid':'');if(on){t.className+=' on';d.className+=' on';if(t.parentNode.scrollIntoView)t.parentNode.scrollIntoView();}};});
[].forEach.call(document.querySelectorAll('button.tkb'),function(b){b.onclick=function(){cur={y:'all',kind:'all',pay:attr(b,'data-pay'),gives:'all',show:'all',q:'',ids:null};render();if($('sum').scrollIntoView)$('sum').scrollIntoView();};});
[].forEach.call(document.querySelectorAll('a.tkb'),function(a){a.onclick=function(){a.textContent='Opening…';};});
$('sum').onclick=function(e){var x=attr(e.target,'data-x');if(!x)return;e.preventDefault();
if(x==='kind'||x==='all')cur.kind='all';if(x==='pay'||x==='all')cur.pay='all';if(x==='gives'||x==='all')cur.gives='all';if(x==='show'||x==='all')cur.show='all';if(x==='q'||x==='all'){cur.q='';cur.ids=null;}render();};
document.querySelector('.tabs').onclick=function(e){var t=e.target;while(t&&!attr(t,'data-y'))t=t.parentNode;if(!t)return;cur.y=attr(t,'data-y');render();};
// BACK from a catalog opened by a ticket box: #tk-<ticket> opens the box again
var tk0=/^#tk-([a-z]+)$/.exec(location.hash);if(tk0)[].forEach.call(document.querySelectorAll('.tk'),function(t){if(attr(t,'data-tk')===tk0[1])t.onclick();});
var K={},last=null;
function kd(b){return attr(b,'data-k')||'medal';}
function rowOf(id){for(var i=0;i<rows.length;i++)if(rows[i].id===id)return rows[i];}
function boxOf(b){return b.parentNode.querySelector('.pinmsg');}
function setSt(r,key,text){r.st=key;r.el.className='b '+key;var s=r.el.querySelector('.s');s.className='s s-'+key;s.textContent=text;}
function later(b){setSt(rowOf(attr(b,'data-id')),'later','Not in the Shop now \u2014 can be kept in the Shop');khuxSet(b,attr(b,'data-id'),false);}
[].forEach.call(document.querySelectorAll('.cat .pk'),function(b){if(rowOf(attr(b,'data-id')).st==='pinned')K[kd(b)]=b;
b.onclick=function(){return khuxPin(b,boxOf(b),function(on,st){
if(last&&last!==b){last.style.display='';boxOf(last).style.display='none';}
var kp=K[kd(b)];if(on){if(kp&&kp!==b){later(kp);kp.style.display='';boxOf(kp).style.display='none';}
setSt(rowOf(attr(b,'data-id')),'pinned',st||'\uD83D\uDCCC Kept in the Shop');rowOf(attr(b,'data-id')).wait=!!st;khuxSet(b,attr(b,'data-id'),true);K[kd(b)]=b;}
else{later(b);if(kp===b)K[kd(b)]=null;}
b.style.display='none';last=b;render();});};});
try{var s=null;if(/^#c/.test(location.hash))s=JSON.parse(sessionStorage.getItem(KEY)||'null');else sessionStorage.removeItem(KEY);if(s&&/^(all|[0-5])$/.test(s.y)&&document.querySelector('.tab[data-y="'+s.y+'"]')){cur.y=s.y;cur.kind=LAB.kind[s.kind]?s.kind:'all';cur.pay=LAB.pay[s.pay]?s.pay:'all';cur.gives=LAB.gives[s.gives]?s.gives:'all';cur.show=LAB.show[s.show]?s.show:'all';
if(s.q&&s.ids){cur.q=s.q;cur.ids={};s.ids.forEach(function(i){cur.ids[i]=1;});cache[s.q]=cur.ids;}}}catch(e){}
render();
var t=location.hash&&document.getElementById(location.hash.slice(1));if(t&&t.className.indexOf(' hide')<0&&t.scrollIntoView)t.scrollIntoView();
})();`;
// I-547 (owner 29-12): the tickets the player has, at the top of the Banner Catalog: the Shop shows one ticket balance with one picture
// for every kind. The three seasonal tickets are one balance (I-389): their three pictures beside one number, never three numbers
const TICKET_COUNTERS = [
  [['draw'], 'Draw Tickets', { payType: 8, currency: 'draw' }],
  [['holiday', 'spooky', 'moogle'], 'Holiday Draw Tickets, Spooky Cookies and Moogle Points', { payType: 8, currency: 'holiday' }],
  [['platinum'], 'Platinum Tickets', { payType: 7 }], [['gold'], 'Gold Tickets', { payType: 6 }], [['silver'], 'Silver Tickets', { payType: 5 }],
  [['bronze'], 'Bronze Tickets', { payType: 4 }], [['points'], 'Draw Points', { payType: 9 }]];
// owner 01-01: a collapsible section as the others, and a grid of four columns (two on an upright phone): the shared balance takes two
// cells, so the seven counters fill two rows; number over name, no half-empty rows
const TICKET_CSS = '#sec-tickets{margin:8px 0 10px}#sec-tickets>.csb{padding:6px 8px}.tks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}'
  + '.tk{display:flex;align-items:center;gap:6px;min-width:0;background:#0d4a70;border:1px solid #39a7cf;border-radius:8px;padding:2px 8px;font-size:12px;line-height:1.2;color:#d9e6ee}'
  + '.tk.w{grid-column:span 2}.tk img.ic{width:24px;height:24px;margin:0;flex:none;object-fit:contain}.tk p{margin:0;min-width:0}.tk b{display:block;color:#ffa500;font-size:16px;line-height:1.15}'
  + '.tk.z{opacity:.55}.tk small{color:#00d4ed;font-size:11px;font-weight:normal}'
  + '@media (max-width:480px) and (min-height:481px){.tks{grid-template-columns:repeat(2,minmax(0,1fr))}.tk.w{order:1}.tk{font-size:13px;padding:4px 8px}.tk small{font-size:12px}}';
// I-594 (owner 02-01-2027, preview approved): tap a counter and a box opens under the grid: how to get that ticket, where to use it, the
// Story Quest it starts from (read from the banners that take it) and a button that filters the list. One text per ticket, checked against
// the data by test-gacha.js: PvP prizes (master rankingReward / pvpScoreReward / mission 4901-4904), missions 4059 / 4060 / 4091, Special
// Login Bonus, campaign gifts, VIP quests, events. The Beginner's Guide only points here
const PVP_OLD = 'in the PvP weeks of May 2018 – March 2019: they come round again';
const TICKET_INFO = {
  draw: { get: [['Limited Missions', 'in the scroll under your avatar, at times'], ['VIP', 'quest <b>VIP! Draw Ticket</b>, some weeks'],
    ['Events', 'quests from March 2019, High Score Challenges'], ['Boards', 'Raid, Cross and a few Avatar Boards'], ['PvP', 'ranking prizes, some weeks from April 2019'],
    ['Gifts', 'Login Bonuses, <b>Campaign Rewards</b> (Notices)']],
  use: '<b>Ticket Draw</b> Deals: 1 ticket a draw, 10 for a draw x10.' },
  holiday: { title: 'Seasonal tickets', wide: true, get: [['Spooky Cookies', 'October events, raids, Union Cross and PvP prizes', 'spooky'],
    ['Holiday Draw Tickets', 'December events, raids, Union Cross, VIP quests and PvP prizes', 'holiday'], ['Moogle Points', 'February events, raids, Union Cross, VIP quests and PvP prizes', 'moogle']],
  use: 'The seasonal Deals, by the real calendar: Oct. 12 – Nov. 2, Dec. 7 – Jan. 6, Feb. 8 – Mar. 7. One balance pays for all three. <b>Plain Draw Tickets do not work here.</b>',
  before: 'The original game had none before. No earlier banner asks for them; any you win sooner stay in your balance.' },
  platinum: { get: [['PvP', 'ranking prizes, in the PvP weeks of September 2018 – October 2020; from March 2019 also a Limited Mission: 30 battles in a week'],
    ['Events', 'the 3rd Anniversary quests of April 2019'], ['Limited Missions', 'in the scroll under your avatar, at times']],
  use: '<b>Platinum Ticket Draw</b>: 1 ticket a draw, always in the Shop.' },
  gold: { get: [['PvP', `ranking prizes, ${PVP_OLD}`]], use: '<b>Gold Ticket Draw</b>: 5 Blue Fairies LV 5–8 for 1 ticket, always in the Shop.' },
  silver: { get: [['PvP', `ranking prizes, ${PVP_OLD}`], ['Limited Missions', '15 and 30 PvP battles in a week, in the PvP weeks from September 2018 to March 2019']],
    use: '<b>Silver Ticket Draw</b>: 5 Blue Fairies LV 4–8 for 1 ticket, always in the Shop.' },
  bronze: { get: [['PvP', `point and ranking prizes, ${PVP_OLD}`]], use: '<b>Bronze Ticket Draw</b>: 5 Blue Fairies LV 1–3 for 1 ticket, always in the Shop.' },
  points: { get: [['Sell Medals', 'an Attack Medal of <b>Tier 2 or higher</b> gives as many points as its Tier (Tier 10 = 10 points)']],
    use: '<b>Draw Points Deal</b>: 100 points a draw.', before: 'Until then, selling a Medal gives no points: keep your high Tier Medals.' } };
const TICKET_INFO_CSS = '.tk{cursor:pointer;position:relative;padding-right:20px}.tk:after{content:"›";position:absolute;right:7px;top:50%;transform:translateY(-50%);color:#39a7cf;font-size:18px}'
  + '.tk.on{border-color:#ffd35a;background:#15608f;opacity:1}.tk.on:after{content:"";right:6px;border:5px solid transparent;border-top-color:#ffd35a;transform:translateY(-25%)}'
  + '.tkh{margin:6px 0 0;color:#bfe3f2;font-size:13px}.tkd{display:none;margin-top:6px;background:#0a3a5a;border:1px solid #ffd35a;border-radius:10px;padding:9px 12px;font-size:14px;line-height:1.35;color:#eaf4fa}.tkd.on{display:block}'
  + '.tkt{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-bottom:7px}.tkt b{font-size:16px;color:#fff}.tkc{border-radius:20px;padding:2px 10px;font-size:12px;font-weight:bold;background:#1f8f55;color:#fff}.tkc.lk{background:#8a5a12}'
  + '.tkg{display:grid;grid-template-columns:3fr 2fr;gap:14px}.tkg h4{margin:0 0 4px;font-size:12px;letter-spacing:.6px;color:#ffd35a}.tkg p{margin:0 0 5px}.tkg p.r{display:grid;grid-template-columns:118px 1fr;gap:8px}'
  + '.tkg.wd p.r{grid-template-columns:185px 1fr}.tkg p.r>span:first-child{color:#7fe0f5;font-weight:bold}.tkg b{color:#ffa500}.tkd .ic{width:18px;height:18px;margin:0;vertical-align:-4px;object-fit:contain}'
  + '.tkw{background:#4a3408;border-radius:6px;padding:5px 9px;margin-top:3px}.tkb{display:inline-block;margin-top:5px;background:#1b7fb5;border:1px solid #6fd0f0;border-radius:16px;color:#fff;padding:5px 14px;font:bold 13px sans-serif;cursor:pointer;text-decoration:none}.tkg h4.tkf{margin-top:8px}.tkl{display:flex;flex-wrap:wrap;gap:6px}.tkl .tkb{margin:0}'
  // phone (phone-css.js PHONE_MQ): the whole box in one screen
  + '@media (max-height:480px) and (max-width:900px){.tkh.hid{display:none}.tkd{padding:7px 12px;line-height:1.3}.tkt{margin-bottom:4px}.tkg{grid-template-columns:8fr 5fr}.tkg p{margin:0 0 3px}.tkg p.r{grid-template-columns:86px 1fr}.tkg.wd p.r{grid-template-columns:150px 1fr}.tkg .tkb{padding:6px 14px}}'
  + '@media (max-width:480px) and (min-height:481px){.tkg{grid-template-columns:1fr;gap:6px}.tkg p.r{grid-template-columns:104px 1fr}.tkg.wd p.r{grid-template-columns:120px 1fr}}';
function ticketInfo(key, name, pay, banners, ctx) {
  const t = TICKET_INFO[key];
  const quest = (cur) => banners.filter((b) => b.payType === pay.payType && !b.catalogOnly
    && (b.payType !== 8 || (cur ? b.currency === cur : walletKey(b.currency) === walletKey(pay.currency)))).reduce((m, b) => Math.min(m, b.unlockQuest), Infinity);
  const q = quest(), locked = q > ctx.storyQuest;
  // the month the original game first had a banner paid with it (owner 02-01: «in che senso start at 940?»)
  const first = banners.filter((b) => b.payType === pay.payType && !b.catalogOnly && b.unlockQuest === q && (b.payType !== 8 || walletKey(b.currency) === walletKey(pay.currency))).map((b) => b.start).sort()[0];
  const since = first ? `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(first.slice(5, 7)) - 1]} ${first.slice(0, 4)}` : '';
  const chip = q === Infinity ? '' : `<span class="tkc${locked ? ' lk' : ''}">${locked ? `From Story Quest ${q} (${since}) · you are at ${ctx.storyQuest}` : 'Unlocked'}</span>`;
  const rows = t.get.map(([what, how, cur]) => {
    const own = cur ? quest(cur) : q; // Moogle Points start later than the other two
    return `<p class="r"><span>${cur ? `${payIcon(cur)} ` : ''}${what}</span><span>${how[0].toUpperCase()}${how.slice(1)}${own !== Infinity && own > q && own > ctx.storyQuest ? `, from Story Quest ${own}` : ''}</span></p>`;
  }).join('');
  const links = ctx.ticketLinks ? ctx.ticketLinks(key) : []; // the catalogs with something that gives it (ticket-sources.js)
  return `<div class="tkd" id="tkd-${key}"><div class="tkt"><b>${t.title || name}</b>${chip}</div><div class="tkg${t.wide ? ' wd' : ''}"><div><h4>HOW TO GET THEM</h4>${rows}`
    + `${locked && t.before ? `<div class="tkw">${t.before}</div>` : ''}</div><div><h4>WHERE TO USE THEM</h4><p>${t.use}</p><button type="button" class="tkb" data-pay="${payGroupOf(pay)}">See these banners</button>${links.length ? `<h4 class="tkf">FIND THEM IN</h4><div class="tkl">${links.map((l) => `<a class="tkb" href="${esc(l.href)}">${l.label} ›</a>`).join('')}</div>` : ''}</div></div></div>`;
}
function ticketsPanel(player, banners, ctx) {
  if (!player) return '';
  const own = { ...player, drawTickets: player.drawTickets && { ...player.drawTickets } }; // ticketsOf may migrate an old save: on a copy
  const body = `<div class="tks">${TICKET_COUNTERS.map(([icons, name, pay]) => {
    const n = balance(own, pay), shared = icons.length > 1;
    return `<div class="tk${shared ? ' w' : ''}${n > 0 ? '' : ' z'}" role="button" data-tk="${icons[0]}">${icons.map(payIcon).join('')}<p><b>${n.toLocaleString('en-US')}${shared ? ' <small>one shared balance</small>' : ''}</b><span>${name}</span></p></div>`;
  }).join('')}</div><p class="tkh">Tap a ticket to see how to get it and where to use it.</p>`
    + TICKET_COUNTERS.map(([icons, name, pay]) => ticketInfo(icons[0], name, pay, banners, ctx)).join('');
  return `<style>${TICKET_CSS}${TICKET_INFO_CSS}</style>${cards.section('tickets', 'draw', 'Your tickets', body + cards.REMEMBER).replace('/web/special/icon/draw.png', '/web/gacha/icon/draw.png')}`;
}
function catalogPage(banners, ctx) {
  const sorted = [...banners].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.drawMedalTypeId - b.drawMedalTypeId));
  const perYear = [0, 0, 0, 0, 0, 0];
  const rows = sorted.map((b) => {
    const st = stateOf(b, ctx), y = gameYearOf(b.start), pay = payGroupOf(b), href = `/web/gacha/detail/${b.drawMedalTypeId}?from=catalog`;
    perYear[y]++;
    const pk = pinnable(b, ctx) ? (() => { const on = st.key !== 'pinned'; return `<div class="pkw"><button type="button" class="pk" data-id="${b.drawMedalTypeId}" data-pin="${on ? `/web/gacha/pin/${b.drawMedalTypeId}` : '/web/gacha/unpin'}" data-on="${on ? 1 : 0}">${on ? `${cards.KEEP_LABEL_ICON}Keep in the Shop` : 'Remove from the Shop'}</button><div class="pinmsg"></div></div>`; })() : '';
    return `<div class="b ${st.key}" id="c${b.drawMedalTypeId}" data-year="${y}" data-pay="${pay}" data-vip="${isVip(b) ? 1 : 0}" data-free="${isFreeDaily(b) ? 1 : 0}" data-coin="${vipCoinsOf(b) ? 1 : 0}" data-state="${st.key}" data-kind="medal"${st.key === 'pinned' && pinWaitsUntil(b, ctx) !== null ? ' data-wait="1"' : ''} data-href="${href}">`
      + `<a class="im" href="${href}"><img loading="lazy" width="640" height="140" src="/web/gacha/img/${b.drawMedalTypeId}.png" alt=""></a>`
      + `<div class="info"><a class="nm" href="${href}">${esc(b.name)}</a><div class="n">${esc(niceRange(b))}</div>`
      + `${priceLine(b) ? `<div class="pay">${pay === 'seasonal' ? `${payIcon(b.currency)} ` : PAY_ICON[pay] || ''}${priceLine(b)}</div>` : ''}<span class="s s-${st.key}">${esc(st.text)}</span>${pk}</div></div>`;
  });
  const tab = (y, name, sub, n) => `<button type="button" class="tab${y === 'all' ? ' on' : ''}" data-y="${y}">${hereMark(ctx, y)}<b>${name}</b><small>${sub}</small><span class="c" id="yc${y}">${n}</span></button>`;
  const opts = (list, cls = () => '') => list.map(([v, l], i) => `<button type="button" class="o${cls(v)}${i ? '' : ' on'}" data-v="${v}">${l}</button>`).join('');
  const n = sorted.length, nb = `${n} banner${n === 1 ? '' : 's'}`;
  const js = CATALOG_JS.replace('__YEARS__', JSON.stringify(GAME_YEARS.map(({ phrase, dates: d }) => ({ phrase, dates: d }))))
    .replace('__PAY__', JSON.stringify(Object.fromEntries(PAY_OPTS.slice(1)))).replace('__SHOW__', JSON.stringify(Object.fromEntries(SHOW_OPTS.slice(1))))
    .replace('__KIND__', JSON.stringify(Object.fromEntries(KIND_OPTS.slice(1)))).replace('__GIVES__', JSON.stringify(Object.fromEntries(GIVES_OPTS.slice(1))));
  const head = cards.catalogHead({ title: 'Banner Catalog', ic: 'jewel', side: '<button type="button" class="fbtn" id="fbtn">⚙ Filters<span class="dot" id="fdot"></span></button>', lines: [
    ['medal', `${cards.cyan(`${n} original banners`)}: tap one for its ${cards.val('Medals and draw rates')}.`],
    ['weekday', `Banners unlock as you ${cards.val('progress through the Story')}; in the original game they followed the calendar.`],
    ['pin', `${cards.val('Keep one past banner')} in the Shop.`]] });
  return page('Banner Catalog', `<style>${CATALOG_CSS}</style>`
    // entry point of the Medal Gallery (I-242, medal-gallery.js): the Banner Catalog is the server's Medal page the player can
    // reach without a client change (Shop > Banner Catalog > Details); BACK of the gallery comes back here
    + `<style>${medalGallery().ENTRY_CSS}</style>${ticketsPanel(ctx.player, banners, ctx)}${medalGallery().entryHtml()}`
    + '<div class="gy">GAME YEAR <span>— each year runs from one anniversary (April 7) to the next</span></div>'
    + `<div class="tabs${hereRow(ctx)}">${tab('all', 'All years', '2016–2021', n)}${GAME_YEARS.map((g, i) => (perYear[i] || hereYear(ctx) === i ? tab(i, g.name, g.sub, perYear[i]) : '')).join('')}</div><div class="tabline"></div>`
    + `<div class="sum" id="sum"><span class="n1">${nb}</span> · all years, no filters</div>`
    + `<div class="cat">${rows.join('')}</div>`
    + '<div class="dim" id="dim"></div><div class="sheet" id="sheet" role="dialog" aria-label="Filters">'
    + '<div class="shd"><b>Filters</b><button type="button" class="x" id="fx" aria-label="Close">✕</button></div>'
    + '<h4>FIND A MEDAL</h4><div class="search">🔍<input type="search" id="fq" placeholder="Medal name" autocomplete="off"></div>'
    + '<div class="hint" id="fh">Shows the banners where this Medal can be drawn.</div>'
    + (ctx.spirit ? `<h4>BANNER TYPE</h4><div class="opts" data-g="kind">${opts(KIND_OPTS)}</div>` : '')
    + `<h4>SHOW</h4><div class="opts" data-g="show">${opts(SHOW_OPTS, (v) => (v === 'all' ? '' : ` st-${v}`))}</div>` // SHOW before PAID WITH (user 13-11)
    + `<h4>PAID WITH</h4><div class="opts" data-g="pay">${opts(PAY_OPTS)}</div>`
    + `<h4>DRAW BONUS</h4><div class="opts" data-g="gives">${opts(GIVES_OPTS)}</div>`
    + `<div class="foot"><a href="#" class="reset" id="freset">Reset filters</a><button type="button" class="ok" id="fok">Show ${nb}</button></div></div>`
    // the whole row opens the banner page (user 26-11, as the Raid / Event Catalog rows): a tap anywhere but on a link or button
    + `<script>${PIN_JS}</script><script>${js}</script><script>[].forEach.call(document.querySelectorAll('.cat .b'),function(el){el.onclick=function(e){var t=e.target;while(t&&t!==el){if(t.tagName==='A'||t.tagName==='BUTTON'||t.tagName==='INPUT')return;t=t.parentNode;}var h=el.getAttribute('data-href');if(h)location.href=h;};});</script><style>.cat .b{cursor:pointer}</style>`, '', '', head);
}

// I-330 (user 03-12): the Limited VIP Coins an original deal gave per draw (server/vip_coin_deals.json, from the notices and the
// banner art); 0 for every other banner. They buy the nodes of the Limited VIP boards (avatar-boards.js, type 11)
let vipCoinDeals = null;
function vipCoinsOf(banner) {
  if (!vipCoinDeals) {
    try { vipCoinDeals = require('./vip_coin_deals.json').deals || {}; } catch { vipCoinDeals = {}; }
  }
  const d = banner && vipCoinDeals[banner.rowId];
  return d ? Number(d.coins) || 0 : 0;
}
module.exports = {
  TICKET_INFO, spanDays, vipCoinsOf,
  shopReturnWeeks, KIND_OPTS, niceRange, PAY_ICON, SEASONAL_ICON_KEYS, imgStyleOf, TICKET_LABEL_STYLE, MEDAL_GALLERY_HREF,
  KEPT_STYLE, CATALOG_PLATE_STYLE, CATALOG_PAY_TYPE, PAY_ICON_KEYS, page, PIN_JS, esc,
  TUTORIAL_BANNER, tutorialOpen, tutorialRow, SHOP_MAX, WALLET, withTicketDraws, shopLeaveWeeks, TICKET_CURRENCIES, ticketCurrency, walletKey, addTickets, ticketsOf, walletName, balance, priceFor, drawable, ticketUnlockQuest, shopBanners, pinWaitsUntil, pinNote, pinnedText, listedCurrency, catalogRow, catalogPlate,
  dayLeft, drawsLeft, gachaListData, warrantFields, guardWarrant, warrantDedupe, warrantStripBytes, WARRANT_LIST_MAX, WARRANT_HARD_MAX, checkDraw, payDraw, drawState, drawEffect, giftOf, drawResultFields, detailPage, oddsPage, catalogPage, gameYearOf, GAME_YEARS, hereYear, hereMark, hereRow, HERE_CSS, payGroupOf, isVip, medalSearch, stateOf, RESTORED_QUEST, isFreeLike, isFreeDaily, pinnable, pinnedBanner,
};
