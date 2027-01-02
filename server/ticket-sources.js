'use strict';
// I-594 (owner 02-01): which events, Special quests, raids, Union Cross events and Avatar Boards give each ticket, read from the
// served data (objectives, High Score prizes, board cells), for the buttons of «Your tickets» in the Banner Catalog. A button
// opens the catalog with ?gives=<key>: the same page with its TICKETS filter on (the group is in its Filters too),
// a line that says so, and BACK to the ticket it came from.
const { ticketCurrency, walletKey } = require('./gacha');
const seasonalWallet = require('./seasonal-wallet');
const calendar = require('./raid-calendar');

// reward type and id -> key of the ticket box of the Banner Catalog (gacha.js TICKET_COUNTERS: the first icon), null = no ticket
const KEY_OF_TYPE = { 37: 'bronze', 38: 'silver', 39: 'gold', 40: 'platinum', 42: 'points' };
function keyOf(type, id) {
  const t = Number(type);
  if (t === 5 && seasonalWallet.ticketIdOf(id)) return 'holiday'; // a seasonal ticket in the tables as served (I-389)
  if (t !== 41) return KEY_OF_TYPE[t] || null;
  return walletKey(ticketCurrency(id)) === 'seasonal' ? 'holiday' : 'draw';
}
const KINDS = [
  { kind: 'event', label: 'Events', href: '/web/event/catalog', what: 'events that give' },
  { kind: 'special', label: 'Special quests', href: '/web/special/catalog', what: 'Special quests that give' },
  { kind: 'raid', label: 'Raids', href: '/web/raid/catalog', what: 'raids whose Raid Boards give' },
  { kind: 'multi', label: 'Union Cross', href: '/web/multi', what: 'events whose Cross Boards give' },
  { kind: 'avatar', label: 'Avatar Boards', href: '/web/avatar/catalog', what: 'Avatar Boards that give' }];
const NAMES = { draw: 'Draw Tickets', holiday: 'seasonal tickets', platinum: 'Platinum Tickets', gold: 'Gold Tickets', silver: 'Silver Tickets', bronze: 'Bronze Tickets', points: 'Draw Points' };

// data: {stages, sphere, sphereMasu (master rows), events, special, raids (the indexes), multi: [{eventKey, boardIds}]}
// -> Map ticket key -> {kind: Set of row ids (strings, the data-eid of the catalog rows)}
function build(data) {
  const out = new Map();
  const add = (keys, kind, id) => { for (const k of keys) { if (!out.has(k)) out.set(k, {}); const o = out.get(k); (o[kind] = o[kind] || new Set()).add(String(id)); } };
  const keysOf = (types, ids) => (types || []).map((t, i) => keyOf(t, (ids || [])[i])).filter(Boolean);
  const stage = new Map();
  for (const s of data.stages || []) {
    const ks = [...keysOf(s.submissionRewardType, s.submissionItemId), ...keysOf([].concat(s.clearGetItemType || []), [].concat(s.clearGetItemId || []))];
    if (ks.length) stage.set(s.stageId, ks);
  }
  const masu = new Map((data.sphereMasu || []).map((m) => [m.masuId, keysOf(m.rewardSelect, m.rewardId)]));
  const board = new Map((data.sphere || []).map((b) => [b.sphereBoardId, masu.get(b.masuId) || []]));
  const ofBoards = (ids) => (ids || []).flatMap((id) => board.get(Number(id)) || []);
  // the prizes written in an event's own record (High Score thresholds and ranks): {type, id, num}
  const prizes = (o, f) => { if (!o || typeof o !== 'object') return; if ('type' in o && 'id' in o && 'num' in o) { const k = keyOf(o.type, o.id); if (k) f.push(k); } for (const k of Object.keys(o)) prizes(o[k], f); };
  for (const e of (data.events && data.events.entries) || []) {
    const served = (e.boards || []).filter((b) => b.served && b.sphereBoardId);
    add(ofBoards(served.map((b) => b.sphereBoardId)), 'avatar', e.evStageId);
    if (!e.available) continue;
    const own = [];
    for (const k of Object.keys(e)) if (k !== 'quests' && k !== 'rows' && k !== 'boards') prizes(e[k], own);
    const set = e.boardSet && ((data.events.boardSets || {})[e.boardSet] || {}).boardIds;
    add([...own, ...(e.quests || []).filter((q) => q.served).flatMap((q) => stage.get(q.stageId) || []), ...ofBoards(set)], 'event', e.evStageId);
  }
  for (const e of (data.special && data.special.entries) || []) if (!e.removed) add((e.stageIds || []).flatMap((id) => stage.get(id) || []), 'special', e.evStageId);
  // the Raid Catalog opens on its Worldwide section: a raid only of Japan is not listed
  for (const r of calendar.catalogRows(data.raids)) {
    if (!r.jp && r.available) add(r.entries.filter((e) => e.available).flatMap((e) => [...ofBoards(e.sphereBoardIds), ...(stage.get(e.stageId) || [])]), 'raid', r.evStageId);
  }
  for (const e of data.multi || []) add(ofBoards(e.boardIds), 'multi', e.eventKey);
  return out;
}
// the catalogs that have something for a ticket, in the order of KINDS: [{kind, label, href}]
const linksOf = (sources, key) => KINDS.filter((k) => ((sources.get(key) || {})[k.kind] || new Set()).size).map((k) => ({ kind: k.kind, label: k.label, href: `${k.href}?gives=${key}` }));

const BAR_CSS = '.kxg{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;background:#0a3a5a;border:1px solid #ffd35a;border-radius:10px;padding:8px 12px;margin:10px 0;font-size:15px;color:#eaf4fa}'
  + '.kxg b{color:#ffcd4a}.kxg .ic{display:inline-block;width:22px;height:22px;object-fit:contain;vertical-align:-5px;margin-right:6px}.kxg a{color:#7fe0f5;margin-left:auto}';
const ICONS = { holiday: ['holiday', 'spooky', 'moogle'] }; // the seasonal tickets are three: all their pictures (owner 02-01)
const LABELS = { draw: 'Draw Tickets', holiday: 'Seasonal tickets', platinum: 'Platinum Tickets', gold: 'Gold Tickets', silver: 'Silver Tickets', bronze: 'Bronze Tickets', points: 'Draw Points' };
const iconsOf = (key) => (ICONS[key] || [key]).map((i) => `<img class="ic" src="/web/gacha/icon/${i}.png" alt="">`).join('');
// BACK of a details page goes to the plain catalog: the list it was opened from comes back (only after a details page)
const KEEP_JS = 'try{var kxs=sessionStorage,kxg=kxs.getItem("kxGives")||"";if(!/[?&]gives=/.test(location.search)){'
  + 'if(kxg.indexOf(location.pathname+"?")===0&&/\\/web\\/(event\\/event|special\\/quest|raid\\/raid|multi\\/event|avatar\\/board)\\//.test(document.referrer))location.replace(kxg+location.hash);'
  + 'else kxs.removeItem("kxGives");}}catch(e){}';
// what the page script of a catalog uses: kxT (start = the ticket of the address, lab = the chip labels), kxOnly(row, ticket) and
// kxTix(ticket), called at every render: the line over the year tabs, and the ticket kept for BACK. A Special row holds several ids;
// a Union Cross key may end with a space of its own, so the whole value is tried first
const pageJs = (kind, bySource, start) => {
  const t = { start, lab: {}, line: {}, ids: {} };
  for (const [key, ids] of bySource) {
    t.lab[key] = `${iconsOf(key)}${LABELS[key]}`;
    t.line[key] = lineOf(kind, key);
    t.ids[key] = Object.fromEntries([...ids].map((id) => [id, 1]));
  }
  return `window.kxT=${JSON.stringify(t).replace(/</g, '\\u003c')};`
    + "window.kxOnly=function(el,k){var s=kxT.ids[k]||{},a=el.getAttribute('data-eid')||'',d=a.split(' '),i;if(s[a]===1)return true;for(i=0;i<d.length;i++)if(s[d[i]]===1)return true;return false;};"
    + "window.kxTix=function(k){var b=document.getElementById('kxg');if(!b)return;b.style.display=k==='all'?'none':'';if(k!=='all')b.innerHTML=kxT.line[k];"
    + "try{if(k==='all')sessionStorage.removeItem('kxGives');else sessionStorage.setItem('kxGives',location.pathname+'?gives='+k);}catch(e){}};";
};
const lineOf = (kind, key) => `<span>${iconsOf(key)}Only the ${KINDS.find((x) => x.kind === kind).what} <b>${NAMES[key]}</b></span>`
  + "<a href=\"#\" onclick=\"document.querySelector('#sum [data-x=gives]').click();return false\">Show all</a>";
// the page opens on that line, its list in view; BACK from a details page (#q<id>) goes to its row instead
const TOP_JS = 'if(kxT.start!=="all"&&!location.hash)document.addEventListener("DOMContentLoaded",function(){var b=document.querySelector(".kxg");if(b.scrollIntoView)b.scrollIntoView();});';
// a catalog page (kind of KINDS) for its url: the TICKETS group in its Filters (owner 02-01: the tickets some row gives), on from the
// start with ?gives=<key>, then BACK (hubUrl: the link to replace) goes to the ticket box it came from
function limit(html, kind, url, sources, hubUrl) {
  const src = sources(), bySource = Object.keys(LABELS).map((k) => [k, (src.get(k) || {})[kind]]).filter((x) => x[1] && x[1].size);
  const asked = new URLSearchParams(String(url).split('?')[1] || '').get('gives');
  const key = bySource.some((x) => x[0] === asked) ? asked : 'all', foot = '<div class="foot"><a href="#" class="reset" id="freset">';
  if (!bySource.length || !html.includes(foot)) return html;
  const at = ['<h4>PROGRESS</h4>', '<h4>CROSS BOARDS</h4>'].find((h) => html.includes(h)) || foot; // after SHOW: easy to find
  const opt = (v, l) => `<button type="button" class="o${v === 'all' ? ' on' : ''}" data-v="${v}">${l}</button>`;
  const out = html.replace(/<body[^>]*>/, (m) => `${m}<script>${KEEP_JS}${pageJs(kind, bySource, key)}</script>`)
    .replace('<div class="tabs', () => `<style>${BAR_CSS}</style><div class="kxg" id="kxg"${key === 'all' ? ' style="display:none"' : ''}>${key === 'all' ? '' : lineOf(kind, key)}</div><script>${TOP_JS}</script><div class="tabs`)
    .replace(at, () => `<h4>TICKETS</h4><div class="opts" data-g="gives">${opt('all', 'All')}${bySource.map(([k]) => opt(k, `${iconsOf(k)}${LABELS[k]}`)).join('')}</div>${at}`);
  return key === 'all' ? out : out.replace(`<a class="back" href="${hubUrl}">`, () => `<a class="back" href="/web/gacha/catalog#tk-${key}">`);
}

module.exports = { keyOf, KINDS, NAMES, build, linksOf, limit };
