// Notices (Other > Notices, popup al login) e Album (Other > Album): docs/notes/home_profilo.md#notices-album.
//
// POST /system/information/list/151203 (azione 31): popUpViewUrl = array di
// stringhe (URL), obbligatorio.
// - Pulsante Notices: apre la WebView
// (titolo testo «Notices») sul PRIMO elemento, con i parametri di
// sessione aggiunti dal client. Senza elementi il client va in crash (banco 14-10). Serve almeno 1 URL.
// - Login: mostra in
//   sequenza le WebView di tutti gli elementi (il primo con i parametri di sessione): e' il popup
//   delle notizie dell'originale all'ingresso nella home.
// La WebView usa cocostudio/publish/Information2_Base.json (o, in alcuni casi, dark_Information2_Base.json):
// l'originale JP (uguale al WW 4.4.0) e'
// in recon/tools/jp_coco_layouts.txt.
// GET /system/information/list (azione 30): viewUrl stringa (non vista sul
// banco; stessa pagina).
//
// GET /user/album/161102 (azione 17): userAlbum {albumMedals[] {medalId uint,
// guiltStatus uint (letto come byte)}, allMedalCount int}, tutto obbligatorio (altrimenti
// crash del client, banco 14-10). La cella mostra la medaglia se
// medalId e' in albumMedals, altrimenti Medal_S_0 e «?» (Txt_Medal_Label); l'icona AlbumGuilt_1/2/3
// = guiltStatus 0/1/2, solo se userDetail.isGuilt e il tier della medaglia != 0.
// guiltStatus qui: 0 = nessuna copia con Special Attack Bonus, 1 = almeno una, 2 = una copia al
// bonus massimo del tier (ricostruzione: i valori originali non sono noti).

const clock = require('./clock');
const { isBoosted } = require('./medal-boost');
const { SEASONS, mmdd } = require('./gacha-seasons');
const fs = require('fs');
const path = require('path');
const { countStopgaps } = require('./make-story-oltre');

// obiettivi tappabuchi delle 526-979 contati nel master servito: 0 dal 21-10 (codici originali del client in
// make-story-oltre.js); il paragrafo della notizia compare solo se un master ne ha ancora (0 anche senza master)
function storyStopgaps() {
  const dir = process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data');
  try { return countStopgaps(JSON.parse(fs.readFileSync(path.join(dir, 'stage.json'), 'utf8'))); } catch { return 0; }
}
// Raid counts for the Raid Bosses notice (raids Part 2 Task 12), read from the served raids.json (make-raid.js) so the
// text follows the data: a boss recovered later changes the numbers at the next build. null without the file.
function raidNoticeFacts(file = process.env.KHUX_RAID_INDEX || path.join(__dirname, 'game_data', 'raids.json')) {
  let r;
  try { r = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  const all = Array.isArray(r.entries) ? r.entries : [];
  const entries = all.filter((e) => !e.jp); // the worldwide raids; the Japan-only ones apart (I-232)
  const jpOn = all.filter((e) => e.jp && e.available), jp = r.jp || null;
  const story = r.story || {};
  const sb = Array.isArray(story.bosses) ? story.bosses : [];
  const served = new Set(sb.filter((b) => b.available).map((b) => b.boss));
  return {
    tiers: entries.length, off: entries.filter((e) => !e.available).length, bosses: new Set(entries.map((e) => e.boss)).size,
    storyLast: story.last || 0, storyOn: sb.filter((b) => b.available), storyOff: sb.filter((b) => !b.available).map((b) => b.boss),
    storyQuests: Object.values(story.quests || {}).filter((q) => served.has(q.boss)).length,
    unknown: (story.unknown || []).length, conflicts: (story.conflicts || []).length,
    jp: jp ? { rows: new Set(jpOn.map((e) => e.censusId)).size, off: (jp.notServed || []).length, unnamed: (jp.skipped || []).filter((s) => /not named/.test(s.why)).map((s) => s.start),
      sameEvents: (jp.skipped || []).filter((s) => /^the same raid as/.test(s.why)).length,
      // the census ids served and the dates they span, for the lines of the later JP research (jpCensus of raid_config.json)
      ids: new Set(jpOn.map((e) => e.censusId)), from: jpOn.map((e) => e.start).sort()[0] || null, to: jpOn.map((e) => e.end || e.start).sort().pop() || null } : null,
  };
}
// Union Cross facts for its notice (I-056, 06-12): the first event's start (game_data/multi_events.json) and the stage counts
// (game_data/multi_report.json) of make-multi.js, so the text follows the data; the values of the 06-12 build without the files.
const MULTI_ENEMY_NAMES = { 11528: 'Heartless Tsum', 201901641: 'Holiday Sleigh' };
function multiNoticeFacts(evFile = path.join(__dirname, 'game_data', 'multi_events.json'), repFile = path.join(__dirname, 'game_data', 'multi_report.json')) {
  const f = { first: '2017-03-20', served: 1003, out: 95, noMap: 64, notImported: 19, enemies: [[11528, 4], [201901641, 8]] };
  try {
    const d = JSON.parse(fs.readFileSync(evFile, 'utf8')).events.flatMap((e) => e.rows.map((r) => r.start)).sort()[0];
    if (d) f.first = d.slice(0, 10);
  } catch { /* not generated */ }
  try {
    const r = JSON.parse(fs.readFileSync(repFile, 'utf8')), why = (re) => r.leftOut.filter((x) => re.test(x[1])).length;
    const en = new Map();
    for (const [, w] of r.leftOut) { const m = /^enemy (\d+)/.exec(w); if (m) en.set(Number(m[1]), (en.get(Number(m[1])) || 0) + 1); }
    Object.assign(f, { served: r.served.length, out: r.leftOut.length, noMap: why(/^no map/), notImported: why(/not imported/), enemies: [...en] });
  } catch { /* not generated */ }
  return f;
}
// the stage line of the Union Cross notice
function multiStageLine(f = multiNoticeFacts()) {
  const enemy = f.enemies.reduce((a, [, n]) => a + n, 0);
  const who = f.enemies.map(([id, n]) => `the **${MULTI_ENEMY_NAMES[id] || `enemy ${id}`}** (${n} stage${n === 1 ? '' : 's'})`);
  const names = who.length > 1 ? `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]}` : who.join('');
  // only the causes that count (07-12: «and 0 an enemy whose model...» once the Heartless Tsum / Holiday Sleigh were served)
  const parts = [[f.noMap, `${f.noMap} have no surviving map`], [f.notImported, `${f.notImported} a map part that is not in the game data`],
    [enemy, `${enemy} an enemy whose model is not drawn in this version${names ? `, ${names}` : ''}`]].filter(([n]) => n > 0).map(([, t]) => t);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}` : parts.join('');
  return `**${f.served.toLocaleString('en-US')}** of the ${(f.served + f.out).toLocaleString('en-US')} stages are here.`
    + (f.out ? ` **${f.out}** are left out: ${list}.` : '') + ' They are never replaced by another map or enemy.';
}
// Cross Board facts for the Union Cross notice (I-399, user 07-12): the boards of the weeks whose every room lost its map, attached to
// the nearest served event (game_data/multi_boards.json report.attached, make-multi-boards.js attachBoards) and the chat phrases still
// only on boards not served (report.talk). Without the file: nothing attached, no phrase missing.
function multiBoardFacts(file = process.env.KHUX_MULTI_BOARDS || path.join(__dirname, 'game_data', 'multi_boards.json')) {
  try {
    const r = JSON.parse(fs.readFileSync(file, 'utf8')).report || {};
    return { attached: Array.isArray(r.attached) ? r.attached : [], phrasesMissing: Number((r.talk || {}).onlyOnBoardsNotServed) || 0 };
  } catch { return { attached: [], phrasesMissing: 0 }; }
}
// the attached-boards line of the Union Cross notice ('' when none): groups named by their theme and first day, per event
function multiAttachedLine(f = multiBoardFacts()) {
  if (!f.attached.length) return '';
  const n = f.attached.reduce((a, x) => a + (Number(x.boards) || 0), 0);
  const byEvent = new Map();
  for (const a of f.attached) (byEvent.get(a.eventName) || byEvent.set(a.eventName, []).get(a.eventName)).push(`the **${a.theme}** boards of ${usDay(a.from)}`);
  const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  const parts = [...byEvent].map(([ev, gs]) => `${list(gs)} with **${ev}**`);
  return `Some original weeks had only rooms whose maps are all lost, so no event of theirs is on the panel. Their **${n} Cross Boards** are not lost {not original}: each week's boards are listed with the nearest event, after its own boards, and bought with the same Cross Coins: ${parts.join('; ')}.`;
}
// the first-event line: the first row of the data (the launch row «Union Cross β Ver» opens on 2017-03-20; the game launched Union
// Cross on April 6, 2017, report 06-12)
// The Story Quests whose tranche holds that date (gacha_catalog.json story) are told too, and since when the mode can be played
// (misc 130: after Quest 24), user 23-12.
const MULTI_OPEN_QUEST = 24;
function storyQuestsOf(iso, file = path.join(__dirname, 'game_data', 'gacha_catalog.json')) {
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8')).story, day = s.map((r) => r[2]).filter((d) => d <= iso).sort().pop();
    const rows = s.filter((r) => r[2] === day);
    return rows.length ? [Math.min(...rows.map((r) => r[0])), Math.max(...rows.map((r) => r[1]))] : null;
  } catch { return null; }
}
function multiFirstLine(f = multiNoticeFacts(), quests = storyQuestsOf(f.first)) {
  const launch = f.first < '2017-04-06' ? ' (the **Union Cross β Ver** event, whose data opens before the launch of Union Cross on April 6, 2017)' : '';
  const story = quests ? ` This date falls in **Story Quests ${quests[0]}-${quests[1]}**, but you do not need to wait for them. We understand that, until Story Quest ${quests[0]}, this first event can be **hard to complete**.` : '';
  return `Union Cross opens after **Story Quest ${MULTI_OPEN_QUEST}**: you can play it from then on. Before **${usDay(f.first)}**, the date of the first Union Cross event${launch}, the panel shows that first event {not original}.${story} After the last event, the final one of March 2021 stays.`;
}
// Event counts and labels for the Events notice (Events Part 1 Task 8), read from the served events.json (make-events.js) and
// event_config.json (the label texts), so the text follows the data: a quest served later changes the numbers at the next build.
function eventNoticeFacts(file = process.env.KHUX_EVENT_INDEX || path.join(__dirname, 'game_data', 'events.json')) {
  let x, cfg = {};
  try { x = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  try { cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'event_config.json'), 'utf8')); } catch { /* no label texts */ }
  // the BOARD entries (avatar boards of the Avatar Board Catalog, Part 7) are not events
  const all = (Array.isArray(x.entries) ? x.entries : []).filter((e) => e.type !== 'BOARD');
  const on = all.filter((e) => e.available);
  const quests = all.flatMap((e) => e.quests || []);
  const used = new Set([...all.flatMap((e) => e.labels || []), ...quests.flatMap((q) => q.labels || [])]);
  const why = cfg.reconstructedWhy || {};
  const starts = on.map((e) => e.start).filter(Boolean).sort();
  // Event Coins and Boards (Events Part 3 Task 8): the sets handed out (boardSets), the served events of a set whose boards are
  // held (boardSetKey without a served set: their coins are kept, the boards come with the Boosters, Part 6)
  const sets = x.boardSets || {};
  const held = on.filter((e) => e.boardSetKey && !sets[e.boardSetKey]);
  const coins = { sets: Object.keys(sets).length, boards: Object.values(sets).reduce((n, s) => n + (s.boardIds || []).length, 0),
    withBoards: on.filter((e) => e.boardSet && sets[e.boardSet]).length, heldEvents: held.length,
    heldMonths: [...new Set(held.map((e) => monthOfKey(e.boardSetKey)).filter(Boolean))].sort().map((k) => usMonth(k)) };
  // Events Part 4 Task 6: the challenge, keyblade and quiz events (census EQ, KEY, QUIZ): served events and quests, quiz quests
  // served with their board, served quests with a Booster reward recorded for later (any event type)
  const chAll = all.filter((e) => CHALLENGE_TYPES.includes(e.type)), chOn = chAll.filter((e) => e.available);
  const chQuests = chAll.flatMap((e) => e.quests || []), servedQ = quests.filter((q) => q.served);
  const chYears = chOn.map((e) => String(e.start || '').slice(0, 4)).filter(Boolean).sort();
  const challenge = { events: chOn.length, served: chQuests.filter((q) => q.served).length, quests: chQuests.length,
    from: chYears[0] || null, to: chYears[chYears.length - 1] || null,
    quiz: servedQ.filter((q) => (q.labels || []).some((l) => /^quizBoard/.test(l))).length,
    boosters: servedQ.filter((q) => (q.labels || []).includes('boosterLater')).length };
  // Events Part 4 Task 8: the served challenge events and their served quests by year of start
  challenge.years = [...new Set(chYears)].map((y) => {
    const ev = chOn.filter((e) => String(e.start || '').startsWith(y));
    return { year: y, events: ev.length, served: ev.flatMap((e) => e.quests || []).filter((q) => q.served).length };
  });
  // Events Part 4 Task 7: the Surprise events (oneDay: their one whole Pacific day, original) and Time Missions (label wholeDay:
  // their whole day, not original) served
  const surpriseOn = chOn.filter((e) => e.oneDay), tmOn = chOn.filter((e) => !e.oneDay && (e.labels || []).includes('wholeDay') && /time mission/i.test(e.name || ''));
  challenge.short = { surprise: surpriseOn.length, timeMissions: tmOn.length,
    served: [...surpriseOn, ...tmOn].flatMap((e) => e.quests || []).filter((q) => q.served).length,
    surpriseWaiting: chAll.filter((e) => e.oneDay && !e.available).length };
  // community-goal bonus (user rule 10-11-2026, make-events.js communityBonus): the events that pay it and the ones waiting for
  // their original result, by start date
  const withBonus = all.filter((e) => e.communityBonus).sort((a, b) => String(a.start).localeCompare(String(b.start)));
  const bonusOf = (e) => ({ name: e.communityBonus.name || e.name || e.censusId, count: e.communityBonus.count, rewards: e.communityBonus.rewards || [],
    ...(e.communityBonus.questPrefix ? { quests: e.communityBonus.questPrefix } : {}), ...(e.communityBonus.kind === 'completion' ? { fixed: true } : {}) });
  challenge.bonus = { paid: withBonus.filter((e) => e.available && e.communityBonus.ready).map(bonusOf),
    waiting: withBonus.filter((e) => e.available && e.communityBonus.waiting).map(bonusOf) };
  // Events Part 5 Task 7: the Organization XIII events by group (event_config.json orgxiiiCensus): served events and quests;
  // for the data-hole runs, the served quests on a reconstructed map (labels wikiRoom / wikiAreas) and on several areas
  const groups = cfg.orgxiiiCensus || {};
  const groupOf = (k) => {
    const ids = new Set(groups[k] || []), ev = all.filter((e) => ids.has(e.censusId)), q = ev.flatMap((e) => e.quests || []);
    const sv = q.filter((x) => x.served), st = ev.map((e) => e.start).filter(Boolean).sort();
    return { events: ev.filter((e) => e.available).length, served: sv.length, quests: q.length, from: st[0] || null, to: st[st.length - 1] || null,
      rebuilt: sv.filter((x) => (x.labels || []).some((l) => l === 'wikiRoom' || l === 'wikiAreas')).length,
      areas: sv.filter((x) => (x.labels || []).includes('wikiAreas')).length,
      labels: [...new Set(sv.flatMap((x) => x.labels || []))] };
  };
  const orgxiii = Object.keys(groups).length ? Object.fromEntries(Object.keys(groups).map((k) => [k, groupOf(k)])) : null;
  // Events Part 6 Task 8: the Boosters served (game_data/boosters.json next to events.json), the served quests that pay one
  // (boosterRewards) and the Booster cells of the served Event Boards and of the other (raid) boards in master sphereMasu
  challenge.boosters += servedQ.filter((q) => Array.isArray(q.boosterRewards) && q.boosterRewards.length).length;
  const boosters = boosterFacts(path.join(path.dirname(file), 'boosters.json'), new Set(Object.values(sets).flatMap((s) => s.boardIds || [])),
    servedQ.flatMap((q) => (Array.isArray(q.boosterRewards) ? q.boosterRewards.map((r) => r.emblemId) : [])));
  // Events Part 8 Task 8: the High Score Challenges (entries with hsc): served, held, years, generated / Japanese maps, reduced thresholds
  const hAll = all.filter((e) => e.hsc), hOn = hAll.filter((e) => e.available), hQ = hOn.flatMap((e) => e.quests || []).filter((q) => q.served);
  const hYears = hOn.map((e) => String(e.start || '').slice(0, 4)).filter(Boolean).sort();
  const hasL = (q, l) => (q.labels || []).includes(l);
  const hsc = { events: hOn.length, held: hAll.length - hOn.length, from: hYears[0] || null, to: hYears[hYears.length - 1] || null,
    generated: hQ.filter((q) => hasL(q, 'wikiRoom')).length, jpMaps: hQ.filter((q) => hasL(q, 'hscJpTwin')).length,
    reduced: hOn.filter((e) => ((e.hsc || {}).thresholds || []).some((t) => Number.isFinite(t.originalScore) && t.originalScore !== t.score)).length };
  return { records: all.length, events: on.length, served: quests.filter((q) => q.served).length, quests: quests.length,
    first: starts[0] || null, last: starts[starts.length - 1] || null, coins, challenge, orgxiii, boosters, hsc,
    labels: [...used].filter((l) => why[l]).map((l) => ({ id: l, text: why[l] })) };
}
// Events Part 6 Task 8: Boosters served (boosters.json byId), spans, expiry sources; Booster cells (rewardSelect 34) of the
// served Event Boards (eventBoardIds) and of the other boards (the raid boards) in master sphereMasu. null without boosters.json
// paidIds: the emblem ids the served quests pay; only the Boosters something served pays are counted (the records also hold the
// Boosters of quests still waiting for a map)
function boosterFacts(file, eventBoardIds = new Set(), paidIds = [], masuFile = path.join(__dirname, 'master_data', 'sphereMasu.json')) {
  let b;
  try { b = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  const paid = new Set(paidIds.map(Number));
  let eventCells = 0, raidCells = 0, avatarCells = 0;
  try {
    for (const m of JSON.parse(fs.readFileSync(masuFile, 'utf8'))) {
      (m.rewardSelect || []).forEach((v, i) => {
        // the KEPT twin rows of the avatar boards (5500001-5999999, Part 7 Task 6c) are copies of their originals: not counted
        if (v !== 34 || (m.sphereBoardId > 5500000 && m.sphereBoardId <= 5999999)) return;
        paid.add(Number((m.rewardId || [])[i]));
        if (eventBoardIds.has(m.sphereBoardId)) eventCells += 1;
        else if (m.sphereBoardId >= 5000000 && m.sphereBoardId <= 5499999) avatarCells += 1; // the avatar boards (Part 7)
        else raidCells += 1;
      });
    }
  } catch { /* no master */ }
  const rows = [...paid].map((id) => (b.byId || {})[id]).filter(Boolean);
  const spans = rows.map((r) => Number(r.spanDays) || 0).filter(Boolean).sort((x, y) => x - y);
  return { count: rows.length, minDays: spans[0] || 0, maxDays: spans[spans.length - 1] || 0,
    window: rows.filter((r) => r.expiry && r.expiry.source === 'window').length, eventCells, raidCells, avatarCells };
}
function eventBoosterLines(f) {
  const b = f && f.boosters, q = f && f.challenge ? f.challenge.boosters : 0;
  if (!b || !b.count) return [];
  const src = [q ? `${q} event quest${q === 1 ? '' : 's'}` : '', b.eventCells ? `${b.eventCells} Event Board cells` : '', b.raidCells ? `${b.raidCells} Raid Board cell${b.raidCells === 1 ? '' : 's'}` : '',
    b.avatarCells ? `${b.avatarCells} Avatar Board cell${b.avatarCells === 1 ? '' : 's'}` : ''].filter(Boolean);
  return ['## Boosters',
    `The **Boosters** are back: **${b.count} Boosters**, paid by ${nameList(src)}. As in the original game, a Booster raises the damage of the Medals its description names, or the slot multipliers of the Keyblade it names, until it expires: you see it in your profile (**Boosters**, with its expiry), as the light-blue **+N%** plate on the Medal Details screen, and in battle. Different Boosters add up.`,
    // user report 07-12 (Judy & Nick +5% from «Booster [Pinocchio] +5%»): the bracket is the icon, the description is the effect
    'A name in brackets, such as **Booster [Pinocchio] +5%**, is the character on the Booster\'s icon, not the Medals it raises: as in the original game, its description says what it covers (**M SP Attack +5%**: every **Magic** Medal, Judy & Nick included). Only a description that names a group («FINAL FANTASY Medal SP Attack», «7★ Reversed Medal SP Attack»…) limits a Booster to those Medals.',
    'No original Booster record with its effect values survives: each effect is **rebuilt from the Booster\'s original description** (the attribute, Upright or Reversed, the group of Medals or the Keyblade it names, and its value). The Medals of a group are the ones the original game data assigns to that Booster; for **Booster [FINAL FANTASY]** and **Booster [Organization XIII]** (Union Cross) no group record survives and their Medals are **deduced** {not original} from the original notice and the community wiki list (see the **Union Cross** notice).',
    `In the original every Booster expired on a fixed date. Here a Booster lasts, **from the moment you get it**, as many days as it lasted in the original from the start of its event to its expiry (**${b.minDays} to ${b.maxDays} days**) {not original} (in the original a Booster obtained late in its event lasted less). So a Booster from a past event, a kept event or an older board set works for its full time too.${b.window ? ` For ${b.window} Boosters whose expiry notice did not survive, the end of their event or board is used as the expiry.` : ''}`,
    'Each quest objective and each board cell gives its Booster **once**, ever: a replay does not give it again, not even after it expired. The same Booster from another quest or cell extends the one you have.',
    'A Booster reward recorded before the Boosters arrived (a quest you cleared earlier) is given at your first login after this update, with its full time.'];
}
// Events Part 7 Task 7: the avatar boards served (game_data/avatar_boards.json index / report) and the board cards served to the
// Avatar Board Catalog (game_data/avatar_img/cards.json, git-ignored); null without avatar_boards.json. plain: the boards with a
// KEPT twin (every board but the level ones) that have no card, null without cards.json
function avatarNoticeFacts(file = process.env.KHUX_AVATAR_INDEX || path.join(__dirname, 'game_data', 'avatar_boards.json'),
  cardsFile = path.join(__dirname, 'game_data', 'avatar_img', 'cards.json')) {
  let x, cards = null;
  try { x = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  try { cards = new Set((JSON.parse(fs.readFileSync(cardsFile, 'utf8')).ids || []).map(Number)); } catch { /* no card list */ }
  const ix = Object.entries(x.index || {}), rec = (x.report && x.report.records) || {};
  const twinned = ix.filter(([, e]) => e && e.twin);
  return { sale: ix.filter(([, e]) => e.type === 2).length, free: ix.filter(([, e]) => e.type === 1).length, vip: ix.filter(([, e]) => e.type === 11).length,
    vipSeries: new Set(ix.filter(([, e]) => e.type === 11).map(([, e]) => (e.windows && e.windows[0] && e.windows[0].censusId) || e.key)).size,
    level: ix.filter(([, e]) => e.group === 'level').length, twins: twinned.length, held: (rec.held || []).length,
    unmapped: (rec.unmapped || []).map((u) => u.name), skills: Object.keys((x.report && x.report.skillsFromDonor) || {}).length,
    permanent: ix.filter(([, e]) => e.permanent).map(([, e]) => ({ name: e.name, price: e.price })),
    plain: cards ? twinned.filter(([k]) => !cards.has(Number(k))).length : null };
}
function avatarBoardLines(f) {
  if (!f) return [];
  const s = (k, one, many) => (k === 1 ? one : many);
  const perm = f.permanent.map((p) => `the **${p.name}** (${p.price} Jewels)`);
  return ['## Avatar boards',
    `The limited boards of **Avatar Boards** are back: **${f.sale} boards on sale for Jewels** (outfits, skills, Gems, Medals and Jewel Boosters) and **${f.free} free boards** (the Avatar Coin boards, whose cells cost Avatar Coins${f.level ? `, and ${f.level} boards given when your player level reaches theirs` : ''}). Like the Shop, each Story week lists the boards of the matching week of the original game, and «Offer ends in» counts down to the end of your Story week {not original} (the original counted to the board's own last day).`,
    'A board you buy is **yours for good**: it stays in Avatar Boards after its week, with its progress, and is never charged twice.',
    ...(perm.length ? [`${nameList(perm).replace(/^t/, 'T')} ${s(perm.length, 'is', 'are')} on sale in every Story week, with no countdown: the community wiki says it stayed on sale for good from version 2.3.1, whose date is not known ({not original} before that version).`] : []),
    ...(f.held || f.unmapped.length ? [[f.held ? `${f.held} boards are not here yet: no surviving notice gives their dates (the later monthly Enhancement Set+ sets and the Draw Ticket boards).` : '',
      f.unmapped.length ? `**${nameList(f.unmapped)}** ${s(f.unmapped.length, 'is', 'are')} left out: no worldwide source names ${s(f.unmapped.length, 'it', 'them')}.` : ''].filter(Boolean).join(' ')] : []),
    ...(f.skills ? [`${f.skills} skills of the skill boards were missing from the surviving game data and come from another copy of the original data: they work as in the original game, but their description is empty, because no text for them survives.`] : []),
    'Most board cards are the original pictures. 42 cards whose files did not survive are cut from screenshots of the original game and from the community wiki, with their corners cleaned and lightly sharpened ({rebuilt}).',
    ...(f.vip ? ['## Limited VIP Boards',
      `The **Limited VIP Boards** are back: **${f.vip} boards in ${f.vipSeries} sets** (mostly Trait Medal boards of 2019-2021, many of their Medals obtainable nowhere else). Each set is handed out in **Avatar Boards** during its original dates, one board after the other: the next board appears when the one before is complete. Their cells are paid with **Limited VIP Coins**.`,
      'You earn Limited VIP Coins **in two ways**: the new Weekly Mission **«Bonus: complete the other 10 Weekly Missions»** gives **150 Limited VIP Coins** each week {not original}, and every **Shop deal** that gave them in the original game gives them again with each draw (10 for most deals, as printed on their banner). The **Banner Catalog** finds those deals: **Filters**, **DRAW BONUS**, **Limited VIP Coins**.',
      'In the original the coins came almost only with paid deals and the boards cost far more than a player could earn: here **every cell costs a quarter of its original price, and no board costs more than 300 Limited VIP Coins** {not original}. The coins **never expire** {not original}: the game still says they are lost when the event ends, but on this server they stay.',
      'Most Limited VIP board cards are the original pictures; the 65 whose files did not survive are recomposed from the original Medal and item pictures, placed as on the community wiki screenshots {rebuilt}.',
      'After a draw that gives Limited VIP Coins, the draw result shows the original coin animation; its red «Board unlockable!» label survived only in Japanese and is lettered in English {rebuilt}.',
      'Past sets can be found and kept in the Avatar Board Catalog like the other boards (**Filters**, **TYPE**, **Limited VIP Boards**).'] : []),
    '## Avatar Board Catalog',
    'The **Avatar Board Catalog** is {not original}: open it from the **Game Catalog** banner, the first of the **Events** tab (its **Details**, then **Avatar Board Catalog**). It lists every past board with its dates, prices and card. Its **Filters** find boards by group, by **Bought** / **Not bought** and by **Progress** (counted on the board cells).',
    'One past entry at a time can be **kept** there {not original}, apart from the kept event of the Event Catalog. Leave and re-enter **Avatar Boards**: each kept board appears with «Unlocked an Avatar Board!», at its original price and with no countdown.',
    'A kept board shows a **KEPT BOARD** tab. It is the same board as the original: its purchase, cells and rewards are shared, so nothing is paid or earned twice. If you stop keeping an entry, a board you bought keeps its KEPT BOARD tab until your next login, then shows as itself.'];
}
// Events Part 9a: the Bonus Times notice (user decisions 22-11: whole original day; the donated calendar served in full, the
// notices win; days without data get only the announced campaigns)
// facts {texts, days, first, last} of the served Bonus Time rows (make-campaigns.js 96000-97999, campaign_days.json); null without them
function bonusTimeFacts(dir = path.join(__dirname, 'master_data')) {
  try {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, 'evCampaign.json'), 'utf8')).filter((r) => r.campaignId >= 96000 && r.campaignId <= 97999);
    const days = Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'campaign_days.json'), 'utf8'))).sort();
    if (!rows.length || !days.length) return null;
    return { texts: [...new Set(rows.map((r) => r.displayText))].sort(), days: days.length, first: days[0], last: days[days.length - 1] };
  } catch { return null; }
}
// the Bonus Times section of the Events notice: only the kinds actually served (final review 22-11)
function bonusTimeLines(f) {
  const name = (t) => (t === 'Limited-time bonus boost!' ? 'Sp. Atk Bonus («Limited-time bonus boost!»)' : t.replace(/!$/, ''));
  const kinds = f && f.texts.length ? [...new Set(f.texts.map(name))].map((t) => `**${t}**`).join(', ') : null;
  return ['## Bonus Times',
    kinds
      ? `The original **Bonus Times** are back on the days of your Story week: ${kinds} (the Medal Fusion and Sp. Atk Bonus ones on the Level Up screen; during a Sp. Atk Bonus campaign the Special Attack Bonus never rolls below the campaign minimum). Today they fall on **${f.days} original days** (${f.first} to ${f.last}). The quest top and the Level Up screen show the yellow balloon of each one, as in the original game.`
      : 'The original **Bonus Times** of the campaign calendar are not served on this server yet.',
    'Each Bonus Time is open for its **whole original day** (12:00 a.m. to 11:59 p.m. Pacific time, on the real weekday of that day in your Story week), where the original one often ran for an hour or two {not original}.',
    'The days come from the **original campaign calendar** (a donated copy of the game data, 2016 to 2021) and from the official notices; where a notice gives other dates, the notice wins. On days with no data, only the campaigns announced in the notices are served. Bonus Times of quests that are not served (Special quests, events not built yet) are left out.',
    'Bonus Times apply to the Story quests and to the events of the current week, not to kept events, kept raids or Special quests. Raids keep their own Bonus Time (see **Raid Bosses**). The «rare enemy» campaigns of Union Cross are not served.'];
}
// Events Part 9b: the special login bonuses served (login_specials.json windows with a loginBonus row; 700-799 = rebuilt
// from a notice) and the monthly missions by story month
function loginSpecialFacts(dir = path.join(__dirname, 'master_data')) {
  try {
    const win = JSON.parse(fs.readFileSync(path.join(dir, 'login_specials.json'), 'utf8'));
    const ids = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'loginBonus.json'), 'utf8')).map((r) => r.loginBonusId));
    const served = Object.entries(win).filter(([id]) => ids.has(Number(id)));
    if (!served.length) return null;
    return { rows: served.length, reconstructed: served.filter(([id]) => id >= 700 && id <= 799).length,
      first: served.map(([, w]) => w.from).sort()[0], last: served.map(([, w]) => w.to).sort().pop() };
  } catch { return null; }
}
function loginSpecialLines(f) {
  return ['## Special login bonuses',
    f
      ? `The **special login bonuses** are back: the blue «Welcome!» screen after the daily login bonus, for anniversaries, film releases, holidays and campaigns. Today **${f.rows} special login bonuses** are served, from ${f.first} to ${f.last}. Each one is given **once**, at the first login of a day of your Story week that falls in its original dates, and its reward goes to your **Presents**.`
      : 'The **special login bonuses** (the blue «Welcome!» screen) are not served on this server yet.',
    'Their dates come from the official notices, the community wiki and a donated copy of the game data whose own dates were lost; where they disagree, the notice wins.'
      + (f && f.reconstructed ? ` **${f.reconstructed}** of them are {rebuilt} from a notice that named the reward, with no surviving game data {not original}.` : ''),
    'The login bonus day still starts at 08:00 UTC (see **Login Bonus**). The special login bonuses of the Story days you **already passed** are never lost: all those you have not received yet are given, once each, at your next login. This is true for the days you skipped and for a save that **starts later in the Story**, such as an Endgame save. The screen shows the first 5 of them (the others go straight to your **Presents**) {not original} (in the original game a day you missed was gone). The Newcomer Campaign is only given on its own days.',
    'The **Total** login milestones stop at **Day 1,850**, as in the original game: the Day 1,900 to 3,200 milestones found in the donated data never existed in the original game (it closed after about 1,870 days) and are not served.',
    '**Monthly missions.** From April 2018 to February 2021 the «[Monthly]» Limited missions are those of your **Story month** (the month of your Story week), not of the real month {not original} (the original ones followed the calendar); their counters still restart every real month. In the other months they rotate as before.'];
}
// Events Part 10a: the 2016-11..2018-03 events (data-hole records hole_2016_18, private builder tmp/events/part10/build_hole.py):
// entries of census types EQ / COIN / CELEB / SPEC / COLLAB whose start falls in the period (the Org XIII runs have their own section)
const HOLE_TYPES = ['EQ', 'COIN', 'CELEB', 'SPEC', 'COLLAB'];
// «HH:MM» -> «12:00 p.m.» (Pacific time text of the notices)
const clock12 = (hm) => { const [h, m] = String(hm).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`; };
function eventHoleFacts(file = process.env.KHUX_EVENT_INDEX || path.join(__dirname, 'game_data', 'events.json')) {
  let x;
  try { x = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  const inPeriod = (e) => e.start >= '2016-11-01' && e.start <= '2018-03-31';
  const all = (x.entries || []).filter((e) => HOLE_TYPES.includes(e.type) && inPeriod(e));
  const qs = all.flatMap((e) => e.quests || []);
  // Part 10c: Booster Challenges (type BOOST), Damage Contests (HSC entries marked damageContest), the hours inside the day and the
  // raid summons not served, among the served entries / quests of the period
  const live = (x.entries || []).filter((e) => e.available && inPeriod(e));
  const hasLabel = (e, l) => (e.labels || []).includes(l);
  return { hole: { events: all.filter((e) => e.available).length, served: qs.filter((q) => q.served).length, quests: qs.length,
    later: qs.filter((q) => !q.served && /Part 10b/.test(q.why || '')).length,
    // Part 10b: served quests on a generated map (labels wikiRoom / wikiAreas), with calibrated drops, and the board sets of the period
    generated: qs.filter((q) => q.served && (q.labels || []).some((l) => l === 'wikiRoom' || l === 'wikiAreas')).length,
    calibrated: qs.filter((q) => q.served && (q.labels || []).includes('dropsCalibrated')).length,
    // I-297: rebuilt Event Coin drops of the board events whose map drops are lost
    coinRebuilt: qs.filter((q) => q.served && (q.labels || []).includes('coinDropsRebuilt')).length,
    // 30-11: generated quests whose original 2016-17 drop rows survive (label originalDrops)
    originalDrops: qs.filter((q) => q.served && (q.labels || []).includes('originalDrops')).length,
    boards: Object.keys(x.boardSets || {}).filter((k) => k.startsWith('hole-')).length,
    // review I5: a Booster Challenge counts when one of its served quests pays a Booster
    boosterEvents: live.filter((e) => e.type === 'BOOST' && (e.quests || []).some((q) => q.served && (q.boosterRewards || []).length)).length,
    damageContests: live.filter((e) => e.hsc && e.hsc.damageContest).length,
    openHours: live.filter((e) => hasLabel(e, 'openWindowsReconstructed')).length,
    // review I2: the hours themselves, from the entries' open windows
    openHoursText: [...new Set(live.filter((e) => hasLabel(e, 'openWindowsReconstructed'))
      .flatMap((e) => (e.timeWindows || []).filter((w) => w.effect === 'open').map((w) => `${clock12(w.from)} to ${clock12(w.to)}`)))],
    openAllDay: live.filter((e) => hasLabel(e, 'openAllDay')).length,
    bonusHours: live.filter((e) => hasLabel(e, 'bonusHoursFactor')).length,
    summonsLater: live.flatMap((e) => e.quests || []).filter((q) => q.served && hasLabel(q, 'raidSummonLater')).length,
    // review I4: the events that hold those quests, by name
    summonNames: live.filter((e) => (e.quests || []).some((q) => q.served && hasLabel(q, 'raidSummonLater'))).map((e) => e.name).filter(Boolean),
    // I-344 Part G: quests with no surviving stage row, on their original Japanese map, values from the community wiki (EV-0178)
    wikiQuests: qs.filter((q) => q.served && (q.labels || []).includes('wikiQuest')).length },
  early: earlyFacts(x) };
}
// I-344 Part G (30-11-2026): the events of April to October 2016, from the 2016 server data (1.x stage and event rows; October from the
// donated stage rows only), on original Japanese maps or maps generated from the community wiki
function earlyFacts(x) {
  const inEarly = (e) => e.start >= '2016-04-01' && e.start <= '2016-10-31' && e.available;
  const es = (x.entries || []).filter(inEarly);
  const qs = es.flatMap((e) => e.quests || []);
  const has = (q, l) => (q.labels || []).includes(l);
  return { events: es.length, served: qs.filter((q) => q.served).length, quests: qs.length,
    generated: qs.filter((q) => q.served && (has(q, 'wikiRoom') || has(q, 'wikiAreas'))).length,
    originalDrops: qs.filter((q) => q.served && has(q, 'originalDrops')).length,
    boards: Object.keys(x.boardSets || {}).filter((k) => /^2016-(0[4-9]|10)-/.test(k)).length,
    videoVersion: qs.filter((q) => q.served && has(q, 'videoVersion')).length,
    summonsLater: qs.filter((q) => q.served && has(q, 'raidSummonLater')).length };
}
function eventHoleLines(f) {
  const h = f && f.hole;
  const out = ['## Events of 2016-2018'];
  if (!h || !h.served) out.push('The events of **November 2016 to March 2018** are listed in the Event Catalog; their quests are not served yet.');
  else {
    out.push(`The events of **November 2016 to March 2018** are back. No event record of that period survives, but the donated game data of 2021 still holds their quests (objectives, rewards, levels and worlds): today **${h.events} events** are served, with **${h.served} of the ${h.quests} quests of that period**, on the dates of the original notices. Quests that came from the Japanese version are played on the **original Japanese maps** (a few on the map of their Japanese twin quest).`);
    if (h.later) out.push(`For ${h.later} of the other quests, made for the worldwide version only, no map survives in any source we hold: they wait in the **Event Catalog** until their maps are rebuilt from the community wiki and videos of the time {not original}.`);
    if (h.generated) out.push(`**${h.generated} quests** are played on generated maps: their map files survive nowhere, so each map was rebuilt from the community wiki page of the quest (its areas in order, the enemies of each area with their levels, the target last), in the original rooms, with the starts and doors taken from the original maps of the same rooms {not original}.${h.calibrated ? ` Their drop rates are lost too: where the event's notice names a drop (Christmas Sora, the Nova medals of the day, the Meow Wow / Flowbermeow / Meowjesty, Classic Goofy and Classic Donald medals, also from the item chests where the notice names them; a Gold Tricholoma drops the event's 6★ medal), **${h.calibrated} quests** drop it at the rates of the original KH 3D event quests of 2017 {not original}.` : ''}${h.coinRebuilt ? ` Most **Event Coins** of the board events came from enemy drops, so in **${h.coinRebuilt} quests** of those events the enemies drop Event Coins again: rare enemies (Gold Tricholoma, Shenaneggan) many, the powerful enemies of the Daily Challenges a sure amount, the others a few now and then, scaled on each quest's coin objectives {not original}.` : ''}${h.originalDrops ? ` For **${h.originalDrops} quests** the original drop tables of the game data survive: every enemy of the page drops from them, the target from its own row (on the original maps only some enemies of a group carried the drop, so these quests drop a little more often than the original) {rebuilt}.` : ''}${h.calibrated || h.coinRebuilt || h.originalDrops ? ' The other quests drop nothing.' : ''}`);
    if (h.boards) out.push(`The **Event Coins** of the coin events go to **${h.boards} sets of Event Boards** of the original game data (the event boards, the Gem Boards and the daily Jewel boards of the period); all boards of a set are open for the whole event {not original} (some opened later). Where the coins came from enemy drops, the boards are filled by those drops.`);
    if (h.boosterEvents) out.push(`**${h.boosterEvents} Booster Challenge${h.boosterEvents === 1 ? '' : 's'}** of the period ${h.boosterEvents === 1 ? 'is' : 'are'} back: their objectives pay the original **Boosters** of the donated game data (see **Boosters** below).`);
    if (h.damageContests) out.push(`**${h.damageContests} Damage Contest${h.damageContests === 1 ? '' : 's'}** («Test Your Might») ${h.damageContests === 1 ? 'is' : 'are'} back as High Score runs: the score is the damage you deal. As for the High Score Challenges, the original rank brackets became **score thresholds** (calibrated, {not original}). The July and October 2017 contests use the map of the December 2017 one, the same quest (no other map survives: {not original}).`);
    if (h.openHours) out.push(`**Classic Donald**: the original quests opened only for 12-hour periods at times never published; here they open every day${(h.openHoursText || []).length ? ` from **${h.openHoursText.join(' and ')}** (Pacific time)` : ''}, hours that are {rebuilt} {not original}; outside them the event is not listed.`);
    if (h.openAllDay) out.push('**Classic Donald**: the original quests opened only for 12-hour periods at times never published; here they stay **open all day** {not original}.');
    if (h.bonusHours) out.push('**Classic Goofy**: in the **Bonus Time** hours of the original notice (12:00 p.m. to 1:59 p.m. and 8:00 p.m. to 9:59 p.m., Pacific time) rare Medals drop more often; the notice gave no rate, so the drop rates are **doubled** in those hours {not original}.');
    if (h.summonsLater) out.push(`In the original game **${h.summonsLater} quests** of the period could make a **raid boss** appear${(h.summonNames || []).length ? ` (${h.summonNames.map((x) => `«${x}»`).join(', ')})` : ''}; no raid of those bosses with their strength of the time is served yet, so here they summon none.`);
    if (h.wikiQuests) out.push(`The **1st Anniversary** quests («Colossal Creatures», ${h.wikiQuests} quests) are played on their **original Japanese maps**, but no record of their objectives and rewards survives: AP, objectives and rewards come from the community wiki {rebuilt} {not original}; parts 16-30 open from April 20, 2017, as in the original notice.`);
    const rest = h.quests - h.served - (h.later || 0);
    if (rest > 0) out.push(`The other ${rest} quests are held for a missing piece (a map file, an enemy or a level check): the **Event Catalog** gives the reason of each one.`);
  }
  const g = f && f.early;
  if (g && g.served) {
    out.push(`The events of **April to October 2016** are back too: today **${g.events} events** with **${g.served} of their ${g.quests} quests**, from the original 2016 game data (October from the donated game data only, whose event dates are taken from the original notices). Quests whose map survives are played on the **original Japanese map** (a few on the map of the same round of another trial, at the same level).${g.generated ? ` **${g.generated} quests** are played on maps generated from the community wiki page of the quest, in the original rooms, with the starts and doors taken from the original maps of the same rooms {not original}.` : ''}${g.originalDrops ? ` The original drop tables of the 2016 game data survive for **${g.originalDrops}** of them: every enemy of the page drops from them, the target from its own row {rebuilt} (on the original maps only some enemies of a group carried the drop, so these quests drop a little more often than the original); the other generated quests drop only what their notice or community wiki page names, or nothing.` : ''}`);
    if (g.boards) out.push(`Their **Event Coins** go to **${g.boards} sets of Event Boards** of the original 2016 game data (the King Mickey, Sweetheart Beast, Arabian Scout, Event Support and Halloween boards); all boards of a set are open for the whole event {not original}.`);
    if (g.summonsLater) out.push(`In the original game **${g.summonsLater} of these quests** could make a **raid boss** appear; no raid of those bosses with their strength of the time is served yet, so here they summon none.`);
    if (g.videoVersion) out.push('**Last Halloween Challenge**: the data of its two Speed enemies is lost; rebuilt from an original video, with the HP of the Magic ones {not original}.');
  }
  out.push('The daily quests, the Gauntlet tiers and the quests that opened day by day are all open for the **whole event** {not original} (the original released them day by day).');
  out.push('The **daily and weekly missions** are shown before November 9, 2017, the day they started in the original game {not original}.');
  return out;
}
// Events Part 9c: the Home Lux Boost (lux-boost.js)
function luxBoostLines() {
  return ['## Lux Boost',
    'The **Lux Boost** button of the Home screen is back: press it and your party gets **5% more Lux for 60 minutes**. It can be used **once a day**; the button comes back after 12:00 a.m. (Pacific time). As in the original game you must be in a party, and the button cannot be used on the day you create (join) your party.',
    'On this server your party has only you, so the boost applies to your own Lux; the boosts of other members cannot stack {not original} (there are no other players). The extra 5% is added when the quest is cleared inside the 60 minutes, on top of a Lux Bonus Time.'];
}
// Events Part 4 Task 6: the census types of the challenge events, and the quiz board plan (sources of the boards)
const CHALLENGE_TYPES = ['EQ', 'KEY', 'QUIZ'];
function quizBoardSources(file = path.join(__dirname, '..', 'recon', 'tools', 'quiz_dramas.json')) {
  const out = { reconstructed: 0, original_screenshot: 0, footage_redraw: 0 };
  try { for (const x of Object.values(JSON.parse(fs.readFileSync(file, 'utf8')).stages || {})) out[x.source] = (out[x.source] || 0) + 1; } catch { /* no plan */ }
  return out;
}
function eventChallengeLines(f) {
  const c = f && f.challenge, b = quizBoardSources();
  const span = c && c.from ? (c.from === c.to ? ` of ${c.from}` : ` of ${c.from} to ${c.to}`) : '';
  return ['## Challenge events',
    c && c.events
      ? `The **challenge and battle events** are back (Defeat events, Big Bonus Challenges, daily quests, time trials, **Keyblade Challenges** and **quizzes**): today **${c.events} events**${span} are served, with **${c.served} of their ${c.quests} quests**${c.years && c.years.length > 1 ? ` (by year: ${c.years.map((y) => `${y.year}: ${y.events} event${y.events === 1 ? '' : 's'}, ${y.served} quest${y.served === 1 ? '' : 's'}`).join('; ')})` : ''}. The Event Catalog lists the others with the reason they are not here yet.`
      : 'The **challenge and battle events** (Keyblade Challenges and quizzes included) are listed in the Event Catalog; none of their quests is served yet.',
    ...(c && c.short && (c.short.surprise || c.short.timeMissions) ? [`**Surprise events** and **Time Missions** are back: today ${c.short.surprise} Surprise event${c.short.surprise === 1 ? '' : 's'} and ${c.short.timeMissions} Time Missions event${c.short.timeMissions === 1 ? '' : 's'} (**${c.short.served} quests**). As in the original game, each Surprise event is open for **one whole day** (12:00 a.m. to 11:59 p.m. Pacific time, on the real weekday of that day in your Story week) and is gone the next day. In the original game each target of a Time Missions event appeared only at four set hours a day; here every quest of a Time Missions event is open for its **whole original day** {not original}, and the event lists all its quests on each of its days.${c.short.surpriseWaiting ? ' The other Surprise events wait in the Event Catalog, with the reason.' : ''}`] : []),
    ...(c && c.bonus && (c.bonus.paid.length || c.bonus.waiting.length) ? [communityBonusLine(c.bonus)] : []),
    `The **quiz** events asked their question on a picture board before the quest, and no original board survives in the game files, so every board is {rebuilt}: ${b.reconstructed} are redrawn in the original style from the question text recorded on the community wiki (obvious typing errors of the wiki corrected), ${b.original_screenshot} come from screenshots of the original boards and ${b.footage_redraw} are redrawn from videos of the original game.`
      + (c && c.quiz ? ` Today **${c.quiz} quiz quests** are served with their board; the others wait, mostly for a map file that is incomplete.` : ''),
    ...(c && c.boosters ? [`**${c.boosters}** served quest${c.boosters === 1 ? '' : 's'} ${c.boosters === 1 ? 'pays' : 'pay'} a **Booster** among ${c.boosters === 1 ? 'its' : 'their'} rewards: see **Boosters** below.`] : []),
    'A **Spirit part** reward earned while your Spirit cannot receive it is **kept**, once, and given at a later login.'];
}
// the community-goal bonus line of the Events notice: the events and the result of their original result notice
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const rewardText = (r) => (r.type === 2 ? `${thousands(r.num)} Jewels` : `${r.name} x${r.num}`);
// (user 10-11-2026: a fixed completion reward, the same for every player who completed all the challenges, is original as it is)
function communityBonusLine(b) {
  const counted = b.paid.filter((x) => !x.fixed), fixed = b.paid.filter((x) => x.fixed), waiting = b.waiting.filter((x) => !x.fixed);
  const paid = counted.map((x) => `${x.name} (${x.quests ? `its «${x.quests}» quests; ` : ''}${thousands(x.count)} players: ${x.rewards.map(rewardText).join(', ')})`);
  const done = fixed.map((x) => `${x.name} (${x.rewards.map(rewardText).join(', ')})`);
  return '**Community goals.**'
    + (counted.length || waiting.length ? ` Some events of 2020 gave every player who cleared **all their objectives** a bonus whose size depended on how many players around the world did it, announced afterwards in a result notice. Here, when you clear every objective of such an event (a kept event of the Event Catalog too), you get **once** the bonus the original event reached, in your **Presents**: the count was of all the players of the time and is not redone for you alone {not original}.` : '')
    + (paid.length ? ` The original results: ${nameList(paid)}.` : '')
    + (waiting.length ? ` ${nameList(waiting.map((x) => x.name))} ${waiting.length === 1 ? 'waits' : 'wait'} for the original result: no bonus until it is found.` : '')
    + (done.length ? ` ${counted.length || waiting.length ? 'Other events' : 'Some events'} gave a **fixed reward** to every player who completed all their challenges, whatever the number of players: as in the original, clearing every objective gives you that reward **once**, in your **Presents** (a kept event of the Event Catalog too): ${nameList(done)}.` : '');
}
// Events Part 5 Task 7: the Organization XIII events (event_config.json orgxiiiCensus), counts from events.json
function eventOrgxiiiLines(f) {
  const o = f && f.orgxiii;
  if (!o) return [];
  const g = (k) => o[k] || { events: 0, served: 0, quests: 0, rebuilt: 0, areas: 0 };
  const hole = g('hole'), nw = g('new'), ch = g('challenge'), kw = g('keybladeWar');
  const all = [hole, nw, ch, kw];
  const events = all.reduce((n, x) => n + x.events, 0), served = all.reduce((n, x) => n + x.served, 0), quests = all.reduce((n, x) => n + x.quests, 0);
  const of = (x) => `${x.served} of ${x.quests} quests`;
  const span = hole.from && hole.to ? `${usMonth(hole.from)} to ${usMonth(hole.to)}` : 'November 2016 to December 2017';
  const out = ['## Org XIII events'];
  if (!served) return [...out, 'The **Organization XIII events** are listed in the Event Catalog; none of their quests is served yet.'];
  out.push(`The **Organization XIII events** are back: today **${events} events** are served, with **${served} of their ${quests} quests** (the monthly XIII Events of 2016-17: ${of(hole)}; the NEW XIII Events of 2018-19: ${of(nw)}; Challenge Organization XIII of 2020: ${of(ch)}; The Keyblade War part 3: ${of(kw)}).`);
  if (hole.served) {
    const jp = hole.served - hole.rebuilt;
    out.push(`The monthly **XIII Events** of ${span} have **no surviving quest record**: their quests are {rebuilt} from the community wiki and from the Japanese tables of their 13 stages (levels, enemies, objectives and rewards). ${jp} of them are played on the **original Japanese map** of the same quest, found by its content (the same enemies, counts, target and rooms).`
      + (hole.rebuilt ? ` For the other ${hole.rebuilt} no original map survives in any source we hold: their map is {rebuilt} in the quest's original room, with the enemies and the target recorded on the community wiki {not original}${hole.areas ? `; ${hole.areas} of them spanned several areas, which are rebuilt in their order and joined by exits` : ''}.` : ''));
  }
  out.push('The **NEW XIII Events** of 2018-19, the **Organization XIII SP Challenge** and **Challenge Organization XIII** (2020) use their **original quest records**: maps, enemies, objectives and rewards as in the original game. Where a small part of a map was missing from the surviving files, it is completed from the copy the game shared between quests or from another quest of the same event, as the Event Catalog notes.');
  if (kw.served) out.push(`**The Keyblade War** part 3, **The Ultimate Test**, is back **for each Union**: in the original each Union played its own version of these quests, and only one version survives in the game data, so the versions of the other Unions are {rebuilt} from it with the target of their own map. You see only your own Union's version, and only it counts for the **Keyblade War Challenge Campaign** reward (see **Community goals** above).`);
  const held = quests - served;
  if (held) out.push(`The other ${held} quests of these events wait in the **Event Catalog**, each with the reason it is not here yet.`);
  return out;
}
function eventCoinLines(f) {
  const c = f && f.coins;
  const out = ['## Event coins and boards'];
  out.push(c && c.sets
    ? `**Event Coins** are back, with the **Event Boards**: today **${c.boards} Event Boards** in **${c.sets} board sets**, for ${c.withBoards} events. The quest list of these events has the **Event Boards** button. Event Coins come from objectives (**once**) and from enemy drops (at every clear, also for a kept event).`
    : '**Event Coins** are paid by event quests, but no **Event Board** is served yet.');
  out.push('Each **board set** (the boards of a month, shared by its events) has **one balance**, and Event Coins **never expire** {not original} (the original game lost them when the event ended, as the board screen still says). Each cell and each finished board gives its reward **once**.',
    'One board set is listed at a time: the set of the **last event quest you started** (only a quest of an event whose Event Boards are available counts), otherwise the newest set of your Story week, otherwise the set of your **kept event**. The Event Coins shown on the boards are that set\'s balance; the other sets keep theirs.',
    'In the original game every cell of an Event Board paid a reward, and here every served board pays them all, the **Booster** cells included (see **Boosters** below). A board with a cell that cannot be paid here is **not served**, nor is a board that opens after it.'
      + (c && c.heldEvents ? ` The ${c.heldMonths.length === 1 ? 'set' : 'sets'} of **${nameList(c.heldMonths)}** ${c.heldMonths.length === 1 ? 'is' : 'are'} not served yet (${c.heldEvents} events): those events are served **without Event Boards**, and the Event Coins they pay are **kept** in the balance of their set, which is not shown until its boards arrive.` : ''),
    '**Raid Coins** are unchanged: raids pay and spend them as before.',
    'Announcement notices with no quest and no banner of their own (for example «New Event Coins Available in October!») are not events: the Event Catalog does not list them, and their boards are on the pages of the events of their set.',
    'The **Riku & Moogle** 6★ Medal, a drop of the August and September 2019 coin events, is back: a Sell Medal with no stats, sold for **500 Jewels**, with its original picture.');
  return out;
}
function eventNoticeLines(f) {
  if (!f || !f.events) return ['No event quest is served yet: the Event Catalog lists the events and why they are not here yet.'];
  return [`Today **${f.events} events** are served, with **${f.served} of their ${f.quests} quests** (${f.records} events are in the data so far${f.first && f.last ? `, from ${usMonth(f.first)} to ${usMonth(f.last)}` : ''}). The others follow in later updates: the **Event Catalog** lists every event and, for each quest not served yet, the reason (a map or an enemy whose original files are still missing). A quest whose enemy is missing is not served: no other enemy stands in for it.`];
}
// Events Part 8 Task 8: the «High Score Challenges» section of the Events notice (docs/notes/events.md «High Score Challenge»)
function eventHscLines(f) {
  const h = f && f.hsc;
  if (!h || !h.events) return [];
  const span = h.from ? (h.from === h.to ? ` of ${h.from}` : ` of ${h.from} to ${h.to}`) : '';
  return ['## High Score Challenges',
    `The **High Score Challenges** are back: **${h.events} High Score Challenges**${span}, with their target, their **Score Bonus Medals** and their original point milestones. As in the original game, your score in battle is multiplied by the score bonus of the Medals in your Keyblade (the red **SCORE +N%** plate of the Keyblade screen), and your best run counts.`,
    'In the original game the ranking rewards went to the players by **leaderboard position**. This server has one player, so each rank bracket became a **score threshold** {not original}: reach it with your best run and you receive the original rewards of that bracket, **once** per event. Only the highest bracket you reach is paid; a better run later pays only the **difference**. The rank shown on the Rankings screen is the best rank of the bracket you reached.',
    `The thresholds are the **original scores** of each bracket, from the players' results of the time (leaderboard screens in videos, posts of the community), or estimated from the other events of the same years where an event left none. The brackets above **rank 1,000** were reached only by the best players in the world, so they are lowered to the score of rank 1,000 {not original}: the rank 1 rewards need that score. The event's **Details** show each threshold, with the original score beside a lowered one («Original:»).${h.reduced ? ` This applies to **${h.reduced}** events.` : ''} No threshold is lower than half of the event's first point milestone.`,
    'The **points of the enemies** were adjusted where the surviving data gave too few of them {not original}: when you defeat every group of one route with five different **Score Bonus Medals** of the event in your Keyblade, your score passes the highest point prize and the highest rank threshold by at least 20 percent. HP, attack, prizes and thresholds of these quests did not change.',
    'Every enemy you defeat also gives a **bonus** on its points, up to 40 percent, that grows with the damage of your strongest attack on it (the attacks of your Spirit do not count). The original game made this bonus harder to reach in autumn 2018: the challenges before November 2, 2018 use the first rule, the later ones the last rule. The game can hold one rule at a time: with two High Score Challenges open, the one you **keep** decides {not original}. After you keep or release one, log in again.',
    'When a run reaches a new bracket, the original **Score Ranking Results** popup opens at your next visit to the Home screen, and the rewards are in your **Presents**.',
    'In the original game one High Score Challenge ran at a time. Here the week\'s High Score Challenge and the one you keep from the Event Catalog can be open together: the **score bonus marks** of the Medal List, the Medal details and the **Score** sort then show the Score Bonus Medals of **all of them** at once, each Medal with its highest bonus {not original}. In battle and on the Keyblade screen each High Score Challenge still uses only its own Score Bonus Medals. After you keep or release a High Score Challenge, the game downloads its data again (about 40 MB) at the next login.',
    'The **Supernova** forms of a 7★ Score Bonus Medal (Supernova, Supernova+ and Supernova++) count as that Medal, as in the original game. The Score Bonus Medal panel of the Keyblade screen uses the **Japanese version** of its logo, which reads **SCORE BONUS MEDAL** {not original} (the worldwide one, ASSIST MEDALS, is not in the surviving game data).',
    ...(h.generated || h.jpMaps ? [`The original maps of some High Score Challenges did not survive.${h.generated ? ` ${h.generated === 1 ? '1 of them is' : `${h.generated} of them are`} {rebuilt} from the community wiki, in the original rooms and with the original enemies, their levels and their paths ({rebuilt}).` : ''}${h.jpMaps ? ` ${h.jpMaps === 1 ? '1 uses' : `${h.jpMaps} use`} the map of the **Japanese** High Score Challenge with the same target, level and world.` : ''} The Event Catalog marks each one.`] : []),
    ...(h.held ? [`${h.held === 1 ? '1 High Score Challenge waits' : `${h.held} High Score Challenges wait`} in the Event Catalog, with the reason.`] : [])];
}
// I-352 (user rulings 02-12-2026): the «Swiftstriker Championships» section, from the versioned table server/time_trials.json (the
// runs with time thresholds; routes-swift.js pays them). {runs, from, to} or null without the table
function swiftNoticeFacts(file = path.join(__dirname, 'time_trials.json')) {
  let t;
  try { t = JSON.parse(fs.readFileSync(file, 'utf8')).trials || {}; } catch (e) { return null; }
  const years = Object.values(t).map((x) => String(x.start || '').slice(0, 4)).filter(Boolean).sort();
  return { runs: Object.keys(t).length, from: years[0] || null, to: years[years.length - 1] || null };
}
function eventSwiftLines(f) {
  if (!f || !f.runs) return [];
  const span = f.from ? (f.from === f.to ? ` of ${f.from}` : ` of ${f.from} to ${f.to}`) : '';
  return ['## Swiftstriker Championships',
    `The **${f.runs} Swiftstriker Championships**${span} are back with their rank rewards: clear their time-trial quests as fast as you can, against the clock of the original at the bottom right of the battle screen.`,
    'The original ranked the fastest clear times of all players and sent titles and Jewels (Gems in 2020) after the event. Here your **best clear time** of each Championship is kept, and every **time threshold** you beat pays its rank rewards into your **Presents** at once {not original}: only the highest bracket you reach is paid, and a faster clear later pays only the **difference**, once per Championship. A kept Championship of the Event Catalog counts for the same record. A clear with a **Skip Ticket** never counts.',
    'The thresholds come from the final times the original published: the slowest bracket is the original 5,000th time, and the brackets of ranks 1 to 1,000 are spaced evenly down to the original **1,000th time**, which is the rank 1 threshold {not original} (the top times were world-class, as for the High Score Challenges). Championship #1 rewarded only the top 5, whose times alone survive: its thresholds are scaled from Championship #2 {rebuilt}. Championship #5 published no 5,000th time: its two slowest thresholds are estimated from Championship #4 {rebuilt}. The event\'s **Details** show every threshold, the original time beside it and your best time.',
    'There is no Rankings screen for the times: the original game had none either (the top times were shown on the Home ticker and in the notices).'];
}
function eventLabelLines(f) {
  if (!f || !f.labels.length) return [];
  return ['Where a quest or event is not exactly as in the original game, the Event Catalog marks it with one of these notes:', ...f.labels.map((l) => `- ${l.text}`)];
}
const nameList = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a.join(''));
function raidNoticeLines(f) {
  // no Japan-only raid served (raid_config.json jpRaids.served false, user decision 06-11: worldwide content only for now)
  const jp = 'For now this server serves **only the worldwide raids**. The raids held only in the **Japanese version** of the game are not here: what is known of them is kept aside for a later decision.';
  if (!f) return [jp];
  const out = [];
  if (f.off) out.push(`**${f.off}** of the ${f.tiers} raid tiers of the worldwide game are marked **Not built yet**: the graphics or data of their boss are incomplete in the surviving game files. The Raid Catalog lists them, and they come back as soon as their boss is recovered.`);
  else out.push(`All **${f.tiers}** raid tiers of the worldwide game (**${f.bosses}** bosses) can be played.`);
  if (f.storyOff.length) out.push(`The Story raid bosses **${nameList(f.storyOff)}** are not back yet: their quests do not bring a boss, and the raid gauge waits for the next quest that can.`);
  // Japan-only raids (I-232): the ones not here and why
  if (!f.jp || !f.jp.rows) out.push(jp);
  else {
    const n = f.jp;
    if (n.off) out.push(`**${n.off}** raid tiers held only in the **Japanese version** are marked **Not built yet** in the Raid Catalog: the graphics or data of their boss are incomplete.`);
    if (n.unnamed.length) out.push(`**${n.unnamed.length}** raids held only in the **Japanese version** are not here: no surviving source names their boss (${nameList(n.unnamed.map(usDay))}).`);
    out.push(`The Japanese weekly raids from September 2018${n.sameEvents ? ` and ${n.sameEvents} Japanese raid event${n.sameEvents === 1 ? '' : 's'} of 2018` : ''} were the same raids as the worldwide ones, on the same dates: the Raid Catalog lists them once, as worldwide raids.`);
  }
  return out;
}
// the YYYY-MM inside a board set key («2019-04», «hole-2016-11-shadow»), null when there is none: a key is not always a date
// (23-11: the 2016-2018 sets printed «Invalid Date»; on a Node without ICU an invalid date can throw)
function monthOfKey(key) {
  const m = /(\d{4})-(\d{2})/.exec(String(key || ''));
  return m ? `${m[1]}-${m[2]}` : null;
}
// 2016-12-25 -> December 25, 2016
const usDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
// Japan-only raids (I-232): served only in the Raid Catalog (not original), and what is reconstructed for them
const usMonth = (iso) => new Date(`${iso.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
function raidJpLines(f) {
  if (!f || !f.jp || !f.jp.rows) return [];
  const span = f.jp.from && f.jp.to ? `${usMonth(f.jp.from)} to ${usMonth(f.jp.to)}` : 'October 2015 to September 2018';
  return ['## Raids of the Japanese version',
    `The **${f.jp.rows}** raids held only in the **Japanese version** of the game (${span}: raid events, super-hard weekend raids, monthly 30-minute raids and daily rotating raids) are in the **Raid Catalog**, in its own **Japan only** section {not original} (the worldwide game never had them). They never appear in the Events tab by themselves: keep one from the Raid Catalog to play it, like any past raid. A Japanese raid can be kept once your Story has passed its dates.`,
    // the two sections of the Raid Catalog (user 06-11, raid-pages.js): a section, not a filter; one kept raid for both
    '## Worldwide and Japan only',
    'The Raid Catalog has **two sections**, as two big tabs above the year tabs: **Worldwide** (the catalogue opens there) and **Japan only**. Each has its own year tabs, counts and **Filters**, and the TYPE filter lists the kinds of raid of its own section. The Japan only section starts with a short reminder of these rules.',
    'The kept raid is **one for both sections**: keeping a Japanese raid releases the kept worldwide raid, and the other way round. The line «Replaces: …» over a **Keep in Events** button names the raid it would release.',
    'Banners and Raid Boards {rebuilt} by this server are marked on each raid’s page, and every Japanese text is **our translation**.',
    '## Japanese raids: what is reconstructed',
    'No quest of these raids survives: each one uses the map, level and AP of a worldwide raid of the same boss (or of the same time) and the standard Raid objectives.',
    'Their **Raid Boards** follow what is known of each raid. **Original**: the Christmas 2015 boards (Santa Sora outfit), the New Year 2016 boards (happi coat), the January 2016 boards (Mickey & Magic Broom) and the November 2016 Jewel Princess boards, whose cells survive in the game data or in screenshots of the time, the November 2015 board (Cid), and the usual **super-hard weekend** board, which has the same cells, rewards and costs as the worldwide **Legendary Raid Reward** board. **Reconstructed** (every other raid): where the Japanese board is known in outline (number of cells, total Raid Coins, main rewards and title, from the Japanese wiki, the original board pictures, screenshots and the KH2.8 boards seen in a video), it is rebuilt on the model of the original Japanese boards of the same time; where only its rewards are known (from the Japanese notice, the banner and the original board pictures: the raid events of 2017-2018, the October 2017 daily rotating raid and the monthly 30-minute raids), its cells, costs and filler Medals are copied from the **worldwide Raid Board of the same kind and time**, with the Japanese rewards in the place of the worldwide ones. The costs of single cells and the filler Medals are ours, and the Japanese titles are the worldwide titles they most probably were. The Savage Spider raid of October 31, 2015 ran before the first Raid Board and has none (it still gives Raid Coins).',
    '**Shared rewards**: when a worldwide raid board also gives a reward of a Japanese board (an avatar part, a title, a Spirit part or a collection Medal: for example the Sunny Day Earrings, the Mug Cap, the Clarice parts, the Zootopia snugglies or the Trickmaster, Twilight Thorn and Destroyer Behemoth Medals), that reward stays in the worldwide raid, and on the Japanese board the cell gives a 6★ Medal, Jewels or a material of the same cost instead, so no Raid Coins are spent on something you may already own. Each replacement is listed on the raid’s **Details** page. Japanese-only rewards with no worldwide version yet (the Medals Sora Santa Ver. 1★, Minnie VD Ver. 5★, Sora & Riku KH3D Ver. and Necho Cat, and the Maidama avatar part) are left off their boards. Some board cards are the original cards as shown on the Japanese fan wiki, enlarged, because their picture files did not survive; the newer reconstructed boards have no card picture yet.',
    'The boss HP is the Japanese one where it is known (the fixed HP of the super-hard weekends, Adventurer and Jewel Princess of 2016), otherwise the 2016 worldwide values of the same boss or the rule of the worldwide raids of the time; attack and defense are deduced like those of the worldwide raids. The super-hard weekend raids keep their Japanese time limit (12 hours, 1 hour from May 2018) and open only on Saturday and Sunday; the monthly 30-minute raids give 30 minutes to defeat the boss and, like every raid here, are open all day (see **Raid AP and Bonus Time** above; the original opened them twice a day). Each raid lists what is reconstructed on its Raid Catalog page.',
    'Their banners have a **Details** page {not original} (the worldwide game had none for them). It shows the text of the original Japanese banner with our translation, our translation of the Japanese notice where it was recovered (otherwise it says that it was not), and what is known of the raid: bosses by day, HP, time limit, level rewards and Raid Boards.',
    ...raidJpResearchLines(f.jp.ids)];
}
// the JP rows corrected by the later research (raid_config.json jpCensus): each line only when its raid is served
function raidJpResearchLines(ids) {
  const has = (...list) => list.some((id) => ids && ids.has(id)), out = [];
  if (has('JP-RAID-28', 'JP-RAID-29', 'JP-RAID-30')) {
    out.push('The monthly 30-minute raids of **July, August and September 2017** change boss with the real weekday, as their Japanese notices say. The Saturday boss defeated at **LV 10** drops a **boosted** copy of the month\'s Medal to your Presents: Trickmaster (July), Twilight Thorn (August) and Destroyer Behemoth (September), each with 1,000 more Strength; the July bonus is not stated and is the one of the worldwide boosted Trickmaster ({rebuilt}).');
    if (has('JP-RAID-30')) out.push('The Saturday boss of September 2017, called «Furious Whole Cake» in Japanese, is served as **Crabby Cake** (**probable**: the name is not matched by any source).');
  }
  if (has('JP-RAID-21')) out.push('The year-end raid of **December 26, 2016 to January 1, 2017** shows a different boss every day and the boss gains **10 levels** at every defeat, as its Japanese notice says. The notice does not list the bosses: they are the ones of the worldwide **2016 Showdown!** of the same days and rewards (Green Trident Tail, Wicked Spider, Submarine Carp, Fortress Crab, Gummi Hound, Blue Trident Tail, Hocus Pocus; **probable**).');
  if (has('JP-D-2018-08-04', 'JP-D-2018-09-01')) out.push('The super-hard weekend raids of **August 4** and **September 1, 2018** opened on **Saturday only**, with a 60-minute time limit. Their Japanese notices name the bosses: **Gear Golem** and **Scourge Spider**. No source gives their HP: they have the HP players reported for the weekend of June 23, 2018 (**1.5 billion** at every level; **probable**).');
  // live JP notice sweep (06-11): the notices' own dates, time limits and level steps
  if (has('JP-RAID-14', 'JP-RAID-15', 'JP-RAID-22', 'JP-D-2017-06-19', 'JP-D-2017-09-04', 'JP-D-2018-02-12', 'JP-D-2018-08-06')) out.push('The Japanese raid events whose notices were recovered (2016 to 2018) keep the rules of those notices: **3 hours** to defeat the boss, and the boss gains **1 level** at every defeat (**5 levels** in Bonus Time, which here is Saturday and Sunday). The daily rotating raid of **October 16-22, 2017** gains **5 levels** at every defeat, also in 3 hours. The raid event of June 19, 2017 is a **Jewel Sorceress** raid, as its notice says.');
  if (has('JP-SHR-1', 'JP-SHR-6', 'JP-RAID-15')) out.push('The dates of these raids are the Japanese ones of their notices: the super-hard weekends run from **Saturday** to Sunday (Saturday only when so announced), and the raid events start on the first day of their notice (for example August 15, 2016, not August 14).');
  if (has('JP-RAID-7', 'JP-RAID-8', 'JP-RAID-9')) out.push('Level rewards of the Japanese notices that exist in the worldwide game reach your Presents when you defeat the boss at that level: **Magic Broom** (Egg Master, Easter 2016, LV 40), **Mickey & Minnie** 6★ (Valentine 2016, LV 95) and **Prince & Belle** 6★ (White Day 2016, LV 95). The last two are **probable**: the Japanese notice does not state the rarity, or that the reward was certain. Level rewards with no worldwide Medal are not given.');
  return out;
}
// story raid bosses: names (with their rare versions), quests that bring one, last quest, unknown and disputed quests
function raidStoryLines(f) {
  if (!f || !f.storyOn.length) return [];
  const names = f.storyOn.map((b) => `**${b.boss}**` + (b.rare && b.rare.boss ? ` (rare: ${b.rare.boss})` : ''));
  const low = f.storyOn.find((b) => b.boss === 'Behemoth') || f.storyOn[0];
  const out = [`Raid bosses appear again in the Story, from Quest 4 to **Quest ${f.storyLast}** (${f.storyQuests} quests): ${nameList(names)}. After Quest ${f.storyLast} raid bosses appear only in raid events, as in the original game.`,
    `Their HP, moves and rewards are the original **2016** ones (for example ${low.boss} has ${Number(low.hp || 0).toLocaleString('en-US')} HP at LV 1), so they are weak for late quests: no later values survive. They give Medals, not Raid Coins. Behemoth, Trickmaster, Darkside and their Ω forms give **Moogle** and **Louie** Medals in place of Mythril Stones, Gems and Crystals, which have no use in this version; so does the event «Wanted: Pretenders Only!». The original game did the same from update 2.6.0 (May 25, 2018); here it applies to the whole Story {not original}. **Mythril Shards** stay: Keyblade upgrades need them.`];
  if (f.unknown) out.push(`The sources do not name the raid boss of **${f.unknown} Story Quests** (between Quest 614 and Quest ${f.storyLast}): each takes the boss of the nearest quest with a known boss ({rebuilt}).` + (f.conflicts ? ` For ${f.conflicts} quests the sources disagree: the community wiki's boss is used.` : ''));
  return out;
}

const stopgapParagraph = (n) => (n ? [`${n} mission objectives show their original text, but they are checked as "Complete without having to continue", because the way the original game checked them is unknown.`] : []);

// Finestre stagionali dello Shop: generate dalla tabella SEASONS, cosi' la notizia non puo' divergere
const SEASON_LABEL = { newyear: 'New Year', lunar: 'Lunar New Year', valentine: "Valentine's Day", anniversary: 'Anniversary',
  summer: 'Summer', halloween: 'Halloween', blackfriday: 'Black Friday / Cyber Monday', holiday: 'Winter Holidays' };
const seasonLines = () => SEASONS.map((x) => (SEASON_LABEL[x.key] || x.key) + ': ' + mmdd(x.from) + ' – ' + mmdd(x.to));

// Ogni funzione che differisce dall'originale ha una notizia (docs/notes/home_profilo.md#notices-album)
const DIFFERENCES_BODY = [
  '## Game and progress',
  'Re-Union X is a fan restoration of KINGDOM HEARTS Union χ[Cross] that works **completely offline**: the small server the game talks to runs on your own phone or computer, nothing goes online, and your progress is saved only there.',
  'The in-game date is set between 2016 and 2021 so that the original game keeps working. Missions reset at the real times shown in their countdowns.',
  'Completed missions that you did not collect before they end are sent to your Presents.',
  'The maximum LV is **999**, as in the original game from January 2021. The Lux needed for each level up to LV 304 is original; from LV 305 it is {rebuilt} from players’ videos of 2018-2021, because the original values are lost.',
  'Limited Missions rotate among the original campaigns: one monthly Lux campaign and one short campaign each week.',
  'A Limited Mission you did not complete **keeps its progress**: when its period ends, or when its campaign comes back in the rotation, it starts again from the count you had reached {not original} (in the original game the counters restarted). A completed one restarts from zero, as before.',
  'The Coliseum **Select a mode.** window is the original one; only its two titles, **PVE** and **PVP**, are {rebuilt} in English, because the surviving files hold the Japanese ones.',
  'After a lost PvP match the title **RESULT** is the original one, except its **E** and **T**: they are {rebuilt} in the same style, because the surviving files lost those two letters.',
  'In PvP the data effect that brings the players in and out of the arena, and the Keyblade streak between rounds, for both the avatar and the Spirit, use pictures taken from the same effects elsewhere in the game, because their own were lost; two small pieces (a white cube and one frame of the hexagons) are {rebuilt}.',
  'When your Spirit unlocks after Story Quest 14, its original tutorial pages appear once (**Adventuring with Spirits** and **Spirit Training** on the Home screen, **Spirit Slot Unlocked** in Equipment, **Ranking Up Spirits** on the Gear tab of the Spirit window): their pictures are {rebuilt} in English, because the surviving files hold only the Japanese ones; the text below each picture is the original.',
  '## Medals',
  'Medal **special attacks** play **no voice lines**, as in the worldwide game. With the optional **Japanese voices** setting of the app on (off by default) the special attacks that had voices in the Japanese game (about a hundred) play their **Japanese voice lines** {not original}, and the Medal detail plays the medal\'s voice line, as in the Japanese game; the medals whose Japanese special attack had an animation of its own, which the worldwide game never used, show that animation with the option on (medal identification thanks to Roboloid\'s voice box and dc__strawhat).',
  'A few Spirit parts without original graphics are replaced by a similar part.',
  'The "Medal STR +N" and "Medal DEF +N" effects of Special Attacks and Supernovas are rebuilt from their descriptions, because the original values are lost.',
  'The **Art** button in a Medal\'s details shows the original **full artwork** of the 55 Medals that had one: on every star of those families, on the SN++ reissues with the same picture (**Key Art #3**, **Key Art #8**, **Axel Art**, **Roxas Art**) and on their boosted copies.',
  'Medals with a different picture, such as **SN++ - Terra, Ven, Aqua**, have no Art button.',
  '**Reconstructed**: these Medals are part of an artwork and show it, although the original data gave them none: Illustrated Aqua (A, SN, SN+), Illustrated Xemnas, Sora B, Terra B, Donald B, Goofy, Marluxia [EX], Xion [EX], KH II Kairi [EX+], Supernova HD Terra, HD Ventus and HD Aqua, and the SN++ Illustrated Xemnas, Illus. Marluxia, Illustrated Zexion and Master Xehanort.',
  '## Raid Boards',
  'The **Sora & Moogle B** Medal (JP 5th anniversary, a Raid Board reward) is {rebuilt} from its description: used in a Level Up it adds 100 STR and 100 DEF, like Chip and Dale.',
  'The Raid Board cell listed as a **6★ Fantasia Mickey A** gives the **5★ Fantasia Mickey A**: no 6★ version of that Medal is known, and the board pairs it with Magic Brooms, which evolve the 5★.',
  'The **Starlight Ears** and **Dazzling Disco** Spirit parts (Raid Board rewards) each have one {rebuilt} texture: a small twinkling sparkle and a tiny dot were lost and are drawn with the matching sparkle of the same set.',
  'The raid quest **Raid Level: Legendary! Don\'t go alone!** (Fortress Crab, July 2016) asks you to collect all materials: its map is lost, so its material spots are {rebuilt} along the way, with the original totals (Iron Ore 2, Gold Ore 6, Silver Ore 3, Scorching Sand 2) in 7 spots.',
  '## Shop and draws',
  'Shop draw rates are reconstructed where the original game did not publish them (Medal rarities, guarantees and Skill rates are original): Draw Odds and each banner\'s Details say so.',
  'The bonus item of a draw (Magic Mirror, Gems...) is shown after the Medals and added to your items at once; a second gift of the same draw, or a bonus Medal your full Medal storage cannot take, waits in your Presents.',
  'All Free Deals share one draw a day, and VIP Free Deals need the VIP benefit (see the Free Deals and VIP Draws notices).',
  'Free deals that could be drawn only once (or once per day) keep that limit.',
  'Spooky Cookies, Holiday Draw Tickets and Moogle Points are one seasonal currency, as in the original: one balance, spent on the seasonal Deals of the Shop, which can be listed together. Each reward shows the original icon and name of its event.',
  'Some 2016-17 banners only drew Epic Medals; the game data no longer says which Medals were Epic, so these banners draw from their full sets.',
  'Blue Fairy Deal banners are in the Banner Catalog but cannot be drawn yet: Blue Fairies will come with a future update.',
  'Trait Medals are back: a deal that guaranteed a Trait Medal gives it (all 313 Trait Medals, matched to their Medals from the community wiki).',
  'Boosted Medals: the chance of a boosted version on deals that offered one is reconstructed (5% per eligible Medal). Guaranteed max-level Skills are given only for Skills that exist in this restoration.',
  'Boosted stats on deals that did not state them are reconstructed (+1000 STR, +1000 DEF).',
  '## Seasonal and kept banners',
  'Seasonal banners follow fixed dates of the real calendar, and the Shop shows the most recent unlocked edition of each season, from the first time you log in inside its window. In the original game each edition ran on its own dates.',
  'The banner you keep in the Shop with **Keep in the Shop** did not exist in the original game.',
  'Limited Missions that give Platinum Tickets or Draw Tickets appear only after a banner that uses them is unlocked.',
  'Draw Points from selling Medals start only when the Story reaches the first Draw Points Deal, and they never expire (see the Draw Points notice).',
  // PvP Part 6 (user 01-12): the Ticket Draws stay listed, uniform levels; Platinum Ticket Draw kept; ticket prizes by week
  'The **Bronze, Silver and Gold Ticket Draws** (five Blue Fairy Evolve Medals for one ticket: Bronze LV 1-3, Silver LV 4-8, Gold LV 5-8) stay in the Shop once the Story unlocks them; in the original game they ended on March 31, 2019. Their odds were never published: here every level of a draw is equally likely.',
  'The **Platinum Ticket Draw** also stays in the Shop after its original end (October 20, 2020), so Platinum Tickets from PvP can always be used. The two 2018 **Blue Fairy Deals** keep the Medal their notices guaranteed; the «10 purchases give one LV 8» rule of the first one is not reproduced.',
  // home banner carousel (user 15-11): server/home-banners.js, openBanners of /mypage
  '## Home banners',
  'The banners on the **Home** screen show the current **Shop** deals and the events, raids and Special Quests of your **Story week**, with the time left. Tap one to open it in the Shop or in Quests. The original lists of these banners did not survive, so which banners appear and in what order is chosen by this server {not original}.',
  '## Purchases',
  'There are no purchases: Jewels and items come from quests, missions and presents.',
  // Present Box limit (user 23-11): server.js PRESENT_MAX, text 103500013 in make_layouts.py
  'In the Story Quests (and in their Proud Mode) the rare enemies — **Munny Eggs**, **Growth Eggs**, **Prize Eggs** and the **Pretenders** — appear only sometimes, as in the original game: the community wiki says in which quests (423). How often was never published: here it is **half of the times** {rebuilt}, more with the **Rare Enemy Perk** of your avatar parts.',
  'The Present Box holds up to **500** presents and **500** Jewel presents, where the original held 200 {not original}: campaigns that start when your Story reaches them can send many presents at once. Presents are never deleted: not for being over the limit, and **they never expire**, where the original deleted them after 30 days {not original}. The expiry date shown on each present is only a placeholder far in the future.',
  'Between one **Spirit Training** and the next your Spirit rests for 20 hours, as in the original game. Skipping the rest is **free** here {not original}: the original asked for Jewels, 100 for the first two times of the day, then 200, 500 and 1,000.',
  'Spirit Training slots that were bought in the original game open in other ways {not original}:',
  'Slot 2 ("Purchase Weekly Jewels"): open while you have the **VIP benefit** of the Weekly Missions.',
  'Slot 4 ("Purchase Jewel Box E"): open once you complete **all the monthly Limited Missions** (the month\'s Lux campaign), for the rest of that month and the whole next one, although its label says "Valid until the end of the month".',
  'Slot 3 keeps its original rule: 5 draws from 10-Medal Deals paid with Jewels (not Free Deals or Ticket Draws) open it for 3 days.',
];

// The server's own rules in short (user 13-11: players did not understand the weekly/monthly refreshes, the banner
// rotation, the raid rules): always the FIRST row of the list whatever the dates (pinned), drawn as a gold row, its page
// split into one card per topic. The long list of reconstructed details stays in «Differences in detail».
const RULES_NOTICE = { date: '11/13', tag: 'READ FIRST', title: 'Differences from the original game', pinned: 1,
  body: ['Re-Union X is a fan restoration that works **completely offline**: there are **no other players** and **nothing is sold**. Some rules of the original game had to change. Here they are in short; each topic has its own notice with every detail.',
    '## 📅 Your Story is your calendar',
    'How far you are in the **Story** decides which part of the original game (2016-2021) you are playing in. Each group of Story Quests matches a **period** of the original calendar, and a period usually lasts **several weeks**.',
    'The **Shop**, **Raids**, **Events** and **Special Quests** show **one week of your period at a time**: what the original game offered in that week.',
    'Every **Monday** (08:00 UTC) they move on to the **next week of the same period**. After the last week of the period they start again from its first week, so nothing is lost.',
    '**Example:** Story Quests **451-475** = **Oct 13 - Nov 9, 2016**, **4 weeks**: Oct 13-19 first, each Monday the next week (Oct 20-26, Oct 27 - Nov 2, Nov 3-9), then Oct 13-19 again. Clear **Story Quest 476** for the next period (from Nov 10, 2016).',
    '**Seasonal banners** (New Year, Halloween, Holidays...) follow the **real calendar** instead.',
    '## ⬆️ Buff and debuff limit',
    'As in the original game, Medal buffs and debuffs stack up to **±3** until Story Quest 570, **±7** from **Story Quest 571** (April 2017) and **±15** from **Story Quest 811** (December 2018).',
    '**After clearing Story Quest 570 and Story Quest 810, close the game and open it again**: the game reads the new limit only when it starts.',
    '## 🔄 Resets (UTC)',
    '**Every day at 08:00**: Daily Missions, Login Bonus, the free draw of the day.',
    '**Every Monday at 08:00**: Weekly Missions and the new week of the Shop, Raids, Events and Special Quests. The game downloads updated data: the first loading takes longer.',
    '**On the 1st of each month at 08:00**: the monthly Lux campaign and a data download. Raid Boss levels go back to **LV 1** at the start of the 1st (00:00 Pacific time).',
    '## 📌 Catalogs: keep one of each',
    'The Shop has the **Banner Catalog** as its first banner. The other catalogs (Coliseum, Raid, Event, Avatar Board, Special) are in the **Game Catalog**, the first banner of **Events**: tap **Details** {not original}.',
    'From a Catalog you can **keep one** past banner, quest, raid or event: it stays available **every week**. Keeping another one replaces it.',
    'Only things from a period your Story has already passed can be kept. **Leave and re-enter** the screen to see it.',
    '## ⚔️ Raids',
    'Raids are **solo** for now. A boss you do not defeat **keeps the damage** you dealt until you beat it or it escapes.',
    '**Monday to Friday**: raids cost their original AP. **Saturday and Sunday** (Pacific time): **0 AP** and **Bonus Time all day** with **double Lux**.',
    'Every raid is open **all day**. A boss gains **1 level** per defeat, up to LV 99. A kept raid has a level of its own, from LV 1.',
    '## 🎉 Events',
    'Events that lasted only hours are open for their **whole original day**.',
    '**Event Coins never expire**. Event quests never bring a Raid Boss.',
    '## 💎 Shop and Jewels',
    'No purchases: **Jewels** come from quests, missions, the Login Bonus and Presents.',
    'All **Free Deals** share **one free draw a day**.',
    '**AP refill**: **100 Jewels**, as in the original. With the optional **free AP refill** setting on (off by default) it costs **0 Jewels** {not original}.',
    'Draw rates that the original game never published are {rebuilt}: each banner\'s Details say so.',
    '## 👑 VIP',
    'VIP is no longer a paid pass: complete **all the Weekly Missions** of a week to get it for the rest of that week and the whole next one.',
    'The Weekly Missions are **party missions**: create a party (**Other › Party**), where you are the only member. With Union Cross back, all of them can be completed.',
    'Originally they counted the whole party (up to 30 players); here the goals are for one player {not original}: **1 / 5 / 15 Raid Bosses**, **4 / 8 / 16 Union Cross quests**, **0.5 / 5 / 10 / 30 million Lux** a week.',
    '## 🎁 Nothing is lost',
    'Campaign rewards start when your Story reaches them and **never end**.',
    '**Event Coins** and **Draw Points** never expire. Mission rewards you forgot to collect go to your **Presents**.',
    '## 🧩 Reconstructed parts',
    'Where the original data or graphics are lost, they are rebuilt and marked {rebuilt} in the notices. The full list is in **Differences in detail**.'] };

// Notizia fissa sugli aggiornamenti dei dati (lunedi' e giorno 1, 08:00 UTC): il conto alla rovescia
// e' calcolato dal server sull'ora reale, perche' l'orologio del dispositivo e' fermo al 2021.
// Per aggiungere una frase (es. download interrotti) basta una riga in updateBody().
function lastUpdateMs(realMs) {
  return Math.max(clock.weekStartOf(clock.weekIndex(realMs)), clock.monthEndOf(clock.monthIndex(realMs) - 1));
}
function countdownText(ms) {
  const h = Math.floor(ms / 3600000);
  if (h < 1) return 'in less than an hour';
  const d = Math.floor(h / 24), hh = h % 24;
  const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  return d >= 1 ? 'in ' + pl(d, 'day') + ' ' + pl(hh, 'hour') : 'in ' + pl(hh, 'hour');
}
function updateBody(realMs) {
  const next = Math.min(clock.weekEnd(realMs), clock.monthEnd(realMs));
  return [
    'Every Monday and on the 1st of each month, the game downloads updated game data (missions and events).',
    'The first time you open the game after an update, loading takes longer than usual. Please keep the app open until the home screen appears. Later logins are fast again.',
    'If the app is closed during the download, nothing is lost: the download simply starts again the next time you open the game.',
    'Next update: ' + countdownText(next - realMs),
  ];
}
// App update notice (owner 21-12): the package says the latest app version (RX_APP_LATEST, package.env) and the app 0.2.29+
// says its own (RX_APP_VERSION, set by the app when it starts the server). Older apps set nothing: they are older than any
// latest the package can name, so they see it too. Pinned at the top, only while the app is older; none without RX_APP_LATEST
// (PC bench, test runs).
function versionLess(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x < y;
  }
  return false;
}
function appUpdateNotice(env = process.env) {
  const latest = String(env.RX_APP_LATEST || '').trim();
  if (!/^\d+(\.\d+)*$/.test(latest)) return null;
  const mine = String(env.RX_APP_VERSION || '').trim();
  if (mine && !versionLess(mine, latest)) return null;
  return { date: '12/21', tag: 'IMPORTANT', title: 'New app version: ' + latest, pinned: 0.5,
    body: ['A new version of the **Re-Union X app** is out: **' + latest + '**' + (mine ? ' (yours is ' + mine + ').' : '. Yours is older.'),
      'Download it from the **Play** section of our website (re-union-x.github.io/Re-Union-X) and install it over the app you have: your saves and the game stay as they are.',
      'Settings › Check for updates in the app updates only the game data, not the app itself.',
      'This notice disappears once the new app is installed.'] };
}

function updateNotice(realMs) {
  const today = clock.dayIndex(lastUpdateMs(realMs)) === clock.dayIndex(realMs);
  return { date: '10/16', tag: 'IMPORTANT', title: today ? 'Game data updated today' : 'About game data updates',
    body: updateBody(realMs) };
}

// Solo informazioni utili per capire come funziona il gioco (decisione dell'utente del 16-10): niente
// elenchi di modifiche. In lista prima la notizia dinamica dei dati aggiornati (updateNotice), poi queste, dalla piu' recente.
// The «Events» notice (Events Part 1 Task 8, 07-11, and every later part: counts and labels from events.json), split in 7 notices
// (plan 2026-11-23-notices-readable): the body is built whole as before, then each «## » section goes to its notice (EVENT_GROUPS);
// the lines before the first section and any section not listed go to the first one, so nothing is dropped. The first notice
// answers the old link #events (alias).
const EVENT_GROUPS = [
  { title: 'Event Quests: how they work', alias: 'events', sections: ['Opening hours', 'Event Catalog', 'Rewards', 'Tutorial Quests', 'Training Stage', 'Proud+ Quests', 'Event coins and boards', 'Boosters', 'Event Catalog notes'] },
  { title: 'Event Challenges & High Scores', sections: ['Challenge events', 'High Score Challenges', 'Swiftstriker Championships'] },
  { title: 'Bonus Times & login bonuses', sections: ['Bonus Times', 'Special login bonuses', 'Lux Boost'] },
  { title: 'Events of 2016-2018', sections: ['Events of 2016-2018', 'Gem quests', 'Org XIII events'] },
  { title: 'Event enemies', sections: ['Enemy graphics'] },
  { title: 'Avatar boards', sections: ['Avatar boards', 'Limited VIP Boards', 'Avatar Board Catalog'] },
  { title: 'SP Chip & Dale', sections: ['SP Chip & Dale'] },
];
function eventNotices() {
  const all = [
'The **Event Quests** are back: the limited-time events of the original game, with their original maps, enemies, objectives and rewards wherever their files survive. They are in **Quests > Events**, after the raids.',
      'Events follow your Story like the Shop: each week shows the events whose original dates fall in the matching week of the original game. An event that ran for three weeks is listed in each of those weeks.',
      ...eventNoticeLines(eventNoticeFacts()),
      ...eventChallengeLines(eventNoticeFacts()),
      ...eventHscLines(eventNoticeFacts()),
      // I-352 (02-12-2026): the Swiftstriker Championships (time_trials.json, routes-swift.js)
      ...eventSwiftLines(swiftNoticeFacts()),
      // Events Part 9a (22-11): the Bonus Times of the story day (campaigns.js, docs/notes/campaigns.md)
      ...bonusTimeLines(bonusTimeFacts()),
      // Events Part 9b (22-11): special login bonuses and monthly missions by story month
      ...loginSpecialLines(loginSpecialFacts()),
      // Events Part 9c (22-11): the Home Lux Boost
      ...luxBoostLines(),
      // Events Part 10a (22-11): the 2016-2018 events (data-hole records)
      ...eventHoleLines(eventHoleFacts()),
      '## Gem quests',
      'The **Gem Quests** are back: the **Weekly Gem Quests** of 2017 and 2018, the **Monthly Gem Quests**, the **Gem Drop** and **Daily Gem** events, each one with its own card and dates. Where an original quest record did not survive, the quest is rebuilt from the community wiki and from the same quest of a later run (marked in the Event Catalog). The **Gem Boards** were played on the Avatar Boards, and they are back there (see **Avatar boards** below).',
      'Quests that must be played with one Keyblade open their start screen with the Keyblade locked and the quest **rules** at the right. That screen uses the **Japanese version** of its panels {not original} (the worldwide ones are not in the surviving game data), so the rules box reads **RULE** instead of **CONDITION** and the **Cannot change** plate is red instead of orange.',
      'The quest lists of the events whose Event Boards are not served yet show no **Event Boards** button {not original}: see **Event coins and boards** below.',
      ...eventOrgxiiiLines(eventNoticeFacts()),
      '## Opening hours',
      'An event that was open for only a few minutes or hours in the original game is open here for its **whole original day** {not original}: it is listed on the real weekday (Pacific time) of that day, all day. An event with one quest a day lists **all its quests for its whole period** ({not original} where the original opened them one a day).',
      '## Event Catalog',
      'The **Event Catalog** is {not original}: it is an addition of this server, in the style of the Special and Raid Catalogs. Open it from the **Game Catalog** banner, the first of the Events tab (its **Details**, then **Event Catalog**): it lists every event of the game with its quests.',
      'One **past event** at a time can be **kept** in the Events tab (it shows the **KEPT EVENT** tab), beside the events of the week. Events later than your Story stay locked (**Unlocks at Story Quest N**), and events with no quest served yet are marked **Not built yet** and cannot be kept.',
      '## Rewards',
      'Objective rewards and first-clear items are given **once**, as in the original game. Enemy drops keep their **original chances**: an item that dropped 5% of the time still does.',
      'For **Event Coins**, see **Event coins and boards** below. Each event\'s **Details** shows its original notice as it was.',
      'Event quests **never bring a Raid Boss** and do not fill the raid gauge. This is the original rule from January 24, 2019, when Raid Bosses began to appear only in raid events; before that date some event quests could bring one, so for older events it is {not original}.',
      // I-375 (02-12-2026): event_scene_texts.py, event_config.json wwScenes label sceneTranscript (docs/notes/events.md «I-375»)
      'The story scenes of **A New Friend?**, **Keyblade Wielders Summer Adventure**, **The Dark-Winged Warrior** (Parts 1, 6 and 9), **Banish the Heartless**, **Tasty Treats**, the **Halloween Scenario Quest** and the **Time Attack Event** survive only in the Japanese version of the game files. They play here with the original Japanese scenes\' pictures and the **English lines of the original game**, taken box by box from the transcripts of the community wiki (khuxwiki) {not original}. Only one speaker name, the former leader of A New Friend?, has no surviving file and shows «Keyblade Wielder», as the other wielders.',
      // I-375c (02-12-2026): label sceneWwText, event_scenes.json "texts": "ww" (docs/notes/events.md «I-375c»)
      'The story scenes of **Find the Way to Alice & Cheshire Cat!** and the **Tag Team Tournament** play with their **original English text files**, recovered from a worldwide resource container of 2018. Their scene scripts (the same in both versions where both survive) and a few portraits and backgrounds of the Tag Team Tournament that the surviving worldwide files lack come from the Japanese version of the game files {not original}.',
      // I-375 (02-12-2026): EV-0429, event_scenes.json "footage", wwScenes label sceneFootage (docs/notes/events.md «I-375 The Hidden Menace»)
      'Before each quest of **The Hidden Menace**, a hint board shows where the hidden enemies are («There are hidden enemies here!»). The worldwide picture files of these 28 boards are lost and the Japanese ones have Japanese words drawn in, so each board is taken from footage of the original game and fitted to the screen {rebuilt}; the scene script and the black margin around the board are those of the Japanese version of the game files.',
      // I-375e (03-12-2026): EV-0600 lwf 2321201 / 2321301, event_lwf_scenes.py, wwScenes label sceneLwfTranscript (docs/notes/events.md «I-375e»)
      'The two animated scenes of the **Halloween Scenario Quest** («Find the Keyblade Wielders #1» and «#10») also survive only in the Japanese version of the game files. They play here with the **English lines of the original game** from the community wiki transcripts {not original}; the word drawn in the first one («HELP») is redrawn in English {rebuilt}, and the animation pieces the Japanese files kept only once are taken from their identical copies in the same or other scenes.',
      // I-375f (03-12-2026): import_npc_talk.py --ww (ReLux 2018 records) and the private English table (khuxwiki «During quest»)
      'Some characters standing on the event quest maps (in **Find the Way to Alice & Cheshire Cat!**, the **Halloween Scenario Quest**, **Banish the Heartless** and the **1st Anniversary** «Colossal Creatures» quests) had their lines only in Japanese in the surviving files. They now speak the **English lines of the original game**: from the original worldwide text files of a 2018 resource container where they survive, otherwise from the community wiki transcripts of each quest {not original}.',
      // I-348 part 1 (02-12-2026): EV-1523, donor evStage row 210000, stages 78510-78560 (docs/notes/events.md «I-348 part 1»)
      '## Tutorial Quests | six permanent «for Beginners» quests',
      'The six **Tutorial Quests**, from «Equipping Medals for Beginners» to «Nova Attacks for Beginners» (Lv 5 to 30), are back: a permanent event from April 6, 2017 to the end of the service, with the original maps, objectives and rewards (30 Jewels for the first clear of each, Medals for the objectives, the Scrooge Medals of «Skills for Beginners» with their skills).',
      // Task B (user ruling 02-12-2026): event_config.json alwaysListed, event-calendar.js
      'Being meant for new players, they are listed in the **Events** tab **from the start**, as soon as the Events unlock and whatever your Story week, before their original date {not original}; the Event Catalog keeps their original year and dates.',
      'Before each quest, its scene explains the game mechanic on the original English boards. The worldwide picture files of these boards are lost, so each board is taken from a screenshot of the original game and fitted to the screen {not original}. The **Details** of the event card show the original update notes of April 6, 2017 that added the Tutorial Quests.',
      'They cost **no AP**, as in the original from January 24, 2019; before that date they cost AP, an amount no source records {not original}.',
      'The objectives of «Equipping Medals for Beginners» pay the Louie and Moogle Medals of the later version of the quest also in 2017, when they paid Mythril materials {not original}.',
      // I-348 part 2 (02-12-2026): EV-1540, donor evStage row 209100, stages 733110-733220 (docs/notes/events.md «I-348 part 2»)
      '## Training Stage | twelve permanent quests to test your deck',
      'The twelve quests of the **Training Stage** («Test Your Strength!»), from «Single Ground Enemy: Power» to «Multiple Aerial Enemies: Magic», are back: a permanent event from September 1, 2018 to the end of the service, with the original maps, objectives and rewards (no AP, no continues, a Moogle Medal for each objective). In each quest a Pink Agaricus or Emerald Sonata of Lv 5000 with a huge HP lets you measure the damage of your Medals; defeat the target to clear the quest. The **Details** of the event card show the original notice.',
      'Being meant for new players, it is listed in the **Events** tab **from the start**, as soon as the Events unlock and whatever your Story week, before its original date {not original}; the Event Catalog keeps its original year and dates.',
      'The enemies have the HP of the last version of the game, after the adjustments of March 7 and July 11, 2019, for the whole period; the earlier HP is not recorded {not original}.',
      'The Training Stage is not the **Training Grounds** of the Game Catalog banner, an addition of this server: both are served.',
      // I-348 part 5 (04-12-2026, user rulings): EV-1518 / 1519 / 1517, donor evStage rows 211000-211002, stages 79010-79297, AP by
      // period (make-events.js apPeriods -> make-campaigns.js), Beginner Missions (beginner-switch.js) (docs/notes/events.md «I-348 part 5»)
      '## Proud+ Quests | 48 permanent quests of Power, Speed and Magic',
      'The **Power, Speed and Magic Proud+ Quests** are back: 16 quests each, from LV 45 to LV 500, with the original maps, objectives and rewards (30 Jewels for the first clear of each, titles, Avatar Coins, Power, Speed and Magic Gems, **Sun Gems** and Chip, Dale, Cid and Huey Medals). LV 45, 90 and 140 are there from the launch of the game, LV 280 from February 9, 2017, and LV 400 to LV 500 arrive **every two weeks** from February 23 to August 10, 2017, following your Story week. The event ends on August 31, 2019, as in the original; afterwards each card can be **kept** from the Event Catalog like any past event. The **Details** of each card show the original notice.',
      'They cost the AP of each period of the original: 15, 28, 35 and 40 AP (LV 45, 90, 140 and 280) at first, **10 AP** from February 23, 2017, and **no AP** from January 24, 2019. The lower costs of the later periods are applied the way the game applies an AP Bonus Time {not original}.',
      'Before February 23, 2017 the quests were named «Power Quest: LV 45» and so on and had other banners; the later names and the last Proud+ banners (of 2019, «Until Aug. 31!») are used for the whole period {not original}. The objectives pay the rewards of the last version of the quests for the whole period: in 2016 «Proud Quest: Power LV 45» paid an Orichalcum where it now pays a Huey Medal {not original}. From February 23, 2017 the original unlocked the quests of each attribute in order; here every listed quest can be played at once {not original}.',
      'The **Beginner Missions** «Complete event "Proud Quest" of all attributes x 1 / x 10» count every clear of a Proud+ quest. From the Story week of September 19, 2019 they become «Complete event "Tutorial" x 1 / x 6», as in the original, and a mission already completed before stays completed.',
      'The **Timeless River Mickey** Medal of the 2016 «Proud Quest Event!» is back: clear any **LV 140** Proud Quest (Power, Speed or Magic) and one arrives in your **Present Box**, once. As for the other campaigns (see «Campaign Rewards»), it opens with your Story week of April 25, 2016 and then stays open.',
      '## Enemy graphics',
      'The enemies of many event quests had no complete graphics in the surviving game files. **37 of them** are rebuilt from the game\'s own files and were checked against the original look, with their special attacks: the twelve members of **Organization XIII**, **Queen Bee Ω, Assault Dragon, Titan, Ramuh, Behemoth Ω, Trickmaster Ω, Adventurer, Savage Spider, Scourge Spider, Wicked Spider, Malicious Spider, Driller Mole, Ribbitoad, Poisonous Pretender, Paralysis Pretender, False Master, Rush Ghost, Shred Ghost, Trick Ghost, White Mushroom, Rare Truffle, Nightmare Chirithy, Cloudy Sunrise, Circus Clown** and the **Keyblade wielder** who fights beside you against the Iron Giant.',
      'Most of their pieces are original pictures found elsewhere in the game files: in another animation of the same enemy, in its raid version, in a story scene or in the game\'s attack effects. Some pieces are {rebuilt}: an existing picture of the same size chosen by rule and checked against videos of the original game, a piece of a twin enemy, or an original picture resized to its slot.',
      // 13-11-2026 exact import (docs/notes/battaglia.md «Exact animations», recon/tools/extra_donors_exact.tsv, override priority)
      'Since November 13, 2026 many of these animations are built **exactly as the game drew them**: the **ReLux Team** shared, with their permission, their index of the enemy graphics, which names the original picture of every piece. Each animation the index covers in full now uses those original pictures and replaces the earlier rebuilt version: for example the special attacks of most **Organization XIII** members (the flames of **Lexaeus** are no longer recoloured), of **Ribbitoad, Leviathan, Demon Tide** and **Metal Giant**, and many attacks, hits and defeats of the other enemies.',
      'One thin web thread of **Wicked Spider**\'s special attack is still missing and is left out {not original}.',
      '**Rush Ghost, Trick Ghost, White Mushroom** and **Rare Truffle** have no surviving defeat animation: they vanish in the **standard Heartless smoke cloud** ({rebuilt}). **Circus Clown** uses the same smoke cloud, as in the oldest game files. **Enraged Elk** has no graphics of its own in any surviving file: it uses the look of the **Enraged Elk of the Story Quests**, the same creature {not original}.',
      'The **Sparkler** of «Event Coins Galore Returns Once Again!» (August 2019) is rebuilt in the same way from the game\'s own files, special attack included. Two parts are {rebuilt}: it vanishes in the **Shadow\'s smoke cloud** (its own defeat animation did not survive), and its ground shadow is the **standard one** (its own file is an empty stub).',
      // Events Part 4 Task 3 / 6 (user approvals 10-11, review rounds 1-2)
      'The challenge events bring **15 more** enemies rebuilt in the same way and checked on their animations: **Ifrit, Leviathan, Demon Tide, Savage Vanguard, Savage Vanguard Ω, Hocus Pocus, Brilliant Opera, Sorcerous Reaper, Submarine Carp, Metal Giant, Festive Fireworks, Living Bone, Raging Reindeer, Bag O\' Gifts** and **Jack in the Box**. A few pieces of Ifrit\'s attacks come from the **Ifrit of Dark Road**, the same creature ({rebuilt}).',
      'The special attacks of **Leviathan, Metal Giant** and **Jack in the Box** are complete: those of Leviathan and Metal Giant are built exactly from the original pictures, and **Jack in the Box**\'s fireballs come from the raid version of the same boss.',
      // I-250 (13-11 evening): the 12 missing challenge models built exactly and approved on the rendered review; phone test pending
      'The **12 enemies** the challenge events still lacked are back too, built exactly from the original pictures in the same way and approved on their animations: **Nimble Reaper, Loudmouth Parade, Upright Warlock, Gummi Dragon, Vile Reaper, Mysterious Sir, Weapon Master, Reversed Warlock, Circus Balloon, Jewel Princess, Raccoon Dog Rookie** and **Raccoon Dog Soldier**, and the quests that waited for them are served. Nine of them never move in the original files, so their walking pose is their standing pose ({rebuilt}). Their check in battle is still going on: please report anything that looks wrong.',
      ...eventCoinLines(eventNoticeFacts()),
      ...eventBoosterLines(eventNoticeFacts()),
      ...avatarBoardLines(avatarNoticeFacts()),
      '## SP Chip & Dale',
      'The **SP Chip & Dale** 6★ Medal (+1,000 STR and DEF as Enhancement material), a reward of some event quests, is back. Its data comes from the community wiki; its picture is the community render of the original Medal ({rebuilt}: the original file was not found).',
      '## Event Catalog notes | what each note means',
      // EV-0742 (user 02-12-2026): make-events.js ordinalName
      'Quest numbers: the **Buff & Debuff Challenge!** of March 2019 had 6 quests, but their original name kept the «/5» of an older 5-quest series, so the last one read «A Certain Kind 6/5». Here they are numbered **1/6 to 6/6** (not original).',
      ...eventLabelLines(eventNoticeFacts())];
  const out = EVENT_GROUPS.map((g) => ({ date: '11/16', tag: 'IMPORTANT', title: g.title, group: 'events', ...(g.alias ? { alias: g.alias } : {}), body: [] }));
  const home = (title) => Math.max(0, EVENT_GROUPS.findIndex((g) => g.sections.includes(title)));
  let k = 0;
  for (const line of all) {
    if (line.startsWith('## ')) k = home(line.slice(3).split(' | ')[0]);
    out[k].body.push(line);
  }
  // «see **X** below / above» written for the single notice: when X is now a section of another event notice, name that notice
  // (final review of the split)
  const where = new Map(out.flatMap((x) => x.body.flatMap((l) => {
    if (l.startsWith('## ')) return [[l.slice(3).split(' | ')[0], x.title]];
    const b = /^\*\*([^*]+?)\.\*\*/.exec(l); // a bold paragraph title («**Community goals.** ...»)
    return b ? [[b[1], x.title]] : [];
  })));
  for (const x of out) {
    x.body = x.body.map((l) => l.replace(/see \*\*([^*]+)\*\* (below|above)/g, (m, t) => (where.has(t) && where.get(t) !== x.title ? `see **${t}** in the **${where.get(t)}** notice` : m)));
  }
  return out;
}

const RAW_NOTICES = [
  // Medals only given on a condition, a quest or a date (I-530): built from the campaigns and the Story calendar
  require('./special-medals-notice').build(),
  // conditional Present campaigns (I-234): server/campaign-gifts.js, campaign_gifts.json, docs/notes/campaigns.md
  { date: '11/05', tag: 'IMPORTANT', title: 'Campaign Rewards',
    body: ['Some campaigns of the original game sent rewards to the **Present Box** when you met a condition: owning certain Medals, unlocking their Special Attack Bonus or their traits, drawing a Deal a number of times, clearing a Story Quest or a Proud Quest, your LUX level or your Medal storage, or a goal reached by the players on Twitter. They are back, so their Medals, titles, Gems, Jewels and Draw Tickets can be obtained again.',
      '## The campaigns',
      '**Timeless River Mickey** (5★): for clearing any **LV 140 Proud Quest** (Power, Speed or Magic), once (April 2016).',
      '**600 Jewels**: for clearing Story Quest 200 (September 2016).',
      '**Terra & Ventus & Aqua** (3 dots): one for each of Illustrated Terra, Illustrated Ventus and Illustrated Aqua you own (from September 2016).',
      '**10 Magic Mirrors**: for Sora & Donald & Goofy and for SP Axel with the Special Attack Bonus unlocked (September 2016).',
      '**Sora & Riku & Kairi** (2 dots): one for each of Illustrated Kairi, Illustrated Sora A and Illustrated Riku A with the Special Attack Bonus unlocked (October 2016).',
      '**HD King Mickey** (3 dots): for HD Sora, and again for HD Riku, with the Special Attack Bonus unlocked (Black Friday 2016).',
      '**Key Art #2** (2 dots, called #1 at the time): for Illustrated Xion, for HD Axel and for Casual Roxas with the Special Attack Bonus unlocked (December 2016).',
      '**Royal Captain**: for a Classic Goofy with a 100% Special Attack Bonus, the title of the Classic Goofy event (January 2017).',
      '**Royal Magician**: for a **Boosted Classic Donald** with the Special Attack Bonus unlocked, the title of the Classic Donald event (January 2017). The Boosted Classic Donald (1,000 more Strength) is a rare drop of the target of the Classic Donald Quest; its drop rate is lost, so it is that of the other Boosted drop of the 2017 event quests (10%) {rebuilt}.',
      '**Key Art #5** (3 dots): for Illustrated KH II Kairi and for Illustrated KH II Sora with the Special Attack Bonus unlocked (April 2017).',
      '**13 Organization XIII A Medals** (5 dots) and a **Scrooge** with ATK B III Max & SP GA 2: for owning both Key Art #6 and Key Art #7, or one of them with the Special Attack Bonus unlocked (May 2017).',
      '**Fantasia Mickey B and 2,000 Jewels**: the 80,000 followers goal of the official Twitter account (May 2017).',
      '**KH 0.2 Terra & Ventus** (2 dots): one for each of KH 0.2 Aqua, KH 0.2 King Mickey A and Key Art #8 with the Special Attack Bonus unlocked (May-June 2017).',
      '**3 Sora & Roxas** (2 dots) for clearing Story Quest 50 and a **Magic Broom** for Story Quest 600 (July 2017).',
      '**Fantasia Mickey B**: for owning Axel Art [EX] (July 2017).',
      '**KH CoM Sora & Riku** (3 dots): one each for Illustrated Sora B and Illustrated Riku B with the Special Attack Bonus unlocked (February 2017).',
      '**KH 0.2 King Mickey B** (2 dots): one for every KH 0.2 Terra, KH 0.2 Sora or Lingering Will with the Special Attack Bonus unlocked (September 2017).',
      '**3,000 Jewels and Fantasia Mickey B**: the retweet goals of the Halloween Screenshot Contest (November 2017).',
      '**1,000 Jewels** for each **Sora & Moogle** (New Year\'s Draw, December 2017), **Illustrated Moogle** (2nd Anniversary Draw, April 2018), **Toon Moogle** (login bonus of April 16, 23 and 30, 2018, for the Make a Mark in KHIII campaign) and **KH II Sora & Moogle** (Thank You Draw, September 2018) you own, copies included. The three Draws are **Free Deals**: on every 10th draw of one of them its Moogle Medal is sent to your **Present Box** (in the original it came in the draw) {not original}. The four Medals are back with their original pictures; their data is {rebuilt} from their descriptions (6★ Evolve Medals with no effect).',
      'The original paid these Jewels once, after the campaign, for the copies you still held. Since the Free Deals can be kept in the Shop and drawn again, here the Jewels are paid for at most the copies the original campaign guaranteed: **2** Sora & Moogle, **2** Illustrated Moogle, **3** Toon Moogle and **3** KH II Sora & Moogle {not original}. Selling them later takes nothing back.',
      '**200 Jewels** for each **#ChirithyMini** Twitter quiz, about every two weeks from January 2018 to July 2020 (62 quizzes): every goal was reached, so every player gets them, each on the Sunday its result was announced.',
      '**Anna & Elsa** after 5 VIP Draws of the Frozen Medals Deal, plus a **Trait Medal #64** for every VIP Draw of it (December 2018).',
      '**Supernova - Terra, Ven, Aqua**: for 3 Medals with 5 traits unlocked among Supernova - HD Terra, HD Ventus and HD Aqua, plus a **Trait Medal #72** for every draw of their Falling Price Deals (January 2019).',
      '**Draw Tickets**, one for each LUX level you have when the campaign starts for you (3rd anniversary, March 2019). The level is read once: levels gained later add nothing.',
      '**30 Draw Tickets**: for a Medal storage of 3,000 slots (September 2020). In the original only players who already had 3,000 slots on the collection date got them; here they arrive whenever you reach 3,000 slots {not original}.',
      '**Illustrated Santa Sora** (7★): a present to all players (December 25, 2019).',
      '**SN++ - Donald & Goofy** with Trait Medals #238 (September 2020) and **SN++ - MoM Komory Bat** with Trait Medals #299 (January 2021): rewards of the solo **Lux Ranking**. Here they are given for the Lux you earn after the campaign starts for you: **500 billion**, **1.5 trillion** and **5 trillion** {not original}.',
      '**SN++ - Strelitzia** and 100 Trait Medals #256: one set for every 3 of the September 2020 SN++ - Illus. KH III Medals you own (copies count).',
      '**Flantastic Seven**: the Flan Medals, their Trait Medals, Kyroo Medals, Gems, the title and SN++ - Flantastic Seven (Boosted at 110) as you collect 10 to 110 **Sora & Moogle B** Medals (September 2020).',
      '**SN++ - MoM Kairi** and 100 Trait Medals #284: one set for every 4 SN++ - Stained Glass #10-#13 you own (November 2020).',
      'Draw Tickets are spent on the **Ticket Draw** Deals, when the Shop shows one.',
      'Every Medal that needs a condition, with its Story Quest, is in the **Medals with special conditions** notice.',
      '## How they work',
      'A campaign starts when your **Story** reaches the week it began in the original game, like the Shop, and then **never ends**: the original deadlines would make these Medals impossible to get later {not original}. Medals you already own count. The rewards arrive in the Present Box when you open the Home screen or the Present Box, each reward **only once** (not again for duplicates of the same Medal, except where a campaign counted every copy). Presents never expire on this server.',
      'The original game sent these rewards some days after the campaign ended; here they arrive as soon as the condition is met.'] },
  // seasonal home plazas (I-233, user decisions 05-11): server/home-plaza.js, make-game-tables.js mypageBackground,
  // originals.tsv section 50; docs/notes/home_profilo.md#seasonal-backgrounds
  { date: '11/05', tag: 'INFORMATION', title: 'Seasonal Home Plaza',
    body: ['The plaza of the **Home** screen is decorated again for the seasons, every year, with the original pictures: **New Year** (January 1-14), **Valentine\'s Day** (February 1-14), **White Day** (March 1-14), **Happy Anniversary** (April 1-30 and September 1-30), **Halloween** (all of October), **winter** (December 1-20), **Christmas night** with falling snow (December 21-26) and **end of the year** (December 27-31). On the other days it is the usual Daybreak Town plaza. The day changes at the daily reset.',
      'The dates are {rebuilt}: no notice of the original game says when the plaza changed, so they follow the seasonal events of the original game. The plazas themselves are the original ones.',
      '**White Day** comes from the **Japanese version**: the worldwide version had no White Day event, but its plaza is in the Japanese game data.',
      'The anniversary plaza is shown both in **April** (anniversary of the worldwide version) and in **September** (anniversary of the Japanese version). Its number follows your **Story**: the year of your Story date minus 2015, from **1st** (2016) to **5th** (2020 and later), so a new player sees the 1st Anniversary and a player who finished the Story the 5th.',
      'The confetti of the **2nd, 3rd and 5th Anniversary** plazas are {rebuilt}: only their animation survives, and its four small confetti pieces are the identical ones of the 1st and 4th Anniversary.',
      'Not here: the «Thank You For Playing!» plaza of the end of service (the game goes on), and the plazas of the Moogle of Glory event and of a Raid Boss attack, whose pictures are lost.'] },
  // boss raid ricostruiti (I-221, Raids Part 2: originals.tsv 49d/49e, raid_config.json modelTemplates/bossAttributes/modelParts,
  // docs/notes/raid.md), decisione dell'utente del 2-11: tutti i boss serviti, i 15 ricostruiti approvati a vista;
  // 0017, 1012, 1016 (49h/49i, render9) approvati il 4-11; 5000 Enraged Arachnid (49j/49k, render10, banner 48c) il 4-11
  // Task 12 (4-11): solo play, values, story and 2016-2018 event raids, counts from raids.json (raidNoticeFacts)
  { date: '11/06', tag: 'IMPORTANT', title: 'Raid Bosses',
    body: ['The weekly **Raid Bosses** follow your Story like the Shop: each week shows the raids of the matching week of the original game. Their graphics, moves and strength come from the original game files wherever they survive; the parts below are {rebuilt}.',
      'Each Raid Boss has its own level: it rises by 1 for every defeat (some event raids by more, see below), up to **LV 99**, and all levels **reset to LV 1 on the 1st of every month** (00:00 Pacific time), as in the original game. A boss that comes back in a later week starts again at LV 1; a boss already on the field keeps its level until it is defeated or escapes.',
      // the AP / Bonus Time rule (I-228, user decisions 06-11: weekday / weekend, no exceptions; raid_config.json costRule weekdayWeekend,
      // raid-windows.js). The original opening hours (raidWindows) and the June 2020 all-day Bonus Time (bonusAllDay) are kept off
      '## Raid AP and Bonus Time',
      'On this server **one rule applies to every raid**, worldwide and Japanese alike, kept raids included, and every raid is open **all day** {not original}. From **Monday to Friday** (Pacific time) each raid quest costs its **original AP** and there is **no Bonus Time**. On **Saturday and Sunday** raid quests cost **0 AP** and it is **Bonus Time all day**: the Lux of raid bosses is **doubled**, **6,000** points of the raid gauge bring a boss, and the bosses that gained more levels in Bonus Time do so on the weekend.',
      'There are **no exceptions**: a raid quest that was free in the original game (a free week or an AP 0 campaign) costs **5 AP** from Monday to Friday ({rebuilt}: the usual price of a raid quest of the time), and the 24-hour Bonus Time of June 2020 is not served, since the weekends are free for every raid.',
      'In the original game the hours were different and changed over the years: Bonus Time came four times a day (raid quests at 0 AP or less, double Lux), the Daily Raid Events and the Japanese monthly 30-minute raids opened only in their daily windows, and some weekly raids only in the Bonus Time hours. The original notices behind a raid\'s **Details** button show those hours and costs as they were, with a note that the rule above applies here. Each boss keeps its own level rules (a daily raid boss still starts again at LV 1 every Pacific day).',
      'The quest top shows the weekday AP; on Saturday and Sunday the yellow «Bonus Time: Raids cost 0 AP!» balloon shows that raid quests are free.',
      '## Playing alone',
      'Raids are **solo for now**: no other player joins your fight, and nobody is simulated. Every raid can be won alone with its original HP, over several attempts.',
      'A boss you do not defeat **keeps the damage** you dealt: it stays on the field with the HP it has left until you defeat it or its timer runs out and it escapes. The first fight costs 0 AP; each further attempt costs the AP shown.',
      'Weak points you break stay down for **3 minutes** from the end of your latest fight, then come back with **half of their HP** ({rebuilt}: the sources only say weak points came back with part of their HP).',
      'Each Raid Boss you defeat counts for the Daily, Weekly and Beginner raid missions.',
      'Defeating enemies in the Story Quests that have a raid boss (replays too) and in raid event quests fills a hidden raid gauge. At **8,600** points a Raid Boss appears; in Bonus Time (here Saturday and Sunday) **6,000** are enough. Both numbers are {rebuilt} from values in the game data and from the original rule of about 80 defeated enemies per boss. Proud, Special and other event quests do not fill the gauge, and no new boss appears while one is on the field.',
      ...raidStoryLines(raidNoticeFacts()),
      'Some Story Quests always bring their boss when cleared, and here they do so **at every replay** ({rebuilt}: the sources do not say whether a replay brought it again).',
      'The chance of meeting a rare (Ω) boss is read from the 2016 data up to Quest 555; from Quest 556 each boss keeps its most common 2016 chance ({rebuilt}). In two worlds whose raid background is incomplete, the fight shows the background of Daybreak Town.',
      '## Event raids of 2016-2018',
      'The older raid events are back too: one-off, weekend-only, monthly, daily and daily showdown raids. A weekend-only raid opens only on a real Saturday or Sunday (Pacific time), and a daily showdown shows the boss of the real weekday.',
      'The Daily Raid Events keep their boss and their level rules, but not their hours: they are open all day, like every raid here (see **Raid AP and Bonus Time** above). Where an event had a male and a female Raid Board, both are open {not original} (the original showed only the one of your avatar).',
      'Where no original value survives, the HP of these raids is the boss\'s 2016 HP scaled by date up to the few readings of 2018, and the three tiers of 2018 (Beginner, Intermediate, Advanced) are inferred from one reading each ({rebuilt}). Timers and AP of further attempts come from the same boss\'s 2016 rows, or from the weekend rule (3 hours, 1 hour from May 2018).',
      'Level rewards named in an event\'s notice reach your Presents when you defeat its boss at that level; rewards the notice does not detail are not given. Where an event\'s notice gives another level rule, it is followed: in the Daily Raid Events of December 2016 and in the Mysterious Sir raid of March 2018 the boss rises by **5 levels** at every defeat; in the Gear Golem raid of July 2018 and the Gummi Hound raid of August 2018 by 5 in Bonus Time. Three raid events of spring 2018 (Queen Bee, Crabby Cake, Gear Golem) only said that bosses level faster in Bonus Time: they rise by 5 too, and the Closehanded Captain week of September 10, 2018 by 2 like the next weeks ({rebuilt}: the amount is not stated). Bonus Time is on Saturday and Sunday here (see above). In the Daily Raid Events of July 2017 to January 2018 coins come every **5 levels**, up to LV 55 (LV 50 from November 2017), as their notices said; the coin amounts are {rebuilt}.',
      '## Graphics',
      'The graphics of 18 raid bosses were incomplete in the surviving game files: **Assault Dragon, Adventurer, Jewel Princess, Gear Golem, Heartless Tsum, Loudmouth Parade, Greedy Grouch, Mysterious Sir, Merry-Go-Rowdy, Holiday Sleigh, Demon Tide, Cranky Cake, Mischief Bouquet, Red-Nosed Chariot, Closehanded Captain, Jewel Sorceress, Circus Crab** and **Crabby Cake**. Their missing pieces are {rebuilt} from the game\'s own files: pieces of their twin or related bosses and enemies, and pieces of the same size chosen by rule. Every one of them was checked by eye against the original look.',
      // I-252 (28-11): the exact import (13-11) covers the event-quest enemy versions only, not the raid fight models
      'In the event quests, **Jewel Princess, Loudmouth Parade, Greedy Grouch** and **Mysterious Sir** now appear **exactly as the game drew them** (see **Enemy graphics** in Event Quests); their raid fights still use the rebuilt pieces above.',
      'The three spiders (**Scourge Spider, Wicked Spider, Malicious Spider**) use the version of their animations that has the **Spinneret** target, and some of their pictures are copied from the same spider or its twin.',
      '**Enraged Arachnid** now appears in the Story raids: its fight is the original 2016 one, and its encounter, escape and defeat scenes are the original Japanese ones with the English subtitle; as for the spiders, some of their pictures are copies of identical files of the same boss or of other raid bosses. Its list banner is {rebuilt} from its original Japanese boss card.',
      '**Queen Bee, Queen Bee Ω** and **Lion Headliner** use an older version of their animations from the game files, whose weak points match their surviving data (the abdomen; the two arms); some of their pictures are copied from the same boss\'s 2016 files.',
      'The **list banners** of 21 raid bosses (the picture in the raid list) are {rebuilt}: the worldwide originals were not found, so they are cut from the original Japanese **boss cards**. The boss cards of **Assault Dragon, Adventurer, Jewel Princess, Gear Golem** and **Closehanded Captain** are the original cards of their twin bosses. The **Raid Time!** card of each week is the original weekly raid banner of that week, from archived copies of the original notices.',
      '## Moves and stats',
      'Some bosses have no surviving data of their own: the three spiders use the moves of **Enraged Arachnid**, and **Egg Master** the moves of **Trickmaster** (same animations; {rebuilt}). The spiders keep their own attribute, read from their colour (red Power, green Speed, blue Magic).',
      'The 18 bosses above have no surviving data either: their **moves, part HP shares and rarity** come from a 2016 boss with the same number of weak points (for example Trident Tail, Behemoth, Savage Spider, Fortress Crab; Jewel Sorceress uses Savage Spider, Circus Crab Fortress Crab and Crabby Cake Behemoth), so they are {rebuilt}. Each boss keeps its own attribute where the wiki gives it; its parts take the same attribute, not the separate attributes some wiki pages list for them.',
      '**Assault Dragon, Adventurer, Jewel Princess, Gear Golem** and **Closehanded Captain** keep **all their weak points** in every week {not original}: in some later weekly raids they had fewer (for example Assault Dragon only its Head), but every surviving version of their animations has the full set, and the game cannot start the fight if a weak point has no HP bar.',
      'The spiders have **4 weak points**: the **Spinneret** and the three **spiderlings**, as from 2016 to July 2018. In the weekly raids from September 2018 only the Spinneret was a target ({not original} here): the only surviving spider animations that have the Spinneret also mark the spiderlings as weak points, and the game cannot start the fight if a weak point has no HP bar. The HP shares are the 2016 ones (Spinneret 900 of 24,000, each spiderling a quarter).',
      'The **HP, ATK and DEF** of the weekly raid bosses from **March 2019** on are now the **original** ones. Until January 2, 2027 ATK and DEF were our estimate, and the DEF was far too low: about 1,000 (50,000 on Epic). The HP of most weeks were already right; some weeks of 2019 and 2020 changed, and so did the HP of the weak points.',
      'So the high tiers are **much harder than before**, as in the original game. DEF of the boss: **Beginner** 90,000, **Intermediate** 360,000, **Advanced** 360,000 to 850,000 with the period, **Legendary** 2,500,000, **Epic** 10,000,000. ATK: Beginner 60,000, Intermediate and Advanced 750,000, Legendary 1,500,000, Epic 51,000,000. If your hits do almost no damage, lower the boss\'s DEF, raise your STR, or choose a lower tier when the week has one.',
      'For the weekly raids before March 2019 and the event raids with no surviving data, **ATK and DEF** are not known and are {rebuilt}: ATK follows the story enemies of the same period, DEF is about 1,000.',
      'From August 2019 HP depends on tier and period; from March to August 2019 it grows with level up to **LV 30**. In the weeks before March 2019 the HP at the cap comes from recordings of the original game and the curve below the cap is {rebuilt}. The HP of a weak point is {rebuilt} before March 2019, and in later weeks only for the weak points a boss has here and did not have in the original raid.',
      'Weekly raid timers are about **20 minutes**, from timers seen in videos ({rebuilt}). Raid Coin amounts come from the community wiki tables; the chance of the higher amount and of Gems has no source ({rebuilt}).',
      // Raid Boards: card pictures and names (3 Nov 2026, docs/notes/bacheche.md «Raid Boards»)
      '## Raid Boards',
      'Each **Raid Board** has its original name and card picture, so the boards of a week can be told apart by their picture, as in the original game (two boards of a week can share a name, such as **Enhancement Board**). Raid Coins have their original coin.',
      'The **week’s date is added to each Raid Board title** ({not original}, an addition of this server), for example **Enhancement Board 10/14/19**, so the boards of a kept raid can be told apart from those of the current week.',
      'The card pictures of 4 Raid Boards are **cut from screenshots** of the original game, because the picture files were not found: the **Enhancement Board** of March 11-17, 2019 and the **Radiant Rewards Boards** of July 8-14, 2019, October 14-20, 2019 and January 6-12, 2020.',
      'Some Raid Board card pictures were recomposed from original Medal pictures and screenshots of the original game; a few pieces were rebuilt where no larger original exists.',
      'The positions of the cells on the Raid Boards are {not original}: they follow one path from START in the order of the original list of rewards. A few cells whose reward has no item here are left off.',
      '**Raid Coins** are given at every win, also when you play a raid again, and each raid keeps its own Raid Boards, which you can always complete; each board reward is given once.',
      // Raid Catalog (raids Part 2, Task 9; user 02-11: catalogue bosses have a level of their own)
      '## Raid Catalog',
      'The **Raid Catalog** is {not original}: it is an addition of this server, in the style of the Special Catalog. Open it from the **Game Catalog** banner, the first of the Events tab (its **Details**, then **Raid Catalog**): it lists every raid week of the game with its bosses, tiers and Raid Boards.',
      'One **past raid** at a time can be **kept** in the Events tab, beside the raids of the week. Raids later than your Story stay locked (**Unlocks at Story Quest N**), and raids whose boss cannot be served yet are marked **Not built yet** and cannot be kept.',
      'The catalogue **Filters** {not original} find raids by boss, board or reward name, by type, tier and state, and by **Progress**: **Completed** shows the raids whose objectives you have all completed; **Raid Boards** shows the raids whose Raid Boards are all unlocked, or those with cells still to unlock.',
      'A kept raid follows the same AP and Bonus Time rule as every raid (see **Raid AP and Bonus Time**). Its boss has a **level of its own**, starting at **LV 1**: playing it never changes the level of the boss of the week, and the other way round. Its **Raid Boards** are the same as in its week, so a board reward is never given twice; **Raid Coins** are given at every win, as for the raid of the week.',
      'Raid **Lux** is {rebuilt} from what players reported: as in the original game it depends on the HP you take and on your Lux skills, not on hits or damage, and with Lux++ on every Medal a kill is worth about 2% of the boss HP (about 8 billion on Advanced, 14 billion on Legendary, 20 billion on Epic). In **Bonus Time** (here Saturday and Sunday) the Lux of a raid fight is **doubled**, as in the original game Bonus Time: the game counts the normal amount during the fight and the server doubles it when the fight ends.',
      ...raidJpLines(raidNoticeFacts()),
      '## Raids not here yet',
      ...raidNoticeLines(raidNoticeFacts())] },
  // Game Catalog (user 26-11): make-game-catalog.js, game-catalog-pages.js; one catalogue banner in Events, the hub of the others
  { date: '11/26', tag: 'INFORMATION', title: 'Game Catalog',
    body: ['The catalogs are now in one place: the **Game Catalog**, the first banner of the **Events** tab {not original}.',
      'Its **Details** shows one card per catalog (Coliseum, Raid, Event, Avatar Board, Special) with how many seasons, raids, events, boards or quests it lists, what you keep now and your coins. Tap a card to open that catalog: its **BACK** returns to the Game Catalog.',
      'The **Banner Catalog** is still the first banner of the **Shop**. Tapping the Game Catalog banner starts the **Training Grounds**, as the catalog banners did.',
      'Kept items still appear where they did: a kept raid or event in **Events**, a kept quest in **Special**, a kept board in **Avatar Boards**, a kept season in the **Coliseum**.'] },
  // Coliseum Part 1 (25-11): routes-colosseum.js, routes-colosseum-boards.js, colosseum-pages.js, make-colosseum.js; spec
  // docs/superpowers/specs/2026-11-25-coliseum-design.md, notes docs/notes/coliseum.md. Season = month of the Story week (user
  // 25-11, choice A), kept season until removed (ruling 10), thresholds interpolated from the 2016-08 cutoffs (ruling 5),
  // World_Ico8A/8B = the Multi Board icon (no source has it), Coliseum AP campaigns of the 1.1.3 calendar (make-campaigns.js)
  // Coliseum Part 2 (26-11): seasons 2016-08 .. 2017-04; generated maps 2016-08..11 (gen_colosseum_stages.py, buffs dropped:
  // stage_gen/colosseum_gen/report.json), JP 4.3.1 sets for 2016-12..2017-04, eleven tiers from 2016-11, Catalog filters (I-328)
  // Coliseum Part 3 (26-11): seasons 2017-05 .. 2018-03, every master tier (Part 2 seasons too), 0 AP, generated maps 2017-06..12,
  // enemy rows ReLux / month copy / variant rule, per-month thresholds (private CUTOFFS_2017.md), plan 2026-11-26-coliseum-part3.md
  // Coliseum Part 3b (26-11): seasons 2018-04 .. 2019-04 (37 seasons), lump-sum tier coins, 99-round skips, no round coins from
  // 2018-12, Magic Broom / Fantasia Mickey B / Moon Gem, Tier 11-13 Bonus boards, five rebuilt STG headers, 61 enemy rows,
  // 8 / 9 / 12 brackets, ERA18 thresholds; plan 2026-11-26-coliseum-part-2018.md
  // Coliseum Part 4 (27-11): seasons 2019-05 .. 2021-06 (63 seasons), revamp tiers T1-T18 (T19 not served), finite last tier,
  // Tier 10 title, 9-stage months from 2020-01, 2020-01 / 2020-10 whole copies, generated 2019-07, 6xxxx enemy rows,
  // Chip / Dale / HDL boards, 12 / 16 / 2 brackets, ERA19 / ERA20 thresholds; plan 2026-11-27-coliseum-part4
  { date: '11/26', tag: 'IMPORTANT', title: 'Coliseum',
    body: ['The **Coliseum** is back in **Quests** from **Story Quest 130**: the monthly seasons of the Olympus arena with their Tiers and Rounds, the original enemies, the one-turn shortcut, Coliseum Coins, Tier Rewards, the Coliseum Boards and the ranking rewards. Sixty-three seasons are here: **April 2016 to June 2021**, the whole life of the Coliseum.',
      '## Seasons',
      'The season follows your **Story** like the Shop: the Coliseum plays the season of the month of your **Story week** {not original} (the original changed season on the 1st of every real month). A week that spans two months counts for the month it starts in, and when your Story week goes back to an earlier month the Coliseum goes back to that season too. In a Story week whose month has no season here yet, the Coliseum is unavailable.',
      'Each season keeps **its own progress, Coliseum Coins and Coliseum Boards** in your save {not original}. In the original game every new month started from Tier 1 with 0 coins and the coins of the old season were lost; here, going back to a season resumes it where you left it. A season played for the first time starts at **Tier 1, Round 1** with 0 coins, as in the original.',
      'From **November 2016** a season has **eleven Tiers**, one more than before, as in the original: Tier 10 has 10 rounds and Tier 11 is the endless one.',
      'Every season has **all the Tiers of the original data**: from **January 2017** some Tiers have **999 rounds** before the endless last one (Tiers 11-14 from January to March 2017, 11-20 in April 2017). A save in the old last Tier keeps its Tier and Round.',
      'From **May 2017** a season has **22 Tiers**, as in the original: Tiers 11, 12 and 13 have 50, 100 and 300 rounds, then nine Tiers of 999 rounds, the last one endless.',
      'From **June 2018** a season has **23 Tiers**: Tiers 1 to 15 have 20, 15, 15, 10 (seven times), 50, 100, 300, 500 and 500 rounds, then 999-round Tiers, the last one endless. April and May 2018 have 22 Tiers.',
      'From **May 2019** the Coliseum was **revamped**, and so are its seasons here: **eighteen Tiers**, 4,000 rounds in all. Tier 1 has 200 rounds, Tiers 2 to 7 have 400, Tier 8 has 300, Tier 9 has 200, then Tier 10 to Tier 18 have 100 rounds each. There is **no endless Tier**: when you clear **round 4,000** the season is **complete**: the Coliseum screen then says «This event is unavailable.» (the original message) while Ranking, Tier Rewards and Coliseum Boards stay open, and no round 4,001 exists (the season page of the Coliseum Catalog says «Season complete») {not original}. The original had one more Tier, **Tier 19** (1,000 rounds at 99 AP): it is **not served**, as a wall made for the designers {not original}.',
      'In these seasons the enemy level is the **round number** (up to 4,000) and a month has **ten maps** until December 2019 and **nine maps from January 2020**: round 10 plays map 1 again in a nine-map month. The one-turn shortcut unlocks up to **199 rounds** at once in Tiers 1 to 3, then 149, 99 and 49 in the later Tiers. The banner «N ROUNDS UNLOCKED» was made for two digits: its hundreds digit is {rebuilt} so it shows 199 and 149.',
      'Clearing **Tier 10** (round 3,200 of the season) gives the Tier title of the month, one for each season, for example **May 2019 Victor**; Tier 11 to Tier 18 pay no reward of their own.',
      '## Rounds and AP',
      'As in the original game, a lost or abandoned round can be tried again as often as you like, and the AP paid to start it is not given back. Clearing every wave in one turn unlocks the next rounds at once, also across tiers; when you clear a later round, the rounds and tiers you skipped pay their coins and Tier Rewards.',
      'Rounds cost their original **3 to 5 AP**. The Coliseum AP campaigns of 2016 are back on their original days of your Story week: **1 AP** from May 19 to 31 and from June 16 to 22, 2016, and **0 AP!** on November 1-3, 2016, for the Coliseum season being played: the November 2016 season, unless you keep another one.',
      'From **May 2017** every round costs **0 AP**, as in the original data.',
      'Each Tier of the revamp pays its Coliseum Coins when you complete it: 100 in Tier 1, 300 in Tiers 2 to 4, 500 in Tiers 5 to 7 and 700 in Tiers 8 and 9. Tiers 5 to 7 also pay 10 coins a round and Tiers 8 and 9 pay 30 a round.',
      'The «1 AP» rate is {rebuilt}: this version of the game rounds the original rate up to 2 AP on a round, so the rate is adjusted to keep 1 AP.',
      'From **April 2018** each Tier also pays its Coliseum Coins **in one sum** when you complete it (9,000 in April 2018, 8,100 from May 2018); the rounds still pay 1 to 10 coins until November 2018. A one-turn clear can skip up to **99 rounds**: when you clear the later round, every Tier you completed pays its sum once. From **December 2018** a round pays **no coin** at all.',
      'The Tier Rewards of these seasons include the **Magic Broom**, the **Fantasia Mickey B** and the **Moon Gem**.',
      'From **December 2018** the Coliseum Boards add the **Tier 11, 12 and 13 Bonus** boards, as in the original.',
      '## Ranking',
      'There is only one player on this server, so the monthly ranking cannot be a real ranking. Each reward bracket of a season is a **score threshold** instead {not original}, on the original measure: the furthest round you cleared. Reach a threshold and its rewards go to your **Present Box**, once; the Ranking screen lists the thresholds.',
      'The thresholds are {rebuilt}: the only worldwide cutoffs on record are those of **August 2016** (recordings of its ranking). August to October 2016 use values read from them; the other seasons are interpolated from them and adjusted to their number of rounds (from November 2016, ten more rounds: every threshold is 10 rounds higher).',
      'From **May 2017** each month uses the border ranks posted by players at its end (r/KingdomHearts, 2017): its thresholds follow those values. August 2017 and January to March 2018 have none and use the curve of the whole 2017 era.',
      'About 100,000 players a month were ranked in 2017, so almost everyone was in the top 100,000: from May 2017 the **50,001st-100,000th** bracket and the lower ones need only **1 round**.',
      'The rewards of each bracket are the original ones: from the game data and the notices of their season up to November 2016, from the community wiki from December 2016. The December 2016 **Pegasus Knight Helm** goes to the top 10,000, as its notice says. The **December 2017** Santa Hat, Beard and Brows are **Spirit parts**, as its notice says.',
      'From **April 2018** the border ranks are rare: April and June 2018 and April 2019 use the few ranks posted by players for that month, the other months the curve of the whole 2018-2019 era {rebuilt}. Most months have **eight** reward brackets; **December 2018** has **nine** reward brackets (Gems after the 27 December 2018 increase) and **March and April 2019 twelve**; **January and February 2019** pay the **Dual Meow Wow** medals.',
      'From **May 2019** the ranking has **twelve** reward brackets from May to September 2019; from **October 2019 to October 2020** twelve brackets with the community edges (the first eight of before, then 10,001-15,000, 15,001-20,000, 20,001-35,000 and 35,001-80,000); from **November 2020 to April 2021 sixteen** brackets (1-100 up to 30,001-80,000); **May and June 2021 two**: 1-40,000 for a **Moogle 3-star** and 40,001-80,000 for a **Moogle 1-star**. The prizes of the revamp are the featured Special Attacks of the month, medals, **Gems** (Power, Speed, Magic, Sun, Moon, Rainbow, Brilliant) and **SP Chip & Dale**; from **November 2020 to April 2021** every bracket also pays **Avatar Coins** (100 in the top brackets, down to 10), as named in the community wiki and the notices of the original game. The February 2021 top prize is the **ATK B XV Max & GA 2** Special Attack, which the game data of this server did not hold: it was added as the next step of its ladder {rebuilt}.',
      'The thresholds of these seasons are {rebuilt} and mostly **interpolated**: only a few cutoffs survive for 2019 to 2021 (the season-end points of **December 2019**, **July 2019** and **December 2020** among them) and the number of ranked players fell from about 32,000 in 2019 to under 10,000 in 2021. Where a month has no point, its thresholds follow the curve of the era, moved by the player count of that month. The lowest bracket of each season needs **1 round**; in **April 2021** the **8,001-10,000th** bracket needs 1 round too, since fewer than 10,000 players were ranked.',
      'In May 2016 every ranked player got the same reward, as in the original: one cleared round is enough. Before your first round of May 2016 the goal reads **10000000th**: that was the original lowest bracket of that season (5,000,001st to 10,000,000th).',
      '## Coliseum Catalog',
      'The **Coliseum Catalog** is {not original}: it is an addition of this server, like the Event and Raid Catalogs. Open it from the **Game Catalog** banner, the first of the Events tab (its **Details**, then **Coliseum Catalog**); a season can be kept from Story Quest 130, when the Coliseum opens. It lists every season here with its tiers, AP, Coliseum Boards (with their cards) and your progress. Tap a season for its page: its Coliseum Boards with the nodes unlocked and the coins still needed, its Tiers and Tier Rewards, the score thresholds and where its maps come from.',
      'One **past season** at a time can be **kept**: the Coliseum then plays the kept season until you **remove** it, whatever your Story week, also when your Story week goes back to an earlier month. Only past seasons can be kept: not the season of your Story week, nor a month your Story week has only just reached. Keeping or removing a season loses nothing, since each season keeps its progress and coins. A kept season shows **«Ends in»** the end of the current week {not original}: it never ends on its own, but the screen needs a date.',
      'The Catalog **year tabs** and **Filters** {not original} find seasons by game year, by month or board name, by state (season of your Story, can be kept now, kept, later in the Story), by **Coliseum Boards** all completed or not, and by **Tier Rewards** all taken or not.',
      'The Coliseum Catalog card and the season cards are our own design {not original}, made from original pieces of the game: the Olympus arena panel, the Coliseum Coin and the Tier crown.',
      '## Maps',
      'From **May 2019** the maps are the original ones of the Japanese version of the same month, as before. **Twenty-eight** of them lost their header file in the game data; each header was {rebuilt} from the original map data of the same map, with no enemy taken from another map.',
      'The maps of **January 2020** are not in any surviving file: they are whole copies of the nine maps of the **May 2020** season {not original}, under their own map numbers. The maps of **October 2020** are the same: each round is a whole copy of a map of another month (maps of May 2020, January 2021, July 2020 and March 2020, among them), each with its own enemies and positions {not original}.',
      'The maps of **July 2019** do not survive either: they are generated from the round lists of the community wiki (khuxwiki) with its thirteen enemies, like the 2016 and 2017 months, and their enemy buffs are dropped {not original}.',
      'The maps of **April 2018 to April 2019** use the original maps of the Japanese version. Five of them lost their header file in the game data: **October 2018** maps 1 and 5, **November 2018** map 2 and **February 2019** maps 3 and 5. Each header was {rebuilt} from the original map data of the same map, with no enemy taken from another map. **July 2018** uses the first Japanese version of its maps: the later one carried enemies of 2019.',
      'The maps of **April to July 2016** are the original ones, from the 2016 worldwide game files. **December 2016 to April 2017**, **May 2017** and **January to March 2018** use the original maps of the Japanese version, which the worldwide game most likely reused (its round lists match them).',
      'No map of **August to November 2016** and **June to December 2017** survives: their rounds are played on **generated maps** {not original}, built from the round lists of the community wiki (khuxwiki) with the original enemies of those seasons, in the original arena.',
      'The wiki lists enemy buffs (higher Strength or Defense) on some waves of the maps 1, 2, 3, 5, 6 and 10 of **August 2016**, 1 and 7 of **September 2016**, and on most maps of **June to December 2017**.',
      'Until April 2019 the ten maps of a season repeat in every tier: rounds 1, 11, 21 … of a tier play map 1, rounds 2, 12, 22 … map 2, and so on. From May 2019 the maps repeat round after round across the whole season (nine maps from January 2020).',
      'A map cannot carry those buffs, so these enemies fight **without them** {not original}; the counter of the June 2017 Ringmaster is dropped too.',
      'The wiki gives only the name of the boss of map 10 of **June 2017** and **September 2017**: they are the Coliseum **Ringmaster** and **Enraged Elk** of the game data.',
      'On the eighth map of **November 2016**, three Shadows of the third wave stand on places added by the generator {not original}: no original layout holds seven enemies in one wave. Eight maps of 2017 have one or two such places.',
      '## Enemies',
      'The Coliseum enemies of 2017 and 2018 have their **original stats**: from the original Coliseum enemy table (ReLux Team donation), or a copy of the original row when a season reuses an enemy under the id of its month.',
      'Where no original row survives (the June 2017 **Ringmaster** among them), the row is {rebuilt}: derived from its original base enemy by the variant rule of the original Coliseum rows (same moves, HP raised from level 300). No value is estimated.',
      'The rows of the Japanese version that survive only in the 2019 shape are not used before **May 2019**. **Jewel Sorceress** (June 2018, April 2019) has no surviving original row of its own: it is a copy of the Japanese Coliseum row of **September 2018**, under its own id {rebuilt}.',
      'The seasons from **May 2019** use the original enemy rows of the revamp (ReLux Team donation), among them the **6xxxx** rows made for the new Coliseum. The thirteen enemies of **July 2019** are those original rows, recovered from the same data; the round rules of the month (buffs, counters) are kept inside them.',
      'The 14 enemies of the older game that are in the new seasons too (20007, 20011, 20012, 20015, 20016, 20017, 20035, 20059, 20071, 20110, 20131, 20136, 20137 and 20144), and the 25 that earlier seasons added, keep their **earlier row**: they fight at the level of their round, up to **LV 4,000**, with the stats they had before the revamp {not original}. They appear and play normally at those levels; whether their strength keeps growing past LV 999 or stops there was not measured.',
      '## Graphics',
      'The card pictures of the Coliseum Boards are original art: from the 2016 worldwide files or the Japanese files where they match the board, else the board previews of the community wiki at their original size.',
      'The cards of the **Mango Sweetie** (July 2017) and **Illusionist** (September 2017) boards are {rebuilt} from the small picture of the community wiki, the only one that survives.',
      'From **May 2019** each month has five boards: the avatar board, **Chip**, **Dale**, **Huey, Dewey & Louie** (as in the original, no board needs a Tier to be bought) and the **Coliseum Board** with the Scrooge Special Attack, 30,900 coins in all. Their rewards include Gems, titles, avatar parts and Spirit parts. The cards of the avatar boards come from the original files of the Japanese version; the Huey, Dewey & Louie cards and those of **July 2019** and **October 2020** are the board previews of the community wiki; the card of the **January 2020** avatar board is a hand-made card {not original}; the cards of **March to June 2021** were {rebuilt} to fit the layout. The season cards of the Catalog are our own design.',
      'The **Puppy Medium** and **Puppy Bob** boards were in the Japanese version only: they are not here.',
      'The icon of the **Coliseum Boards** button is not in any surviving game file: the **Multi Board** icon stands in for it {not original}.',
      '## PvP',
      'The **PvP Coliseum** is back too: see the **PvP** notice.'] },
  // PvP final part (01-12): every deviation of PvP Parts 1-6 (docs/notes/pvp.md, spec 2026-11-30-pvp-design.md) and the ReLux credit
  { date: '12/01', tag: 'IMPORTANT', title: 'PvP',
    body: ['The **PvP Coliseum** is back: choose **PVP** in the Coliseum **Select a mode.** window. Every week has one of the **158 original PvP weeks** (May 2018 to May 2021) with its Keyblades, its stage and its prizes. This server has a single player, so a few things work differently from the original game; they are listed here.',
      '## When PvP opens',
      'PvP opens when your **Story** reaches **May 2018**, the date of the first original PvP week: around **Story Quest 750**. The quests 736-750 came out on April 12, 2018, and while you are on them the card turns on in the Shop week that reaches May 2018; from **Story Quest 751** on that first week is always within reach.',
      'You also need the **Keyblades** of the week: each PvP week asks for its own. The first one asks for **Three Wishes**, **Sleeping Lion** and **Darkgnaw**; without them the PVP card stays grey with «No event is being held.» until a week you can enter comes round. From **Story Quest 761** there is a week that only asks for **Starlight**, so everybody can play. («You cannot participate yet.» means no **Spirit**: you get one after Story Quest 14.)',
      '## The week',
      'Your game week plays the next original PvP week you can enter: one whose Keyblades you own and whose date your **Story** has reached {not original} (the original had one week for everybody). It never changes inside a game week. With no such week the PVP card says that no event is being held; when your Story or a new Keyblade makes one playable, it opens the next time you **start the game**.',
      'You have **5 tries a day** (10 with the VIP benefit), as in the original.',
      '## Opponents',
      'There are no other players: your **opponents are generated** {not original}. They use the Keyblades of the week with random levels, sensible Medal builds of the week (or, when those cannot match you, Medals released up to your Story), random Avatar Board outfits and Spirit outfits, and names of our own. The three cards go from the easiest to the hardest, and they get stronger as you win during the week.',
      '## Points and prizes',
      'A win gives **100 points** (as in the original); a loss or a draw gives **10 points** {not original} (the original value is not known). Each week keeps its original **point prizes**.',
      'The week’s **ranking prizes** are paid by your **wins** {not original}: your wins give your rank among 100,000 virtual players, on a curve where **33 wins out of 35 battles** reach the end of the week’s top bracket. The prize of that bracket arrives in your **Presents** at the week change, or the first time you play after it, even after weeks away. No prize without a battle in that week.',
      'There is **one class**: the original never used its Rank S-G classes. The rank shown on the panel, on the cards and after a battle is the same virtual rank that picks your prize.',
      'The **ranking results** popup of a finished week appears when you open **PvP → Rankings** {not original}: shown on the home screen it would close the game in this version.',
      'The **Rankings** list generated players of the week (Top 10, one at each prize border, and the players just above and below you). The **Congratulations!** parade of the week’s top 10 plays once, at your first login of a new week.',
      'The ticket prizes are paid in the currency of their week, as the original notices give them: Platinum Tickets until October 2020, then Draw Tickets, and Spooky Cookies, Holiday Draw Tickets or Moogle Points in the weeks that gave them.',
      '## Missions',
      'The PvP **Daily** and **Limited** missions follow the date of your PvP week, as the original notices give them: 15 / 30 battles a week for Silver Tickets (from September 2018), for a Blue Fairy [SA Bonus LV 8] and a Platinum Ticket (from March 2019), none after October 13, 2020, when the original removed them; the Daily mission became 1 battle for 100 Jewels from October 12, 2020.',
      '## Tickets',
      'The **Bronze, Silver and Gold Ticket Draws** and the **Platinum Ticket Draw** stay in the Shop once your Story unlocks them, so every ticket can be spent (see the Shop notice).',
      '## Graphics',
      'A few PvP pictures were lost from every surviving file and are {rebuilt}: the data effect of the players entering and leaving the arena, two letters of the loss title **RESULT** and the English **PVE** / **PVP** titles (see Differences in detail).',
      '## Thanks',
      'The PvP weeks, their prizes and stage rows come from the **ReLux Team**, who shared their data with their permission: thank you.'] },
  // Union Cross Part 1 (04-12, I-056): spec docs/superpowers/specs/2026-12-04-union-cross-part1-design.md, notes docs/notes/union_cross.md;
  // solo rooms (photon.js + multi.js, ReLux Team), Story-week rotation open all day (multi-schedule.js), Union Cross Catalog + Keep
  // (multi-pages.js), solo clear rewards (multi-rewards.js), one Cross Coin balance (user 04-12), stage counts from multi_report.json
  { date: '12/04', tag: 'IMPORTANT', title: 'Union Cross',
    body: ['**Union Cross** is back in **Quests**: the original events of 2017 to 2021 with their bosses, on their original maps, with their rewards and **Cross Coins**. There are no other players on this server, so you always play **alone in the room**, as a host did in the original when nobody joined.',
      '## Rooms',
      'Tap **Begin**, then **Begin Now** under your deck: the room opens with you **alone in the room** and the battle starts. **Begin with Party** stays grey. Nobody else can join: this restoration has a single player, so party play, public matching and invitations are not available {not original}. The original game never filled a room with computer players, and neither does this one.',
      'The room runs on a small **room server** inside this server, written by the **ReLux Team**: the game connects to it as it did to the original online service.',
      'Union Cross quests cost **0 AP**, as in the original data.',
      '## The event',
      'The event on the Union Cross panel follows your **Story week**, like the other events. In the original the events of a week took turns in daily time windows (some banners name the hours of their Bonus Times or extra hard bosses); here the panel shows the event whose window holds the current time of day, and where the original left a gap between two windows, the nearest one, so Union Cross is **open all day** {not original}.',
      multiFirstLine(),
      'The boss of a room is picked as in the original: by the original weights, among the stages of the event shown.',
      '## Union Cross Catalog',
      'The **Union Cross Catalog** is {not original}: it is an addition of this server, like the other catalogs. Open it from the **Game Catalog** banner, the first of the Events tab (its **Details**, then **Union Cross Catalog**), or with **Details** on the Union Cross panel. It lists every event with its original banner, dates and your **Cross Board** progress, **one card per event**: an event that changed its banner during the day (its **Expert** «Beat the Challenge Boss» banner in the Bonus Time half hours, or one banner a day in 2017) has one card, and its page shows every banner. The year tabs and **Filters** find events by name, board, date, state and Cross Boards.',
      'Keep **one past event**: the Union Cross panel then shows it, whatever your Story week, until you remove it. Keeping another one replaces it. A kept event follows its original week: on each weekday and hour the panel shows the banner and rooms it had then (its Expert rooms in their Bonus Time half hours). On the event page you can instead **keep one banner** of it {not original}: the panel then shows only that banner and its rooms, every day and hour, so you can farm the medals its rooms drop (the page lists them per banner); keeping the whole event again replays its week.',
      '## Rewards',
      'A clear pays the original rewards of its stage, once: the completion mission, the time missions you achieved, the enemy and chest drops, and, since you are alone, the **damage MVP** reward of the first rank and the **No Support Needed** reward, as the host of a room nobody joined got them. The support MVP is not paid: there was nobody to support.',
      'A clear counts as a quest clear for the missions, and for the Union Cross missions: the Beginner «Complete Union Cross quest x 10» and, inside a party (**Other › Party**), the Weekly ones.',
      '## Cross Coins',
      'The **Cross Coins** of every event go to **one balance** that never expires {not original}. In the original each event had coins of its own, spent on its own Cross Boards during that event only.',
      'The balance is shown on the Union Cross Catalog, where each event card says how many **Cross Boards** it has.',
      '## Cross Boards',
      'The **Cross Boards** are back, with their **original costs** and rewards: the **Cross Board** button of the panel opens the boards of the event it shows, bought with the **one Cross Coin balance**. Only the boards of the event the panel shows are open: the boards of its coin, and for a week without coin of its own, those of the coin event of the same Story week {not original}. Timed boards open together with their event.',
      'The avatar boards of **both genders** are listed; the icon on the card shows which avatar they fit.',
      'The ticket cells pay the currency their event named: Draw Tickets, Holiday Draw Tickets, Spooky Cookies or Moogle Points (the **Completion Rewards** boards of the February 2021 challenges pay **50 Moogle Points**, as their notices say). The seven launch events of April to June 2017 have their own boards, as their notices list them.',
      `Chat phrases work as in the original: you start with the **20 basic phrases** («Hi!», «Thanks!» …) and every other phrase is unlocked by buying its **Cross Board** cell. The **16 phrases** that no Cross Board of the original data gives are unlocked from the start {not original}, so that they can be used at all.${multiBoardFacts().phrasesMissing ? ' The phrases of the boards that are still missing arrive with those boards.' : ''} A chat phrase cell bought before this update unlocks its phrase at once.`,
      'The **FINAL FANTASY**, **Organization XIII** and **7★ R Booster** Cross Boards are back. The Medals the first two Boosters strengthen are **deduced** {not original}: no original record of their Medal group survives, so **Booster [FINAL FANTASY]** strengthens every Medal of the FINAL FANTASY series (the series of every Medal its original notice lists) and **Booster [Organization XIII]** the Medals that the original data marks with the group all the Medals of the community wiki list share. The **7★ R Booster** strengthens every **7★ Reversed Medal**, as its notice says.',
      ...[multiAttachedLine()].filter(Boolean),
      '## Stages',
      'The stages play on their **original maps**: the map files of each stage from the Japanese version of the game, which used the same maps. Their enemies, rewards and schedule come from the **2021 worldwide data**.',
      multiStageLine(),
      'Two stages, **31013303** and **31013804**, lack one map part that the game stored as a copy of an identical part of another stage: they use that identical part {rebuilt}.',
      '## Thanks',
      'The Union Cross data of 2017-2021 (events, stages, rewards, enemies) and the room server come from the **ReLux Team**, who shared their work with their permission: thank you.'] },
  // Events Part 1 Task 8 (07-11): event quests, Event Catalog, kept event, short windows, coins, no raid spawns (user decision 07-11,
  // notice 49535), counts and labels from events.json (eventNoticeFacts); docs/notes/events.md
  // Events Part 1 Task 8 (07-11) and later parts: the event notice, split in 7 (plan 2026-11-23-notices-readable): eventNotices()
  ...eventNotices(),
  // Medal Gallery (I-242, user requests 06-11): server/medal-gallery.js, block on the Banner Catalog page (gacha.js catalogPage)
  { date: '11/06', tag: 'INFORMATION', title: 'Medal Gallery',
    body: ['The **Medal Gallery** is {not original}: it is an addition of this server, because the Sort/Filter of the Medal List cannot get new filters. Open it from the Shop: the **Banner Catalog** banner, **Details**, then the **Medal Gallery** box under the title.',
      '**BGM Medals** lists the Medals with their own music, which plays in the Medal\'s details and on the Home screen when the Medal is shared, with the name of the track. Tap a Medal and then **Play the music** to hear it in the gallery. The music of the game keeps playing underneath, because the gallery cannot pause it: to hear the track alone, lower **BGM** in **Other > Settings** and raise it again afterwards.Their Supernova versions play the music of their Medal {not original}. Track names come from the community wiki; where the sound file matched to a Medal is not verified, the gallery says so.',
      '**Full Art** lists the Medals with the **Art** button in their details, under their artwork; tap the artwork to see it larger. Medals marked **Reconstructed** show an artwork that their own picture is part of, although the original game data gave them none (see the Differences in detail notice).',
      'Medals with practically the same picture (for example the SN, SN+ and SN++ versions of a Medal) are shown once, with the others on a **Variants** line.',
      'Each Medal shows its picture, its stars, its attribute and whether you own it; the **Filters** find Medals by name, owned or not owned and attribute.'] },
  // costo 999 delle medaglie di supporto (I-211, support-medal-cost.js, decisione dell'utente 26-10)
  { date: '10/27', tag: 'INFORMATION', title: 'Support Medal Cost',
    body: ['The support Medals (EXP Medals such as Huey, Dewey, Louie and Scrooge, Moogle Medals, Boost Medals such as Chip, Dale and Magic Mirror, Cid, and the Evolve Medals such as Merlin, Flora, Fantasia Mickey and the Blue Fairy) now show **cost 999**, like the Trait Medals.',
      'They are materials for other Medals: with this cost they do not fit on a Keyblade, so they cannot be used in battle by mistake {not original} (the original data had cost 0).'] },
  // Draw Points (user decision 03-11; make-sell-ticket.js, server.js respondMedalSell/drawPointsUnlocked, gacha.js payType 9):
  // original rules from notices 62950/72831/73873; client 4.3.1: Sell screen sum of medal.sellTicket, payType 9 plate =
  // userPoint.limitedDrawTicket3 with icon 42; texts 106240301/106240303/106180336-341 ours (make_layouts.py)
  // Spirit parts restored (03-11): VIP Spirit Part quests, new parts, Spirit Blind Box (pet-draw.js)
  { date: '11/03', tag: 'IMPORTANT', title: 'Spirit Parts',
    body: ['The **VIP! Jewels & Spirit Part** quests and the Spirit Part VIP campaigns now give the **Spirit part** shown on their banner (with 1400 Jewels and a 6★ Moogle, as in the original game). Before, they gave the avatar accessory of the same name, and four weeks (Lion Dancer, Chocolate Hamstar, Word Bubble: I Love Sora, Cool Sunglasses) gave only a Moogle.',
      '**17 more Spirit parts** with their original graphics are back, among them Starlight Glasses, Balloon Moogle & Chirithy, Balloon Aqua, Balloon Terra, Flying Carpet, Lantern and Pinwheels.',
      '## Spirit Blind Box',
      'The **Spirit Blind Box** deals are in the Shop again, following the Story like the other banners: Bunstar (500 Jewels) and Pigstar (300 Jewels) of November 2017, both back in February 2018 (500 Jewels), January 2021 (500 Jewels) and the last one, from February 25, 2021 to the end of service (**100 Jewels**). Every draw gives one Spirit part of the deal that you do not own yet.',
      'Past Spirit Blind Box deals can be kept in the Shop from the **Banner Catalog** («Keep in the Shop»), one at a time, separately from the kept Medal banner {not original}. The kept deal shows the **KEPT IN SHOP** badge on its banner, like the kept Medal banner.',
      'In the Banner Catalog, the filter **Banner type** shows only the Medal banners or only the **Spirit parts** deals {not original}.',
      'Once you own every part of the last Spirit Blind Box, it also gives the Spirit parts that have **no other way to be obtained** here, because their original events are not back yet {not original}.',
      '## What is reconstructed',
      'The **Gold Reinstar** VIP quests (December 2017): the notice says only that the special quests gave the five Gold Reinstar parts; here two quests give them (the 6★ Moogle of the second quest is ours).',
      'The banner picture of the February 2021 Spirit Blind Box is the one of January 2021 (same title): the original picture is lost.',
      'Two tiny sparkles of the Spirit Blind Box result animation are lost and are not drawn.',
      'The **SPIRIT PART GET!** title of the result survives only in the Japanese files, with some of its pictures missing: the crown and light effects are the ones of the identical **MEDAL GET!** title, and three of its letters (I, R, T) are copied from the same letters of the title.',
      'Some Spirit parts (for example Balloon Fairies and Flying Carpet) looked blurry: their original pictures are sharp but were drawn at a smaller size and then enlarged. They are now drawn at their full size; the pictures themselves are unchanged.',
      '**18 Spirit parts whose pictures were lost are back**, among them **Elsa’s Magic, Kite, Balloon Zazu**, Goldfish, Popcorn Hat, Mickey Mask, Minnie Mask and **Olaf’s Snow Cloud**. Their pictures are {rebuilt} from the original game files: the same item’s avatar accessory kept the identical pictures, and a few small missing pieces are copies of a twin piece of the same part (the Kite tails wave through 4 poses instead of 8; the Black Heart-Shaped Hat uses the placement of the Red one); Olaf’s Snow Cloud has its small round snow dot redrawn as a plain white disc. The Elsa’s Magic VIP week now gives the part. 21 parts have lost their original names (three unknown species and six accessories): they have provisional names that start with **Mystery**.'] },
  { date: '11/03', tag: 'IMPORTANT', title: 'Draw Points',
    body: ['**Draw Points** are back. Sell (convert) the Attack Medals you do not use: each Attack Medal of **Tier 2 or higher** gives as many points as its Tier (Tier 2 gives 2 points, Tier 10 gives 10 points). Tier 1 Medals, support Medals and Trait Medals give none.',
      'Spend them in the **Draw Points Deal**: **100 points = 1 draw** of one boosted SN+ or SN++ Medal. The Draw Points Deal follows the Story like the other banners (lineups of January, February, May, September and October 2020, January and February 2021); the February 2021 lineup also has the original Skill rates of its notice.',
      'Points are earned only once your Story reaches the first Draw Points Deal (Story Quest 895, January 2020); before that, the Sell screen shows the points but none are given. They never expire.',
      'Some 2021 rewards gave Draw Points in the Presents; when they come back, they will go to the same points.',
      '## What is reconstructed',
      'The labels **Draw Points** on the Sell screen and the points held on the Draw Points Deal are written by this restoration (the original texts are lost). The original Shop data of this version called this currency "Premium Ticket": the draw button now says Draw Points.',
      'In the original game the points of the first campaign (January 2020) were removed when it ended; here every point stays {not original}.',
      'The Draw Points icon (the rainbow crystal printed on the Draw Points Deal banner) comes from the final Japanese version: the worldwide files of this version only had a gold placeholder ticket.',
      '## June 2021',
      'The **7★ Deal** and the **SN++ Deal** of February 2021 now run until the end of service (June 29, 2021), as in the original game, so they are in the Shop with the last part of the Story together with the Draw Points Deal.'] },
  // Free Deal giornaliere (gacha.isFreeDaily): una sola estrazione al giorno fra tutte, fissabili (decisione dell'utente 26-10)
  { date: '10/26', tag: 'IMPORTANT', title: 'Free Deals',
    body: ['**Free Deals** are the free banners with one draw a day, such as the anniversary and holiday draws and the VIP Free Deals. A free draw costs nothing and starts at once, without a confirmation, as in the original.',
      'All Free Deals share **one free draw a day**: when more than one is in the Shop, choose which one to draw. The draw comes back the next day {not original} (each Free Deal had its own daily draw).',
      'Free Deals from past periods can be **kept in the Shop** from the Banner Catalog like the other banners. Keeping more of them, one after another, does not add draws.',
      'In the Banner Catalog the filter **Free Deals** shows them all. VIP Free Deals also need the VIP benefit (see the VIP Draws notice).'] },
  // VIP Draw (I-134, vip-benefit.js, ricerca D:\Progetto_Restauro_KH_UX\tmp\vip\REPORT.md): decisione dell'utente
  // 26-10 = benefit dalle 10 missioni settimanali, per il resto della settimana e la successiva; da rivedere (I-164)
  { date: '10/26', tag: 'IMPORTANT', title: 'VIP Draws',
    body: ['The **VIP Draws** of the original Shop are back: 52 VIP versions of the deals from December 2018 to November 2019. A VIP Draw costs the same as the standard draw and adds the original VIP extras of its deal, such as a closer guarantee of the featured Medal or more Magic Mirrors. The **VIP Free Deals** (one free draw a day) need the VIP benefit too, as in the original.',
      'In the original game VIP Draws needed a **paid weekly pass**. Here nothing is sold: you get the **VIP benefit** by completing **all the Weekly Missions** of a week. It then lasts for the rest of that week and the whole next week {not original}.',
      'The Weekly Missions are party missions, as in the original: create or join a party (**Other › Party**) to take them on. They include Raid Bosses and Union Cross, which are both back (see their notices), so the VIP benefit can be earned; until you earn it, VIP Draws and the VIP Special Quests stay locked.',
      'When you finish the last Weekly Mission the Special quests open at once, the VIP Draws do not: **tap the padlock** of a VIP Draw, then leave the Shop and come back (or start the game again).',
      'This rule is temporary and will be reviewed when the game balance is studied again.'] },
  // chat del party di un solo giocatore (I-210, routes-chat.js, stamp-table.js)
  { date: '10/25', tag: 'INFORMATION', title: 'Party Chat',
    body: ['The **Chat** button at the top of the home screen opens your party chat again, as in the original game. You need to be in a party: create one from the Party menu.',
      'Your party has only you as a member, so the chat shows only your own messages and stickers (up to 40 characters per message, the last 1000 messages are kept). It works like a notepad for now.',
      'Stickers: 7 of the original stickers are available. The others had Japanese text drawn in them and are not shown ({rebuilt} list).'] },
  // Proud Mode (I-200, make-proud.js, docs/notes/mappe_storia.md#proud-mode): released by Story date (I-354, user 01-12,
  // proud_releases.json), AP 0 (valore finale), jewel e keyblade della wiki, condizioni coi codici del client
  { date: '12/01', tag: 'IMPORTANT', title: 'Proud Mode',
    body: ['**Proud Mode** is open: the hard version of the Story Quests, from Quest 1 to Quest 979. Tap **Proud Mode** in the Story Quests list.',
      'Released by **Story week**, as in the original: Quests 1-50 from **26 January 2017**, later ones with the original updates; then one at a time, in order.',
      'Each Proud Quest has stronger enemies, a **fixed Keyblade** (your own Keyblade of that kind, at its level) and a **condition** on which Medals may use their Special Attack. Continues are not available and Friend Medals cannot be used.',
      'If you do not have the Keyblade of a quest yet, the quest cannot be started: for example Proud Quest 216 needs Stroke of Midnight (Story Quest 595) and Proud Quest 444 needs Fairy Stars (Story Quest 683).',
      'From Proud Quest 801 all three objectives must be completed **together** in the same run.',
      '## Rewards',
      'Every 5 Proud Quests: 150 Jewels (300 from Quest 805, 600 from Quest 885). Objectives give Electrum Ore, Dark Matter, Magic Mirror, Gems, Avatar Coins and Huey, Dewey and Louie Medals.',
      'The Keyblades **Sleeping Lion**, **Counterpoint**, **Fenrir**, **Darkgnaw**, **Missing Ache** and **Diamond Dust** are the rewards of Proud Quests 3, 103, 203, 328, 378 and 428, as in the original game, and are no longer given at the start. If you already have them, you keep them.',
      '## What is reconstructed',
      'Only Quest 1 survives as an original Proud quest file. The other quests are rebuilt from the original game code (how conditions and objectives work) and from the community wiki (levels, Keyblades, conditions, objectives and rewards of each quest).',
      'Proud Quests cost **0 AP**, as at the end of the original game (at launch they cost 10).',
      'Proud Quests 891, 892 and 913 have no special attack condition: none is recorded for them.'] },
  // scheda Special (docs/superpowers/specs/2026-10-30-special-tab-design.md, sezione 9)
  { date: '10/31', tag: 'IMPORTANT', title: 'Special Quests',
    body: ['The **Special** tab of the Quests screen opens once you finish Story Quest 6.',
      '## What the tab shows',
      'The tab **follows your Story**: each part of the Story matches a period of the original game, and the tab shows the Special Quests of **one week** of that period, like the Shop (a period usually lasts several weeks: an example is in the notice «Differences from the original game»). Every **Monday** it moves to the next week; after the last week of the period it starts again from the first one.',
      'To reach the quests of later periods, go on with the Story: the catalogue says at which Story Quest each of them opens.',
      '## Padlocks and weekdays',
      'Weekday quests open on their original weekdays. On the other days they show a **padlock**.',
      '**Daily Challenge: Cid** lists **only today\'s variant**, as in the original game: VIP does not open the Cid quests of the other days.',
      'Tapping **Unlock All** or a locked banner shows a **message** about the Weekly Missions VIP, because nothing is sold. Because locked banners are shown, the Shop button "Buy discounted 3,000 Jewel pack!" lights up, and it shows the same message.',
      '## VIP',
      '**VIP** is earned by finishing all the **Weekly Missions** of a week, and it lasts for the rest of that week and the whole next week {not original} (it was a paid weekly pass).',
      '**VIP is earned with the Weekly Missions** (inside a party, see the VIP Draws notice). Until you earn it, the VIP quests stay locked, and they are most of the Special Quests.',
      'While VIP is active, every weekday quest is open on any day, with an **Available** plate, and the VIP quests are open too. A bar at the bottom of the tab shows "VIP: all Special Quests open" and the time left (the wording is ours: the original text is unknown).',
      'In the early periods these quests were **VIP-only**, as in the original game: **Daily Challenge: Cid** before **20 April 2017**, the **Skill Quests** and the Evolve, EXP & Evolve and Munny Madness quests before **25 May 2018**. Their banners show the VIP art or a red **VIP Quest** tab.',
      'The **limited VIP campaigns** of the original game return as VIP quests in the week of your Story that matches their original dates.',
      'The **recurring VIP quests** (VIP! Medal Quest, VIP! Gems, VIP! Draw Ticket, VIP! Skill and the others) **change every week** with their original rewards (some weeks had two); in the weeks whose contents are not known they show the rewards of one known week ({rebuilt}).',
      'From **21 December 2020** to **28 February 2021** the weekly VIP quests are the ones of the **original game data of 2021**: every quest of each week (two **VIP! Gems** a week, the **Holiday Draw Tickets** quests at Christmas, the **VIP! Moogle Points Quest** in February) with its original rewards and banner. One quest of the community wiki is kept that the 2021 data lacks: the **Jewels & Avatar Parts** of 21 December 2020 (Chirithy Snowman).',
      '**VIP! Skill** gives its skill medals as in the original game: a **Scrooge 6★** that carries the skill of its week at the **maximum level** (for example ATK B X Max & Lux++ at LV 20). All its skills exist in this version, so none is replaced. VIP! Skill appears **only in its original weeks** (2019 and from September 2020): in the other weeks it is not offered.',
      '## Rewards',
      'The reward of each objective is given **once**. If you clear a quest again you only get what its enemies give.',
      'The Daily Challenge: Cid quests are the exception: once every objective of all of them is complete, they **reset the following week** and you can earn their rewards again.',
      '## Special Catalog',
      'The **Special Catalog** opens from the **Game Catalog** banner, the first of the **Events** tab (its **Details**, then **Special Catalog**): the catalogue of every period. Tapping a quest in the catalogue opens the **details** of that quest (periods, objectives with their rewards, drops). This page is an addition of this server {not original}: the original game had none.',
      'The catalogue **Filters** have a **Progress** group {not original}: **Completed** shows the quests whose objectives you have all completed, **Incomplete** the others, so you can see which ones you have never finished.',
      '**Keep in Special**: you can keep **one quest** at a time. It appears under the catalogue with a KEPT banner, like the kept banner of the Shop {not original}, and keeping another one replaces it.',
      'Only quests whose **period is over** can be kept: a past week of your current period can be kept once that period has ended. A quest that the original game replaced with a later version (old EXP, Evolve and Munny Medals quests, Daily Challenge: Cid, Skill EXP, Moogle O\' Glory weekend quests) can be kept too, so players who start late can still play it {not original}. Kept weekday quests can be played on any day; kept VIP quests need VIP.',
      'Tapping the **Game Catalog** banner (Events tab) starts a **training** quest: it costs no AP and gives no Lux and no drops, and its enemies give no Munny; its three objectives give a little Munny, once. One path leads to a Shadow that clears the quest; the other leads to a training dummy that cannot be defeated, so leave it with **Give Up**. The chests on that path fill your special attack gauge, which is not kept after the quest.',
      '## Maps',
      'The rooms are the original ones, but the **enemies on the maps are placed by this restoration** ({rebuilt}), except the **Adamantite Ore Challenge**, which is on its original maps, because the original quest files are lost: their number and positions differ from the original, and some enemies are added to carry the drops. For example, the original VIP! Mirror, Mirror had two enemies; here it has more. VIP! Skill of 2019 has its two original enemies.',
      'Eleven quests, the **Evolve Medals: Power, Magic, Speed** and the **★ to 5★ Evolve Medals**, have the rooms, the enemy groups and the chests of their community wiki pages; the exact positions are placed by this restoration ({rebuilt}).',
      'The chests and the materials listed for the other original quests are **not included**, because their exact contents are not known, except the **Keyblade Materials** quests: since December 9, 2026 their maps have **material spots** with the totals of the community wiki, on positions placed by this restoration ({rebuilt}). The small picture on a quest card may show another room of the same world.',
      // I-348 part 6 (04-12-2026, user rulings): special_periods.json adamantite-* (7091, 7094-7101), weeks 7110-7146, original 2021 rows
      // on the JP maps (make-special.js donorStages, docs/notes/events.md «I-348 part 6»)
      '## Adamantite Ore Challenge | 45 original quests, one keyblade a day',
      'The **Adamantite Ore Challenge** is back: five quests for each keyblade (Lady Luck, Treasure Trove, Three Wishes, Starlight, Olympia, Divine Rose, Moogle O\' Glory, Stroke of Midnight, Fairy Stars), cleared with that keyblade equipped. They are the quests of the **original game data of 2021**, shared with their permission by the **ReLux Team**, on their **original maps** with their original enemies and drops.',
      'From **27 May** to **2 October 2016** they follow the original weekly rotation; from **3 October 2016** one keyblade a day: Monday Olympia, Tuesday Treasure Trove, Wednesday Three Wishes and (from 6 April 2017) Stroke of Midnight, Thursday Lady Luck, Friday Starlight and (from 5 October 2017) Fairy Stars, Saturday Divine Rose, Sunday Moogle O\' Glory. They end with **Ver. 2.6.0 (25 May 2018)**; after that you can keep them in Special. As in the original game, the **VIP benefit does not open them on other days**, and a Story week that straddles two original weeks shows the keyblades of both.',
      'The objectives give **Dewey 6★ Medals** (1 to 4), titles and 20 Avatar Coins, the rewards of the 2021 data: in 2016-2018 they gave **Adamantite Ore**, which has no use in this version ({not original} for those years). They cost **20 AP**, as in 2016-2018 (the 2021 data says 0).',
      'The day of **Fairy Stars** is not known: it opens on Fridays like its Keyblade Materials quest ({rebuilt}).',
      '## Not available',
      '**Mythril Madness** is not available: its materials have **no use** in this version of the game.',
      '## Other reconstructed parts',
      'The quests made to level up skills (**Skill EXP** and the VIP **Level Up Skills!**) give **1,800 skill EXP** per run to every Medal of the Keyblade: the amount is {rebuilt} from the oldest version of Skill EXP, because the values of the Growth Eggs are lost.',
      'The drop rates and some rewards of the Special Quests are {rebuilt}, because the original data is lost; a VIP campaign whose quests are not known has one quest of its theme. Rewards that do not exist in this version are replaced by the closest one or left out.',
      'Two campaign banners, **Anniversary Extravaganza: Limited VIP Boards!** and **Limited VIP Coin Skill Board!**, are {rebuilt} from in-game screenshots of their boards, because the original banners are lost.'] },
  // missioni di storia 526-979 (I-009, piano docs/superpowers/plans/2026-10-21-missioni-526-979.md, make-story-oltre.js):
  // parti ricostruite (nemici, livelli dei nemici 876-979, keyblade, 978) e tappabuchi rimasti dei mondi nuovi;
  // obiettivi (codici del client) e trofei (materiali 61-63) originali dal 21-10; aspetto Dark Road della stessa specie
  // per le famiglie senza grafica originale (make-enemy-oltre.js DR_LOOK, I-194); 21-10 sera: grafiche recuperate dagli
  // OBB 5.0.1 (recon/tools/extra_donors.tsv) e famiglie ricolorate dal gemello DR (jp_recoloured.tsv, categoria 4);
  // 23-10: downscaled copies of original art (extra_donors_dedup.tsv rule dedup-rescale, category 3; served in 240,
  // 1538, 1552); 23-10: whole dead/wait copies (extra_donors_whole.tsv): 1576/1578/1618 dead reconstructed
  { date: '10/21', tag: 'IMPORTANT', title: 'Story Quests 526-979',
    body: ['The Story now goes on after Quest 525, up to **Quest 979**, with the original maps, enemies, objectives and rewards wherever they survive. The parts that were lost are {rebuilt}, as explained below.',
      '## Quests',
      'Quest 978 "What Comes After" has no battle: it only plays its cutscenes, as in the original game.',
      '## Enemy strength',
      // I-351 / I-366 (user 02-12-2026): family clones, exact clones, allies and the 4 Masters take the whole donated row; base rows its LV 9999 knot
      'The **312 enemies and allies** of the later quests (and **Master Ira, Aced, Invi and Gula**) now fight with **their own original stats, abilities and buffs**, from the donated game data of 2021; before, most of them borrowed the stats of a similar enemy. Their HP above level 999, and that of the earlier enemies, comes from that data too, and matches the recordings of the original game.',
      'Enemy **HP above level 999** follows the original scale, measured on recordings of the original game: from Quest 851 enemies get much tougher, and the final quests reach hundreds of billions of HP (Quest 979, Ephemer & Skuld: about 650 billion). Up to level 999, and in Quests 1-525, nothing changes. Where no recording exists the HP is **estimated** from the nearest measured quests, and kept on the low side ({rebuilt}). Quest 960 is now level 1900, as in the original game.',
      'Quests 876-979: the original quest files do not say the level of each enemy (the original server gave it): every enemy fights at the original level of the quest, from the donated game data of 2021 (for example 1,200 in Quest 876, 1,500 for the boss of Quest 880), so there are no weaker enemies mixed in.',
      'The late quests were made for the strongest teams of the original game: from about Quest 900 on you need a **very strong team** (high-tier Medals with traits, a strong Keyblade and Guilt).',
      'Some enemies **absorb** the damage of one kind of Medal, as their description says (for example Gargoyle Wizard absorbs Magic Medals, Darkness absorbs Reversed Medals).',
      '## Enemy counters',
      '**Enemy counters**: from Quest 585 on, many enemies show a counter above them. A red counter goes down with each Medal you use, a blue one with each hit. At 0 the enemy interrupts your attack with a move of its own, then the counter starts again from its first value (some enemies do it only once). Counters, their values and the moves they trigger now come from the original game data of these quests: every enemy has its own original move, such as the Archers (poison, paralysis, sleep), Green Requiem and Emerald Sonata (heal all enemies), Barrier Master (raises its allies\' DEF), Warlock Step and Fortuneteller (lower your STR), Wight Knight (removes your boosts), and now also the Cy-Bugs, Flappy Bugs, Chocolate Monster and Darkness. Some enemies also act at the start of the battle or when defeated, as in the original. On bosses the counter is shown next to their HP bar: the original boss bar has no place for it, so that spot is {rebuilt} from the bar of the other enemies.',
      '## Enemy look',
      'Every enemy and every ally now shows its own original look; where pieces were missing they are completed as described above.',
      'Some enemies show their original look, but a few small graphic details that were lost (for example their **shadow**) are reconstructed from the same enemy or from a standard one.',
      'A few pieces of Trickmaster survive only at a larger size, in other game files that show the same art: they are shown as **downscaled copies** of that original art (reconstructed). The attacks of Shipwreck Shark (the water-slash arcs) and Luna Bandit, which had such copies too, are now built exactly from the original pictures (see **Enemy graphics** in the Events notice).',
      'Barrier Master, Pot Spider, Apricot Opera, Margoyle and Guard Armor Ω show again their original look, recovered from later versions of the game files or from other places where the same enemy appears (raids, cutscenes).',
      'Red Gummi Saucer, Blue Gummi Saucer and Ring-A-Ding show their original look; only their defeat animation (a puff of smoke) is {rebuilt}: for the two Gummi Saucers it comes from the Green Gummi Saucer, and Ring-A-Ding uses the standard one shared by most enemies. The defeat animations of Red Gearbit and Blue Gearbit (from the Green Gearbit, the same model) are {rebuilt} the same way. **Chill Ripper** and one **Cy-Bug**, whose defeat animations were reconstructed before, now show their own, built exactly from the original pictures.',
      'Eliminator, Emerald Sonata, Poison Archer, Paralysis Archer and Wight Knight had only part of their original graphics left: the missing pieces come from their twin enemy of Dark Road, which has the same model, with the colours matched to the surviving original pieces (**recoloured look**, reconstructed). **Blitz Spear**, recoloured the same way before, is now built exactly from the original pictures.',
      '## Allies and other characters',
      'In some quests a character fights **at your side** (Hercules, Aladdin, Mog, Phillip, Ephemer, Calhoun, Ralph, the Union leaders and other Keyblade wielders): as in the original game, they join the battle against the boss, attack after your turn and cannot be targeted. Their attacks are the original ally attacks.',
      'The allies show their original look; their original files have no hit or defeat animation, which an ally never uses, so those show the standing pose ({rebuilt}). All the Ralph allies share the same pieces, as in the original files.',
      'The characters standing in the quest maps of Quests 601-974 are back with their original look, except one character in Quests 918, 919 and 927 whose original graphics have not been found (it stays invisible).',
      'The characters you can talk to in the quest maps of Quests 541-930 (and one in Quest 151) had their lines only on the original download server, and only the Japanese version survives: they now speak an English **translation** of the Japanese line ({rebuilt}). One line comes from the original English text of the same scene and one from the community wiki.',
      '## Objectives and rewards',
      ...stopgapParagraph(storyStopgaps()),
      'Since November 22, 2026 the **first-clear rewards**, the **prize boxes** and the **enemy drops** of all story quests 1-979 are the ones of the last version of the original game (2021), shared with their permission by the **ReLux Team** and checked against the community medal farming sheet. In that version Orichalcum and Mythril were no longer given: Quest 25, for example, gives Huey and Cid Medals. Prize boxes give again their medals, and a **gold bag** is a Moogle Medal, as in the original game. A few enemies whose drop is not recorded give a material ({rebuilt}).',
      'From the same version the story quests take their final **objectives**, **names** and details: every story quest costs **0 AP**, as in the last years of the original game, and the bonus objectives (for example "Complete within 3 turns") are the ones players last saw.',
      'Quest 555 "Inside the Clock Tower Pt. 10": you face the Master of your own Union. The two objectives "Defeat the target enemy within 2 turns" can only name one Master, so they are shown as **"Complete within 2 turns"** (same reward), which every Union can complete.',
      'The Keyblades **Stroke of Midnight**, **Fairy Stars** and **Bad Guy Breaker** are the rewards of Quests 595, 683 and 880, as in the original game, and are no longer given earlier. If you already have them, you keep them.',
      '## Worlds',
      'Castle of Dreams, Enchanted Dominion and the Wreck-It Ralph worlds play their own original music, but which track each quest used is not known (reconstructed); Game Central Station has only one track, which also plays in battle. Some quests show in the Story list the picture of another room of the same world.'] },
  // speciali a danno variabile (variable-power.js, I-189): righe thethiny verbatim, righe Roboloid ricostruite
  { date: '10/21', tag: 'IMPORTANT', title: 'Variable Special Attacks',
    body: ['Special Attacks whose damage depends on a condition (for example "Inflicts more damage the higher your HP") show their **damage range** again, as in the original game: the Medal details show "x7.12 - 8.64" instead of a single value, and in battle the damage follows the condition.',
      'For 65 Special Attacks the original values are known and are used as they were. The other 642 condition-based Special Attacks of later Medals have their damage range too ({rebuilt}): the lowest and highest damage come from the community Medal list, and the way damage grows between them follows the battle formula of the original game.',
      'The conditions are: HP, HP or defense paid, turns passed, attacks in succession, gauges full or used, gauges of the previous or next Medal, enemies defeated, Lux, a single enemy left, skills triggered, slot number, party size, and poisoned, asleep or paralyzed targets.',
      'For some conditions no original attack of the same kind is known (gauges of the previous or next Medal, less Lux, skills triggered, lower slot, party size): the **curve** between the lowest and the highest damage is reconstructed from a similar condition, so the damage in between may differ a little from the original.',
      'Special Attacks that are "more powerful when critical hit" (18) deal the lowest damage normally and the highest damage on a **critical** hit.',
      'Before this change, about 100 condition-based Special Attacks dealt their highest damage every time, so they may now feel weaker when the condition is not met.'] },
  { date: '10/18', tag: 'IMPORTANT', title: 'Medal skills',
    body: ['Medal skills are reconstructed: 25 of the 163 skills use the original values, the other 138 are rebuilt from the community skill list (power and max trigger rate from the wiki, other values estimated). Some long descriptions are shortened.',
      'After each mission, the Skill EXP of the battle goes to every Medal in your deck that has a skill. The original rule is not known, so this one is {rebuilt}.',
      'Combo skills marked "& GA 0", "& GA 1" and "& GA 2" make the special attack cost 0, 1 or 2 gauges; when the skill is checked is our estimate, as no original value was found.',
      'Scrooge Medals from the **Skills to Thrill** deals and from the VIP! Skill quest come with the skill shown on their banner, at max level. Other new Scrooge Medals get a skill picked by rarity, because the original skill depended on where the Scrooge came from. Scrooges you already own keep their skill.'] },
  RULES_NOTICE,
  // always right under the rules notice (pinned 2, user 13-11), drawn as a quieter row
  { date: '10/16', tag: 'DETAILS', title: 'Differences in detail', pinned: 2,
    body: DIFFERENCES_BODY },
  { date: '10/16', tag: 'INFORMATION', title: 'Missions',
    body: ['Open the **scroll** under your avatar on the home screen to see your Beginner, Daily, Weekly and Limited Missions, then tap **Receive** to collect the rewards.',
      'Daily Missions reset every day, Weekly Missions every Monday and Limited Missions with their campaign: the time left is shown on each tab.',
      '**Weekly Missions are party missions**, as in the original: create or join a party (**Other › Party**) to take them on. Here you are your party\'s only member, so the party total is your own progress from when you create or join the party. Each pays 100 Jewels once per week (reset every Monday at 08:00 UTC). The Weekly VIP needs all of them, the Union Cross ones included.',
      'Limited campaigns come back in turn. A campaign that gives a Medal joins the rotation only once your Story reaches the date it ran in the original game (for example the "Defeat 100 enemies!" campaign with SN++ - FF7R Aerith, April 2020).',
      'Rewards that you can own only once (Medals, titles, Spirit parts) are given once: when their campaign comes back, the missions you already collected are not shown again. Missions you did not finish in time come back, and finished rewards you did not collect go to your Presents.',
      'Two **Beginner Missions** name Special Quests that ended on **May 25, 2018**: from that Story date, «Complete special quest for EXP Medals of all attributes x 5» also counts the **EXP & Evolve Medals** quests and «Day of the Weekly Quest: Get EXP Medals!» {not original}, and «Complete special quest for materials for all Keyblades x 5», which no quest can complete any more, is shown as completed: tap **Receive** {not original}.'] },
  { date: '10/20', tag: 'IMPORTANT', title: 'Spirit points and ranks',
    body: ['Spirit points of each Medal, the points needed for each Spirit rank and the multiplier of the 6th Medal slot (your Spirit\'s slot) now follow the original values (community wiki): from x1.00 at rank 1 to x3.90 at rank 17 (2,592 points). Medals give points by their Special Attack Bonus level (15 to 270), with fixed values for Event, VIP, Prime, Supernova and some special Medals (up to 360), and 20% more with at least one trait.',
      'Your Spirit rank may be lower than before: the earlier values were estimates.',
      'Medals without a Special Attack Bonus level (below 6★) give 15 points ({rebuilt}: the original value is not documented).'] },
  { date: '10/20', tag: 'IMPORTANT', title: 'Enemy attacks',
    body: ['Enemies use their **original attacks** again: power, targets, boosts and healing as in the original game. Enemies such as Poison Apple, Neoshadow, Creeper Plant or Ice Plant can **poison**, put to **sleep** or **paralyze** you again (Esuna of your Spirit cures it). Before, every enemy used one of three simple attacks, so some battles may now be harder.',
      'Every enemy attack shows its **original hit effect**. Many of these effects were incomplete in the surviving game files: since November 14, 2026 they are built exactly from the original pictures, named by the index of the enemy graphics the **ReLux Team** shared with their permission (before, those attacks showed a standard hit effect).'] },
  // I-478 (23-12): original maximum AP / cost (misc 301 / 302 + boards)
  { date: '12/23', tag: 'IMPORTANT', title: 'Maximum AP and Keyblade cost',
    body: ['Your **maximum AP** and your **maximum Keyblade cost** are now those of the original game. Until now they were too high, on every save.',
      '## What was wrong',
      'Here every level also raised AP and cost. In the original game a new level only **unlocks Avatar Boards**: AP and cost grow with the **AP** and **COST** nodes you open there.',
      'You start with **16 AP** and **38 cost**. With every Avatar Board open the maximum is **198 AP** and **223 cost**, as in recordings of the original game.',
      '## If a Keyblade is now over the limit',
      'The game starts a quest only when **every Keyblade you own** is within your maximum cost: also the ones you are not using, and also their sets **1**, **2** and **3**. If it says **Exceeds equipment cost** while the Keyblade in use is fine, look for the one over the limit in **Equipment**. Open more **COST** nodes in the **Avatar Boards**, level up its Medals with **Cid** Medals (up to 20 less cost for a 6★ or 7★ Medal), or put in Medals that cost less.'] },
  { date: '12/20', tag: 'IMPORTANT', title: 'Re-Union X app',
    body: ['The **Re-Union X app** is now available to everyone, in the **Play** section of our website (re-union-x.github.io/Re-Union-X). It sets up and runs the game on **Android phones and tablets**, or on a **PC with an Android emulator**, from your own copy of the original game.',
      'The app keeps the game up to date: tap **Play** in the app and it downloads the latest game data before the game starts. New versions of the app are posted on the same page.',
      'Your saves stay on your device: the app can keep **several saves**, start a new game from the tutorial, and **export** and **import** your saves.',
      'The app contains only our own code: no game files are distributed. Thank you to the testers who tried every version before this release!'] },
  { date: '12/11', tag: 'IMPORTANT', title: 'Dark Road',
    body: ['The **KHDR START** button of the title screen opens again. **Dark Road** is played with the content of its **final offline version (Ver. 5.0.1)**, released when the service ended: the whole story, **105 Quests** to the ending, the original tutorial and cutscenes, and the **World Battles** of **Agrabah**, **Wonderland** and **Scala ad Caelum**.',
      'The first time, Dark Road downloads its data (about **370 MB**). Newer cards, enemies, backgrounds, sounds and cutscenes that this game version did not have yet come from Ver. 5.0.1.',
      'Dark Road follows the rules of that version: you grow with the **BP** of World Battles (**Level Up** in Stats, cards and items in the **Shop** for BP, **Crafting**, the bonuses of the **Album**, **5 accessory slots**).',
      'Like Ver. 5.0.1, Dark Road has no **Draw**, **Missions**, **Events**, **Presents**, **Jewels**, **Tickets** or BP that build up over time, and the **Main Missions** between some Quests are not there: the story moves on to the next Quest. **How to Play** shows the guide of Ver. 5.0.1.',
      'Your Dark Road progress is kept in your save, like the rest of the game.'] },
  { date: '12/10', tag: 'IMPORTANT', title: 'x3 [ex tres]',
    body: ['The **x3 [ex tres]** button of the title screen opens again. **Classic Kingdom** is played as in the original game: its five games (Fishin\' Frenzy, Giantland, Musical Farmer, The Karnival Kid, The Barnyard Battle) keep your total score and your three best plays.',
      'The first time the total score of a game reaches its target, **600 Jewels** go to your Present Box, as in the original game (3,000 Jewels for the five games). The targets are the halved ones of January 2019.',
      'The **Rankings** of Classic Kingdom show only you, with your best play {not original}: this version is played alone.',
      '**Community** (rooms and chat with other players) cannot be played alone: its button shows a maintenance message {not original}.',
      'The **Limited-Time Challenge** shows its goals, but the product code of the original game (a Keyblade for KINGDOM HEARTS III on PS4 / Xbox One) is not issued: the button says it will be added in a later update {not original}.',
      'The scrolling message of the x3 screen is ours {not original}: the original messages are not known. **How to Play** shows the original help text of each game, saved by the Internet Archive; its pictures were not saved.'] },
  { date: '12/09', tag: 'INFORMATION', title: 'Moogle Shop',
    body: ['The **Moogle Shop** opens with **Ver. 3.4.0**, after **story quest 881**, as in the original game. Before that it shows "No items available."',
      'Its rows follow the **original lineups** of your story period: the September 2019 list (Medals, Gems and traits for Jewels), traits for **Munny** from October 2020, the Evolve and EXP Medals for 10 Jewels from October 2020, and the last list of February 2021 (all seven Gems, Skill Medals, Kyroo). Sales, VIP weeks and **Trait Medals** appear in their original weeks; limits reset every week.',
      'The weeks of the Moogle Shop follow the weeks of the Shop: one original week of your story period at a time.',
      'Offers that were only for **Weekly Jewels Extravaganza** or VIP buyers need the **VIP benefit** of the week (complete all the Weekly Missions), like the VIP Draws; in the weeks when players without it could buy once, they see that single offer instead. Trait Medal offers whose price is not documented use the format of the nearest known offer ({rebuilt}).',
      'After the story the last list stays open. The five traits sold for 100 Jewels from 25 February 2021 to the end of service stay at **1,000 Jewels** {not original}, and the list adds the **Universal Trait Medal** {not original}: 100 Jewels, no limit. Fused onto **any** Medal it gives a trait and one Special Attack dot, or unlocks or re-rolls the Special Attack Bonus when the dots are full. Its picture is our own.'] },
  { date: '12/09', tag: 'INFORMATION', title: 'Special Attack animations',
    body: ['Every Special Attack and every Supernova uses its **original animation**, as in the last version of the global game, and the number of hits you see is always the one written on the Medal ("Deals 13 hits" = 13 hits). The total damage does not change.',
      'Since December 9, 2026 the animations come from the game data the **ReLux Team** shared with their permission: about 900 Special Attacks that used the animation of another attack with the same number of hits, or a simple animation, now have their own (for example Marluxia B "Merciless Thorns"), and each Supernova has its own animation again.',
      'In that last version the lower levels of some older Special Attacks use the animation of their higher level, with more hits (for example "Spark Dash" deals 4 hits): the Medal text says so.',
      'Two Special Attacks, "Blooming Shine +6" and "Invoked Flame +6", keep their animation with a different effect picture, because their original effect is lost.'] },
  { date: '10/20', tag: 'INFORMATION', title: 'Spirit Tricks',
    body: ['All 22 **Tricks** of your Spirit work in battle, unlocked by Spirit rank as in the original game: Steal I-III, Blast I-V, Esuna I, HP Recovery I, Poison, Paralysis and Sleep Boost I, P/S/M Attack Boost I-II and Combo I-III. Only the highest level of each Trick is active.',
      'The original Trick data is lost: effects, ranks, charges and chances come from the community wiki, and how each Trick works in battle comes from the game itself. Some values are {rebuilt}: the "low HP" limit of Blast (25% of the enemy’s HP), the strength of Poison Boost and Sleep Boost, the ailments cured by Esuna, and how many times per battle P/S/M Attack Boost can trigger (once per turn, with no battle limit).',
      'Blast hits with a hidden attack that deals exactly its damage (10,000 to 750,000). Steal picks one enemy drop per battle (50% chance for each enemy that drops an item) and gives it x2, x3 or x4.'] },
  { date: '10/20', tag: 'INFORMATION', title: 'Login Bonus',
    body: ['The **Login Bonus** is back: log in once a day for the Daily Login Bonus (a 5-day cycle: 100, 100, 200, 200 and 300 Jewels, the amounts used from 2017 to the end of the game) and the Total Login Bonus (Jewels and titles on the original milestone days, up to day 1850). The rewards arrive in your Presents.',
      'The login day changes at **08:00 UTC**, together with the Daily Missions. In the original game it changed at 4:00 a.m. Pacific Time.',
      'Missing a day does not restart the 5-day cycle: it goes on from the day you reached (reconstructed: the original rule is not documented).',
      'Special Login Bonuses (campaigns with gifts on set dates) will come with the events.'] },
  { date: '10/19', tag: 'INFORMATION', title: 'Traits',
    body: ['Fusing two copies of the same Medal gives it a random trait, as in the original game. Copies of different rarities of the same Medal count too. One fusion gives one trait, even with several copies; Special Attack dots and the Special Attack Bonus still count every copy.',
      'When all trait slots are full you choose which trait to replace, or tap **Skip** to keep your traits. If you close the game before choosing, the choice comes back the next time you log in.',
      'The chances of each trait were never published: here **each of the 11 traits has the same chance** (reconstructed). The stronger traits added in 2020 (Extra Attack: 50% Power, Enemy DEF -70%, STR +1500, Damage in Raids +50%) are available **only from the Moogle Shop**.',
      'Evolved versions count as the same Medal: SN, SN+ and SN++ of the same character, or a Medal and its Supernova, share their Album slot and give each other traits (reconstructed from the original deals).',
      '**Trait Medals** are back: grey 6★ Medals that belong to one Medal and share its Album slot. Fused onto their Medal they give a trait and one Special Attack dot, or unlock or re-roll the Special Attack Bonus when the dots are full; fused onto other Medals they only give EXP. Their pictures are recreated in black and white from their Medal, and their EXP and sell price are those of their Medal (reconstructed).'] },
  { date: '10/20', tag: 'INFORMATION', title: 'Shop',
    body: ['The first banner in the Shop, **Banner Catalog**, cannot be drawn: tap its **Details** to see the banners and the Medals they contain. Its price is shown in **Purchased Jewels**, which cannot be bought on this server, so its draw button is greyed out and does nothing, like a deal already used up {not original}.',
      'Draws cost Jewels or Tickets earned in the game. **Draw Odds** shows the rates used by this restoration.',
      'Every **7★ Medal** you draw comes with all its dots and its **Special Attack Bonus** at the maximum, as in the original game. The 7★ Medals you already had were raised to the maximum too, once, so your **Nova** level may have gone up.',
      'Guarantees work as on the original banners: the yellow line under a banner counts down the draws left to its guaranteed Medal.',
      'When a guarantee covers too many Medals to name them all, the yellow line names the kind of Medal from the banner\'s original notice instead (for example "A SN or higher Medal is guaranteed! Draws left: 3"). This wording is written by this restoration.',
      'Every original banner is in the Banner Catalog. Banners unlock as you progress through the Story; in the original game they followed the calendar.',
      '## Weekly rotation',
      'Each part of the Story matches a period of the original calendar. A period usually lasts **several weeks** (an example is in the notice «Differences from the original game»). The Shop shows **one week** of that period at a time: every banner that ran during that week, up to 20.',
      'Every **Monday** the Shop moves to the next week; after the last week of the period it starts again from the first one, so every banner of your period comes back.',
      'When you clear enough Story Quests to reach the next period, the Shop moves to the first week of the new period. Banners of periods you have passed stay in the Banner Catalog, where you can still see their Medals and rates.',
      'Each banner\'s **Details** say whether it is in the Shop now and, if not, in how many weeks it comes back.',
      '## Seasonal banners',
      'During each of these windows of the **real calendar**, the most recent unlocked edition of that season\'s banners appears at the top of the Shop, right after the Banner Catalog (and the kept banner, if any), from the first time you log in inside the window until the first login after it ends. If no edition is unlocked yet, nothing appears.',
      'Windows (UTC):',
      ...seasonLines(),
      'When two seasons overlap, both appear: Spooky Cookies, Moogle Points and Holiday Draw Tickets are one seasonal currency, so their Deals can share the Shop. The game shows the picture of the ordinary Draw Ticket beside their price: the label «PAY WITH» on the banner, added by us, shows the ticket you really spend. **Your tickets**, at the top of the Banner Catalog (our addition), counts every kind of ticket you have: tap one to see how to get it and where to use it. A seasonal banner that is already in the week\'s rotation is not shown twice.',
      'Some rewards of November 2020 – February 2021 (Cross Boards, a few events, special login bonuses) gave **Platinum Tickets** here by mistake: they now give **Draw Tickets**, as their original banners and notices say. In the same way the special login bonuses of Halloween, December and February now give Spooky Cookies, Holiday Draw Tickets and Moogle Points, not plain Draw Tickets. Tickets you already received stay yours. In the original game these tickets were deleted when their event ended; here they **never expire** {not original}, and the login bonus texts that said so were changed.',
      '## Keep one banner in the Shop',
      'In the Banner Catalog, tap **📌 Keep in the Shop** on a banner\'s row (or in its **Details**). It then stays in the Shop every week, right after the Banner Catalog plate and above the seasonal banners, marked with a **📌 KEPT IN SHOP** badge.',
      'You can keep only banners from a period you have already passed in the Story. Daily Free Deals can be kept too (see the Free Deals notice). Other free draws and seasonal banners cannot be kept.',
      'Keep one banner at a time: keeping another replaces the first, and **Remove from the Shop** takes it out whenever you like.',
      '**Leave and re-enter the Shop** after keeping a banner to see it.',
      'The banner\'s own draw limits still apply.',
      'The Shop never shows Draw Ticket Deals and seasonal Deals (Spooky Cookies, Moogle Points, Holiday Draw Tickets) at once, because the Shop shows one ticket balance. When they clash, the seasonal banner wins, then the kept banner, then the weekly rotation; the banner that loses steps aside until the season ends.',
      '## Catalog filters',
      'The **GAME YEAR** tabs split the Banner Catalog by year, each year running from one anniversary (April 7) to the next.',
      'The **Filters** panel has three parts: **Find a Medal** (the banners where it can be drawn), **Paid with** (Jewels, Tickets and so on) and **Show** (all banners, those in the Shop now, unlocked or still locked ones).',
      'Filters only change the Catalog, never the Shop.'] },
  { date: '10/14', tag: 'INFORMATION', title: 'Supernova and Dual Meow Wow',
    body: ['Equipping a Supernova Medal lets you unleash its powerful Supernova once per quest: tap the button under the special attack gauge during your turn.',
      'To unlock or raise the Supernova of a Medal, use Evolve with five identical Dual Meow Wow Medals; the base Medal must be at its max level.'] },
];

// Readable notices (plan 2026-11-23-notices-readable, Task 3): notice-summaries.js gives each long notice 1-3 «in short» lines and
// each section a one-liner; the old lead lines move into a closed «Overview» section (nothing dropped). The Event Quests notice
// gets its numbers line from events.json.
function readableNotice(x) {
  const { SUMMARY, ONELINER } = require('./notice-summaries');
  const sum = SUMMARY[x.title];
  if (!sum) return x;
  const one = ONELINER[x.title] || {};
  const first = x.body.findIndex((l) => l.startsWith('## '));
  const lead = first < 0 ? x.body : x.body.slice(0, first), rest = first < 0 ? [] : x.body.slice(first);
  const nums = [];
  if (x.title === 'Event Quests: how they work') {
    const f = eventNoticeFacts();
    if (f) nums.push(`#= ${f.events.toLocaleString('en-US')} events · ${f.served.toLocaleString('en-US')} of ${f.quests.toLocaleString('en-US')} quests`
      + (f.coins && f.coins.boards ? ` · ${f.coins.boards} Event Boards` : ''));
  }
  const sec = (l) => { const t = l.slice(3).split(' | ')[0]; return one[t] && !l.includes(' | ') ? `## ${t} | ${one[t]}` : l; };
  return { ...x, body: [...sum, ...nums, ...(lead.length ? [`## Overview${one.Overview ? ` | ${one.Overview}` : ''}`, ...lead] : []), ...rest.map((l) => (l.startsWith('## ') ? sec(l) : l))] };
}
const NOTICES = RAW_NOTICES.map(readableNotice);
const TAG_COLOR = { 'READ FIRST': '#d4a017', DETAILS: '#7a6a3a', EVENT: '#36c9d6', CAMPAIGN: '#8a3fc4', UPDATE: '#9fb85a', IMPORTANT: '#e0405a', INFORMATION: '#3f7fd0' };

const webBase = (sessionBase) => sessionBase.replace(/^https:/, 'http:');   // https: la WebView rifiuta il certificato
const noticesUrl = (sessionBase) => `${webBase(sessionBase)}/web/notices`;

function informationList(sessionBase) {
  return { viewUrl: noticesUrl(sessionBase) };
}

function informationPopup(sessionBase) {
  return { popUpViewUrl: [noticesUrl(sessionBase)] };
}

// project site (opts.web): the notices inside a frame like the in-game Notices popup (reference\other_menu)
const WEB_CSS = '<style>body{background:#000 linear-gradient(#06121c,#0a2233);min-height:100vh;padding:24px 12px;box-sizing:border-box}'
  + '.frame{max-width:980px;margin:0 auto;border:4px solid #1d8fe0;border-radius:14px;background:#0b4f8f;padding:10px 12px 14px;'
  + 'box-shadow:0 0 0 2px #0a2f55,0 8px 30px rgba(0,0,0,.6)}'
  + '.ttl{font:bold 30px sans-serif;color:#fff;text-shadow:0 2px 0 #0a2f55;padding:4px 8px 10px}'
  + '*{box-sizing:border-box}.x{min-width:0}#list{background:#174a5c;border:2px solid #36a6e6}.det{min-height:60vh}.bar{position:sticky}'
  + '.foot{max-width:980px;margin:14px auto 0;color:#8fb3c0;font:13px sans-serif;text-align:center}.foot a{color:#5fe0f0}'
  + '@media (max-width:600px) and (min-height:481px){body{padding:12px 6px}.frame{padding:8px 6px 10px}.row{padding:10px 6px}.d{width:44px;font-size:13px}.t{width:96px;font-size:11px;margin-right:8px}.x{font-size:15px}.ttl{font-size:24px}}</style>';
const WEB_FOOT = '<div class="foot">Re-Union X &middot; a fan restoration of Kingdom Hearts Union &chi;[Cross], not affiliated with Square Enix or Disney &middot; the in-game Notices, exported from the server '
  + '&middot; <a href="https://github.com/Re-Union-X/Re-Union-X">project on GitHub</a></div>';

// Pagina /web/notices, come l'elenco originale (reference\other_menu\notices_list_yt_02.jpg: data,
// etichetta colorata, titolo, freccia rossa) e il dettaglio (notices_detail_yt_03.jpg e notices_dialog_01.jpg:
// fondo blu notte, testo spaziato, titoletti col quadratino, parole chiave in arancione, BACK blu in basso).
// Testo delle notizie: «## Titolo» = sezione (le righe sotto diventano un elenco puntato), «**parola**» = evidenziata.
// newest first, like the original list (dates are «MM/DD» of the same year); same date: the order of NOTICES
// pinned notices come first whatever their date, by rank (1 = RULES_NOTICE, 2 = Differences in detail), then newest first
const pinRank = (n) => n.pinned || Infinity;
const byDate = (list) => list.map((n, i) => [n, i])
  .sort(([a, i], [b, j]) => (pinRank(a) - pinRank(b) || 0) || b.date.localeCompare(a.date) || i - j).map(([n]) => n);

// opts.web: static copy for the project site (docs/notices/, export-notices.js): opts.notices instead of the live list,
// no timing beacon, a «Notices» frame like the in-game popup, centered, and #nN in the address opens notice N
function noticesPage(realMs = Date.now(), opts = {}) {
  const notices = byDate(opts.notices || [appUpdateNotice(), updateNotice(realMs), ...NOTICES].filter(Boolean));
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // readable notices (plan 2026-11-23-notices-readable): {not original} / {rebuilt} / {later} = small status tags
  const TAGS = { 'not original': ['no', 'NOT ORIGINAL'], rebuilt: ['rb', 'REBUILT'], later: ['la', 'LATER'] };
  const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b class="k">$1</b>')
    .replace(/(\(?)\{(not original|rebuilt|later)\}([.,;:!?)]*)/g, (_, a, k, z) => {
      const tag = `${a}<span class="tag ${TAGS[k][0]}">${TAGS[k][1]}</span>${z}`;
      return a || z ? `<span class="tg">${tag}</span>` : tag;
    });
  // «## Title | one-liner»: split at the first « | »
  const head = (line) => { const t = line.slice(3), i = t.indexOf(' | '); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 3)]; };
  // «#= 539 events · 4,092 of 4,243 quests»: the leading number of each part in gold
  const nums = (line) => `<div class="nums">${line.slice(3).split(' · ').map((x) => esc(x).replace(/^([0-9][0-9,.]*)/, '<b>$1</b>')).join(' · ')}</div>`;
  // the lines before the first «## » = the «in short» box (cards: the lead of the pinned notice); every «## » section = a closed
  // <details> with its one-liner (cards: a box of its own, as before)
  const bodyHtml = (body, cards = false) => {
    let out = '', sec = false, brief = [];
    const flushBrief = () => {
      if (!brief.length) return '';
      const h = cards ? brief.map((l) => (l.startsWith('#= ') ? nums(l) : `<p class="lead">${rich(l)}</p>`)).join('')
        : `<div class="brief">${brief.map((l) => (l.startsWith('#= ') ? nums(l) : `<p>${rich(l)}</p>`)).join('')}</div>`;
      brief = [];
      return h;
    };
    const close = () => (sec ? (cards ? '</ul></div>' : '</div></details>') : '');
    for (const line of body) {
      if (line.startsWith('## ')) {
        out += flushBrief() + close();
        const [t, one] = head(line);
        out += cards ? `<div class="card"><h3>${esc(t)}</h3><ul>`
          : `<details><summary><span>${esc(t)}</span>${one ? `<i>${esc(one)}</i>` : ''}</summary><div class="body">`;
        sec = true;
      } else if (!sec) brief.push(line);
      else out += cards ? `<li>${rich(line)}</li>` : `<p>${rich(line)}</p>`;
    }
    return out + flushBrief() + close();
  };
  const rows = notices.map((n, i) => `<a class="row${n.pinned === 1 ? ' pin' : n.pinned ? ' sub' : ''}" href="#n${i}" onclick="show(${i});return false">`
    + (n.pinned === 1 ? `<span class="d">&#9733;</span><span class="x"><span class="cap">${esc(n.tag)}</span>${esc(n.title)}</span>`
      : n.pinned ? `<span class="d">&#8627;</span><span class="x">${esc(n.title)}</span>`
        : `<span class="d">${esc(n.date)}</span><span class="t" style="background:${TAG_COLOR[n.tag] || '#3f7fd0'}">${esc(n.tag)}</span><span class="x">${esc(n.title)}</span>`)
    + '<span class="a"></span></a>').join('');
  // #<slug of the title> in the address opens that notice (e.g. /web/notices#raid-bosses from the raid notice pages, raid-pages.js
  // ruleBox); its BACK then goes back to the page that linked it
  const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const details = notices.map((n, i) => `<div class="det${n.pinned === 1 ? ' pin' : n.pinned ? ' compact' : ''}" id="d${i}" data-s="${slug(n.title)}"${n.alias ? ` data-a="${esc(n.alias)}"` : ''}><div class="meta"><span class="t" style="background:${TAG_COLOR[n.tag] || '#3f7fd0'}">${esc(n.tag)}</span>`
    + `<span class="d">${n.pinned ? '' : esc(n.date)}</span></div><h2>${esc(n.title)}</h2>${bodyHtml(n.body, Boolean(n.pinned))}`
    + '<div class="bar"><a class="back" href="#" onclick="show(-1);return false">BACK<span></span></a></div></div>').join('');
  return '<!doctype html><html><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>body{margin:0;background:#174a5c;color:#fff;font:18px sans-serif;letter-spacing:.3px}'
    + '.row{display:flex;align-items:center;padding:12px 10px;border-bottom:2px dotted #8fb3c0;color:#fff;text-decoration:none}'
    + '.row:active{background:#1f5d72}.d{width:62px}'
    + '.t{display:inline-block;width:124px;text-align:center;font-size:14px;padding:5px 0;margin-right:12px;border-radius:3px;'
    + 'box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -2px 0 rgba(0,0,0,.18)}'
    + '.x{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.a{margin-left:10px;width:0;height:0;border-style:solid;border-width:8px 0 8px 13px;border-color:transparent transparent transparent #e8242c}'
    + '.det{display:none;min-height:100vh;box-sizing:border-box;background:#0d3350;padding:14px 22px 96px;line-height:1.85}'
    + '.meta{display:flex;align-items:center;color:#9fc3d6;font-size:15px}.meta .t{width:auto;padding:3px 12px;color:#fff}'
    + 'h2{color:#5fe0f0;font-size:21px;margin:10px 0 14px;padding-bottom:8px;border-bottom:2px solid #1e5f80}'
    + 'h2:before,h3:before{content:"";display:inline-block;width:14px;height:14px;background:#2fd0e8;margin-right:10px;vertical-align:1px}'
    + 'h3{color:#5fe0f0;font-size:18px;margin:22px 0 6px}p{color:#eef4f7;margin:0 0 14px}'
    + 'ul{margin:0 0 6px;padding:0 0 0 4px;list-style:none}li{position:relative;padding:6px 0 6px 22px;border-bottom:1px solid #1a4a68;color:#eef4f7}'
    + 'li:before{content:"";position:absolute;left:4px;top:19px;width:7px;height:7px;border-radius:50%;background:#2fd0e8}'
    + '.k{color:#ffae3b;font-weight:bold}'
    // readable notices (mockup v2): «in short» box, closed sections with a one-liner, status tags
    + '.brief{background:#123f5e;border-left:4px solid #ffd65a;border-radius:4px;padding:8px 12px;margin:0 0 12px;line-height:1.5}'
    + '.brief p{margin:0 0 4px}.brief p:last-child{margin:0}.nums{color:#9fc3d6;font-size:15px;margin-top:6px}.nums b{color:#ffd65a;font-size:17px}'
    + 'details{border-bottom:1px solid #1a4a68}summary{list-style:none;display:flex;align-items:center;padding:10px 2px;color:#5fe0f0;font-weight:bold;line-height:1.3}'
    + 'summary::-webkit-details-marker{display:none}summary:before{content:"";flex:none;border-style:solid;border-width:6px 0 6px 9px;'
    + 'border-color:transparent transparent transparent #2fd0e8;margin-right:8px}details[open] summary:before{transform:rotate(90deg)}'
    + 'summary span{flex:1}summary i{margin-left:8px;font-style:normal;font-weight:normal;color:#9fc3d6;font-size:14px;text-align:right;max-width:45%}'
    + '.body{padding:0 2px 8px 17px;line-height:1.55}.body p{margin:0 0 8px}'
    + '.tg{white-space:nowrap}' // a tag and its punctuation on one line (rich)
    + '.tag{display:inline-block;font-size:11px;font-weight:bold;color:#fff;padding:0 5px;border-radius:3px;vertical-align:1px;line-height:17px;letter-spacing:.5px}'
    + '.tag.no{background:#8a4fc2}.tag.rb{background:#d07a12}.tag.la{background:#5c6b75}'
    // pinned notice: gold row at the top of the list, its page as cards
    + '.row.pin{background:linear-gradient(#a8740a,#7a5205);border:2px solid #ffd65a;border-radius:10px;margin:6px 6px 0;'
    + 'padding:12px 10px;box-shadow:0 0 12px rgba(255,200,60,.4),inset 0 1px 0 rgba(255,255,255,.3)}'
    + '.row.pin .d{flex:none;width:44px;color:#ffe680;font-size:28px;text-align:center;text-shadow:0 1px 2px #000}'
    + '.row.pin .x{font-size:21px;font-weight:bold;color:#fff;text-shadow:0 2px 0 #3a2600,0 0 6px rgba(0,0,0,.6)}'
    + '.cap{display:block;font-size:12px;font-weight:bold;letter-spacing:3px;color:#ffe680;text-shadow:none;margin-bottom:2px}'
    + '.row.pin .a{border-color:transparent transparent transparent #ffe680}'
    + '.row.sub{margin:0 6px 10px 26px;padding:8px 10px;border:1px solid #b8860b;border-top:0;border-radius:0 0 10px 10px;background:#204b58}'
    + '.row.sub .d{flex:none;width:28px;color:#ffd65a;font-size:18px;text-align:center}'
    + '.row.sub .x{font-size:16px;color:#f3e6b8}'
    + '.row.sub .a{border-color:transparent transparent transparent #d4a017}' // secondary gold arrow (user 13-11)
    + '.row.pin .x,.row.sub .x{white-space:normal;overflow:visible;line-height:1.25}'
    + '@media (max-width:600px) and (min-height:481px){.row.pin .x{font-size:19px}.row.pin .d{width:34px;font-size:24px}}'
    + '.det.pin h2{color:#ffd65a;border-bottom-color:#b8860b}.det.pin h2:before{background:#ffd65a}'
    + '.lead{background:#123f5e;border-left:4px solid #ffd65a;padding:10px 14px;border-radius:4px}'
    + '.card{background:#0f3d5c;border:1px solid #2a76a0;border-radius:10px;padding:2px 14px 6px;margin:0 0 14px;box-shadow:0 2px 6px rgba(0,0,0,.35)}'
    + '.card h3{margin:12px 0 4px}.card h3:before{display:none}.card li:last-child{border-bottom:0}'
    + '.compact{font-size:16px;line-height:1.5}.compact h2{font-size:20px}.compact .card{padding:0 12px 4px;margin-bottom:10px}'
    + '.compact .card h3{font-size:17px;margin:10px 0 2px}.compact li{padding:5px 0 5px 18px}.compact li:before{top:13px;width:6px;height:6px}'
    + '.bar{position:fixed;left:0;right:0;bottom:0;padding:10px 16px;background:linear-gradient(rgba(6,26,42,0),rgba(6,26,42,.92) 35%)}'
    + '.back{display:inline-block;padding:7px 26px 8px;border-radius:10px;border:2px solid #9fd4ff;color:#fff;text-decoration:none;'
    + 'font:italic bold 20px sans-serif;letter-spacing:1px;background:linear-gradient(#5aa8ff,#2556c8 55%,#1b3f9c);'
    + 'box-shadow:0 2px 0 #0b2a66,inset 0 1px 0 rgba(255,255,255,.5);text-shadow:0 1px 2px #0a2a6a}.back span{display:inline-block;margin-left:12px;width:14px;height:9px;border:3px solid #fff;border-left:0;border-radius:0 8px 8px 0;vertical-align:1px;position:relative}.back span:after{content:"";position:absolute;left:-7px;bottom:-8px;border-style:solid;border-width:6px 9px 6px 0;border-color:transparent #fff transparent transparent}</style>'
    + (opts.web ? WEB_CSS : '')
    + '<script>var KXH=0;function show(i){if(i<0&&KXH&&history.length>1){KXH=0;history.back();return}document.getElementById("list").style.display=i<0?"block":"none";'
    + 'for(var k=0;k<' + notices.length + ';k++)document.getElementById("d"+k).style.display=k===i?"block":"none";'
    + (opts.web ? 'history.replaceState(null,"",i<0?location.pathname:"#n"+i);' : '')
    + 'window.scrollTo(0,0)}'
    + (opts.web ? 'window.addEventListener("load",function(){var m=/^#n([0-9]+)$/.exec(location.hash);if(m)show(+m[1])});' : '')
    + 'window.addEventListener("load",function(){var h=location.hash.slice(1),k;if(!h||/^n[0-9]+$/.test(h))return;'
    + 'for(k=0;k<' + notices.length + ';k++){var e=document.getElementById("d"+k);if(e.getAttribute("data-s")===h||e.getAttribute("data-a")===h){KXH=1;show(k);return}}});'
    // avvisa il server appena disegnata (tempi del popup al primo avvio, server.js noticesshown)
    // tempi delle fasi misurati dalla WebView (risposta, DOM pronto, primo disegno, load), in ms dall'inizio della navigazione
    + (opts.web ? '' : 'window.addEventListener("load",function(){requestAnimationFrame(function(){var t=performance.timing,n=t.navigationStart,'
    + 'p=(performance.getEntriesByType&&performance.getEntriesByType("paint"))||[],fp=p.length?Math.round(p[0].startTime):-1;'
    + 'new Image().src="/web/notices/shown?resp="+(t.responseEnd-n)+"&dom="+(t.domContentLoadedEventEnd-n)+"&paint="+fp+"&load="+(t.loadEventStart-n)+"&now="+Math.round(performance.now())})})')
    + '</script></head><body>'
    + (opts.web ? `<div class="frame"><div class="ttl">Notices</div><div id="list">${rows}</div>${details}</div>${WEB_FOOT}` : `<div id="list">${rows}</div>${details}`)
    + '</body></html>';
}

// owned: medaglie possedute [{medalId, guiltFactor}]; medalRows: tabella master medal;
// maxGuilt(tier) -> fattore massimo del tier (medal-guilt.js GUILT_RANGES). Le boosted (groupId = normale,
// medal-boost.js) non sono voci dell'album: la riga si trova per id, la copia conta per la normale. Le Trait Medal
// (type 9) condividono la cella della loro medaglia (notice 38128): non sono voci e non sbloccano la cella
function albumData(owned, medalRows, maxGuilt) {
  const byId = new Map(medalRows.map((r) => [r.medalId, r]));
  const best = new Map();
  for (const m of owned) {
    const row = byId.get(m.medalId);
    if (!row || m.medalId === 1 || row.type === 9 || m.medalId === 9000999) continue; // 9000999: universal Trait Medal (I-164)
    const f = m.guiltFactor || 0;
    const top = maxGuilt(row.guiltValue || 0);
    const st = f <= 0 ? 0 : top && f >= top ? 2 : 1;
    const id = isBoosted(row) ? row.groupId : m.medalId;
    best.set(id, Math.max(best.get(id) ?? 0, st));
  }
  return {
    userAlbum: {
      albumMedals: [...best].sort((a, b) => a[0] - b[0]).map(([medalId, guiltStatus]) => ({ medalId, guiltStatus })),
      allMedalCount: medalRows.filter((r) => r.medalId !== 1 && !isBoosted(r) && r.type !== 9 && r.medalId !== 9000999).length,
    },
  };
}

module.exports = { NOTICES, appUpdateNotice, versionLess, monthOfKey, byDate, boosterFacts, updateBody, noticesUrl, informationList, informationPopup, noticesPage, albumData, raidNoticeFacts, raidNoticeLines, raidJpLines, eventNoticeFacts, eventChallengeLines, eventHscLines, swiftNoticeFacts, eventSwiftLines, eventOrgxiiiLines, avatarNoticeFacts, avatarBoardLines, eventBoosterLines, bonusTimeFacts, bonusTimeLines, loginSpecialFacts, loginSpecialLines, luxBoostLines, eventHoleFacts, eventHoleLines, multiNoticeFacts, multiStageLine, multiFirstLine, multiBoardFacts, multiAttachedLine };
