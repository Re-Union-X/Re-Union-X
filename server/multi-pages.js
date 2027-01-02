// Union Cross Catalog web page (I-056, spec docs/superpowers/specs/2026-12-04-union-cross-part1-design.md «Catalog»): GET /web/multi,
// the Details of the Union Cross panel (make-multi.js detailUrl) and a card of the Game Catalog hub (game-catalog-pages.js).
// Pure HTML, no player or master access: server.js passes the events of game_data/multi_events.json (make-multi.js: one per
// banner and run of weeks, oldest first) and the context. Same look and parts as the Coliseum Catalog (colosseum-pages.js
// catalogPage; catalog-pages.js PAGE_HEAD, pill, Keep / Remove button and script, filter sheet; special-pages.js CSS and icons),
// so the phone layout of phone-css.js (#rows>.row cards) applies unchanged.
// One row per event: its banner (game_data/multi_img/<eventKey>.png, served at /web/multi/img/v<MULTI_IMG_VERSION>/<eventKey>.png;
// a missing picture: the neutral box, kxNi), the dates of its first and last room, the quests served, the player's progress
// (cleared quests of the event, player.stageScores by multiStageId), ONE status line and at most ONE Keep / Remove button.
// The kept row is shown by its style and pill, as the other catalogs (user 07-12: no KEPT tab on the banner).
// Keep (as the other catalogs): only an event that ended before the Story week (the week Monday..Sunday of storyDay) can be kept,
// one at a time, keeping replaces the previous one: player.multiKept = eventKey, read by multi.js (the event Union Cross plays).
// Filters: the year tabs (game year of the event's start), SHOW (state) and PROGRESS (Completed / Incomplete). World / boss: no
// stage -> world / boss mapping in our data yet, left out (ledger).
// ctx: {storyDay | shopFrom (YYYY-MM-DD, the Story week's Monday), shopTo?, keptKey, progress(event) -> {cleared, total},
//   wallet (catalog-pages.js walletChip: the Cross Coins), imgVersion?}
'use strict';
const special = require('./special-pages');
const parts = require('./catalog-pages');
const cards = require('./detail-cards');
const schedule = require('./multi-schedule'); // byCalendar / byTimeOfDay: which banner a kept event shows at a moment of the week
const { PHONE_MQ } = require('./phone-css');
const { DETAIL_KEEP } = require('./phone-css'); // the compact Keep / Remove of the detail pages on phones

const { CSS: SPECIAL_CSS, DETAIL_CSS, esc, niceDay, icon, MATCH_JS, gameYearOf, GAME_YEARS, YEAR_SPAN, hereMark, hereRow, hereYear, boardMark } = special;
const { PAGE_HEAD, pill, keepJs, FILTER_BUTTON, filterOpts, optLabel, optLabels, filterSheet, backBar, srvFrame, RULE_CSS, SRV_CSS, FOLD_CSS } = parts;
const BASE = '/web/multi', WHERE = 'Union Cross';
const MULTI_IMG_VERSION = 2; // 2: the event cards of make_special_banners.py --section multi (1: none yet)
const DAY = 86400000;
// an eventKey is the original banner id (make-multi.js); three of them end with a space in the original data («98XAN9p8u »):
// the picture file and the row id use the trimmed key (imgKey), Keep / Remove the exact one
const KEY_RE = /^[A-Za-z0-9_-]{1,128}$/;
const imgKey = (key) => String(key || '').trim();
// the Union Cross Catalog banner (user 06-12): game_data/multi_img/<CATALOG_KEY>.png (make_special_banners.py MULTI_CATALOG_KEY, which
// refuses an event with this key), the card of the catalogue on the Game Catalog hub
const CATALOG_KEY = 'catalog';

const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (d, n) => ymd(Date.parse(`${d}T00:00:00Z`) + n * DAY);
// the Story week of the context: [Monday, Sunday]
function weekOf(ctx = {}) {
  const from = String(ctx.shopFrom || ctx.storyDay || '').slice(0, 10);
  if (!/^\d{4}-\d\d-\d\d$/.test(from)) return null;
  const to = /^\d{4}-\d\d-\d\d/.test(ctx.shopTo || '') ? String(ctx.shopTo).slice(0, 10) : addDays(from, 6);
  return { from, to };
}
// kept (the kept past event), can (ended before the Story week), now (in the Story week), later
function stateOf(event, ctx = {}) {
  const w = weekOf(ctx);
  if (!w) return 'later';
  if (event.to < w.from) return ctx.keptKey && ctx.keptKey === event.eventKey ? 'kept' : 'can';
  if (event.from <= w.to) return 'now';
  return 'later';
}
// the served quests of an event: every served multiStageId inside a stage range of one of its rows
function stagesOf(event, servedIds) {
  const out = new Set();
  for (const r of event.rows || []) {
    for (let i = 0; i < (r.stageStartId || []).length; i++) {
      const a = r.stageStartId[i], b = r.stageEndId[i];
      for (const id of servedIds) if (id >= a && id <= b) out.add(id);
    }
  }
  return [...out].sort((x, y) => x - y);
}
const firstStart = (e) => (e.rows || []).reduce((a, r) => (!a || r.start < a ? r.start : a), '') || e.from;
const lastEnd = (e) => (e.rows || []).reduce((a, r) => (!a || r.end > a ? r.end : a), '') || e.to;
// the event's name (make-multi.js: the khuxwiki list by date), else «Union Cross · <first day>»
const titleOf = (e) => (e.name ? String(e.name) : `Union Cross · ${niceDay(firstStart(e))}`);
// an event without an end (the last 2021 rotation runs to 2037 in the data): «from <day>»
const dateRange = (e) => { const s = niceDay(firstStart(e)), end = lastEnd(e); return end >= '2030' ? `From ${s}` : `${s} – ${niceDay(end)}`; };
const imgOf = (ctx, key) => `${BASE}/img/v${ctx.imgVersion || MULTI_IMG_VERSION}/${encodeURIComponent(imgKey(key))}.png`;
// the clear mission of a multiStage row as the client shows it (user 07-12: the detail page showed «Defeat ${1:%s} x ${2:%d}!»):
// ${N:%s} = what (the name of clearmissionId in the table of clearmissionIdType: 1 enemy, 5 keyblade, 6 skill; unknown: «?»),
// ${N:%d} = clearmissionNum, ${N:%d :#one:#many} = the number with its singular / plural word (special-pages.js objText)
function missionText(name, what, n) {
  if (!name) return null;
  const num = Number(n) || 0;
  return String(name).replace(/\$\{\d+:%d :#([^:}]*):#([^}]*)\}/g, (_, one, many) => `${num} ${num === 1 ? one : many}`)
    .replace(/\$\{\d+:%s\}/g, what || '?').replace(/\$\{\d+:%d\}/g, String(num)).replace(/\s+/g, ' ').trim();
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const num = (n) => Number(n || 0).toLocaleString('en-US');
// the detail page of an event (user 07-12: the catalog cards open their details, as the Coliseum Catalog); the exact key, encoded
const detailHref = (key) => `${BASE}/event/${encodeURIComponent(String(key || ''))}?from=catalog`;
// an event of the list by the key of a detail URL: the exact key, else the trimmed one (a key ending with a space)
// (user 07-12) or a banner merged into an event (make-multi.js mergeBanners: e.banners), as a kept key of an older save
const findEvent = (events, key) => {
  const k = String(key ?? ''), list = (events || []).filter(Boolean);
  return list.find((e) => e.eventKey === k) || list.find((e) => imgKey(e.eventKey) === imgKey(k) && imgKey(k))
    || list.find((e) => (e.banners || []).some((b) => b === k || (imgKey(b) === imgKey(k) && imgKey(k)))) || null;
};

// The Cross Boards of an event (user 07-12: «the board cards under the event card, as the Coliseum Catalog»): ctx.boardsOfEvent(e) ->
// [{id, name, img (web card URL | null: the neutral box), nodes, unlocked, coinsLeft, coinsTotal}] (server.js: the boards of the
// event's coin, routes-multi-boards.js boardIdsOf); 'done' when every board is complete, 'todo' when one is not, 'none' without boards
const boardsOfEvent = (ctx, e) => (ctx.boardsOfEvent ? ctx.boardsOfEvent(e) || [] : []);
const boardDone = (b) => b.nodes > 0 && b.unlocked >= b.nodes;
const boardsState = (list) => (!list.length ? 'none' : list.every(boardDone) ? 'done' : 'todo');
const NB = '<span class="nb"></span>';
const BOARD_NC_JS = "function kxNb(im){var s=document.createElement('span');s.className='nb';im.parentNode.replaceChild(s,im);}";
const cardTag = (b, size) => (b.img ? `<img width="${size}" height="${size}" src="${esc(b.img)}" loading="lazy" alt="" onerror="kxNb(this)">` : NB);
// the board card strip under the event card (as colosseum-pages.js boardStrip, but an event has up to ~10 boards: the cards wrap
// inside the 320px column, two lines at most, instead of one cut line; user 07-12: one long line widened the column and pushed the text)
const STRIP_MAX = 12;
function boardStrip(list) {
  if (!list.length) return '<div class="bcs"><span class="nob">No Cross Board</span></div>';
  // two lines hold 12 cards (6 a line on the 320px column, 7 on a phone card): beyond 12, 11 cards and a «+N» tile (one event has 17)
  const shown = list.length > STRIP_MAX ? list.slice(0, STRIP_MAX - 1) : list;
  const more = list.length - shown.length;
  return `<div class="bcs w">${shown.map((b) => `<span class="bk"${b.name ? ` title="${esc(b.name)}"` : ''}>${cardTag(b, 44)}</span>`).join('')}`
    + `${more ? `<span class="bk bm" title="${more} more Cross Boards: see the event page">+${more}</span>` : ''}</div>`;
}
const BOARD_CSS = '.bcs{display:flex;flex-wrap:nowrap;align-items:center;gap:6px;height:44px;margin:5px 0 2px;overflow:hidden}'
  + '.bk{position:relative;flex:0 0 44px;width:44px;height:44px}.bk img,.bk .nb{display:block;width:44px;height:44px;border-radius:6px}'
  + '.nb{display:inline-block;box-sizing:border-box;border:1px solid #2f6f93;border-radius:6px;background:#06283e}.nob{color:#b9cfdc;font-size:13px}'
  // min-width:0: a flex item's automatic minimum is its content, so a long nowrap strip made the column wider than 320px
  + '.lc{flex:0 0 320px;min-width:0;max-width:100%;display:flex;flex-direction:column;gap:6px}.lc .bcs{margin:0}@media (max-width:700px) and (min-height:481px){.lc{flex:1 1 100%}}'
  // the wrapping strip (beats phone-css.js #rows>.row .bcs{height:44px!important}): two lines of 44px cards at most
  + '#rows>.row .lc .bcs.w{flex-wrap:wrap;height:auto!important;max-height:94px;min-width:0}'
  + '.bk.bm{display:flex;align-items:center;justify-content:center;box-sizing:border-box;border:1px solid #2f6f93;border-radius:6px;background:#06283e;color:#ffcd4a;font-weight:bold;font-size:14px}'
  // phones (phone-css.js PHONE_MQ, the card grid): the Coliseum size (44px, 5 a line) on two lines of a FIXED height on every card, so
  // the name, pill and button stay level across the grid (user 07-12: two-line strips misaligned it, one scrolling line hid the boards,
  // 34px cards were too small); a phone card holds 7 a line, so the 12 of the strip fit
  + `@media ${PHONE_MQ}{` + '#rows>.row .lc .bcs.w{flex-wrap:wrap;gap:6px;height:94px!important;max-height:none;align-content:flex-start;overflow:hidden}}'
  + '.o.bd-done.on{background:#2e9e3e;border-color:#6fd47f}.o.bd-todo.on{background:#5a6470;border-color:#9aa4ae}';
// the whole row opens the event page (colosseum-pages.js ROW_JS): a tap anywhere but on a link or button
const ROW_JS = "[].forEach.call(document.querySelectorAll('#rows .row'),function(el){el.onclick=function(e){var t=e.target;while(t&&t!==el){if(t.tagName==='A'||t.tagName==='BUTTON'||t.tagName==='INPUT')return;t=t.parentNode;}var h=el.getAttribute('data-href');if(h)location.href=h;};});";

// the banners of an event, its own key first (make-multi.js mergeBanners: e.banners)
const bannerKeysOf = (e) => [e.eventKey, ...(e.banners || []).filter((b) => b !== e.eventKey)];
// «banner 3 · Wed, Sun» / «banner 2 · Expert»: how a banner is named on the catalog card and the event page (user 07-12)
function bannerLabel(e, b, sched = null) {
  const keys = bannerKeysOf(e), n = keys.indexOf(b) + 1;
  if (n < 1) return '';
  const wins = (sched || bannerSchedule(e)).get(b) || [];
  const days = [...new Set(wins.map(([x]) => WD[Math.floor(x / 1440) % 7]))];
  return `banner ${n}${(e.expert || []).includes(b) ? ' · Expert' : ''}${days.length && days.length < 7 ? ` · ${days.join(', ')}` : ''}`;
}
// Keep / Remove (POST /web/multi/keep/<eventKey>[?banner=<bannerKey>], /web/multi/unkeep): {ok, why?}; why = the state of a refused event or
// «unknown event». o: {events () -> list, week () -> {storyDay | shopFrom, shopTo?}, player, savePlayer}
function makeKeep(o) {
  // the exact key (three original keys end with a space), else an event that merged that banner (make-multi.js mergeBanners)
  const find = (key) => { const list = o.events() || []; return list.find((e) => e.eventKey === key) || list.find((e) => (e.banners || []).includes(key)) || null; };
  // banner (user 07-12, not original): keep one banner of the event on its own (player.multiKeptBanner): the panel always shows it;
  // without banner the whole event is kept (its original week replayed) and a kept banner is dropped. One keep at a time.
  function keep(eventKey, banner) {
    const key = String(eventKey || ''), e = key && key.length <= 128 ? find(key) : null;
    if (!e) return { ok: false, why: 'unknown event' };
    const b = banner === undefined || banner === null || banner === '' ? null : String(banner);
    if (b !== null && !bannerKeysOf(e).includes(b)) return { ok: false, why: 'unknown banner' };
    const st = stateOf(e, { ...o.week(), keptKey: null });
    if (st !== 'can') return { ok: false, why: st };
    o.player.multiKept = e.eventKey;
    o.player.multiKeptBanner = b;
    o.savePlayer();
    return { ok: true };
  }
  function unkeep() {
    o.player.multiKept = null;
    o.player.multiKeptBanner = null;
    o.savePlayer();
    return { ok: true };
  }
  // the kept key while it is a past event of the schedule, else null (multi.js plays the Story week's event)
  // A save that kept a banner merged since into an event (user 07-12) keeps that event: its key is rewritten to the event's
  function keptKey() {
    const k = o.player.multiKept, e = k ? find(k) : null;
    if (e && e.eventKey !== k) { o.player.multiKept = e.eventKey; o.savePlayer(); }
    return e && stateOf(e, { ...o.week(), keptKey: e.eventKey }) === 'kept' ? e.eventKey : null;
  }
  // the kept banner while its event is kept and it is one of the event's banners (saves without the field: none)
  function keptBanner() {
    const k = keptKey(), b = o.player.multiKeptBanner, e = k ? find(k) : null;
    return e && b && bannerKeysOf(e).includes(b) ? b : null;
  }
  return { keep, unkeep, keptKey, keptBanner };
}

const CSS = SPECIAL_CSS + '.kn{color:#b9cfdc;font-size:13px;margin:4px 0 2px}.pg{color:#ffcd4a;font-size:14px;margin-top:2px}.pg.no{color:#b9cfdc}'
  // the banner box (its picture, or the neutral box when the picture is missing). No KEPT tab on the banner (user 07-12: the other
  // catalogs show the kept row only by its style and pill)
  + '.row .im{position:relative}.row .im .ni{display:block;width:320px;max-width:100%;height:70px;box-sizing:border-box;border:1px solid #2f6f93;border-radius:6px;background:#06283e}'
  + BOARD_CSS;
const NI_JS = "function kxNi(im){var s=document.createElement('span');s.className='ni';im.parentNode.replaceChild(s,im);}";

const PILLS = { kept: ['pinned', `${icon('pin')}Kept: Union Cross plays this event`], can: ['can', `${icon('pin')}Past event — can be kept`],
  now: ['now', `${icon('now')}Event of your Story week`], nowKept: ['now', `${icon('now')}Event of your Story week (it plays again when you remove the kept event)`] };
function statusOf(state, keptRow) {
  if (state === 'kept') return { cls: 'pinned', pill: pill(PILLS.kept[0], '', PILLS.kept[1]), button: 0 };
  if (state === 'can') return { cls: 'can', pill: pill(PILLS.can[0], '', PILLS.can[1]), button: 1 };
  if (state === 'now') { const p = keptRow ? PILLS.nowKept : PILLS.now; return { cls: 'now', pill: pill(p[0], '', p[1]), button: null }; }
  return { cls: 'off', pill: pill('off', 'later', 'Reached later in the Story'), button: null };
}
// progress of an event = its Cross Boards (user 07-12: a room picks its quest at random and the player cannot choose it, so a
// «Cleared X of N quests» count could never be completed on purpose; the boards are the goal the player controls)
const boardsDoneOf = (bl) => bl.filter(boardDone).length;
const boardProgressText = (bl) => (bl.length ? `${boardsDoneOf(bl)} of ${plural(bl.length, 'Cross Board')} completed` : 'No Cross Board');

// after a keep / remove: the kept row gold, the previous one back to «can» (catalog-pages.js kxRows), the line of the Story week
const JS = "var PILL=__PILL__,R=[].slice.call(document.querySelectorAll('#rows .row'));"
  + "kxRows(R,PILL,{after:function(){var k=false,i,s;for(i=0;i<R.length;i++)if(R[i].getAttribute('data-show')==='kept')k=true;"
  + "for(i=0;i<R.length;i++)if(R[i].getAttribute('data-show')==='now'){s=R[i].querySelector('.s');if(s)s.innerHTML=PILL[k?'nowKept':'now'][1];}"
  + "if(window.kxRender)window.kxRender();}});";

// Filters (as the Coliseum Catalog FJS): FIND (dates), SHOW (the row's state, read live), PROGRESS (data-prog), the year tabs
const SHOW_OPTS = [['all', 'All events'], ['now', 'Event of your Story week', 'now'], ['can', 'Can be kept now', 'pin'], ['kept', 'Kept', 'pin'], ['later', 'Later in the Story', 'later']];
const PROG_OPTS = [['all', 'All'], ['done', 'Completed', 'done'], ['todo', 'Incomplete', 'todo']];
const BOARD_OPTS = [['all', 'All'], ['done', 'Completed', 'bdone'], ['todo', 'Not completed', 'btodo']];
const FJS = '(function(){var LAB=__LAB__,PN=__PN__;' + MATCH_JS
  + 'function $(i){return document.getElementById(i);}function at(e,a){return e&&e.getAttribute?e.getAttribute(a):null;}'
  + "if(!$('sum'))return;"
  + "var R=[].slice.call(document.querySelectorAll('#rows .row')),cur=blank(),dr=null;if(window.kxT)cur.gives=kxT.start;"
  + "function blank(){return {gives:'all',p:'all',show:'all',prog:'all',bd:'all',q:''};}function copy(s){return {gives:s.gives,p:s.p,show:s.show,prog:s.prog,bd:s.bd,q:s.q};}"
  + "function ok(el,s,anyP){if(s.gives!=='all'&&!kxOnly(el,s.gives))return false;if(!anyP&&s.p!=='all'&&at(el,'data-p')!==s.p)return false;if(s.show!=='all'&&at(el,'data-show')!==s.show)return false;"
  + "if(s.prog!=='all'&&at(el,'data-prog')!==s.prog)return false;if(s.bd!=='all'&&at(el,'data-boards')!==s.bd)return false;return !s.q||khuxMatch(s.q,at(el,'data-search')||'');}"
  + 'function count(s){var n=0,i;for(i=0;i<R.length;i++)if(ok(R[i],s))n++;return n;}'
  + "function nf(s){return (s.gives!=='all'?1:0)+(s.show!=='all'?1:0)+(s.prog!=='all'?1:0)+(s.bd!=='all'?1:0)+(s.q?1:0);}"
  + "function pl(n,w){return n+' '+w+(n===1?'':'s');}"
  + "function esc(t){return String(t).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}"
  + 'function tag(g,l){return \'<span class="tag">\'+l+\'<a href="#" data-x="\'+g+\'" aria-label="Remove">×</a></span>\';}'
  + "function render(){var n=0,i,on,y,c={all:0};for(i=0;i<R.length;i++){on=ok(R[i],cur);R[i].className=R[i].className.replace(/ hide/g,'')+(on?'':' hide');if(on)n++;"
  + "if(ok(R[i],cur,true)){c.all++;y=at(R[i],'data-p');c[y]=(c[y]||0)+1;}}"
  + "[].forEach.call(document.querySelectorAll('#tabs .tab'),function(t){t.className='tab'+(at(t,'data-p')===cur.p?' on':'');});"
  + "for(var k in PN)if($('tc'+k))$('tc'+k).textContent=c[k]||0;if($('tcall'))$('tcall').textContent=c.all;"
  + "var f=nf(cur),h='<span class=\"n1\">'+pl(n,'event')+'</span>';if(cur.p!=='all')h+=' in <b>'+esc(PN[cur.p])+'</b>';if(!f)h+=' · no filters';else{h+=' match your filters:';"
  + "if(cur.show!=='all')h+=' '+tag('show',LAB.show[cur.show]);if(cur.prog!=='all')h+=' '+tag('prog',LAB.prog[cur.prog]);if(cur.bd!=='all')h+=' '+tag('bd',LAB.bd[cur.bd]);"
  + "if(cur.gives!=='all')h+=' '+tag('gives',kxT.lab[cur.gives]);if(cur.q)h+=' '+tag('q','Find: &quot;'+esc(cur.q)+'&quot;');h+=' <a href=\"#\" class=\"clear\" data-x=\"all\">Clear all</a>';}"
  + "$('sum').innerHTML=h;if(window.kxTix)kxTix(cur.gives);$('fdot').textContent=f?f:'';var no=$('none');no.textContent=n?'':(cur.q?'No events match \"'+cur.q+'\"':'No events match your filters');no.style.display=n?'none':'';}"
  + "function sync(){[].forEach.call(document.querySelectorAll('.sheet .opts'),function(box){var g=at(box,'data-g');[].forEach.call(box.children,function(o){o.className=o.className.replace(/ on/g,'')+(at(o,'data-v')===dr[g]?' on':'');});});"
  + "$('fok').textContent='Show '+pl(count(dr),'result');}"
  + "function openF(){dr=copy(cur);$('fq').value=dr.q;if(document.body.className.indexOf('fo')<0)document.body.className+=' fo';sync();}"
  + "function closeF(){dr=null;document.body.className=document.body.className.replace(/ ?fo/g,'');}"
  + "$('fbtn').onclick=openF;$('fx').onclick=closeF;$('dim').onclick=closeF;"
  + "$('fq').oninput=function(){dr.q=this.value.replace(/\\s+/g,' ').replace(/^ | $/g,'');sync();};"
  + "$('fq').onkeydown=function(e){if(e.keyCode===13)this.blur();};"
  + "[].forEach.call(document.querySelectorAll('.sheet .opts'),function(box){box.onclick=function(e){var t=e.target;while(t&&t!==box&&!at(t,'data-v'))t=t.parentNode;var v=at(t,'data-v');if(!v||!dr)return;dr[at(box,'data-g')]=v;sync();};});"
  + "$('freset').onclick=function(e){e.preventDefault();var p=dr.p;dr=blank();dr.p=p;$('fq').value='';sync();};"
  + "$('fok').onclick=function(){if(!dr)return;var s=dr;s.p=cur.p;closeF();cur=s;render();};"
  + "if($('tabs'))$('tabs').onclick=function(e){var t=e.target;while(t&&t!==this&&!at(t,'data-p'))t=t.parentNode;var p=at(t,'data-p');if(!p)return;cur.p=p;render();};"
  + "$('sum').onclick=function(e){var t=e.target;while(t&&t!==this&&!at(t,'data-x'))t=t.parentNode;var x=at(t,'data-x');if(!x)return;e.preventDefault();"
  + "if(x==='gives'||x==='all')cur.gives='all';if(x==='show'||x==='all')cur.show='all';if(x==='prog'||x==='all')cur.prog='all';if(x==='bd'||x==='all')cur.bd='all';if(x==='q'||x==='all')cur.q='';render();};"
  + 'window.kxRender=render;render();})();';

// Game Catalog hub (game-catalog-pages.js): the events and the kept one's name
function catalogFacts(events, ctx = {}) {
  const k = (events || []).find((e) => stateOf(e, ctx) === 'kept');
  return { events: (events || []).length, kept: k ? titleOf(k) : null, keptId: k ? k.eventKey : null };
}

// FIND (user 07-12: dates alone were of little use): the event name, its Cross Board names, then its dates with the full month
// names too («September» as well as «Sep»), matched at the start of words (special-pages.js khuxMatch)
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function searchOf(e, bl) {
  const months = new Set();
  for (const d of [firstStart(e), lastEnd(e)]) { const m = /^(\d{4})-(\d\d)/.exec(String(d || '')); if (m && m[1] < '2030') months.add(`${MONTHS[Number(m[2]) - 1]} ${m[1]}`); }
  return [titleOf(e), ...bl.map((b) => b.name).filter(Boolean), dateRange(e), ...months].join(' | ');
}
function catalogPage(events = [], ctx = {}) {
  const list = (events || []).filter((e) => e && KEY_RE.test(imgKey(e.eventKey)));
  const states = list.map((e) => stateOf(e, ctx));
  const keptRow = list.find((e, i) => states[i] === 'kept');
  const html = list.map((e, i) => {
    const state = states[i], st = statusOf(state, keptRow), name = esc(titleOf(e)), key = esc(e.eventKey);
    const bl = boardsOfEvent(ctx, e), bs = boardsState(bl), href = detailHref(e.eventKey);
    const replaces = parts.replacesLine(st, keptRow ? titleOf(keptRow) : null);
    const button = st.button === null ? ''
      : `<div>${parts.keepButton(BASE, key, st.button, ' onclick="var b=this;return kxKeep(b,function(on){kxRow(b.getAttribute(\'data-id\'),on);})"', '', WHERE)}</div>`;
    return `<div class="row ${st.cls}" id="q-${esc(imgKey(e.eventKey))}" data-eid="${key}" data-href="${esc(href)}" data-show="${state}" data-name="${name}" data-base="${state === 'kept' ? 'can' : state}"`
      + ` data-p="${gameYearOf(e.from)}" data-boards="${bs}" data-search="${esc(searchOf(e, bl))}">`
      // the left column: the event card, its Cross Board cards under it (as the Coliseum Catalog rows)
      + `<div class="lc"><a class="im" href="${esc(href)}"><img width="320" height="70" src="${imgOf(ctx, e.eventKey)}" alt="" loading="lazy" onerror="kxNi(this)"></a>${ctx.boardsOfEvent ? boardStrip(bl) : ''}</div>`
      + `<div class="info"><a class="nm" href="${esc(href)}">${name}${boardMark(bs)}</a><div class="d">${esc(dateRange(e))}</div>`
      + (ctx.boardsOfEvent ? `<div class="pg${bs === 'done' ? '' : ' no'}">${esc(boardProgressText(bl))}</div>` : '') + `${st.pill}${state === 'kept' && ctx.keptBanner ? `<div class="pg kb">${icon('pin')}Kept: only ${esc(bannerLabel(e, ctx.keptBanner))}</div>` : ''}${replaces}`
      // user 07-12: say what the card's Keep keeps when the event has several banners (the whole event; one banner from Details)
      + `${st.button === 1 && (e.banners || []).length > 1 ? `<div class="kn">Keeps the whole event: its ${(e.banners || []).length} banners in their original week. To keep one banner, open Details.</div>` : ''}${button}</div><a class="go" href="${esc(href)}" aria-label="Details">›</a></div>\n`;
  }).join('');
  const js = JS.replace('__PILL__', () => JSON.stringify(PILLS));
  const prefixed = (l, p) => Object.fromEntries(l.slice(1).map((o) => [o[0], `${p}${optLabel(o)}`]));
  const fjs = FJS.replace('__LAB__', () => JSON.stringify({ show: JSON.parse(optLabels(SHOW_OPTS)), prog: prefixed(PROG_OPTS, 'Progress: '), bd: ctx.boardsOfEvent ? prefixed(BOARD_OPTS, 'Cross Boards: ') : {} }))
    .replace('__PN__', () => JSON.stringify(Object.fromEntries(GAME_YEARS.map((g, i) => [i, g.name]))));
  const w = weekOf(ctx), here = { shopFrom: w ? w.from : '' };
  const perYear = GAME_YEARS.map((g, i) => list.filter((e) => gameYearOf(e.from) === i).length);
  // the year tab of the Story week is shown even without events, so its «you are here» marker is seen (user 07-12, as special-pages.js)
  const tab = (p, name, sub, n) => `<button type="button" class="tab${p === 'all' ? ' on' : ''}" data-p="${p}">${hereMark(here, p)}<b>${esc(name)}</b><small>${esc(sub)}</small><span class="c" id="tc${p}">${n}</span></button>`;
  const tabs = list.length ? `<div class="tabs${hereRow(here)}" id="tabs">${tab('all', 'All years', YEAR_SPAN, list.length)}${GAME_YEARS.map((g, i) => (perYear[i] || hereYear(here) === i ? tab(i, g.name, g.sub, perYear[i]) : '')).join('')}</div><div class="tabline"></div>` : '';
  const cls = (p) => (v) => (v === 'all' ? '' : ` ${p}-${v}`);
  const sheet = list.length ? filterSheet({ placeholder: 'Event, board or month', hint: 'Matches the start of words in the event name, its Cross Board names and its dates (e.g. Naminé, Moogle, September 2020).', n: list.length,
    groups: [['SHOW', `<div class="opts" data-g="show">${filterOpts(SHOW_OPTS, cls('st'))}</div>`],
      ...(ctx.boardsOfEvent ? [['CROSS BOARDS', `<div class="opts" data-g="bd">${filterOpts(BOARD_OPTS, cls('bd'))}</div>`]] : [])] }) : '';
  return PAGE_HEAD('Union Cross Catalog', CSS) + '<body>'
    + cards.catalogHead({ title: 'Union Cross Catalog', ic: 'camp', side: `${parts.walletChip(ctx.wallet)}${list.length ? FILTER_BUTTON : ''}`, lines: [
      ['weekday', `Every Union Cross event of this server, ${cards.cyan('one schedule a week')} as in the original game: Union Cross plays the event of your Story week.`],
      ['pin', `${cards.val('Keep a past event')} here, ${cards.cyan('one at a time')}: Union Cross plays it until you remove it.`],
      ['done', `Rooms are ${cards.val('solo')}: the Cross Coins you earn go to one balance, spent on the Cross Boards of the event.`]] })
    + tabs
    + (list.length ? `<div class="sum" id="sum"><span class="n1">${plural(list.length, 'event')}</span> · no filters</div><div id="none" class="none" style="display:none"></div>` : '')
    + `<script>${NI_JS}${BOARD_NC_JS}</script><div id="rows">${html || '<p class="n">No Union Cross event is served yet.</p>'}</div>`
    + sheet
    + `<div id="pinmsg" class="pinmsg"></div><script>${keepJs(BASE, 'event', WHERE)}</script><script>${js}</script><script>${ROW_JS}</script>${list.length ? `<script>${fjs}</script>` : ''}</body></html>`;
}

// The detail page of an event (GET /web/multi/event/<eventKey>[?from=catalog], user 07-12), as the Coliseum season page
// (colosseum-pages.js detailPage): the «On this server» box with the state and Keep / Remove, then the sections Event,
// Quests and Cross Boards (detail-cards.js section cards). ctx as catalogPage, plus servedIds [multiStageId] (the served quests),
// stageInfo(id) -> {objective (the clear mission of the multiStage row), cleared} and fromCatalog (the BACK bar). Unknown key: null.
const WHY = { pinned: 'Union Cross plays this event until you remove it, whatever your Story week.',
  can: 'A past event of your Story: keep it and Union Cross plays it again, with its own quests and Cross Boards.',
  now: 'Union Cross plays this event now: it is the event of your Story week.',
  nowKept: 'The event of your Story week: Union Cross plays it again when you remove the kept event.',
  off: 'Your Story has not reached this event yet.' };
const UC_DETAIL_CSS = cards.CARD_CSS + '.n>.ng:first-child{margin:0 6px 0 0}.tt{table-layout:auto}.tt small{display:block;color:#b9cfdc;font-size:13px}.tt td.nw{white-space:nowrap}'
  + '.kv td b{color:#ffcd4a}.sb .pk.pkd{margin:6px 0 2px}.banner{display:block;max-width:100%;height:auto;border-radius:8px;margin:6px 0}';
// the banner of each moment of the week when the event is kept (multi-schedule.js byCalendar, else byTimeOfDay, as multi.js on the
// real clock): Map banner -> [[startMin, endMin]] in UTC minutes of a Monday-based week, 15-minute steps (rows start at :00/:15/:30/:45)
const WEEK_REF = '2021-05-17'; // a Monday: only the weekday of the reference day matters to byCalendar
function bannerSchedule(e) {
  const out = new Map();
  if (!e || !(e.rows || []).length) return out;
  const STEP = 15;
  let cur = null;
  for (let wd = 0; wd < 7; wd++) {
    const day = addDays(WEEK_REF, wd);
    for (let m = 0; m < 1440; m += STEP) {
      const row = schedule.byCalendar(e, day, m) || schedule.byTimeOfDay(e, m);
      const b = row ? row.banner || e.eventKey : null, at = wd * 1440 + m;
      if (cur && cur.b === b && cur.e === at) { cur.e = at + STEP; continue; }
      if (cur && cur.b) (out.get(cur.b) || out.set(cur.b, []).get(cur.b)).push([cur.s, cur.e]);
      cur = { b, s: at, e: at + STEP };
    }
  }
  if (cur && cur.b) (out.get(cur.b) || out.set(cur.b, []).get(cur.b)).push([cur.s, cur.e]);
  // a window running over Sunday midnight is one window (its end past the week: utcWindow and BANNER_JS wrap it)
  for (const w of out.values()) {
    if (w.length > 1 && w[0][0] === 0 && w[w.length - 1][1] === 7 * 1440) { const first = w.shift(); w[w.length - 1][1] = 7 * 1440 + first[1]; }
  }
  return out;
}
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; // 0..1440 (24:00)
// «Wed 07:00 – Thu 02:30» (UTC); a whole day «Wed all day»; the whole week «every day, all day»
function utcWindow(s, x) {
  if (s === 0 && x === 7 * 1440) return 'every day, all day';
  const d1 = Math.floor(s / 1440), d2 = Math.floor((x - 1) / 1440);
  if (s % 1440 === 0 && x % 1440 === 0) return d1 === d2 ? `${WD[d1 % 7]} all day` : `${WD[d1 % 7]} – ${WD[d2 % 7]} all day`;
  return `${WD[d1 % 7]} ${hm(s % 1440)} – ${d2 === d1 ? '' : `${WD[d2 % 7]} `}${hm(x % 1440 || 1440)}`;
}
// the windows in the viewer's time zone (each data-s / data-e = UTC minutes from Monday 00:00), with the zone name; no JS: UTC stays
// user 07-12: after a keep / remove in the Banners section the page reloads ON that section (not at the top, where the box shows
// the red Remove of the whole event) and the green «Kept! Leave and re-enter Union Cross» note survives the reload (sessionStorage)
const BANNER_RELOAD_JS = "function kxBannersReload(){try{var m=document.getElementById('pinmsg');sessionStorage.setItem('kxUcMsg',JSON.stringify({c:m.className,h:m.innerHTML}));}catch(e){}"
  + "if(location.hash!=='#sec-banners')location.hash='sec-banners';location.reload();}"
  + "(function(){try{var v=sessionStorage.getItem('kxUcMsg');if(!v)return;sessionStorage.removeItem('kxUcMsg');var o=JSON.parse(v),m=document.getElementById('pinmsg');"
  // the note goes at the top of the Banners section (the page's #pinmsg sits in the box at the top, out of view after the jump)
  + "var s=document.getElementById('sec-banners'),b=s&&s.querySelector('.csb');if(b){var n=document.createElement('div');n.id='pinmsg2';n.className=o.c;n.innerHTML=o.h;n.style.display='block';b.insertBefore(n,b.firstChild);}"
  + "else if(m){m.className=o.c;m.innerHTML=o.h;m.style.display='block';}if(s&&s.scrollIntoView)s.scrollIntoView(true);}catch(e){}})();";
const BANNER_JS = "(function(){try{var z=Intl.DateTimeFormat().resolvedOptions().timeZone||'local time';var now=new Date(),mon=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())-((now.getUTCDay()+6)%7)*864e5;"
  + "var f=function(ms){return new Date(ms).toLocaleString('en-GB', {weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false});};"
  + "[].forEach.call(document.querySelectorAll('.win'),function(w){var s=+w.getAttribute('data-s'),e=+w.getAttribute('data-e');w.textContent=(s===0&&e===10080)?'every day, all day':f(mon+s*6e4)+' – '+f(mon+e*6e4);});"
  + "[].forEach.call(document.querySelectorAll('.tz'),function(t){t.textContent=z;});}catch(x){}})();";
const BANNER_CSS = '.pkb{display:inline-flex;align-items:center;vertical-align:middle;margin:4px 6px 2px 0}.pkb .ic{vertical-align:0}.pg.kb{color:#6fd47f}'
  + '.bn{border:1px solid #2f5d78;border-radius:8px;padding:6px 8px;margin:8px 0}.bn.on{border-color:#6fd47f;box-shadow:0 0 0 1px #6fd47f inset}'
  + '.bn>img{display:block;width:640px;max-width:100%;height:auto;border-radius:6px;margin:2px 0 4px}.bi{margin:3px 0;line-height:1.5}.bi>b{color:#ffcd4a;margin-right:6px}'
  + '.win,.dp{display:inline-block;background:#06283e;border:1px solid #2f6f93;border-radius:6px;padding:1px 7px;margin:2px 4px 2px 0;font-size:14px}.dp small{color:#b9cfdc}'
  + '.now{color:#6fd47f!important}';

function detailPage(events, key, ctx = {}) {
  const list = (events || []).filter((e) => e && KEY_RE.test(imgKey(e.eventKey)));
  const e = findEvent(list, key);
  if (!e) return null;
  const states = list.map((x) => stateOf(x, ctx)), state = stateOf(e, ctx);
  const keptRow = list.find((x, i) => states[i] === 'kept'), title = titleOf(e), k = esc(e.eventKey);
  const st0 = statusOf(state, keptRow);
  const whyKey = state === 'now' && keptRow ? 'nowKept' : st0.cls;
  const st = { ...st0, why: WHY[whyKey] || '' };
  const button = st.button === null ? ''
    : `<div>${parts.keepButton(BASE, k, st.button, ' onclick="var b=this;return kxKeep(b,function(){b.style.display=\'none\';})"', DETAIL_KEEP, WHERE)}</div>`;
  const box = srvFrame(st, { after: `<div id="pinmsg" class="pinmsg"></div>${parts.replacesLine(st, keptRow && keptRow !== e ? titleOf(keptRow) : null)}${button}`,
    intro: `This server follows your Story, not the calendar: this Union Cross event of the original game (${esc(dateRange(e))}) plays when your Story week reaches it, or when you keep it here.`,
    links: [[BASE, 'Union Cross Catalog ›']] }, 'pin');
  // progress = the Cross Boards (no quest list: the quest of a room is random, user 07-12)
  const bl = boardsOfEvent(ctx, e), nDone = boardsDoneOf(bl), left = bl.reduce((n, b) => n + (Number(b.coinsLeft) || 0), 0);
  const progress = !bl.length ? cards.mu('No Cross Board') : nDone === bl.length ? cards.yes(`All ${plural(bl.length, 'Cross Board')} completed`)
    : `<span class="rd">${nDone}</span> of ${plural(bl.length, 'Cross Board')} completed · <b>${left.toLocaleString('en-US')}</b> Cross Coins to go`;
  const kv = [['Dates', `<b>${esc(dateRange(e))}</b>`], ['Game year', esc(GAME_YEARS[gameYearOf(e.from)].name)],
    ['Your progress', progress]]
    .map(([a, v]) => `<tr><th>${a}</th><td>${v}</td></tr>`).join('');
  // no Room schedules (user 07-12: the original time slots) and no Quests section (user 07-12: a room's quest is random, not chosen)
  // Cross Boards (detail-cards.js boardTable, as the Coliseum Boards)
  const boards = bl.length
    ? cards.boardTable(bl.map((b) => ({ id: b.id, name: esc(b.name || `Board ${b.id}`), img: b.img || null, served: true, nodes: b.nodes, unlocked: b.unlocked,
      coinsLeft: b.coinsLeft, coinsTotal: b.coinsTotal })), { currency: 'Cross Coins', cls: 'cb' })
      + '<p class="n">The nodes of a board are bought with the Cross Coins, in the Cross Boards of Union Cross while this event plays.</p>'
    : `<p class="n">${cards.mu('No Cross Board for this event.')}</p>`;
  const back = ctx.fromCatalog ? backBar(`${BASE}#q-${esc(imgKey(e.eventKey))}`) : '';
  // Banners (user 07-12): every original banner of the event, WHEN the panel shows it (the kept event replays its original week on
  // the real clock, multi.js realOpts + multi-schedule.js byCalendar) and WHAT its rooms drop (the map rewards of its quests), so a
  // player can farm the medals of each banner. Windows in UTC week minutes, shown in the viewer's own time zone by BANNER_JS.
  const sched = bannerSchedule(e), expert = new Set(e.expert || []);
  const bannerKeys = bannerKeysOf(e);
  // per-banner Keep (user 07-12, not original): «Keep this banner» on each banner of a keepable event; the kept one says so; the
  // page reloads after a change (kxKeep of keepJs posts data-pin)
  const keptB = state === 'kept' && ctx.keptBanner && bannerKeys.includes(ctx.keptBanner) ? ctx.keptBanner : null;
  const canKeep = state === 'kept' || state === 'can';
  // on 0: the red Remove style of every catalog (catalog-pages.js [data-on="0"]); user 07-12: «Keep the whole event» and Remove looked alike
  const pinA = (url, label, on = 1) => `<a href="#" class="pk pkd pkb" data-on="${on}" data-pin="${esc(url)}" onclick="var b=this;return kxKeep(b,kxBannersReload)">${label}</a>`;
  const bannerKeepUrl = (b) => `${BASE}/keep/${encodeURIComponent(e.eventKey)}?banner=${encodeURIComponent(b)}`;
  const nowBanner = (() => { const sh = ctx.shownNow ? ctx.shownNow() : null; return sh && sh.event && (sh.event.eventKey === e.eventKey) && sh.row ? (sh.row.banner || e.eventKey) : null; })();
  const served = ctx.servedIds || [];
  const bannerHtml = bannerKeys.map((b) => {
    const ids = stagesOf({ rows: (e.rows || []).filter((r) => (r.banner || e.eventKey) === b) }, served);
    const drops = new Map();
    for (const id of ids) for (const d of (ctx.stageDrops ? ctx.stageDrops(id) : [])) {
      const k = `${d.name}|${d.rare || ''}`, o = drops.get(k) || { ...d, pct: 0, rooms: 0 };
      o.pct = Math.max(o.pct, d.pct || 0); o.rooms++; drops.set(k, o);
    }
    const dl = [...drops.values()].sort((a, c) => (c.rare || 0) - (a.rare || 0) || a.name.localeCompare(c.name))
      .map((d) => `<span class="dp">${esc(d.name)}${d.rare ? ` ${d.rare}★` : ''} <small>${d.pct ? `${d.pct}%` : ''}${ids.length > 1 ? ` · ${d.rooms} of ${ids.length} quests` : ''}</small></span>`);
    const wins = sched.get(b) || [];
    const winHtml = wins.length ? wins.map(([s, x]) => `<span class="win" data-s="${s}" data-e="${x}">${esc(utcWindow(s, x))}</span>`).join('')
      : cards.mu('Not in the replayed week: keep this banner to play it');
    const keepB = !canKeep || bannerKeys.length < 2 ? ''
      : b === keptB ? `<div class="bi"><b class="now">${icon('pin')}Kept banner</b> the panel always shows it</div>`
      : `<div class="bi">${pinA(bannerKeepUrl(b), `${icon('pin')}Keep this banner`)}</div>`;
    return `<div class="bn${b === nowBanner ? ' on' : ''}"><img width="640" height="140" src="${imgOf(ctx, b)}" alt="" loading="lazy" onerror="kxNi(this)">`
      + `<div class="bi">${b === nowBanner ? `<b class="now">${icon('now')}Shown now</b> ` : ''}${expert.has(b) ? `${cards.cyan('Expert')} · the Bonus Time rooms with the Challenge Boss` : 'Rooms'} · ${plural(ids.length, 'quest')}</div>`
      + `<div class="bi"><b>When</b> ${winHtml}</div>`
      + `<div class="bi"><b>Drops</b> ${dl.length ? dl.join('') : cards.mu('No medal in its rooms')}</div>${keepB}</div>`;
  }).join('');
  // user 07-12: the NOT ORIGINAL badge on the section title (the per-banner keep), not inside a sentence
  const banners = cards.section('banners', 'camp', bannerKeys.length > 1 ? 'Banners' : 'Rooms and drops',
    `<p class="n">${bannerKeys.length > 1 ? 'In the original game this event changed its banner during the week, each with its own rooms and drops. '
      : ''}When you keep it, Union Cross replays its original week on your real clock: at each hour the panel shows the banner the original calendar had on that weekday and time. Times below are in <b class="tz">UTC</b>.</p>`
    + (bannerKeys.length > 1 && canKeep ? `<p class="n">The ${cards.val('Keep')} button of the catalog card and of the box above keeps the ${cards.cyan('whole event')}: the panel follows its original week, as said above. ${cards.cyan('Keep one banner')} instead with its button below: the panel then shows only that banner and its rooms, every day and hour, so you can farm its drops. One keep at a time: keeping a banner replaces the kept event, and keeping the whole event again replays its week.</p>` : '')
    + (keptB ? `<p class="n">${icon('pin')}You keep <b>${esc(bannerLabel(e, keptB, sched))}</b>. </p><p class="n">${pinA(`${BASE}/keep/${encodeURIComponent(e.eventKey)}`, `${icon('pin')}Keep the whole event instead`)} ${pinA(`${BASE}/unkeep`, `Remove from ${WHERE}`, 0)}</p>` : '')
    + bannerHtml + `<script>${BANNER_JS}${BANNER_RELOAD_JS}</script>`, bannerKeys.length > 1 && canKeep ? cards.NG : '');
  return PAGE_HEAD(title, CSS + DETAIL_CSS + RULE_CSS + SRV_CSS + FOLD_CSS + UC_DETAIL_CSS + BANNER_CSS) + `<body${back ? ' class="hb"' : ''}>`
    + `<script>${NI_JS}${BOARD_NC_JS}</script><h1>${esc(title)}</h1><img class="banner" width="640" height="140" src="${imgOf(ctx, e.eventKey)}" alt="" onerror="kxNi(this)">${box}`
    + cards.section('event', 'weekday', 'Event', `<table class="kv">${kv}</table>`)
    + banners
    + (ctx.boardsOfEvent ? cards.section('boards', 'bdone', 'Cross Boards', boards) : '')
    + `<p class="n">The Union Cross Catalog is an addition of this server: in the original game an event was played only in its own weeks.</p>${back}<script>${keepJs(BASE, 'event', WHERE)}</script></body></html>`;
}

module.exports = { bannerKeysOf, bannerLabel, bannerSchedule, utcWindow, missionText, BASE, MULTI_IMG_VERSION, KEY_RE, CATALOG_KEY, imgKey, stateOf, stagesOf, titleOf, catalogFacts, catalogPage, detailPage, detailHref, findEvent, boardsState, makeKeep, PILLS };
