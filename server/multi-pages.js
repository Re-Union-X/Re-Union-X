// Union Cross Catalog web page (I-056, spec docs/superpowers/specs/2026-12-04-union-cross-part1-design.md «Catalog»): GET /web/multi,
// the Details of the Union Cross panel (make-multi.js detailUrl) and a card of the Game Catalog hub (game-catalog-pages.js).
// Pure HTML, no player or master access: server.js passes the events of game_data/multi_events.json (make-multi.js: one per
// banner and run of weeks, oldest first) and the context. Same look and parts as the Coliseum Catalog (colosseum-pages.js
// catalogPage; catalog-pages.js PAGE_HEAD, pill, Keep / Remove button and script, filter sheet; special-pages.js CSS and icons),
// so the phone layout of phone-css.js (#rows>.row cards) applies unchanged.
// One row per event: its banner (game_data/multi_img/<eventKey>.png, served at /web/multi/img/v<MULTI_IMG_VERSION>/<eventKey>.png;
// a missing picture: the neutral box, kxNi), the dates of its first and last room, the quests served, the player's progress
// (cleared quests of the event, player.stageScores by multiStageId), ONE status line and at most ONE Keep / Remove button.
// The kept row carries the KEPT tab at the top LEFT of its banner (user 22-11: never moved right).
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
const findEvent = (events, key) => { const k = String(key ?? ''); return (events || []).find((e) => e && e.eventKey === k) || (events || []).find((e) => e && imgKey(e.eventKey) === imgKey(k) && imgKey(k)) || null; };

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
function boardStrip(list) {
  if (!list.length) return '<div class="bcs"><span class="nob">No Cross Board</span></div>';
  return `<div class="bcs w">${list.map((b) => `<span class="bk"${b.name ? ` title="${esc(b.name)}"` : ''}>${cardTag(b, 44)}</span>`).join('')}</div>`;
}
const BOARD_CSS = '.bcs{display:flex;flex-wrap:nowrap;align-items:center;gap:6px;height:44px;margin:5px 0 2px;overflow:hidden}'
  + '.bk{position:relative;flex:0 0 44px;width:44px;height:44px}.bk img,.bk .nb{display:block;width:44px;height:44px;border-radius:6px}'
  + '.nb{display:inline-block;box-sizing:border-box;border:1px solid #2f6f93;border-radius:6px;background:#06283e}.nob{color:#b9cfdc;font-size:13px}'
  // min-width:0: a flex item's automatic minimum is its content, so a long nowrap strip made the column wider than 320px
  + '.lc{flex:0 0 320px;min-width:0;max-width:100%;display:flex;flex-direction:column;gap:6px}.lc .bcs{margin:0}@media (max-width:700px) and (min-height:481px){.lc{flex:1 1 100%}}'
  // the wrapping strip (beats phone-css.js #rows>.row .bcs{height:44px!important}): two lines of 44px cards at most
  + '#rows>.row .lc .bcs.w{flex-wrap:wrap;height:auto!important;max-height:94px;min-width:0}'
  + '.o.bd-done.on{background:#2e9e3e;border-color:#6fd47f}.o.bd-todo.on{background:#5a6470;border-color:#9aa4ae}';
// the whole row opens the event page (colosseum-pages.js ROW_JS): a tap anywhere but on a link or button
const ROW_JS = "[].forEach.call(document.querySelectorAll('#rows .row'),function(el){el.onclick=function(e){var t=e.target;while(t&&t!==el){if(t.tagName==='A'||t.tagName==='BUTTON'||t.tagName==='INPUT')return;t=t.parentNode;}var h=el.getAttribute('data-href');if(h)location.href=h;};});";

// Keep / Remove (POST /web/multi/keep/<eventKey>, /web/multi/unkeep): {ok, why?}; why = the state of a refused event or
// «unknown event». o: {events () -> list, week () -> {storyDay | shopFrom, shopTo?}, player, savePlayer}
function makeKeep(o) {
  const find = (key) => (o.events() || []).find((e) => e.eventKey === key) || null;
  function keep(eventKey) {
    const key = String(eventKey || ''), e = key && key.length <= 128 ? find(key) : null;
    if (!e) return { ok: false, why: 'unknown event' };
    const st = stateOf(e, { ...o.week(), keptKey: null });
    if (st !== 'can') return { ok: false, why: st };
    o.player.multiKept = e.eventKey;
    o.savePlayer();
    return { ok: true };
  }
  function unkeep() {
    o.player.multiKept = null;
    o.savePlayer();
    return { ok: true };
  }
  // the kept key while it is a past event of the schedule, else null (multi.js plays the Story week's event)
  function keptKey() {
    const k = o.player.multiKept, e = k ? find(k) : null;
    return e && stateOf(e, { ...o.week(), keptKey: k }) === 'kept' ? k : null;
  }
  return { keep, unkeep, keptKey };
}

const CSS = SPECIAL_CSS + '.pg{color:#ffcd4a;font-size:14px;margin-top:2px}.pg.no{color:#b9cfdc}'
  // the banner box (its picture, or the neutral box when the picture is missing) and the KEPT tab at its top LEFT (user rule)
  + '.row .im{position:relative}.row .im .ni{display:block;width:320px;max-width:100%;height:70px;box-sizing:border-box;border:1px solid #2f6f93;border-radius:6px;background:#06283e}'
  + '.ktab{display:none;position:absolute;left:0;top:0;background:linear-gradient(#ffd75a,#b8860b);color:#3a2600;font-weight:bold;font-size:11px;line-height:1.6;padding:0 8px;border-radius:6px 0 6px 0;letter-spacing:.5px}'
  + '.row.pinned .ktab{display:block}' + BOARD_CSS;
const NI_JS = "function kxNi(im){var s=document.createElement('span');s.className='ni';im.parentNode.replaceChild(s,im);}";

const PILLS = { kept: ['pinned', `${icon('pin')}Kept: Union Cross plays this event`], can: ['can', `${icon('pin')}Past event — can be kept`],
  now: ['now', `${icon('now')}Event of your Story week`], nowKept: ['now', `${icon('now')}Event of your Story week (it plays again when you remove the kept event)`] };
function statusOf(state, keptRow) {
  if (state === 'kept') return { cls: 'pinned', pill: pill(PILLS.kept[0], '', PILLS.kept[1]), button: 0 };
  if (state === 'can') return { cls: 'can', pill: pill(PILLS.can[0], '', PILLS.can[1]), button: 1 };
  if (state === 'now') { const p = keptRow ? PILLS.nowKept : PILLS.now; return { cls: 'now', pill: pill(p[0], '', p[1]), button: null }; }
  return { cls: 'off', pill: pill('off', 'later', 'Reached later in the Story'), button: null };
}
const progressText = (pr) => (pr.total ? `Cleared ${pr.cleared} of ${plural(pr.total, 'quest')}` : 'No quest served');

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
  + "var R=[].slice.call(document.querySelectorAll('#rows .row')),cur=blank(),dr=null;"
  + "function blank(){return {p:'all',show:'all',prog:'all',bd:'all',q:''};}function copy(s){return {p:s.p,show:s.show,prog:s.prog,bd:s.bd,q:s.q};}"
  + "function ok(el,s,anyP){if(!anyP&&s.p!=='all'&&at(el,'data-p')!==s.p)return false;if(s.show!=='all'&&at(el,'data-show')!==s.show)return false;"
  + "if(s.prog!=='all'&&at(el,'data-prog')!==s.prog)return false;if(s.bd!=='all'&&at(el,'data-boards')!==s.bd)return false;return !s.q||khuxMatch(s.q,at(el,'data-search')||'');}"
  + 'function count(s){var n=0,i;for(i=0;i<R.length;i++)if(ok(R[i],s))n++;return n;}'
  + "function nf(s){return (s.show!=='all'?1:0)+(s.prog!=='all'?1:0)+(s.bd!=='all'?1:0)+(s.q?1:0);}"
  + "function pl(n,w){return n+' '+w+(n===1?'':'s');}"
  + "function esc(t){return String(t).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}"
  + 'function tag(g,l){return \'<span class="tag">\'+l+\'<a href="#" data-x="\'+g+\'" aria-label="Remove">×</a></span>\';}'
  + "function render(){var n=0,i,on,y,c={all:0};for(i=0;i<R.length;i++){on=ok(R[i],cur);R[i].className=R[i].className.replace(/ hide/g,'')+(on?'':' hide');if(on)n++;"
  + "if(ok(R[i],cur,true)){c.all++;y=at(R[i],'data-p');c[y]=(c[y]||0)+1;}}"
  + "[].forEach.call(document.querySelectorAll('#tabs .tab'),function(t){t.className='tab'+(at(t,'data-p')===cur.p?' on':'');});"
  + "for(var k in PN)if($('tc'+k))$('tc'+k).textContent=c[k]||0;if($('tcall'))$('tcall').textContent=c.all;"
  + "var f=nf(cur),h='<span class=\"n1\">'+pl(n,'event')+'</span>';if(cur.p!=='all')h+=' in <b>'+esc(PN[cur.p])+'</b>';if(!f)h+=' · no filters';else{h+=' match your filters:';"
  + "if(cur.show!=='all')h+=' '+tag('show',LAB.show[cur.show]);if(cur.prog!=='all')h+=' '+tag('prog',LAB.prog[cur.prog]);if(cur.bd!=='all')h+=' '+tag('bd',LAB.bd[cur.bd]);"
  + "if(cur.q)h+=' '+tag('q','Find: &quot;'+esc(cur.q)+'&quot;');h+=' <a href=\"#\" class=\"clear\" data-x=\"all\">Clear all</a>';}"
  + "$('sum').innerHTML=h;$('fdot').textContent=f?f:'';var no=$('none');no.textContent=n?'':(cur.q?'No events match \"'+cur.q+'\"':'No events match your filters');no.style.display=n?'none':'';}"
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
  + "if(x==='show'||x==='all')cur.show='all';if(x==='prog'||x==='all')cur.prog='all';if(x==='bd'||x==='all')cur.bd='all';if(x==='q'||x==='all')cur.q='';render();};"
  + 'window.kxRender=render;render();})();';

// Game Catalog hub (game-catalog-pages.js): the events and the kept one's name
function catalogFacts(events, ctx = {}) {
  const k = (events || []).find((e) => stateOf(e, ctx) === 'kept');
  return { events: (events || []).length, kept: k ? titleOf(k) : null, keptId: k ? k.eventKey : null };
}

function catalogPage(events = [], ctx = {}) {
  const list = (events || []).filter((e) => e && KEY_RE.test(imgKey(e.eventKey)));
  const states = list.map((e) => stateOf(e, ctx));
  const keptRow = list.find((e, i) => states[i] === 'kept');
  const html = list.map((e, i) => {
    const state = states[i], st = statusOf(state, keptRow), name = esc(titleOf(e)), key = esc(e.eventKey);
    const pr = ctx.progress ? ctx.progress(e) || { cleared: 0, total: 0 } : { cleared: 0, total: 0 };
    const done = pr.total > 0 && pr.cleared >= pr.total;
    const bl = boardsOfEvent(ctx, e), bs = boardsState(bl), href = detailHref(e.eventKey);
    const nb = ctx.boardsOfEvent ? bl.length : ctx.boardsOf ? Number(ctx.boardsOf(e)) || 0 : 0;
    const replaces = parts.replacesLine(st, keptRow ? titleOf(keptRow) : null);
    const button = st.button === null ? ''
      : `<div>${parts.keepButton(BASE, key, st.button, ' onclick="var b=this;return kxKeep(b,function(on){kxRow(b.getAttribute(\'data-id\'),on);})"', '', WHERE)}</div>`;
    return `<div class="row ${st.cls}" id="q-${esc(imgKey(e.eventKey))}" data-eid="${key}" data-href="${esc(href)}" data-show="${state}" data-name="${name}" data-base="${state === 'kept' ? 'can' : state}"`
      + ` data-p="${gameYearOf(e.from)}" data-prog="${done ? 'done' : 'todo'}" data-boards="${bs}" data-search="${esc(`${dateRange(e)} | ${e.eventKey}${bl.map((b) => (b.name ? ` | ${b.name}` : '')).join('')}`)}">`
      // the left column: the event card, its Cross Board cards under it (as the Coliseum Catalog rows)
      + `<div class="lc"><a class="im" href="${esc(href)}"><img width="320" height="70" src="${imgOf(ctx, e.eventKey)}" alt="" loading="lazy" onerror="kxNi(this)"><span class="ktab">KEPT</span></a>${ctx.boardsOfEvent ? boardStrip(bl) : ''}</div>`
      + `<div class="info"><a class="nm" href="${esc(href)}">${name}${boardMark(bs)}</a><div class="d">${esc(dateRange(e))} · ${plural((e.rows || []).length, 'room schedule')}</div>`
      + `<div class="pg${done ? '' : ' no'}">${esc(progressText(pr))}</div>${nb ? `<div class="pg">${plural(nb, 'Cross Board')}</div>` : ''}${st.pill}${replaces}${button}</div><a class="go" href="${esc(href)}" aria-label="Details">›</a></div>\n`;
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
  const sheet = list.length ? filterSheet({ placeholder: 'Month or day', hint: 'Matches the start of words in the event dates (e.g. June, 2018).', n: list.length,
    groups: [['SHOW', `<div class="opts" data-g="show">${filterOpts(SHOW_OPTS, cls('st'))}</div>`], ['PROGRESS', `<div class="opts" data-g="prog">${filterOpts(PROG_OPTS, cls('pr'))}</div>`],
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
// (colosseum-pages.js detailPage): the «On this server» box with the state and Keep / Remove, then the sections Event, Room schedules,
// Quests and Cross Boards (detail-cards.js section cards). ctx as catalogPage, plus servedIds [multiStageId] (the served quests),
// stageInfo(id) -> {objective (the clear mission of the multiStage row), cleared} and fromCatalog (the BACK bar). Unknown key: null.
const WHY = { pinned: 'Union Cross plays this event until you remove it, whatever your Story week.',
  can: 'A past event of your Story: keep it and Union Cross plays it again, with its own quests and Cross Boards.',
  now: 'Union Cross plays this event now: it is the event of your Story week.',
  nowKept: 'The event of your Story week: Union Cross plays it again when you remove the kept event.',
  off: 'Your Story has not reached this event yet.' };
const UC_DETAIL_CSS = cards.CARD_CSS + '.tt{table-layout:auto}.tt small{display:block;color:#b9cfdc;font-size:13px}.tt td.nw{white-space:nowrap}'
  + '.kv td b{color:#ffcd4a}.sb .pk.pkd{margin:6px 0 2px}.banner{display:block;max-width:100%;height:auto;border-radius:8px;margin:6px 0}';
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
  const pr = ctx.progress ? ctx.progress(e) || { cleared: 0, total: 0 } : { cleared: 0, total: 0 };
  const done = pr.total > 0 && pr.cleared >= pr.total;
  const progress = !pr.total ? cards.mu('No quest served') : done ? cards.yes(`All ${plural(pr.total, 'quest')} cleared`)
    : `Cleared <span class="rd">${pr.cleared}</span> of ${plural(pr.total, 'quest')}`;
  const kv = [['Dates', `<b>${esc(dateRange(e))}</b>`], ['Game year', esc(GAME_YEARS[gameYearOf(e.from)].name)],
    ['Room schedules', `<b>${(e.rows || []).length}</b>`], ['Your progress', progress]]
    .map(([a, v]) => `<tr><th>${a}</th><td>${v}</td></tr>`).join('');
  // Room schedules: one line per row of the event (its days and the quests it serves)
  const served = ctx.servedIds || [];
  const sched = (e.rows || []).map((r) => {
    const ids = stagesOf({ rows: [r] }, served);
    const day = (t) => niceDay(String(t || '').slice(0, 10));
    const span = String(r.end || '') >= '2030' ? `From ${day(r.start)}` : `${day(r.start)} – ${day(r.end)}`;
    return `<tr><td class="nw"><span class="rd">${esc(span)}</span></td><td>${ids.length ? plural(ids.length, 'quest') : cards.mu('No quest served')}</td></tr>`;
  }).join('');
  const schedules = sched ? `<table class="tt"><tr><th>Days</th><th>Quests served</th></tr>${sched}</table>`
    + '<p class="n">A room picks one of the quests of its schedule at random, with the original weights.</p>' : '';
  // Quests: the served quests of the event, their clear mission and whether the player cleared them
  const ids = stagesOf(e, served);
  const qrows = ids.map((id) => {
    const q = (ctx.stageInfo && ctx.stageInfo(id)) || {};
    return `<tr${q.cleared ? ' class="got"' : ''}><td class="nw"><span class="tn">${id}</span></td><td>${q.objective ? esc(q.objective) : cards.mu('—')}</td>`
      + `<td>${q.cleared ? cards.yes('Cleared') : cards.mu('Not cleared yet')}</td></tr>`;
  }).join('');
  const quests = ids.length ? `<table class="tt"><tr><th>Quest</th><th>Objective</th><th>Status</th></tr>${qrows}</table>` : `<p class="n">${cards.mu('No quest of this event is served.')}</p>`;
  // Cross Boards (detail-cards.js boardTable, as the Coliseum Boards)
  const bl = boardsOfEvent(ctx, e);
  const boards = bl.length
    ? cards.boardTable(bl.map((b) => ({ id: b.id, name: esc(b.name || `Board ${b.id}`), img: b.img || null, served: true, nodes: b.nodes, unlocked: b.unlocked,
      coinsLeft: b.coinsLeft, coinsTotal: b.coinsTotal })), { currency: 'Cross Coins', cls: 'cb' })
      + '<p class="n">The nodes of a board are bought with the Cross Coins, in the Cross Boards of Union Cross while this event plays.</p>'
    : `<p class="n">${cards.mu('No Cross Board for this event.')}</p>`;
  const back = ctx.fromCatalog ? backBar(`${BASE}#q-${esc(imgKey(e.eventKey))}`) : '';
  return PAGE_HEAD(title, CSS + DETAIL_CSS + RULE_CSS + SRV_CSS + FOLD_CSS + UC_DETAIL_CSS) + `<body${back ? ' class="hb"' : ''}>`
    + `<script>${NI_JS}${BOARD_NC_JS}</script><h1>${esc(title)}</h1><img class="banner" width="640" height="140" src="${imgOf(ctx, e.eventKey)}" alt="" onerror="kxNi(this)">${box}`
    + cards.section('event', 'weekday', 'Event', `<table class="kv">${kv}</table>`)
    + (schedules ? cards.section('rooms', 'camp', 'Room schedules', schedules) : '')
    + cards.section('quests', 'skill', 'Quests', quests)
    + (ctx.boardsOfEvent ? cards.section('boards', 'bdone', 'Cross Boards', boards) : '')
    + `<p class="n">The Union Cross Catalog is an addition of this server: in the original game an event was played only in its own weeks.</p>${back}<script>${keepJs(BASE, 'event', WHERE)}</script></body></html>`;
}

module.exports = { missionText, BASE, MULTI_IMG_VERSION, KEY_RE, CATALOG_KEY, imgKey, stateOf, stagesOf, titleOf, catalogFacts, catalogPage, detailPage, detailHref, findEvent, boardsState, makeKeep, PILLS };
