// Special tab web pages (WebView, opened from the Details button of the Special Catalog banner). Pure HTML, no
// player or master access: server.js passes the index and the context (specialCtx).
// The catalogue follows the Shop's Banner Catalog (server/gacha.js): game-year tabs (the same as the Shop, 06-11), a summary line, a Filters sheet
// (FIND / TYPE / SHOW), a coloured side bar and a status pill per row, a details page per quest (banner or name).
// Filtering only toggles a class on the rows (data-* attributes are read once at start).
'use strict';
const special = require('./special');
// Catalogue tabs = the game years of the Shop's Banner Catalog (gacha.js gameYearOf / GAME_YEARS: one anniversary, April 7, to the
// next; Launch year .. Final months; user 06-11): same names, same boundaries, a tab only for a year with rows, no «Now» mark
// (the Shop has none). Display grouping only: special.PERIODS (Launch .. Last) still drives the unlocks and the entries' periods.
const { gameYearOf, GAME_YEARS, hereYear, hereMark, hereRow, HERE_CSS } = require('./gacha'); // hereMark: the «you are here» pin of the year tabs (gacha.js)
const { DETAIL_KEEP } = require('./phone-css'); // the compact Keep / Remove of the detail pages on phones
const cards = require('./detail-cards'), DC = cards; // section cards and colour roles of the detail pages
const YEAR_SPAN = '2016–2021';
// game years a span of days touches (inclusive)
const yearsBetween = (from, to) => { const out = []; for (let y = gameYearOf(from); y <= gameYearOf(to); y++) out.push(y); return out; };
// the game years of a Special entry: a campaign week its own dates; a quest the days of its periods, cut by its from / to
function entryYears(en, periods) {
  if (en.campaign) return yearsBetween(en.campaign.start, en.campaign.end || en.campaign.start);
  const out = new Set();
  for (const n of en.periods || []) {
    const p = periods.find((x) => x.n === n);
    if (!p) continue;
    const from = en.from && en.from > p.from ? en.from : p.from, to = en.to && en.to < p.to ? en.to : p.to;
    if (from <= to) yearsBetween(from, to).forEach((y) => out.add(y));
  }
  return [...out].sort((a, b) => a - b);
}
const YEAR_TAB_CSS = '.tab small{display:block;font-size:9px;line-height:1.2}' + HERE_CSS;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const niceDay = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? `${MONTHS[+m[2] - 1]} ${+m[3]}, ${m[1]}` : ''; };

// Icons of the chips, pills and Keep button (user 31-10: no emoji): /web/special/icon/<key>.png from
// server/game_data/special_icons (recon/tools/special_icons.py: original client icons where they exist, the others drawn
// in the game's style). Only these keys are served. A missing file leaves an empty square of fixed size.
const SPECIAL_ICON_KEYS = ['weekday', 'daily', 'vip', 'mog', 'skill', 'camp', 'lock', 'removed', 'pin', 'replaced', 'later', 'now', 'medal', 'avatar', 'jewel', 'material', 'unlocked', 'done', 'todo', 'bdone', 'btodo',
  // Raid Catalog (raid-pages.js, 06-11): TYPE «Japan only», the TIER chips, the raid rule callout (AP, Lux, Bonus Time, Raid Coin)
  'jp', 'tbeg', 'tint', 'tadv', 'tleg', 'tepic', 'tone', 'ap', 'lux', 'bonus', 'raid',
  // Event Catalog TYPE «Booster Challenges» (user 24-11): the original P Booster icon
  'booster',
  // Avatar Board Catalog TYPE «Draw Ticket Boards» (user 30-11): the original Draw Ticket icon
  'ticket',
  // Avatar Board Catalog TYPE «Limited VIP Boards» and the Limited VIP Coin chips (I-330, user 03-12): the original Limited VIP Coin icon
  'vipcoin'];
const icon = (k) => `<img class="ic" src="/web/special/icon/${k}.png" alt="">`;
// the crown of a completed row (PROGRESS filter, user 03-11): the client's gold crown of a completed event banner, after the name
const CROWN = '<img class="ic cw" src="/web/special/icon/done.png" alt="Completed" title="Completed">';
// the «Not completed» board icon of a catalog row (user 27-11): after the crown, or after the name; shown for the rows the BOARDS filter calls 'todo'
const BOARD_TODO = '<img class="ic cw" src="/web/special/icon/btodo.png" alt="Boards not completed" title="Boards not completed">';
// the «Completed» board icon (the BOARDS filter chip icon) for the rows whose served boards are all complete (user 27-11)
const BOARD_DONE = '<img class="ic cw" src="/web/special/icon/bdone.png" alt="Boards completed" title="Boards completed">';
const boardMark = (state) => (state === 'todo' ? BOARD_TODO : state === 'done' ? BOARD_DONE : '');
const KEEP_LABEL = `${icon('pin')}Keep in Special`, REMOVE_LABEL = 'Remove from Special';

// same pattern as the Shop catalogue (server/gacha.js): the element carries data-pin (POST URL) and data-on
const PIN_JS = 'var KHUX_PIN={1:["Pinned!","Leave and re-enter Special to see it.","pinmsg"],0:["Removed.","Leave and re-enter Special.","pinmsg off"]};'
  + `var KHUX_KEEP=${JSON.stringify(KEEP_LABEL)},KHUX_REMOVE=${JSON.stringify(REMOVE_LABEL)};`
  + 'function khuxSet(el,id,pinned){el.setAttribute("data-pin",pinned?"/web/special/unpin":"/web/special/pin/"+id);el.setAttribute("data-on",pinned?"0":"1");el.innerHTML=pinned?KHUX_REMOVE:KHUX_KEEP;}'
  + 'function khuxSay(box,cls,head,sub){box.className=cls;box.innerHTML="";var b=document.createElement("div"),s=document.createElement("small");b.textContent=head;s.textContent=sub;box.appendChild(b);box.appendChild(s);box.style.display="block";if(box.scrollIntoView)box.scrollIntoView(false);}'
  + 'function khuxPin(el,box,onOk){var on=el.getAttribute("data-on")==="1",m=KHUX_PIN[on?1:0],x=new XMLHttpRequest();x.open("POST",el.getAttribute("data-pin"));'
  + 'x.onload=function(){if(x.status===200){khuxSay(box,m[2],m[0],m[1]);if(onOk)onOk(on);}else khuxSay(box,"pinmsg err","Could not change Special","This quest cannot be kept.");};'
  + 'x.onerror=function(){khuxSay(box,"pinmsg err","Could not reach the server","Try again.");};x.send("");return false;}'
  + 'function khuxClick(el){return khuxPin(el,document.getElementById("pinmsg"),function(on){var id=el.getAttribute("data-id");'
  + 'var all=document.querySelectorAll("[data-id]"),i;for(i=0;i<all.length;i++){if(all[i].getAttribute("data-on")==="0")khuxSet(all[i],all[i].getAttribute("data-id"),false);}'
  + 'if(on){for(i=0;i<all.length;i++)if(all[i].getAttribute("data-id")===id&&all[i].className==="pk")khuxSet(all[i],id,true);}if(window.khuxRow)window.khuxRow(id,on);});}';

// colours of the Shop (gacha.js page / CATALOG_CSS): now green, kept gold, can be kept blue, locked and off grey
const PILL_CSS = '.s{display:inline-block;border-radius:12px;padding:0 10px;font-size:13px;line-height:1.7;margin:3px 0 0;background:#1a6fa8;color:#fff}'
  + '.s .ic{width:1.25em;height:1.25em;margin:-.2em .3em 0 -.2em}'
  + '.s-vipnow{background:#2a7a5c}.s-now{background:#2e9e3e;font-weight:bold}.s-pinned{background:#b8860b;font-weight:bold}.s-can{background:#1a6fa8}'
  + '.s-locked{background:#5a6470;color:#e0e6ea}.s-off{background:#4a5560;color:#d0d8de}.s-other{background:transparent;border:1px solid #8aa3b3;color:#b9cfdc}'
  + 'img.ic{display:inline-block;width:1.3em;height:1.3em;max-width:none;vertical-align:middle;margin:-.15em .3em 0 0;border:0;border-radius:0}'
  + '.pk{margin-top:6px;border:2px solid #ffe08a;border-radius:10px;color:#fff;font:bold 14px sans-serif;padding:3px 14px;background:linear-gradient(#e0a020,#a8700a);cursor:pointer;text-decoration:none;display:inline-block}'
  + '.pk[data-on="0"]{border-color:#ffb0b0;background:linear-gradient(#ff5a5a,#d81e2e 55%,#9c1020)}'
  + '.vip{color:#ffcd4a;font-weight:bold}.rp{color:#ffcd4a;font-size:13px}.ro{color:#9aa4ae;font-size:13px}img.ic.cw{margin:-.2em 0 0 .35em}';

const CSS = 'body{margin:0;background:#043654;color:#fff;font:17px/1.6 sans-serif;letter-spacing:.4px;padding:6px 14px 40px}'
  + 'h1{font-size:22px;margin:8px 0 4px}h2{color:#00d4ed;font-size:18px;margin:18px 0 2px}h2:before{content:"\\25A0  "}'
  + '.n{color:#b9cfdc;font-size:14px}p{margin:4px 0 8px}img{height:auto;display:block;margin:0;border-radius:4px}'
  + '.hdr{display:flex;align-items:center;justify-content:space-between;gap:10px}'
  + '.fbtn,.ok{border:0;color:#fff;background:linear-gradient(#f08a3a,#d4541c);border-radius:18px;padding:5px 16px;font:bold 15px sans-serif;box-shadow:0 2px 0 #8a3510;cursor:pointer;white-space:nowrap}'
  + '.dot{display:inline-block;background:#fff;color:#d4541c;border-radius:10px;padding:0 7px;margin-left:6px;font-size:13px;line-height:1.5}.dot:empty{display:none}'
  + '.tabs{display:flex;gap:3px;margin-top:8px}.tab{flex:1 1 0;min-width:0;border:0;font-family:inherit;cursor:pointer;text-align:center;background:#0d4a70;border-radius:7px 7px 0 0;padding:4px 1px 3px;line-height:1.15;color:#b9cfdc;letter-spacing:0}'
  + '.tab b{display:block;font-size:11.5px;color:#fff}.tab .c{display:block;color:#ffa500;font-weight:bold;font-size:12px}' + YEAR_TAB_CSS
  + '.tab .now{display:block;background:#2e9e3e;color:#fff;border-radius:8px;font-size:9px;margin:1px 2px 0}'
  + '.tab.on{background:linear-gradient(#25c4d8,#0a8fa3);color:#e9fbff}.tabline{height:3px;background:#0a8fa3;margin-bottom:8px}'
  + '.sum{background:#06283e;border-radius:6px;padding:6px 10px;margin:0 0 6px;font-size:15px;line-height:1.7}.sum .n1{color:#ffa500;font-weight:bold}'
  + '.tag{display:inline-block;background:#0d5f86;border:1px solid #39a7cf;border-radius:14px;padding:0 4px 0 10px;margin:3px 4px 0 0;font-size:14px;line-height:1.6}'
  + '.tag a{display:inline-block;background:#043654;border-radius:10px;width:20px;text-align:center;margin-left:5px;color:#fff;text-decoration:none}.clear{font-size:14px;margin-left:3px;color:#5fe0f0;font-weight:bold}'
  + '.hide{display:none!important}' // !important: .row (display:flex) comes later in the sheet and won (bench rev 221)
  // every card / campaign row: the same 5px side bar (colour by status, like the Shop's .b.now / .b.pinned) and the same
  // padding; banner at half size (640x140 -> 320x70), the text wraps under it on a narrow phone
  + '.row{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;padding:10px 0 10px 10px;border-left:5px solid #5d8aa6;border-bottom:1px solid #2f5d78;cursor:pointer;position:relative;padding-right:28px}'
  + cards.LIST_CSS('#rows .row,#quests .row')
  + '.row.vipnow{border-left-color:#2a7a5c}.row.now{border-left-color:#2e9e3e}.row.pinned{border-left-color:#b8860b}.row.can{border-left-color:#1a6fa8}.row.locked{border-left-color:#7d8894}.row.off{border-left-color:#6a7580}'
  + '.row.off .im img,.row.off .th img{opacity:.5;filter:grayscale(.7)}.row.locked .im img{opacity:.6;filter:grayscale(.6)}'
  + '.row .nm{display:block;margin-bottom:2px}.row .s{font-size:14px}'
  + '.yrs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 4px}.yc{border:1px solid #5d8aa6;border-radius:16px;padding:3px 12px;font:14px sans-serif;color:#d9e6ee;background:#083048;cursor:pointer}'
  + '.yc.on{background:#00a6bb;border-color:#7beaf7;color:#fff;font-weight:bold}.yc .yn{color:#ffa500;font-size:12px}.yc.on .yn{color:#fff}'
  + '.ml{color:#00d4ed;font-size:13px;letter-spacing:1px;padding:10px 0 2px;border-bottom:1px solid #2f5d78;text-transform:uppercase}'
  + '.go{position:absolute;right:4px;top:50%;margin-top:-18px;font-size:30px;line-height:36px;color:#9fd4ff;text-decoration:none;width:22px;text-align:center}'
  + '.card,.cr{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;padding:10px 0 10px 10px;border-left:5px solid #5d8aa6;border-bottom:1px solid #2f5d78}'
  + '.card.vipnow,.cr.vipnow{border-left-color:#2a7a5c}.card.now,.cr.now{border-left-color:#2e9e3e}.card.pinned,.cr.pinned{border-left-color:#b8860b}.card.can,.cr.can{border-left-color:#1a6fa8}'
  + '.card.locked,.cr.locked{border-left-color:#7d8894}.card.off,.cr.off{border-left-color:#6a7580}.card.off .im img,.cr.off .th img{opacity:.5;filter:grayscale(.7)}.card.locked .im img{opacity:.6;filter:grayscale(.6)}'
  // the period timeline of a card: one column per period (the current one marked), a version under its periods
  + '.tl{flex:1 1 100%;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;margin-top:4px}'
  + '.tp{font-size:10.5px;line-height:1.3;text-align:center;color:#9fb7c6;background:#06283e;border-radius:4px;padding:2px 1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tp.cur{background:#2e9e3e;color:#fff;font-weight:bold}'
  + '.vr.one{min-width:max-content}.vr{display:flex;flex-wrap:wrap;gap:3px;align-items:center;background:rgba(255,255,255,.06);border-radius:6px;padding:3px}.vr.hl{background:rgba(0,212,237,.22);box-shadow:inset 0 0 0 1px #00d4ed}.vr.dim{opacity:.45}'
  + '.vc{display:inline-block;border:1px solid transparent;border-radius:10px;padding:0 8px;font-size:12.5px;line-height:1.7;color:#fff;text-decoration:none;white-space:nowrap;font-weight:bold}.vc .ic{width:1.1em;height:1.1em;margin:-.2em .2em 0 -.15em}'
  // VIP campaigns: compact rows with a small banner, by year and month (details / summary)
  + '.camps h3{color:#ffcd4a;font-size:16px;margin:12px 0 2px}.cm summary{cursor:pointer;color:#00d4ed;font-size:15px;padding:4px 0;border-bottom:1px solid #2f5d78}'
  + '.cr{padding:6px 0 6px 8px;gap:2px 10px}.th{flex:0 0 160px}.th img{width:160px;height:35px}.cr .info{flex:1 1 150px}.cr .nm{font-size:15px}.cr .d{font-size:12.5px}'
  + '.q{display:flex}'
  + '.q.vipnow{border-left-color:#2a7a5c}.q.now{border-left-color:#2e9e3e}.q.pinned{border-left-color:#b8860b}.q.can{border-left-color:#1a6fa8}.q.locked{border-left-color:#7d8894}.q.off{border-left-color:#6a7580}.q.other{border-left-color:#5d8aa6}'
  + '.q.off .im img{opacity:.5;filter:grayscale(.7)}.q.locked .im img{opacity:.6;filter:grayscale(.6)}'
  + '.im{flex:0 0 auto;width:320px;max-width:100%}.im img{width:100%}.info{flex:1 1 170px;min-width:0;line-height:1.4}'
  + '.nm{font-weight:bold;color:#fff;text-decoration:none}.d{color:#b9cfdc;font-size:14px}'
  + PILL_CSS
  // «Matches:» on one line (cut with «…», full text in its title): wrapped, it made the info column taller and moved the Keep
  // button of that card up against the others (user 11-12); NARROW_CSS lets it wrap again under the full-width button
  + '.mt{color:#9fe0ff;font-size:12.5px;margin-top:4px;display:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.none{background:#06283e;border-radius:6px;padding:14px 10px;margin:8px 0;text-align:center;color:#ffcd4a;font-size:16px}'
  // group rows: a strip of day / variant chips, each in the colour of its own status
  + '.chs{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.ch{display:inline-block;border:1px solid transparent;border-radius:10px;padding:0 7px;font-size:12.5px;line-height:1.7;color:#fff;text-decoration:none;white-space:nowrap}'
  + '.ch .ic{width:1.1em;height:1.1em;margin:-.2em .2em 0 -.15em}.c-now{background:#2e9e3e;font-weight:bold}.c-vipnow{background:#2a7a5c}.c-pinned{background:#b8860b;font-weight:bold}.c-can{background:#1a6fa8}'
  + '.c-locked{background:#5a6470;color:#e0e6ea}.c-off{background:#3d4750;color:#b0bac2}.c-other{background:transparent;border-color:#8aa3b3;color:#b9cfdc}'
  + '.pinmsg{display:none;position:sticky;bottom:6px;background:#2e9e3e;border-radius:8px;padding:6px 10px;font-size:16px;margin-top:10px}.pinmsg small{display:block;font-size:13px}'
  // a catalogue LIST opened with the BACK bar (body.hb, its #pinmsg a direct child of body): the sticky note sits just above the fixed
  // bar, not under it (user 07-12: only its top edge showed); a detail page's note (inside its box, DETAIL_CSS static) is not matched
  + 'body.hb>.pinmsg{bottom:78px;z-index:6}'
  + '.pinmsg.off{background:#1a6fa8}.pinmsg.err{background:#b02020}'
  + '.ov{display:none;position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(1,12,20,.68);z-index:5}'
  + '.sheet{display:none;position:fixed;left:10px;right:10px;top:52px;max-width:560px;margin:0 auto;max-height:calc(100% - 64px);overflow:auto;box-sizing:border-box;'
  + 'background:#0b3d5c;border:2px solid #39a7cf;border-radius:10px;padding:10px 14px;box-shadow:0 6px 18px rgba(0,0,0,.6);z-index:6;line-height:1.5}'
  + 'body.fo .ov,body.fo .sheet{display:block}.shd{display:flex;justify-content:space-between;align-items:center}.shd b{font-size:18px}'
  + '.x{background:#043654;border:1px solid #39a7cf;border-radius:50%;width:30px;height:30px;color:#fff;font-size:15px;cursor:pointer;padding:0}'
  + '.sheet h4{margin:10px 0 4px;color:#00d4ed;font-size:13px;letter-spacing:1px}'
  + '.search{display:flex;align-items:center;background:#fff;border-radius:18px;padding:2px 12px;color:#7a8a96}'
  + '.search input{flex:1;min-width:0;border:0;outline:0;font:16px sans-serif;color:#222;background:transparent;padding:4px 6px}'
  + '.hint{color:#9fb7c6;font-size:13px;margin:3px 0 0 4px}.opts{display:flex;flex-wrap:wrap;gap:6px}'
  + '.o{border:1px solid #5d8aa6;border-radius:16px;padding:3px 12px;font:14px sans-serif;color:#d9e6ee;background:#083048;cursor:pointer}'
  + '.o .ic{pointer-events:none}'
  + '.o.on{background:#00a6bb;border-color:#7beaf7;color:#fff;font-weight:bold}'
  // SHOW chips: when chosen, the colour of the row pill of that status
  + '.o.st-unl.on{background:#1a6fa8;border-color:#62a7ff}.o.st-now.on{background:#2e9e3e;border-color:#7be08a}.o.st-kept.on{background:#b8860b;border-color:#ffe08a}.o.st-can.on{background:#1a6fa8;border-color:#62a7ff}'
  + '.o.st-replaced.on,.o.st-removed.on,.o.st-later.on{background:#5a6470;border-color:#9aa4ae}'
  // PROGRESS chips: Completed gold (the crown), Incomplete grey
  + '.o.pr-done.on{background:#b8860b;border-color:#ffe08a}.o.pr-todo.on{background:#5a6470;border-color:#9aa4ae}'
  + '.foot{display:flex;justify-content:space-between;align-items:center;margin-top:14px}.ok{padding:6px 20px}.reset{color:#b9cfdc;font-size:14px}';

// TYPE chips, derived from the index entry (an entry can have several types, e.g. the VIP Skill EXP is "vip skill"):
// campaign -> camp; vip flag or SQ22 -> vip; SQ12 -> daily (Daily Challenge: Cid); SQ09 / SQ07 -> mog (Moogle O' Glory,
// Keyblade Materials); SQ11 -> skill (Skill EXP); anything else (EXP/Evolve/Munny/Mythril/Adamantite... by weekday)
// -> weekday. A VIP-only quest of another family counts as vip only.
// [value, label, icon key]
const TYPE_OPTS = [['all', 'All'], ['weekday', 'Weekday', 'weekday'], ['daily', 'Daily Cid', 'daily'], ['vip', 'VIP', 'vip'], ['mog', 'MOG / Keyblade', 'mog'],
  ['skill', 'Skill', 'skill'], ['camp', 'Campaigns', 'camp']];
// SHOW chips, from the status logic of the row: can (past quest, can be kept), now (listed in Special this Shop week,
// VIP ones locked without VIP too), kept, replaced, removed (not restored), later (period not reached in the Story yet);
// `other` (current period, not this week) has no chip: All only
const SHOW_OPTS = [['all', 'All quests'], ['now', 'In Special now', 'now'], ['unl', 'Unlocked, not in Special now', 'unlocked'], ['can', 'Can be kept now', 'pin'], ['kept', 'Kept', 'pin'],
  ['replaced', 'Replaced', 'replaced'], ['removed', 'Not built', 'removed'], ['later', 'Later in the Story', 'later']];
// chips covering several statuses (round 15, like the Shop's SHOW): «In Special now» = the banners of the Special tab
// (listed this week, open or with a padlock, and the KEPT one); «Unlocked, not in Special now» = reached by the Story but
// not in the tab (past quests, replaced ones, other weeks / days of the current period); later and not restored: neither
const SHOW_SETS = { now: ['now', 'kept'], unl: ['can', 'replaced', 'other'] };
// REWARDS chips (round 7): reward types of the drops and objective rewards of an entry
const REWARD_OPTS = [['all', 'All'], ['medal', 'Medals', 'medal'], ['avatar', 'Avatar parts', 'avatar'], ['jewel', 'Jewels', 'jewel'], ['material', 'Materials', 'material']];
const REWARD_OF_TYPE = { 3: 'medal', 20: 'avatar', 2: 'jewel', 5: 'material' };
// PROGRESS chips (user 03-11): Completed = every quest of the row with all its objectives done (the crown rule), Incomplete =
// at least one objective missing or never played. Shared with the Raid Catalog.
const PROG_OPTS = [['all', 'All'], ['done', 'Completed', 'done'], ['todo', 'Incomplete', 'todo']];
const progCls = (v) => (v === 'all' ? '' : ` pr-${v}`);
const optLabel = ([, l, k]) => (k ? icon(k) : '') + esc(l);
function typesOf(en) {
  const t = [];
  if (en.campaign && !en.weekOf) t.push('camp'); // a week version of a recurring VIP set (round 17) is no campaign
  if (en.vip || en.family === 'SQ22') t.push('vip');
  if (en.family === 'SQ12') t.push('daily');
  if (en.family === 'SQ09' || en.family === 'SQ07') t.push('mog');
  if (en.family === 'SQ11') t.push('skill');
  if (!t.length) t.push('weekday');
  return t.join(' ');
}

// Reward names for the search box and the details page. rows(name) returns the master table (server.js masterRows); the
// result has drop(rewardId) -> names of a drop table, objective(stageId) -> names of the stage's objective rewards and
// stage(stageId) -> { objectives: [{ text, reward }] } (objective texts as the client writes them, reward «Name xN»).
// the icon of a drop by its reward type (special-pages.js icons): medals, materials, the rest
const DROP_ICON = { 3: 'medal', 5: 'material', 2: 'jewel', 20: 'avatar', 33: 'avatar' };
const ITEM_NAMES = { 2: 'Jewels', 4: 'Munny', 11: 'Lux', 14: 'Avatar Coin', 26: 'Skip Ticket', 28: 'Skip Ticket+', 41: 'Draw Ticket' };
const seasonalWallet = require('./seasonal-wallet');
const SEASONAL_NAMES = new Map(seasonalWallet.MATERIAL_ROWS.map((r) => [r.materialId, r.name]));
const TABLES = { 3: ['medal', 'medalId'], 5: ['material', 'materialId'], 20: ['avatarParts', 'avatarPartsId'], 33: ['petParts', 'petPartsId'] };
// objective ids (submissionIdType): 1 enemy, 5 Keyblade, 6 skill
const ID_TABLES = { 1: ['enemy', 'enemyId'], 5: ['keyblade', 'keybladeId'], 6: ['skill', 'skillId'] };
function buildNames(rows) {
  const maps = {};
  const table = ([t, key]) => (maps[t] ??= new Map((rows(t) || []).map((m) => [m[key], m])));
  // type 41 id 1-3: the seasonal currency by its own name (I-389), not «Draw Ticket»
  const seasonal = (type, id) => (type === 41 ? SEASONAL_NAMES.get(seasonalWallet.materialOf(id)) : undefined);
  const name = (type, id) => seasonal(type, id) || (TABLES[type] ? table(TABLES[type]).get(id)?.name : ITEM_NAMES[type]);
  const stageRow = (sid) => table(['stage', 'stageId']).get(sid);
  // objective reward i of a stage row; a medal with an assigned skill (VIP! Skill, round 18): «Scrooge (ATK B X Max & Lux++ LV 20)»
  const objName = (r, i) => {
    const t = r.submissionRewardType?.[i], nm = t ? name(t, r.submissionItemId?.[i]) : '';
    const sk = nm && t === 3 && r.submissionSkillId?.[i] ? table(['skill', 'skillId']).get(r.submissionSkillId[i])?.name : '';
    return sk ? `${nm} (${sk} LV ${r.submissionSkillLv?.[i] || '?'})` : nm;
  };
  // «Defeat the ${1:%s} within ${2:%d :#turn:#turns}» -> «Defeat the Huey within 1 turn»; %s = enemy / Keyblade / skill name
  const objText = (r, i) => {
    const n = r.submissionNum?.[i] ?? 0, what = ID_TABLES[r.submissionIdType?.[i]] ? table(ID_TABLES[r.submissionIdType[i]]).get(r.submissionId[i])?.name : '';
    return String(r.submissionName?.[i] || '').replace(/\$\{\d+:%s\}/g, '%s').replace(/\$\{\d+:%d :#turn:#turns\}/g, n === 1 ? '%d turn' : '%d turns')
      .replace(/%s/g, what || '?').replace(/%d/g, String(n)).replace(/\s+/g, ' ').trim();
  };
  return {
    drop: (rid) => {
      const r = table(['reward', 'rewardId']).get(rid);
      return r ? r.type.map((t, i) => name(t, r.id[i])).filter(Boolean) : [];
    },
    // the drops of a reward row with their amount and odds (per 10,000), for the Drops table of the details page
    dropRows: (rid) => {
      const r = table(['reward', 'rewardId']).get(rid);
      return r ? r.type.map((t, i) => ({ type: t, name: name(t, r.id[i]), num: (r.num || [])[i] || 0, odds: (r.odds || [])[i] ?? null })).filter((d) => d.name) : [];
    },
    // reward types (REWARDS filter): of a drop row and of a stage's objective rewards (0 = none left out)
    dropTypes: (rid) => (table(['reward', 'rewardId']).get(rid)?.type || []).filter(Boolean),
    objectiveTypes: (sid) => (stageRow(sid)?.submissionRewardType || []).filter(Boolean),
    objective: (sid) => {
      const r = stageRow(sid);
      return r ? (r.submissionRewardType || []).map((t, i) => objName(r, i)).filter(Boolean) : [];
    },
    stage: (sid) => {
      const r = stageRow(sid);
      if (!r) return null;
      const count = Math.min(3, r.validSubmission ?? (r.submissionName || []).filter(Boolean).length);
      return { objectives: Array.from({ length: count }, (_, i) => {
        const nm = objName(r, i);
        return { text: objText(r, i), reward: nm ? `${nm} x${r.submissionItemNum?.[i] ?? 1}` : '' };
      }) };
    },
  };
}

// Status of an entry for the catalogue row and the details page. show: SHOW chip value; cls: row class (side bar);
// pill: status pill HTML; button: 1 Keep, 0 Remove, null none; why: one line of explanation (details page).
// pills that the page script also writes after a pin / unpin: [class, icon, text]
const PILLS = { kept: ['pinned', 'pin', 'Kept in Special'], can: ['can', 'pin', 'Old quest — can be kept'] };
const pillInner = ([, k, text]) => `${k ? icon(k) : ''}${text}`;
const pill = (c, k, text) => `<span class="s s-${c}">${pillInner([c, k, text])}</span>`;
function statusOf(en, ctx, data) {
  if (en.campaign) return campaignStatus(en, ctx, data);
  const { byKey, pinned, current } = data;
  const cur = ctx.period, isPinned = en.key === (ctx.pinnedKey || '');
  if (Math.min(...en.periods) > cur) return laterStatus(en, ctx, 'Its period');
  if (en.removed) {
    // I-348: an entry on original rows and maps whose private data or map is missing on this server (no-source / no-map)
    return { show: 'removed', cls: 'off', pill: pill('off', 'removed', 'Not built'), button: null,
      why: en.removed === 'no-use' ? 'This quest is not built: the materials it gave have no use in this version.'
        : 'This quest is not built on this server: its original data or map is missing.' };
  }
  // replaced only once the entry is in the past for the player (as special.pinnable): in its own periods it is a current
  // quest with the normal statuses (bench k5: the free Daily Cid in period 4, replaced from period 5)
  // user 11-12: a replaced quest can be kept like any past quest (special.pinnable); the «Replaced» status stays only
  // for what cannot be kept (the free week versions, shown by campaignStatus)
  let replacedBy = '';
  if (en.replacedBy && Math.max(...en.periods) < cur) {
    const rep = byKey.get(en.replacedBy);
    replacedBy = esc(rep?.name || en.replacedBy);
    // the replacing entry with the same name (period-1 VIP Daily Cid -> free Daily Cid): say what tells them apart
    if (rep && rep.name === en.name) {
      const p1 = (ctx.periods || special.PERIODS).find((p) => p.n === Math.min(...rep.periods));
      replacedBy += ` — ${en.vip && !rep.vip ? 'free ' : ''}from ${rep.from ? niceDay(rep.from) : p1 ? p1.name : ''}`;
    }
    if (!special.pinnable(en, cur, ctx).ok) {
      return { show: 'replaced', cls: 'off', pill: pill('off', 'replaced', `Replaced by ${replacedBy}`), button: null,
        why: `In the original game this quest was replaced by ${replacedBy}, which is the one you can play.` };
    }
  }
  const repWhy = replacedBy ? ` In the original game it was replaced by ${replacedBy}; this version lets you keep it too (not original).` : '';
  const repRp = replacedBy ? `<div class="ro">Replaced by ${replacedBy} in the original game</div>` : '';
  if (isPinned) return { show: 'kept', cls: 'pinned', pill: pill(...PILLS.kept), button: 0, why: `You keep this quest in Special.${repWhy}` };
  if (special.pinnable(en, cur, ctx).ok) {
    // a VIP quest is kept without the VIP benefit too (user 01-12): the pill says that playing it needs VIP
    return { show: 'can', cls: 'can', pill: en.vip ? pill('can', 'pin', `${PILLS.can[2]} · needs VIP to play`) : pill(...PILLS.can), button: 1,
      rp: repRp + (pinned ? `<div class="rp">Replaces: ${esc(pinned.name)}</div>` : ''), why: `Its period is over: you can keep it in Special (one quest at a time).${repWhy}` };
  }
  if (!current.has(en) && ctx.weekday && special.isDailyCid(en) && Array.isArray(en.days) && !en.days.includes(ctx.weekday)
    && special.currentEntries({ entries: [en] }, { ...ctx, weekday: undefined }).length) {
    // Daily Cid of another day: the original listed only today's variant (special.currentEntries)
    return { show: 'other', cls: 'other', pill: pill('other', 'lock', `Opens on ${esc(dayWords(en.days))}`), button: null,
      why: "Daily Challenge: Cid lists only today's variant, as in the original game." };
  }
  if (!current.has(en)) {
    // current period, but not listed this Shop week: an entry whose `from` comes after this week names the Story quest
    // that opens it (user 30-11, as the later periods), else an entry outside its from / to
    if (en.from && en.from > (ctx.shopTo || '')) return laterStatus(en, ctx, 'Its week');
    return { show: 'other', cls: 'other', pill: pill('other', '', en.campaign ? `Week of ${niceDay(en.campaign.start)}` : 'This period, not this week'), button: null,
      why: 'It belongs to the current period but is not listed in Special this week.' };
  }
  if (en.vip && !ctx.vip) {
    return { show: 'now', cls: 'locked', pill: pill('locked', 'lock', 'VIP only — locked'), button: null,
      why: 'It is in Special now, locked: it needs the VIP benefit of the Weekly Missions.' };
  }
  // a weekday quest on another day: what the Special tab shows today (special.lockOf: 2 open thanks to VIP, 1 padlock);
  // its banner is in the tab either way, so the SHOW value stays «now» (round 8)
  const lock = ctx.weekday ? special.lockOf(en, { weekday: ctx.weekday, vip: !!ctx.vip, pinned: false }) : 0;
  if (lock === 2) {
    return { show: 'now', cls: 'vipnow', pill: pill('vipnow', 'vip', 'Open today with VIP'), button: null,
      why: `Not its day (${esc(daysText(en))}): it is open today thanks to the VIP benefit.` };
  }
  if (lock === 1) {
    // I-348: the Adamantite Ore Challenge (vipUnlock false) was the exception of the original weekly pass
    return { show: 'now', cls: 'locked', pill: pill('locked', 'lock', `Opens on ${esc(dayWords(en.days))}`), button: null,
      why: en.vipUnlock === false ? `It is in Special with a padlock today: it opens on ${esc(daysText(en))} only. As in the original game, the VIP benefit does not open it on other days.`
        : `It is in Special with a padlock today: it opens on ${esc(daysText(en))}, or every day with the VIP benefit of the Weekly Missions.` };
  }
  return { show: 'now', cls: 'now', pill: pill('now', 'now', `Open today${Array.isArray(en.days) && ctx.weekday ? ` (${ctx.weekday})` : ''}`), button: null, why: 'It is in Special now.' };
}

// not reached by the Story yet: a later period, or a later week of the current period (campaign, or a quest whose `from` is
// after this Shop week). ctx.unlockQuestOf(en) (server.js, special.unlockQuest on the Shop catalogue's story rows): the
// Story quest that unlocks it, null when no quest of this version reaches it; without the lookup the generic text. The
// wording, pill and SHOW value of the Event / Raid Catalogs' later rows (event-pages.js laterStatus, user 01-12).
function laterStatus(en, ctx, what) {
  const q = ctx.unlockQuestOf ? ctx.unlockQuestOf(en) : undefined;
  const text = q === undefined ? 'Reached later in the Story' : q === null ? 'Not reached in this version of the Story' : `Unlocks at Story Quest ${q}`;
  const why = q === undefined ? `${what} comes later in the Story: it opens when your Story reaches it.`
    : q === null ? `${what} comes after the last Story quest of this version.` : `${what} comes later in the Story: it opens when you reach Story Quest ${q}.`;
  return { show: 'later', cls: 'off', pill: pill('off', 'later', text), button: null, why };
}

// a VIP campaign week (round 14): «This week · VIP» / «This week · VIP only — locked», «Kept in Special», «June 2017 ·
// can be kept · needs VIP to play» (kept without VIP, played with it: user 01-12), «Unlocks at Story Quest N», another week
// of the period
function campaignStatus(en, ctx, data) {
  const { pinned, current } = data;
  const cur = ctx.period, my = monthYear(en.campaign.start);
  if (Math.min(...en.periods) > cur) return laterStatus(en, ctx, 'Its week');
  // I-348: a free week of a weekday quest's weekly rotation (Adamantite Ore Challenge 2016): no VIP; kept through its quest (replacedBy)
  if (!en.vip && en.weekOf) return freeWeekStatus(en, ctx, data, my);
  const what = en.weekOf ? 'week' : 'campaign';
  if (en.key === (ctx.pinnedKey || '')) return { show: 'kept', cls: 'pinned', pill: pill(...PILLS.kept), button: 0, why: `You keep this ${what} in Special (it needs the VIP benefit).` };
  if (special.pinnable(en, cur, ctx).ok) {
    return { show: 'can', cls: 'can', pill: pill('can', 'pin', `${my} · can be kept · needs VIP to play`), button: 1,
      rp: pinned ? `<div class="rp">Replaces: ${esc(pinned.name)}</div>` : '', why: `Its week is over: you can keep it in Special; like every VIP ${en.weekOf ? 'quest' : 'campaign'} it needs the VIP benefit.` };
  }
  if (current.has(en)) {
    return ctx.vip ? { show: 'now', cls: 'now', pill: pill('now', 'now', 'This week · VIP'), button: null, why: 'It is in Special this week.' }
      : { show: 'now', cls: 'locked', pill: pill('locked', 'lock', 'This week · VIP only — locked'), button: null, why: 'It is in Special this week, locked: it needs the VIP benefit of the Weekly Missions.' };
  }
  return en.campaign.start > (ctx.shopTo || '')
    ? laterStatus(en, ctx, 'Its week')
    : { show: 'other', cls: 'other', pill: pill('other', '', `${my} · not in Special now`), button: null, why: 'A week of the current period not listed in Special now: it can be kept once its week is over.' };
}

// I-348: a free week version (the weekly rotation of the Adamantite Ore Challenge, 2016-05-27 .. 10-02): «This week», open every day;
// never kept on its own (replacedBy = its daily quest, which holds every part and is the one to keep)
function freeWeekStatus(en, ctx, { byKey, current }, my) {
  const of = byKey.get(en.replacedBy || en.weekOf), ofName = esc((of && of.name) || en.name);
  if (current.has(en)) return { show: 'now', cls: 'now', pill: pill('now', 'now', 'This week'), button: null, why: 'It is in Special this week, open every day.' };
  if (en.campaign.start > (ctx.shopTo || '')) return laterStatus(en, ctx, 'Its week');
  return { show: 'other', cls: 'other', pill: pill('other', '', `${my} · not in Special now`), button: null,
    why: `A week of the original weekly rotation. Its quests are those of ${ofName}${of && of.days !== 'all' && Array.isArray(of.days) ? ` (${esc(daysText(of))})` : ''}, which is the quest you can keep once its period is over.` };
}

// shared by catalogue and details: entries of the catalogue, keys, the pinned entry and the quests of this Shop week
function pageData(index, ctx) {
  // absent week versions (I-348 part 4) hide their set in the current week like the Special tab, but are never shown
  const listed = index.entries.filter((en) => en.periods && en.key !== 'catalog' && !en.training);
  const entries = listed.filter((en) => !en.absent);
  const byKey = new Map(index.entries.map((en) => [en.key, en]));
  const pinned = byKey.get(ctx.pinnedKey || '');
  // quests of this Shop week, as the Special tab lists them (special.specialEvents): ctx.period / shopFrom / shopTo
  const current = new Set(ctx.period === undefined ? [] : special.currentEntries({ entries: listed }, ctx));
  return { entries, byKey, pinned, current };
}
const keepButton = (id, on, extra = '', cls = '') => `<a href="#" class="pk${cls}" data-id="${id}" data-on="${on}" data-pin="${on === 1 ? `/web/special/pin/${id}` : '/web/special/unpin'}"${extra}>${on === 1 ? KEEP_LABEL : REMOVE_LABEL}</a>`;
// «Monday» for one day, «Mon, Wed» for several (status lines)
const dayWords = (days) => (Array.isArray(days) && days.length === 1 ? ({ Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' })[days[0]] || days[0] : (days || []).join(', '));
const daysText = (en) => (en.days === 'all' ? 'Every day' : (en.days || []).join(', '));
const detailHref = (id) => `/web/special/detail/${id}?from=catalog`;

// ES5, no external script (round 13: «minimal» rows). Items = one card per quest version (.row) and one per VIP campaign (.row.cr),
// read once at start: members (data-eid / data-show / data-mcls, one per entry, and their status lines in data-mpill),
// the periods they have, types, rewards, item names (« | »), versions. A game-year tab is a filter. A tap on a row (outside
// its Keep button) opens its details page. khuxRow (PIN_JS, after a pin / unpin) moves the statuses: the new kept entry
// gold, the old one back to «can be kept»; the row shows its best entry again (khuxRank, the same rank as the server).
const JS = `(function(){
var PN=__PN__,LAB={type:__TYPE__,show:__SHOW__,reward:__REWARD__,prog:__PROG__},PILL=__PILL__,SHOWSET=__SHOWSET__;
__RANK__
__MATCH__
function $(id){return document.getElementById(id);}
function attr(el,a){return el&&el.getAttribute?el.getAttribute(a):null;}
function q(el,s){return el.querySelector(s);}
var items=[].map.call(document.querySelectorAll('.row'),function(el){var mp=[];try{mp=JSON.parse(attr(el,'data-mpill')||'[]');}catch(e){}
return {el:el,camp:/\\bcr\\b/.test(el.className),ids:(attr(el,'data-eid')||'').split(' '),ss:(attr(el,'data-show')||'').split(' '),mc:(attr(el,'data-mcls')||'').split(' '),mp:mp,
ps:' '+attr(el,'data-periods')+' ',t:' '+attr(el,'data-type')+' ',rw:' '+(attr(el,'data-reward')||'')+' ',dn:attr(el,'data-done')==='1',ns:(attr(el,'data-search')||'').split(' | '),nv:+attr(el,'data-nv')||1,mt:q(el,'.mt')};});
for(var i0=0;i0<items.length;i0++){items[i0].mc0=items[i0].mc.slice();items[i0].mp0=items[i0].mp.slice();}
var cur={gives:window.kxT?kxT.start:'all',p:'all',type:'all',show:'all',reward:'all',prog:'all',q:''},dr=null; 
function copy(s){return {gives:s.gives,p:s.p,type:s.type,show:s.show,reward:s.reward,prog:s.prog,q:s.q};}
function match(r,s,anyPeriod){
if(s.gives!=='all'&&!kxOnly(r.el,s.gives))return false; // TICKETS (ticket-sources.js)
if(!anyPeriod&&s.p!=='all'&&r.ps.indexOf(' '+s.p+' ')<0)return false;
if(s.type!=='all'&&r.t.indexOf(' '+s.type+' ')<0)return false;
if(s.show!=='all'){var want=SHOWSET[s.show]||[s.show],ok=false;for(var w=0;w<want.length;w++)if((' '+r.ss.join(' ')+' ').indexOf(' '+want[w]+' ')>=0)ok=true;if(!ok)return false;}
if(s.reward!=='all'&&r.rw.indexOf(' '+s.reward+' ')<0)return false;
if(s.prog!=='all'&&r.dn!==(s.prog==='done'))return false;
return !s.q||hits(r,s.q,1).length>0;}
// item names of the row matching the query (one name at a time, khuxMatch), at most max
function hits(r,q,max){var o=[],i;for(i=0;i<r.ns.length&&o.length<max;i++)if(khuxMatch(q,r.ns[i]))o.push(r.ns[i]);return o;}
function count(s){var n=0;for(var i=0;i<items.length;i++)if(match(items[i],s))n++;return n;}
function nf(s){return (s.gives!=='all'?1:0)+(s.type!=='all'?1:0)+(s.show!=='all'?1:0)+(s.reward!=='all'?1:0)+(s.prog!=='all'?1:0)+(s.q?1:0);}
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function plural(n,w){return n+' '+w+(n===1?'':'s');}
function tag(g,l){return '<span class="tag">'+l+'<a href="#" data-x="'+g+'" aria-label="Remove">×</a></span>';}
function hide(el,h){el.className=el.className.replace(/ hide/g,'')+(h?' hide':'');}
function render(){
var c={all:0},n=0,k=0,i,j,r,on,p;
for(i=0;i<items.length;i++){r=items[i];if(match(r,cur,true)){c.all++;for(p in PN)if(r.ps.indexOf(' '+p+' ')>=0)c[p]=(c[p]||0)+1;}
on=match(r,cur);hide(r.el,!on);if(on){if(r.camp)k++;else n++;}}
hide($('quests'),!(n+k));
[].forEach.call(document.querySelectorAll('.tab'),function(t){var p=attr(t,'data-p');t.className='tab'+(p===cur.p?' on':'');$('tc'+p).textContent=c[p]||0;});
var f=nf(cur),h='<span class="n1">'+plural(n,'quest')+'</span> · '+plural(k,'campaign');
if(cur.p!=='all')h+=' in <b>'+esc(PN[cur.p])+'</b>';
if(!f)h+=cur.p==='all'?' · all years, no filters':' · no filters';
else{h+=' match your filters:';
if(cur.type!=='all')h+=' '+tag('type',LAB.type[cur.type]);
if(cur.show!=='all')h+=' '+tag('show',LAB.show[cur.show]);
if(cur.reward!=='all')h+=' '+tag('reward',LAB.reward[cur.reward]);
if(cur.prog!=='all')h+=' '+tag('prog',LAB.prog[cur.prog]);
if(cur.gives!=='all')h+=' '+tag('gives',kxT.lab[cur.gives]);
if(cur.q)h+=' '+tag('q','Find: &quot;'+esc(cur.q)+'&quot;');
h+=' <a href="#" class="clear" data-x="all">Clear all</a>';}
$('sum').innerHTML=h;if(window.kxTix)kxTix(cur.gives);$('fdot').textContent=f?f:'';
// why a row matched (only while searching), and a message when nothing does
for(i=0;i<items.length;i++){r=items[i];if(!r.mt)continue;var w=cur.q&&r.el.className.indexOf(' hide')<0?hits(r,cur.q,3):[];r.mt.textContent=w.length?'Matches: '+w.join(', '):'';r.mt.title=r.mt.textContent;r.mt.style.display=w.length?'block':'none';}
var none=$('none'),any=n+k;var wq=(cur.prog==='done'?'completed ':cur.prog==='todo'?'incomplete ':'')+'quests';none.textContent=any?'':(cur.q?'No '+wq+' match "'+cur.q+'"':'No '+wq+' match your filters');none.style.display=any?'none':'';}
// status changes (pin / unpin): the member's status, then the row shows its best member (bar and status line)
function paint(r){var b=-1,o=0,j,k;for(j=0;j<r.ids.length;j++){k=khuxRank(r.ss[j],r.mc[j]);if(b<0||k<b){b=k;o=j;}}
r.el.className='row'+(r.camp?' cr':'')+' '+r.mc[o]+(/ hide/.test(r.el.className)?' hide':'');var s=q(r.el,'.s');if(s){s.className='s s-'+r.mc[o];s.innerHTML=r.mp[o];}}
function setMember(r,j,show){var p=PILL[show];r.ss[j]=show;r.mc[j]=p.cls;r.mp[j]=show==='can'&&r.mc0[j]==='can'?r.mp0[j]:p.html;r.el.setAttribute('data-show',r.ss.join(' '));paint(r);}
window.khuxRow=function(id,on){var name='',i,j,r;for(i=0;i<items.length;i++){r=items[i];for(j=0;j<r.ids.length;j++){if(r.ss[j]==='kept')setMember(r,j,'can');
if(r.ids[j]===id){setMember(r,j,on?'kept':'can');if(on)name=attr(r.el,'data-name');}}}
for(i=0;i<items.length;i++){r=items[i];var pk=q(r.el,'.pk');if(!pk)continue;var st=r.ss[r.ids.indexOf(attr(pk,'data-id'))],x=q(r.el,'.rp');
if(!x&&st==='can'&&name){x=document.createElement('div');x.className='rp';pk.parentNode.parentNode.insertBefore(x,pk.parentNode);}
if(x){x.textContent='Replaces\\u003a '+name;x.style.display=name&&st==='can'?'':'none';}}
render();};
// a tap anywhere on a row opens its details page (the Keep button and the links keep their own action)
[].forEach.call(items,function(r){r.el.onclick=function(e){var t=e.target;while(t&&t!==r.el){if(t.tagName==='A')return;t=t.parentNode;}location.href=attr(r.el,'data-href');};});
function sync(){
[].forEach.call(document.querySelectorAll('.sheet .opts'),function(box){var g=attr(box,'data-g');[].forEach.call(box.children,function(o){o.className=o.className.replace(/ on/g,'')+(attr(o,'data-v')===dr[g]?' on':'');});});
$('fok').textContent='Show '+plural(count(dr),'result');}
function openF(){dr=copy(cur);$('fq').value=dr.q;if(document.body.className.indexOf('fo')<0)document.body.className+=' fo';sync();}
function closeF(){dr=null;document.body.className=document.body.className.replace(/ ?fo/g,'');}
$('fbtn').onclick=openF;$('fx').onclick=closeF;$('dim').onclick=closeF;
$('fq').oninput=function(){dr.q=this.value.replace(/\\s+/g,' ').replace(/^ | $/g,'');sync();};
$('fq').onkeydown=function(e){if(e.keyCode===13)this.blur();};
[].forEach.call(document.querySelectorAll('.sheet .opts'),function(box){box.onclick=function(e){var t=e.target;while(t&&t!==box&&!attr(t,'data-v'))t=t.parentNode;var v=attr(t,'data-v');if(!v||!dr)return;dr[attr(box,'data-g')]=v;sync();};});
$('freset').onclick=function(e){e.preventDefault();dr.gives='all';dr.type='all';dr.show='all';dr.reward='all';dr.prog='all';dr.q='';$('fq').value='';sync();};
$('fok').onclick=function(){if(!dr)return;var s=dr;s.p=cur.p;closeF();cur=s;render();};
$('sum').onclick=function(e){var t=e.target;while(t&&t!==this&&!attr(t,'data-x'))t=t.parentNode;var x=attr(t,'data-x');if(!x)return;e.preventDefault();
if(x==='gives'||x==='all')cur.gives='all';if(x==='type'||x==='all')cur.type='all';if(x==='show'||x==='all')cur.show='all';if(x==='reward'||x==='all')cur.reward='all';if(x==='prog'||x==='all')cur.prog='all';if(x==='q'||x==='all')cur.q='';render();};
$('tabs').onclick=function(e){var t=e.target;while(t&&!attr(t,'data-p'))t=t.parentNode;if(!t)return;cur.p=attr(t,'data-p');render();};
render();
// BACK from a details page: #q<id> (the card that holds it)
var h=location.hash&&document.getElementById(location.hash.slice(1));if(h&&h.scrollIntoView)h.scrollIntoView();
})();`;

// the best entry of a quest (round 7-13): it gives the row its colour and its status line.
// the player's own pin before «can be kept» (ruling 31-10: a kept member takes over the group row)
const SHOW_RANK = ['now', 'kept', 'can', 'other', 'replaced', 'later', 'removed'];
const CHIP_ICON = { now: 'now', can: 'pin', kept: 'pin', replaced: 'replaced', later: 'later', removed: 'removed' };
// rank of a member status (lower = better): SHOW order, then open > open with VIP > locked. The same function runs in
// the page script (regroup after a pin / unpin) and here (groupRow), from this one source.
const CLS_RANK = ['now', 'vipnow', 'locked'];
const RANK_JS = `function khuxRank(show,cls){var s=${JSON.stringify(SHOW_RANK)}.indexOf(show),c=${JSON.stringify(CLS_RANK)}.indexOf(cls);return s*3+(c<0?0:c);}`;
const khuxRank = new Function(`${RANK_JS};return khuxRank;`)();
// FIND (round 11, user: «key» found Mickey and Keyblade quests): every query word must start a word of ONE item name
// (quest name, drop, objective reward); words = runs of letters and digits, so «Key Art #3» -> key, art, 3. Shared
// by the page script and node (tests), like the rank.
// Accents are folded (user 07-12: «namine» must find «Naminé»): NFD + combining marks dropped, where the browser has normalize.
const MATCH_JS = 'function khuxWords(t){t=String(t).toLowerCase();if(t.normalize)t=t.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");var a=t.split(/[^a-z0-9\\u00c0-\\u024f]+/),o=[],i;for(i=0;i<a.length;i++)if(a[i])o.push(a[i]);return o;}'
  + 'function khuxMatch(q,name){var qs=khuxWords(q),ws=khuxWords(name),i,j,ok;for(i=0;i<qs.length;i++){ok=false;for(j=0;j<ws.length;j++)if(ws[j].indexOf(qs[i])===0){ok=true;break;}if(!ok)return false;}return true;}';
const khuxMatch = new Function(`${MATCH_JS};return khuxMatch;`)();
const DAY_SUFFIX = /\s*\((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\)\s*$/;
const familyTitle = (name) => String(name).replace(DAY_SUFFIX, '').replace(/\s+\d+$/, '');
const variantOf = (en) => (Array.isArray(en.days) && en.days.length === 1 ? en.days[0] : (/\s(\d+)$/.exec(en.name) || [, '1'])[1]);

// quest families (round 12-13): permanent entries with the same title (without day / variant suffix) are one quest;
// inside, versions = same periods, VIP rule and banner (an empty banner is a version of its own), oldest first.
// Campaigns are families of one entry. key = the first entry's evStageId (/web/special/quest/<key>).
// Round 17: the week versions of a recurring VIP set (weekOf, with a campaign week) join their set's quest (same name),
// one version per week, ordered by period and then week (the set's own entry first within its first period).
const isCampaignRow = (en) => en.campaign && !en.weekOf;
const startOf = (en) => (en.campaign ? en.campaign.start : en.from || '');
function familiesOf(entries) {
  const out = [], byTitle = new Map();
  // I-348 part 4: absent week versions (no quest that week) are not quests of the catalogue
  for (const en of entries.filter((x) => !isCampaignRow(x) && !x.absent)) {
    const t = familyTitle(en.name);
    if (!byTitle.has(t)) { const f = { title: t, list: [], campaign: false }; out.push(f); byTitle.set(t, f); }
    byTitle.get(t).list.push(en);
  }
  // campaigns (round 14): by date; the same banner art again within a week of the previous one's end -> the same row
  const camps = entries.filter(isCampaignRow).sort((a, b) => (a.campaign.start < b.campaign.start ? -1 : a.campaign.start > b.campaign.start ? 1 : a.evStageId - b.evStageId));
  let last = null;
  for (const en of camps) {
    const prev = last && last.list[last.list.length - 1];
    if (prev && en.banner && artKey(prev.banner) === artKey(en.banner) && daysBetween(prev.campaign.end, en.campaign.start) <= 8) last.list.push(en);
    else { last = { list: [en], campaign: true }; out.push(last); }
  }
  for (const c of out.filter((x) => x.campaign)) c.title = campaignTitle(c.list);
  for (const f of out) {
    const vmap = new Map();
    for (const en of f.list) {
      const k = en.campaign ? `w${en.evStageId}` : `${en.periods.join(',')}|${en.vip ? 1 : 0}|${en.banner || en.evStageId}`;
      if (!vmap.has(k)) vmap.set(k, []);
      vmap.get(k).push(en);
    }
    const byWeek = (a, b) => (!a[0].campaign && !b[0].campaign ? 0 : !a[0].campaign ? -1 : !b[0].campaign ? 1
      : startOf(a[0]) < startOf(b[0]) ? -1 : startOf(a[0]) > startOf(b[0]) ? 1 : a[0].evStageId - b[0].evStageId);
    f.versions = [...vmap.values()].sort((a, b) => Math.min(...a[0].periods) - Math.min(...b[0].periods) || byWeek(a, b));
    f.key = f.list[0].evStageId;
    f.mixed = f.versions.some((v) => v[0].vip) && f.versions.some((v) => !v[0].vip);
  }
  return out;
}
// the art of a campaign banner: «… Challenge 2 banner KHUX.png» is the second week of «… Challenge banner KHUX.png»
const artKey = (b) => String(b).replace(/ \d+( banner KHUX\.png)$/i, '$1');
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
// title of a merged campaign row: the first week's title without its tail («Pt. 2…», «& More!», «& Combo…», «!»)
function campaignTitle(list) {
  if (list.length === 1) return list[0].name;
  const t = list[0].name.replace(/\s+(?:Pt\.?|Part)\s*\d+.*$/i, '').replace(/\s*(?:&|and|\+)\s*(?:Much,?\s*Much\s*)?More!?\s*$/i, '')
    .replace(/\s*&\s*Combo.*$/i, '').replace(/\s*\+\s*(?:More|0 AP Campaign)\b.*$/i, '').replace(/!+\s*$/, '').trim();
  return t || list[0].name;
}
// «Week of Jun 1, 2020»; a version of several weeks (round 17): «Mar 4 – Mar 17, 2019»
const weekLabel = ({ start, end }) => {
  if (daysBetween(start, end) <= 6) return `Week of ${niceDay(start)}`;
  return start.slice(0, 4) === end.slice(0, 4) ? `${niceDay(start).replace(/, \d{4}$/, '')} – ${niceDay(end)}` : `${niceDay(start)} – ${niceDay(end)}`;
};
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthYear = (d) => (/^(\d{4})-(\d\d)/.test(d || '') ? `${FULL_MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
const questHref = (key) => `/web/special/quest/${key}?from=catalog`;
// years of a version: from max(first period from, entries' from) to min(last period to, entries' to)
function versionSpan(v, periods) {
  const pi = (n) => periods.find((p) => p.n === n);
  const a = pi(Math.min(...v[0].periods)), b = pi(Math.max(...v[0].periods));
  const from = [a ? a.from : '', ...v.map((en) => en.from || '')].sort().pop(), to = [b ? b.to : '9999', ...v.map((en) => en.to || '9999')].sort()[0];
  return [from, to];
}
function versionYears(v, periods) { return versionSpan(v, periods).map((d) => d.slice(0, 4)); }
// Catalogue cards (24-11, «what arrived in that year»): one card per version of a permanent quest and one per campaign,
// dated by their start (a week version by its week): [start, end]
const cardSpan = (v, periods) => (v[0].campaign ? [v[0].campaign.start, v[0].campaign.end || v[0].campaign.start] : versionSpan(v, periods));
// the days of a version, when not every day: «Tuesdays», «Mon, Wed»
function versionDays(v) {
  if (v.some((en) => en.days === 'all')) return '';
  const ds = [...new Set(v.flatMap((en) => (Array.isArray(en.days) ? en.days : [])))];
  if (!ds.length || ds.length === 7) return '';
  return ds.length === 1 ? `${FULL_DAY[ds[0]] || ds[0]}s` : ds.join(', ');
}
// helpers on the statuses of a family (statusFor memoised per page)
function statusTools(ctx, data) {
  const memo = new Map();
  const statusFor = (en) => { if (!memo.has(en)) memo.set(en, statusOf(en, ctx, data)); return memo.get(en); };
  const bestOf = (list) => list.reduce((a, b) => (khuxRank(statusFor(b).show, statusFor(b).cls) < khuxRank(statusFor(a).show, statusFor(a).cls) ? b : a));
  // the Keep / Remove button of a group of entries, only when exactly one of them can be kept (with «Replaces»)
  const keepFor = (list, extra, cls = '') => {
    const keepable = list.filter((en) => statusFor(en).button !== null);
    if (keepable.length !== 1) return '';
    const st = statusFor(keepable[0]);
    return `${st.rp || ''}<div>${keepButton(keepable[0].evStageId, st.button, extra, cls)}</div>`;
  };
  return { statusFor, bestOf, keepFor };
}

// Game Catalog hub (game-catalog-pages.js, user 26-11): the counts of the catalogue's summary line (the cards catalogPage builds:
// one per version of a quest, one per game year of a recurring VIP set's weeks, one per campaign) and the kept quest's name
function catalogFacts(index, ctx = {}) {
  const periods = ctx.periods || special.PERIODS, data = pageData(index, ctx);
  let quests = 0, campaigns = 0;
  for (const f of familiesOf(data.entries)) {
    if (f.campaign) { campaigns++; continue; }
    const weeks = new Set();
    for (const v of f.versions) {
      if (v[0].campaign) weeks.add(gameYearOf(cardSpan(v, periods)[0])); else quests++;
    }
    quests += weeks.size;
  }
  return { quests, campaigns, kept: data.pinned ? data.pinned.name : null, keptId: data.pinned ? data.pinned.evStageId : null };
}

function catalogPage(index, ctx = {}) {
  const periods = ctx.periods || special.PERIODS, cur = ctx.period;
  const names = { drop: () => [], objective: () => [], dropTypes: () => [], objectiveTypes: () => [], ...(ctx.names || {}) };
  const data = pageData(index, ctx);
  const { statusFor, bestOf, keepFor } = statusTools(ctx, data);
  const stagesOf = (en) => (en.stages && en.stages.length ? en.stages : [{ dropRewardIds: en.dropRewardIds }]);
  // item names of an entry (FIND, «Matches:»): its name, its quests' names, the drop items and the objective rewards, as
  // written, without repeats (case aside)
  const namesOf = (en) => {
    const parts = [en.name];
    for (const s of stagesOf(en)) {
      if (s.quest) parts.push(s.quest);
      for (const rid of s.dropRewardIds || []) parts.push(...names.drop(rid));
    }
    for (const sid of en.stageIds || []) parts.push(...names.objective(sid));
    return parts.map((x) => String(x).replace(/\s+/g, ' ').replace(/ \| /g, ' / ').trim()).filter(Boolean);
  };
  const searchOf = (list) => { const seen = new Set(); return list.flatMap(namesOf).filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).join(' | '); };
  // REWARDS chips: reward types of the drop rows and of the objective rewards (3 medal, 20 avatar part, 2 Jewels, 5 material)
  const rewards = (en) => {
    const types = [...stagesOf(en).flatMap((s) => (s.dropRewardIds || []).flatMap((rid) => names.dropTypes(rid))),
      ...(en.stageIds || []).flatMap((sid) => names.objectiveTypes(sid))];
    return REWARD_OPTS.slice(1).filter(([v]) => types.some((t) => REWARD_OF_TYPE[t] === v)).map(([v]) => v).join(' ');
  };
  const uniq = (arr) => [...new Set(arr.join(' ').split(' ').filter(Boolean))].join(' ');
  const inner = (st) => st.pill.replace(/^<span[^>]*>|<\/span>$/g, '');
  // PROGRESS: the quests of the row that can still be played (not the removed ones, not the past replaced ones), each
  // with every stage done (ctx.stageDone, server.js: the crown rule on the player's clearMissions); none = incomplete
  const doneOf = (list) => {
    const play = list.filter((en) => !en.removed && statusFor(en).show !== 'replaced');
    return !!ctx.stageDone && play.length > 0 && play.every((en) => (en.stageIds || []).length > 0 && en.stageIds.every((sid) => ctx.stageDone(sid)));
  };
  // one minimal row: banner, title, ONE status line (best entry), at most ONE button, «›»; the whole row opens the
  // quest's details page. Anchors q<id> for every entry (BACK from a details page lands on the row).
  // one card = the entries of one version of a quest (or the weeks of one campaign), its banner, title, a date line,
  // ONE status line (best entry), at most ONE button, «›»; the card opens the quest's details page. Anchors q<id> for
  // every entry (BACK from a details page lands on the card). data-periods = the game year of its start only.
  const row = (f, list, head, dateLine, start) => {
    const best = statusFor(bestOf(list)), href = questHref(head.evStageId), done = doneOf(list); // its own version (I-444)
    const anchors = list.slice(1).map((en) => `<i id="q${en.evStageId}"></i>`).join('');
    const img = `<a class="im" href="${href}"><img loading="lazy" width="320" height="70" src="${special.imgPath(head.evStageId)}" alt=""></a>`;
    return `<div class="row${f.campaign ? ' cr' : ''} ${best.cls}" id="q${list[0].evStageId}" data-href="${href}" data-name="${esc(f.title)}" data-eid="${list.map((en) => en.evStageId).join(' ')}"`
      + ` data-show="${list.map((en) => statusFor(en).show).join(' ')}" data-mcls="${list.map((en) => statusFor(en).cls).join(' ')}" data-mpill="${esc(JSON.stringify(list.map((en) => inner(statusFor(en)))))}"`
      + ` data-periods="${gameYearOf(start)}" data-type="${uniq(list.map(typesOf))}" data-reward="${uniq(list.map(rewards))}" data-search="${esc(searchOf(list))}" data-nv="${f.campaign ? list.length : 1}" data-done="${done ? 1 : 0}">`
      + `${img}<div class="info"><a class="nm" href="${href}">${esc(f.title)}${done ? CROWN : ''}</a>${anchors}<div class="d">${esc(dateLine)}</div>${best.pill}`
      // campaigns too (user 01-12: the list showed no Keep at all in period 2, whose only keepable entries are the period-1
      // VIP campaigns); a card with several keepable weeks has none, the details page has one per week
      + `${keepFor(list, ' onclick="return khuxClick(this)"')}<div class="mt"></div></div><a class="go" href="${href}" aria-label="Details">›</a></div>
`;
  };
  const fams = familiesOf(data.entries), cards = [];
  for (const f of fams) {
    if (f.campaign) {
      const all = f.list, start = all[0].campaign.start;
      // the weeks as a short line
      const line = `${all.length > 1 ? `${all.length} weeks · ` : ''}${niceDay(start)} – ${niceDay(all[all.length - 1].campaign.end)}`;
      cards.push({ start, id: all[0].evStageId, camp: true, html: row(f, all, f.versions[f.versions.length - 1][0], line, start) });
      continue;
    }
    // the week versions of a recurring VIP set (up to 81 weeks): one card per game year, «20 weeks · Mar 4, 2019 – …»
    const weeks = new Map();
    for (const v of f.versions) {
      const [start, end] = cardSpan(v, periods), y1 = gameYearOf(start), y2 = Math.max(y1, gameYearOf(end)), days = versionDays(v);
      if (v[0].campaign) { if (!weeks.has(y1)) weeks.set(y1, []); weeks.get(y1).push(v); continue; }
      // «Tuesdays · Year 3 → Final months»; Free / VIP only where the quest has both
      const line = `${days ? `${days} · ` : ''}${GAME_YEARS[y1].name}${y2 > y1 ? ` → ${GAME_YEARS[y2].name}` : ''}${f.mixed ? ` · ${v[0].vip ? 'VIP' : 'Free'}` : ''}`;
      cards.push({ start, id: v[0].evStageId, camp: false, html: row(f, v, v[0], line, start) });
    }
    for (const vs of weeks.values()) {
      const list = vs.flat(), first = vs[0][0].campaign, last = vs[vs.length - 1][0].campaign;
      const line = vs.length === 1 ? weekLabel(first) : `${vs.length} weeks · ${niceDay(first.start)} – ${niceDay(last.end || last.start)}`;
      cards.push({ start: first.start, id: list[0].evStageId, camp: false, html: row(f, list, vs[vs.length - 1][0], line, first.start) });
    }
  }
  cards.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.id - b.id));
  const nQuest = cards.filter((c) => !c.camp).length, nCamp = cards.length - nQuest;
  const tab = (p, name, sub, n) => `<button type="button" class="tab${p === 'all' ? ' on' : ''}" data-p="${p}">${hereMark(ctx, p)}<b>${esc(name)}</b><small>${esc(sub)}</small><span class="c" id="tc${p}">${n}</span></button>`;
  const opts = (list, cls = () => '') => list.map((o, i) => `<button type="button" class="o${cls(o[0])}${i ? '' : ' on'}" data-v="${o[0]}">${optLabel(o)}</button>`).join('');
  const count = (y) => cards.filter((c) => gameYearOf(c.start) === y).length;
  // the year of the Story week always has its tab, empty too, so the «Your Story progress is here» pin shows (user 02-12)
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const pillJs = (k) => ({ cls: PILLS[k][0], html: pillInner(PILLS[k]) });
  const labels = (list) => JSON.stringify(Object.fromEntries(list.slice(1).map((o) => [o[0], optLabel(o)])));
  const js = JS.replace('__PN__', JSON.stringify(Object.fromEntries(GAME_YEARS.map((g, i) => [i, g.name]))))
    .replace('__TYPE__', labels(TYPE_OPTS)).replace('__SHOW__', labels(SHOW_OPTS)).replace('__SHOWSET__', JSON.stringify(SHOW_SETS)).replace('__REWARD__', labels(REWARD_OPTS)).replace('__PROG__', labels(PROG_OPTS))
    .replace('__PILL__', JSON.stringify({ kept: pillJs('kept'), can: pillJs('can') }))
    .replace('__RANK__', () => RANK_JS).replace('__MATCH__', () => MATCH_JS);
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + `<title>Special Catalog</title><style>${CSS}${DC.HEAD_CSS}${NARROW_CSS}</style></head><body>`
    + DC.catalogHead({ title: 'Special Catalog', ic: 'mog', side: '<button type="button" class="fbtn" id="fbtn">⚙ Filters<span class="dot" id="fdot"></span></button>', lines: [
      ['medal', `Every Special quest of the game: tap a quest for its ${DC.val('versions, days and rewards')}.`],
      ['pin', `${DC.val('Keep an old quest')} in Special, ${DC.cyan('one at a time')}.`]], about: 'later' })
    + `<div class="tabs${hereRow(ctx)}" id="tabs">${tab('all', 'All years', YEAR_SPAN, cards.length)}${GAME_YEARS.map((g, i) => (count(i) || hereYear(ctx) === i ? tab(i, g.name, g.sub, count(i)) : '')).join('')}</div><div class="tabline"></div>`
    + `<div class="sum" id="sum"><span class="n1">${plural(nQuest, 'quest')}</span> · ${plural(nCamp, 'campaign')} · all years, no filters</div>`
    + '<div id="none" class="none" style="display:none"></div>'
    + `<div id="quests">${cards.map((c) => c.html).join('') || '<p class="n">No quests.</p>'}</div>`
    + '<div class="ov" id="dim"></div><div class="sheet" id="sheet" role="dialog" aria-label="Filters">'
    + '<div class="shd"><b>Filters</b><button type="button" class="x" id="fx" aria-label="Close">✕</button></div>'
    + '<h4>FIND</h4><div class="search"><input type="search" id="fq" placeholder="Quest or reward name" autocomplete="off"></div>'
    + '<div class="hint">Matches the start of words in quest names and in the items they give (e.g. Key Art, Mythril, Cid).</div>'
    + `<h4>SHOW</h4><div class="opts" data-g="show">${opts(SHOW_OPTS, (v) => (v === 'all' ? '' : ` st-${v}`))}</div>`
    + `<h4>PROGRESS</h4><div class="opts" data-g="prog">${opts(PROG_OPTS, progCls)}</div>`
    + `<h4>TYPE</h4><div class="opts" data-g="type">${opts(TYPE_OPTS)}</div>`
    + `<h4>REWARDS</h4><div class="opts" data-g="reward">${opts(REWARD_OPTS)}</div>`
    + `<div class="foot"><a href="#" class="reset" id="freset">Reset filters</a><button type="button" class="ok" id="fok">Show ${plural(cards.length, 'result')}</button></div></div>`
    + `<div id="pinmsg" class="pinmsg"></div><script>${PIN_JS}</script><script>${js}</script></body></html>`;
}

// Details page of one quest (round 13): GET /web/special/quest/<id> and the old /web/special/detail/<id> (id = any entry
// of the quest). Header: banner, title, the status line. «Versions»: one block per version, newest first, with its label,
// its periods in plain words, its status line, its days or variants (each with its own status line) and its Keep / Remove
// button. Then the quests of each version (collapsible, the newest open): AP, level, target, place, objectives with their
// rewards, drops. Modelled on the Shop's detailPage (gacha.js): «■» headings, white-bordered tables, BACK bar at the
// bottom. null = unknown id (404).
const DETAIL_CSS = 'table{width:100%;margin:6px 0 10px;border-collapse:collapse;table-layout:fixed;font-size:15px;line-height:1.4}'
  + 'th,td{border:1px solid #fff;padding:4px 8px;text-align:left;vertical-align:middle;overflow-wrap:break-word}th{background:#365e76;font-weight:normal}'
  + '.kv th{width:32%}.ob td.r{width:38%;color:#ffcd4a}.banner{width:100%;max-width:640px;margin:6px 0}'
  + 'ul.pl{margin:4px 0 8px;padding-left:22px}ul.pl li{margin:2px 0}.dr{color:#ffcd4a}'
  + '.why{border-left:4px solid #8aa3b3;background:#0a4466;padding:6px 12px;margin:8px 0 4px;font-size:15px;line-height:1.6}'
  + '.why.now,.why.vipnow{border-color:#2e9e3e}.why.pinned{border-color:#b8860b}.why.can{border-color:#1a6fa8}.why.locked,.why.off{border-color:#7d8894}'
  + 'h3{color:#ffcd4a;font-size:17px;margin:14px 0 2px}'
  + '.ver{border-left:5px solid #5d8aa6;background:#06283e;border-radius:0 8px 8px 0;padding:8px 12px;margin:8px 0}.ver h3{margin:0 0 2px;color:#fff}'
  + '.ver.now,.ver.vipnow{border-left-color:#2e9e3e}.ver.pinned{border-left-color:#b8860b}.ver.can{border-left-color:#1a6fa8}.ver.locked{border-left-color:#7d8894}.ver.off{border-left-color:#6a7580}'
  + '.mem{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;padding:4px 0;border-top:1px solid #2f5d78}.mem b{min-width:3.2em}'
  + 'details.vq{margin:10px 0;border-top:2px solid #39a7cf}details.vq>summary{cursor:pointer;color:#00d4ed;font-size:18px;padding:6px 0}'
  + '.bar{position:fixed;left:0;right:0;bottom:0;padding:10px 16px;background:linear-gradient(rgba(2,24,40,0),rgba(2,24,40,.92) 35%)}'
  + '.back{display:inline-block;padding:7px 26px 8px;border-radius:10px;border:2px solid #9fd4ff;color:#fff;text-decoration:none;'
  + 'font:italic bold 20px sans-serif;letter-spacing:1px;background:linear-gradient(#5aa8ff,#2556c8 55%,#1b3f9c);'
  + 'box-shadow:0 2px 0 #0b2a66,inset 0 1px 0 rgba(255,255,255,.5);text-shadow:0 1px 2px #0a2a6a}'
  + '.back span{display:inline-block;margin-left:12px;width:14px;height:9px;border:3px solid #fff;border-left:0;border-radius:0 8px 8px 0;vertical-align:1px;position:relative}.back span:after{content:"";position:absolute;left:-7px;bottom:-8px;border-style:solid;border-width:6px 9px 6px 0;border-color:transparent #fff transparent transparent}'
  + 'body.hb{padding-bottom:90px}.pinmsg{position:static}';
// Narrow screens (a phone in portrait, ~360-412 CSS px; 13-11): one shared design for the Special, Raid and Event Catalogs
// (catalog-pages.js PAGE_HEAD appends it to every Raid / Event page). Only inside @media (max-width:700px), written last in the
// sheet: the in-game landscape WebView (~830 px) and every wide screen keep the approved look unchanged. Section, game-year and
// year-chip tabs: one row each, scrolled sideways; Filters: a full-width button, the sheet nearly full screen with one option per
// line (tap targets >= 44 px); rows: stacked cards (card picture full width, title, pills, full-width buttons); detail and
// notice pages: one column, a table that does not fit scrolls inside its own box (display:block + tbody as the table), never
// the page. Same palette and fonts; no markup or script change.
const NARROW_CSS = '@media (max-width:700px) and (min-height:481px){'
  + 'html{-webkit-text-size-adjust:100%}body{padding:6px 12px 40px;overflow-x:hidden}h1{font-size:21px;line-height:1.3}'
  + '.mt{white-space:normal}.n,.d,.sum,.rp,.ro{font-size:15px}.rp,.ro{margin-top:4px}'
  // header: the Filters button under the title, full width (its count dot stays)
  + '.hdr{-webkit-flex-wrap:wrap;flex-wrap:wrap;gap:6px}.hdr h1{-webkit-flex:1 1 100%;flex:1 1 100%}'
  + '.fbtn{-webkit-flex:1 1 100%;flex:1 1 100%;width:100%;min-height:44px;font-size:17px;border-radius:22px}'
  // section tabs (Raid: Worldwide / Japan only), game-year tabs, year chips: one row each, scrolled sideways
  + '.secs,.tabs,.yrs{-webkit-flex-wrap:nowrap;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;white-space:nowrap;-webkit-overflow-scrolling:touch}'
  + '.sec{-webkit-flex:1 0 auto;flex:1 0 auto;min-width:0;min-height:44px;box-sizing:border-box;font-size:15px}'
  + '.tab{-webkit-flex:0 0 auto;flex:0 0 auto;min-width:78px;min-height:44px;padding:5px 9px 4px}.tab b{font-size:13px}.tab small{font-size:11px}.tab .c{font-size:13px}'
  + '.yrs{gap:6px;padding-bottom:2px}.yc{-webkit-flex:0 0 auto;flex:0 0 auto;min-height:44px;font-size:15px;padding:4px 14px}'
  + '.tag{font-size:15px;line-height:2}.tag a{width:30px;line-height:28px;border-radius:14px}.clear{display:inline-block;padding:8px 2px}'
  // rows: stacked cards; the whole card still opens the page (the «›» is dropped: the card is the link)
  + '.row,.card,.cr{display:block;padding:12px 10px 12px 12px}.row .go,.cr .go{display:none}'
  + '.im,.th{display:block;width:100%;max-width:100%}.im img,.th img{width:100%;height:auto}.nc{width:100%}'
  + '.info,.cr .info{display:block;margin-top:8px;line-height:1.45}.nm,.cr .nm{display:block;font-size:17px;white-space:normal}.row .s,.s{font-size:14px;white-space:normal}'
  + '.pk,.pk.jk{display:block;box-sizing:border-box;width:100%;min-height:44px;padding:9px 14px;margin-top:10px;text-align:center;font-size:16px;line-height:1.5}'
  + '.ml{font-size:14px;padding-top:14px}.chs{gap:6px}.ch{font-size:13.5px;line-height:2}'
  // Filters sheet: nearly full screen, one option per line, Show / Reset kept in view at its foot
  + '.sheet{left:6px;right:6px;top:8px;max-height:calc(100% - 16px);padding:10px 12px 0}'
  + '.shd b{font-size:19px}.x{width:44px;height:44px;font-size:18px}.sheet h4{font-size:14px;margin:14px 0 6px}'
  + '.search{padding:4px 12px}.search input{min-height:36px;font-size:17px}.hint{font-size:14px}'
  + '.opts{display:block}.opts .o{display:block;box-sizing:border-box;width:100%;min-height:44px;margin:0 0 6px;padding:9px 14px;border-radius:10px;text-align:left;font-size:16px}'
  + '.foot{position:-webkit-sticky;position:sticky;bottom:0;background:#0b3d5c;margin:10px -12px 0;padding:8px 12px 10px;border-top:1px solid #2f6f93}'
  + '.ok{min-height:44px;font-size:16px}.reset{display:inline-block;padding:12px 6px;font-size:15px}'
  // detail and notice pages: one column; the boxes' blocks one under the other
  + '.rcd,.rg{-webkit-flex:1 1 100%;flex:1 1 100%;min-width:0;margin-left:4px;margin-right:4px}'
  + '.rbt{float:none;display:inline-block;margin:4px 0 0 1.1em}.sbl a{display:block;text-align:center;margin:8px 0 0;padding:9px 14px;font-size:15.5px}'
  + '.why,.sb .why{font-size:15px}.ver{padding:8px 10px}.mem{padding:6px 0}'
  + 'table{display:block;box-sizing:border-box;max-width:100%;padding:0 2px 2px 0;overflow-x:auto;-webkit-overflow-scrolling:touch}' // padding: the scroll box clipped the outer half of the collapsed right/bottom borders
  + 'table>tbody{display:table;width:100%;border-collapse:inherit;border-spacing:inherit;table-layout:inherit}'
  + 'th,td{padding:5px 7px}.tt{font-size:14px}.tt td,.tt th{white-space:normal!important}.tt td.r,.tt small{overflow-wrap:break-word}'
  + '.onc .ns{padding:10px 12px 12px}.onc>h2.och{padding:8px 12px 7px}.och .ocd{margin-left:6px}'
  + '.back{padding:9px 26px 10px}'
  + '}';
const FULL_DAY = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
function detailPage(index, evStageId, ctx = {}) {
  const data = pageData(index, ctx);
  const fams = familiesOf(data.entries);
  const f = fams.find((x) => x.list.some((en) => en.evStageId === Number(evStageId)));
  if (!f) return null;
  const periods = ctx.periods || special.PERIODS;
  const names = { drop: () => [], stage: () => null, ...(ctx.names || {}) };
  const { statusFor, bestOf, keepFor } = statusTools(ctx, data);
  const button = (list) => keepFor(list, ' onclick="var b=this;return khuxPin(b,document.getElementById(\'pinmsg\'),function(){b.style.display=\'none\';})"', DETAIL_KEEP);
  // the requested version first (I-444: every catalogue card opens on the version it shows), then those of its game year,
  // then the others, newest first
  const newest = [...f.versions].reverse(), asked = newest.find((v) => v.some((en) => en.evStageId === Number(evStageId)));
  const yearOf = (v) => gameYearOf(cardSpan(v, periods)[0]), sameYear = newest.filter((v) => v !== asked && yearOf(v) === yearOf(asked));
  const versions = [asked, ...sameYear, ...newest.filter((v) => v !== asked && !sameYear.includes(v))], head = asked[0], best = statusFor(bestOf(f.list));
  const quests = (en) => {
    const stages = en.stages && en.stages.length ? en.stages : (en.stageIds || []).map((stageId) => ({ stageId, dropRewardIds: en.dropRewardIds }));
    return stages.map((s, i) => {
      const info = names.stage(s.stageId), ap = (en.useAp || [])[i];
      // a quest block (detail-cards.js questBlock, user 26-11: the quest tables lined up): its stats as chips (AP gold, level cyan),
      // then Objectives and Drops, two tables whose first columns have the same width
      const stats = [['AP', ap != null && ap !== '' ? cards.val(esc(ap)) : ''], ['Level', s.wikiLv != null && s.wikiLv !== '' ? cards.cyan(esc(s.wikiLv)) : ''], ['Target', esc(s.target || ''), 'tleg'],
        ['Where', esc([s.world, s.room].filter(Boolean).join(' · ')), cards.LOCATION_ICON]].filter(([, v]) => v !== '');
      const obj = info && info.objectives.length ? ['done', 'Objectives', `<table class="tt qtt ob"><tr><th>Objective</th><th>Reward</th></tr>${info.objectives
        .map((o) => `<tr><td>${esc(o.text)}</td><td class="dr">${esc(o.reward || '—')}</td></tr>`).join('')}</table>`] : null;
      // Drops (user 26-11: «a proper section»): one row per item (icon of its kind, name, amount, rate), the reconstructed data
      // declared by the NOT ORIGINAL badge of its heading and one plain sentence
      const seen = new Set(), rows = (s.dropRewardIds || []).flatMap((rid) => (names.dropRows ? names.dropRows(rid) : names.drop(rid).map((name) => ({ name }))))
        .filter((d) => d.name && !seen.has(`${d.name}|${d.num}|${d.odds}`) && seen.add(`${d.name}|${d.num}|${d.odds}`));
      const rate = (o) => (o == null ? '—' : `${(o / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`);
      // I-348: a quest on its original map (originalDrops) drops the original rows of that map: no NOT ORIGINAL badge
      const drops = rows.length ? ['medal', 'Drops', (s.originalDrops ? '<p class="n">The original drops of this quest’s map.</p>' : '<p class="n">The original drop data is lost. These drops and their rates are reconstructed.</p>')
        + `<table class="tt qtt dt"><tr><th>Drop</th><th>Amount</th><th>Rate</th></tr>${rows.map((d) => `<tr><td>${icon(DROP_ICON[d.type] || 'medal')}${cards.tn(esc(d.name))}</td>`
          + `<td>${d.num ? cards.val(`x${d.num}`) : '—'}</td><td>${cards.cyan(rate(d.odds))}</td></tr>`).join('')}</table>`, ...(s.originalDrops ? [] : [cards.NG])] : null;
      return cards.questBlock(esc(s.quest || en.name), stats, [obj, drops].filter(Boolean));
    }).join('');
  };
  const verLabel = (v) => {
    if (v[0].campaign) return weekLabel(v[0].campaign);
    const [y1, y2] = versionYears(v, periods);
    return `${y1 === y2 ? y1 : `${y1}–${y2}`}${f.mixed ? ` · ${v[0].vip ? 'VIP' : 'Free'}` : v[0].vip ? ' · VIP only' : ''}`;
  };
  const block = (v, vi) => {
    const vb = statusFor(bestOf(v)), en0 = v[0];
    const pers = periods.filter((p) => en0.periods.includes(p.n)).map((p) => esc(p.name)).join(', ');
    const limits = [en0.from ? `from ${niceDay(en0.from)}` : '', en0.to ? `until ${niceDay(en0.to)}` : ''].filter(Boolean).join(', ');
    // the weekdays the quest opens (user 26-11: a bare «Every day» said nothing): «Open every day of the week» / «Open on Monday»
    const days = v.length === 1 ? `<p>Open ${en0.days === 'all' ? cards.cyan('every day') + ' of the week' : `on ${cards.cyan(esc(Array.isArray(en0.days) && en0.days.length === 1 ? dayWords(en0.days) : daysText(en0)))}`}.</p>`
      : `<p>${v.every((en) => Array.isArray(en.days) && en.days.length === 1) ? `One quest per day: ${esc(v.map((en) => en.days[0]).join(', '))}.` : `${v.length} quests.`}</p>`
        // one line per day / variant only when they differ (a status of their own, or a Keep button)
        + (new Set(v.map((en) => `${statusFor(en).show}|${statusFor(en).cls}`)).size > 1 || v.some((en) => statusFor(en).button !== null)
          ? v.map((en) => `<div class="mem" id="m${en.evStageId}"><b>${esc(variantOf(en))}</b>${statusFor(en).pill}${button([en])}</div>`).join('') : '');
    return `<div class="ver ${vb.cls}" id="v${vi}"><h3>${esc(verLabel(v))}</h3>`
      + `<p class="n">${v[0].weekOf ? `Week of the original game: «${esc(v[0].weekTitle || v[0].name)}»` : v[0].campaign ? 'VIP campaign of the original game' : `Period${en0.periods.length > 1 ? 's' : ''}: ${pers}`}${limits ? ` · in Special ${limits}` : ''}</p>`
      + `${vb.pill}<div class="why ${vb.cls}">${vb.why}</div>${days}${v.length === 1 ? button(v) : ''}</div>`;
  };
  const periodList = periods.filter((p) => f.list.some((en) => en.periods.includes(p.n)))
    .map((p) => `<li><b>${esc(p.name)}</b> <span class="rd">${niceDay(p.from)} – ${niceDay(p.to)}</span></li>`).join('');
  // the quest lists stay tap-to-open, as cards (detail-cards.js CARD_CSS details.vq.cs)
  const details = versions.map((v, vi) => `<details class="vq cs"${vi === 0 ? ' open' : ''}><summary class="csh">${icon('skill')}<span class="cst">Quests · ${esc(verLabel(v))}</span>${cards.CHEV}</summary><div class="csb">`
    + v.map((en) => `${v.length > 1 ? `<h3>${esc(en.name)}</h3>` : ''}${quests(en)}`).join('') + '</div></details>').join('');
  const back = ctx.fromCatalog ? `<div class="bar"><a class="back" href="/web/special/catalog#q${Number(evStageId)}">BACK<span></span></a></div>` : '';
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + `<title>${esc(f.title)}</title><style>${CSS}${DETAIL_CSS}${cards.CARD_CSS}${NARROW_CSS}</style></head><body${back ? ' class="hb"' : ''}>`
    + `<h1>${esc(f.title)}</h1><img class="banner" width="640" height="140" src="${special.imgPath(head.evStageId)}" alt="">`
    + `${best.pill}<div id="pinmsg" class="pinmsg"></div>`
    // the sections as cards (detail-cards.js cardSections, user 26-11)
    + cards.cardSections(`<h2>Version${versions.length > 1 ? 's' : ''}</h2>${versions.map(block).join('')}`
    + `<h2>Period${periodList.split('<li>').length > 2 ? 's' : ''}</h2><ul class="pl">${periodList}</ul>`)
    + `${details}${back}<script>${PIN_JS}</script></body></html>`;
}

// CSS, DETAIL_CSS, esc, niceDay, monthYear, icon: shared with the Raid Catalog pages (server/raid-pages.js), which follow this style
module.exports = { gameYearOf, GAME_YEARS, hereYear, hereMark, hereRow, YEAR_SPAN, entryYears, SHOW_SETS, catalogPage, catalogFacts, detailPage, familiesOf, buildNames, typesOf, SPECIAL_ICON_KEYS, RANK_JS, khuxRank, MATCH_JS, khuxMatch,
  CSS, DETAIL_CSS, NARROW_CSS, esc, niceDay, monthYear, icon, CROWN, BOARD_TODO, BOARD_DONE, boardMark, PROG_OPTS, progCls };
