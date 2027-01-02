#!/usr/bin/env node
// Master rows and index of the event quests (Events Part 1, plan docs/superpowers/plans/2026-11-06-events-part1-framework.md
// Task 3, spec docs/superpowers/specs/2026-11-06-events-design.md, client facts docs/notes/events.md). Same shape as make-raid.js.
// Inputs:
// - server/event_config.json (versioned, ours): id bases, eventCategory / eventType of our rows, serve {censusIds, types} (what is built; Part 2: GEM), reasonText (why a record or quest is not built),
//   labelPhrases (reconstruction notes of the records -> label id) and reconstructedWhy (the text of every label);
// - the event quest records (private, path in KHUX_EVENT_SRC: a file or a folder of *.json, readRecords; never copied into the repo): [{censusId, name, start, end, type,
//   notices, evStage: [donor rows], quests: [{stageId, name, worldId, room, level, ap, addLevel, targets, objectives, combined,
//   firstClear, drops, enemies: [{id, level, label, ...}], restrictions, drama, map: {key, stageBinId, status}, window, label}]}].
// Rules:
// - one evStage row per ORIGINAL donor evStage row of the record with a served quest (Part 2 Task 5; a record without donor rows:
//   one row): own id (allocateRows), card (/web/event/img/v<N>/<its id>.png, from the donor bannerKey: make_event_banners.py),
//   dates (index entry `rows`) and quests (quest -> row by its evStageId or the row's stage range); parentEventStageId stays 0 on
//   our rows (the donor value is in the index row only). eventCategory of the config (2, proven by the raids); eventType = the
//   donor row's (1 or 3), the config eventType (1) when the donor row has none (the entry keeps the record-level value). Never 2: on the client eventType 2 is the
//   raid mode and adds the «Raid Boards» button to the quest list, which original non-raid events never had (bench 07-11,
//   reference/event_quest_screen); the value is written in the entry (eventType) for /stage/event. stageId capped at EVSTAGE_MAX_STAGES with the range (make-raid evStageRow);
// - one stage row per served quest: copy of a story row of the quest's world (make-raid storyRefs), stageKind 2, the record's
//   cost, restrictions and objectives, stageBinId = the record's map key (the client loads mappoi_stg<stageBinId>), raidBoss 0,
//   no first-clear item unless the record has one, scenes off (label dramaOff: their files are not checked yet; event_config.json
//   sceneDramas serves a quest's own scenes once their files are in the resources, I-348 part 1; wwScenes serves a quest's own
//   before and after scenes with their original types when the worldwide resources serve every one of them, I-375);
// - enemies are never substituted: a quest with an enemy (enemies, targets, an objective on an enemy id) not in the master
//   `enemy` table is not built, and stays listed in the entry as «not served yet» with the ids; a rerun builds it once the
//   enemy lands. A record with no served quest has no evStage row (entry available false);
// - a record whose quest is a raid or Special stage (our ranges 970000-989999, a stageKind 2 row of the master on the same map
//   key, an Eggcognito target) is skipped with a reason: make-raid / make-special serve it;
// - short windows (a donor evStage row under shortWindowHours) open for their whole original Pacific day: entry `days`, label
//   wholeDay (not original). Every row of a record marked `shortWindow` (the Surprise events: one donor row of the whole day, and
//   every WW notice gave that whole Pacific day) is open on the day it starts: entry `days` and oneDay, original (no label);
// - Surprise events share their map key (741710 / 743840) between `shortWindow` records, each with its own stage row; and the
//   community-goal bonus of an event (private community_bonus.json, KHUX_EVENT_BONUS) goes into entry.communityBonus.
// Ids come from server/event_ids.json (versioned, append-only, as raid_ids.json): rows {censusId: r}, entries
// {"<censusId>/+<offset of its donor stage id from the record's anchor>": n}, checks {censusId: {keys, hash}}; evStage = evStageBase + r,
// stage = stageBase + n. The anchor (a donor stage id per record, frozen at its first numbering) lives in the private sidecar
// event_anchors.json next to the records (KHUX_EVENT_SRC folder), never in the repo. Every record read is numbered, whatever the
// filter says; a record that disappears keeps its numbers; a repeated number, a numbered record without anchor or a record whose
// keys no longer cover its stored ones stops the run.
// Output (own rows dropped first, the previous run's list is events.json `own`; anything else in our ranges stops the run):
// stage, evStage (with the Event Catalog banner catalogEvStage, Task 5); game_data/events.json {entries, reasons, catalog?, own};
// game_data/event_maps.json (every candidate stage, for recon/tools/import_event_stages.py: the original JP maps), reward rows of the
// served maps (original drops) and their POI merged into game_data/stage_poi.json (map import report: MAPS_DIR, see loadMaps). An event row has detailUrl /web/event/notice/<evStageId> when its record names a notice.
// Event Boards (Events Part 3 Task 4): KHUX_EVENT_BOARDS = the private board sets (board_sets.json {sets: [{setKey, censusIds, boards}]}):
// the type-4 rows of event-boards.js (ids event_ids.json `boards`) are appended to sphere / sphereArray / sphereMasu for the sets
// handed out: a set with at least one built board and a member entry (census id in its censusIds) with a served quest. Such an
// entry gets boardSet = its set and eventType config.boardEventType (1: the Event Boards button); every other entry boardSet null
// and a donor 1 served as config.eventType (3). A member of a set not handed out gets the label boardsLater (no board built: its
// rewards do not exist here yet) or noCoinSource (boards, but no quest of the set is served). events.json boardSets {[setKey]:
// {boardIds, chains, censusIds}} lists the sets handed out (server: Part 3 Task 5).
// Org XIII events (Part 5 Task 3, plan docs/superpowers/plans/2026-11-10-events-part5-orgxiii.md): a quest with map.source
// 'generate' gets its own generated map (genMapOf: stageBinId = its own stage id, game_data/event_gen_maps.json for
// recon/tools/gen_story_maps.py config key `events`, label wikiRoom; served once the generated-maps report lists it), 'jpTwin' a JP
// 4.3.1 map of the same quest (label jpTwinMap; levelShifted with map.levelShifted, served once the import applied the shift); an
// objective with code null holds its quest (objectiveUnmapped); scheduleLineOf records get no row (scheduleLine); datesOf dates
// another record (applyDatesOf); reward types 18 / 19 are paid as avatar parts (rewardTypeAliases); unionQuests mark the Union of
// a quest (index quest `union`); stagesOf lists another record's built quests on this record's card; a record's completionReward
// joins the bonus list (mergeCompletion, per Union with questUnion); catalogName renames the Event Catalog row.
// KIND (I-359): each Event Quests entry gets `kind` (event-kinds.js name rules, then event_config.json kindOverrides); patch stops on
// an Event Quests entry of the Event Catalog with none.
// Music (13-11-2026): the copied story row carries the music of its world; the original music of an event quest (the donor stage
// row's bgmField / bgmBattle / bgmBoss, which the client plays as audio/<id>.akb) replaces it: q.bgm {field, battle, boss} of the
// record, else the private overlay event_bgm.json (opts.bgm / KHUX_EVENT_BGM / next to community_bonus.json) {quests: {"<donor
// stage id>": {bgm: [field, battle, boss]}}} by the quest's stageId (or donorStageOfLaterRun); neither: the story row's music.
// Quest-list thumbnail (I-316, user 25-11): the copied story row's thumbId shows a room of the world, not the quest's map. It becomes
// the icon of the room the quest starts in (stage_select_ico_<worldId>_<thumbId>, make-story-oltre.js thumbForRoom): the first room
// of the imported map (report.json rooms[0], part 00) or the folder of the generated map (gen_report.json `folder`), only when that
// icon is served (opts.thumbs, make-story-oltre.js readThumbs; none -> the story row's thumbId, as before), as make-special (I-313).
// High Score Challenges (Part 8 Task 6, type config.hsc.type): evStage rows eventCategory 4, the master tables ranking,
// rankingReward, evScoreReward, evMedalList and the index entry.hsc block (see hscPrepare / hscRows below).
// Wired in make-game-tables.js after make-raid. KHUX_EVENTS=0 turns it off; without KHUX_EVENT_SRC it warns and writes nothing.
//
//   node server/make-events.js [master folder]
'use strict';
const timeWindows = require('./event-time-windows');
const hscScore = require('./hsc-score');

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { evStageRow, storyRefs } = require('./make-raid');
const eventBoards = require('./event-boards');
const { kindOf } = require('./event-kinds');
const { withoutMythril } = require('./mythril'); // I-587
const { ourReward } = require('./ticket-codes'); // I-595

const STAGE_KIND = 2;
// raid and Special stage ids (make-special.js 970000-979999, make-raid.js 980000-989999) and the raid target Eggcognito
const RAID_SPECIAL = [970000, 989999], EGGCOGNITO = 100;
const NOT_SERVED = 'not served yet';
// labels this generator sets (the record labels come through labelPhrases)
const GENERATED_LABELS = ['boardArt', 'boosterEffect', 'wholeDay', 'communityBonus', 'completionReward', 'dramaOff', 'eventCoins', 'wwEnemy', 'wikiAp', 'boardsLater', 'noCoinSource', 'boosterLater', 'noBoardSet', 'quizBoard',
  'quizBoardFootage', 'quizBoardScreenshot', 'wikiRoom', 'dropsCalibrated', 'coinDropsRebuilt', 'originalDrops', 'jpTwinMap', 'levelShifted', 'mapPartShared', 'mapHeaderRebuilt', 'roomTilesRebuilt', 'mapPartRebuilt', 'mapPartNearest', 'seriesLayoutTwin', 'jpReplayLayoutTwin', 'wikiAreas',
  'hscThresholds', 'damageContest', 'chanceSpawns', 'materialSpots', 'raidSummonLater', 'openWindowsReconstructed', 'openAllDay', 'bonusHoursFactor', 'bonusHoursLater',
  'sceneScreenshot', 'timeThresholds', 'sceneTranscript', 'sceneWwText', 'sceneFootage', 'sceneLwfTranscript'];
// the labels a sceneDramas entry may give its quest (I-348 part 1): the original scene's picture taken from a screenshot of the
// original worldwide game (sceneScreenshot)
const SCENE_LABELS = ['sceneScreenshot'];
// the label a wwScenes entry may give its quest (I-375 event scenes, 02-12-2026): the scene's text boxes in English from the
// transcript of the worldwide game (khuxwiki), its script and pictures from the Japanese data (sceneTranscript); I-375c: the
// original worldwide text files recovered from the 2018 WW download container, the script (identical) and some portraits from
// the Japanese data (sceneWwText); I-375 The Hidden Menace: the JP board script with its picture's board replaced by the board of
// footage of the worldwide game, fitted to the screen (sceneFootage, event_scenes.json "footage")
// I-375e (03-12-2026): a JP-only lwf cutscene (event_lwf_scenes.py) with the English lines of the khuxwiki transcript, the words
// drawn in it rebuilt in English (sceneLwfTranscript)
const WW_SCENE_LABELS = ['sceneTranscript', 'sceneWwText', 'sceneFootage', 'sceneLwfTranscript'];
// the labels a quizDramas entry may give its board (Part 4 Task 6): rebuilt from the khuxwiki text (quizBoard, the default of
// reconstructed true), redrawn from footage of the original (quizBoardFootage), taken from a screenshot of the original
// (quizBoardScreenshot)
const QUIZ_BOARD_LABELS = ['quizBoard', 'quizBoardFootage', 'quizBoardScreenshot'];
// reason of a record or quest not built (Events Part 2): text in event_config.json reasonText. Part 4 Task 4: boosterOnly (every
// reward a Booster), rewardTypeUnknown (a reward type not in payableTypes / payableDropTypes), quizTextMissing (a quiz quest whose
// board drama is not listed in quizDramas), objectiveMismatch (the private record's khuxwiki objective text contradicts the donor
// code: held, Task 1 ruling), notice (an information notice of the records, noQuests 'notice': no row, no catalogue row).
// Part 5 Task 3: objectiveUnmapped (an objective known only as text, code null: held, never a stopgap code; plan Global
// Constraints «Nothing half-served»), scheduleLine (a second notice of an event, scheduleLineOf: no row, no card, no catalogue row).
// Part 7 Task 5: avatarBoards (a BOARD entry of the avatar board records: boards only, no quest, avatarCatalog)
const REASONS = ['shared', 'board', 'coin', 'undated', 'wikiEmpty', 'rewardItemMissing', 'notSelected',
  'enemyMissing', 'mapUnusable', 'mapKeyUsed', 'rewardRowsMissing', 'rewardRowTooLong', 'raidSpecial', 'worldMismatch',
  'boosterOnly', 'rewardTypeUnknown', 'quizTextMissing', 'objectiveMismatch', 'notice', 'objectiveUnmapped', 'scheduleLine', 'enemyAmbiguous', 'avatarBoards',
  // Part 8 Task 6: a High Score Challenge with no quest / an unmapped reward (the private builder) or no score thresholds yet
  'hscNoQuest', 'hscRewardUnmapped', 'hscNoThresholds'];
// flags the private builder writes in a quest label (Task 1): this generator decides them itself (payableTypes, quizDramas,
// objectiveMismatch), so they carry no label of their own. objectiveResolved (I-251): a note, the donor objective is served as recorded
const RECORD_FLAGS = ['boosterLater', 'boosterOnly', 'quizTextMissing', 'rewardTypeUnknown', 'objectiveMismatch', 'objectiveResolved'];
// Union ids of the client (userDetail.unionId 1-5, docs/notes/mappe_storia.md Q555: Ursus 1, Anguis 2, Unicornis 3, Vulpes 4,
// Leopardus 5): the Union quests of a record (unionQuests {quest name: {Union: donor stage id}}, The Keyblade War part 3)
const UNION_IDS = Object.freeze({ Ursus: 1, Anguis: 2, Unicornis: 3, Vulpes: 4, Leopardus: 5 });
const unionIdOf = (name, where) => { const u = UNION_IDS[name]; if (!u) throw new Error(`events: ${where}: unknown Union «${name}»`); return u; };
// Generated maps (Part 5 Task 3, plan call 1): enemies per group at most, as make-special.js GROUP_MAX
const GEN_GROUP_MAX = 5;
const COIN_TYPE = 15, BOOSTER_TYPE = 34;
const DAY = 86400000;
const PT_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
const ptDate = (ms) => PT_DATE.format(new Date(ms));
// donor times are UTC («2019-04-01 07:00:00» = midnight Pacific in summer)
const utcMs = (t) => {
  const ms = Date.parse(`${String(t).trim().replace(' ', 'T')}Z`);
  if (!Number.isFinite(ms)) throw new Error(`events: time «${t}» not understood`);
  return ms;
};
// Pacific days a window touches, first to last
function daysOf([from, to]) {
  const out = [], a = ptDate(utcMs(from)), b = ptDate(utcMs(to));
  for (let d = Date.parse(`${a}T12:00:00Z`); ; d += DAY) {
    const day = new Date(d).toISOString().slice(0, 10);
    out.push(day);
    if (day >= b) break;
  }
  return out;
}
const isShort = ([from, to], hours) => utcMs(to) - utcMs(from) < hours * 3600000;
// A donor row of a short-window event (Part 4 Task 7): a window under shortWindowHours, or any row of a record marked
// `shortWindow` (the Surprise events: every WW notice gave one whole Pacific day, «12:00 a.m. to 11:59 p.m. (PT)», and the donor
// master keeps that one row of the day). Such a row is open on the Pacific days of its window; a long row of a shortWindow record
// on the day it starts only (a 24 h row from 08:00 UTC starts at 01:00 Pacific in summer and would touch the next day).
const shortWindowRow = (rec, r, hours) => !!(r && r.startTime && r.endTime && (isShort([r.startTime, r.endTime], hours) || rec.shortWindow));
const shortDaysOf = (r, hours) => (isShort([r.startTime, r.endTime], hours) ? daysOf([r.startTime, r.endTime]) : [ptDate(utcMs(r.startTime))]);

// Label ids of a record label («original; enemies missing: 2; donor kept; wiki is the 2018 run»): every phrase of labelPhrases;
// «original» and «enemies missing: N» (the master check decides that) carry none; anything else stops the run.
function labelIds(text, phrases) {
  let rest = String(text || '');
  const out = [];
  for (const p of Object.keys(phrases || {}).sort((a, b) => b.length - a.length)) {
    if (rest.includes(p)) { out.push(phrases[p]); rest = rest.split(p).join(';'); }
  }
  for (const f of RECORD_FLAGS) rest = rest.split(f).join(';');
  const left = rest.replace(/\boriginal\b/g, ';').replace(/enemies missing: \d+/g, ';').split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  if (left.length) throw new Error(`events: quest label «${left.join('; ')}» has no labelPhrases entry in event_config.json`);
  return out;
}

// Labels of an imported map restored beyond its own files (Events Part 5, user decision 6, 10-11-2026), for the Notices:
//   * a part or STG filled from its JP dedup-stub source (import report partSources): an exact byte copy of the data the game shared
//     (reconstructed false) -> mapPartShared (original data); a nearest candidate (reconstructed true) -> partSourceLabels[basis]
//     of event_config.json, default mapPartRebuilt;
//   * a room of the map that the room build completed with rebuilt tiles (event_config.json rebuiltRooms {room: label}).
function mapRestoreLabels(st, config) {
  const out = [];
  const add = (l) => { if (l && !out.includes(l)) out.push(l); };
  for (const v of Object.values((st && st.partSources) || {})) add(v.reconstructed ? ((config.partSourceLabels || {})[v.basis] || 'mapPartRebuilt') : 'mapPartShared');
  for (const rm of (st && st.rooms) || []) add((config.rebuiltRooms || {})[rm]);
  return out;
}

// An id range that cannot hold the numbers of this run stops it, with the range and the count (Part 4 Task 4)
function checkRoom(map, what, base, max) {
  const top = Math.max(0, ...Object.values(map));
  if (top > max - base) throw new Error(`events: ${what} id range ${base}-${max} overflows: ${top} numbers needed, ${max - base} available`);
}
function checkNumbers(map, what, max) {
  const seen = new Map();
  for (const [k, v] of Object.entries(map)) {
    if (!Number.isInteger(v) || v < 1 || v > max) throw new Error(`events: event_ids.json: ${what} ${k} has number ${v}, outside 1-${max}`);
    if (seen.has(v)) throw new Error(`events: event_ids.json: ${what} number ${v} repeats (${seen.get(v)}, ${k})`);
    seen.set(v, k);
  }
}
// Key of a quest in event_ids.json: its offset from the record's ANCHOR, a donor stage id frozen on the record's first numbering
// in the private sidecar event_anchors.json (next to the records, never in the repo): «EV-0001/+3», «/-2» for a quest below
// the anchor. The public file holds no donor stage id (docs/notes/events.md: per-stage ids stay private), and a quest added or
// removed later never shifts the other keys. A quest with no donor stage id: «/w<position>».
const hasStage = (q) => Number.isInteger(q.stageId);
function questKey(rec, q, anchor) {
  if (!hasStage(q)) return `${rec.censusId}/w${(rec.quests || []).indexOf(q) + 1}`;
  const d = q.stageId - anchor;
  return `${rec.censusId}/${d < 0 ? '-' : '+'}${Math.abs(d)}`;
}
// event_ids.json `checks`: per census row the number of keys and a hash of the sorted keys (offsets only, no donor id)
const keysHash = (keys) => crypto.createHash('sha256').update([...keys].sort().join('\n')).digest('hex').slice(0, 12);
// Copy of ids with a number for every record and quest read (append-only), and the anchors with the new records' added.
// Stops when a numbered record has no anchor (sidecar lost: re-anchoring could hand old numbers to other quests) or when the
// keys of a numbered record no longer include every stored key (anchor changed, or a quest gone from the record).
function allocateIds(records, ids, config, anchors = {}) {
  const out = { ...(ids || {}), rows: { ...((ids || {}).rows || {}) }, subRows: { ...((ids || {}).subRows || {}) }, entries: { ...((ids || {}).entries || {}) },
    checks: { ...((ids || {}).checks || {}) } };
  const outAnchors = { ...(anchors || {}) };
  const maxRow = config.evStageMax - config.evStageBase, maxEntry = config.stageMax - config.stageBase;
  checkNumbers({ ...out.rows, ...out.subRows }, 'row', maxRow);
  checkNumbers(out.entries, 'entry', maxEntry);
  let nextRow = Math.max(0, ...Object.values(out.rows), ...Object.values(out.subRows)) + 1, nextEntry = Math.max(0, ...Object.values(out.entries)) + 1;
  for (const rec of records) {
    if (!rec.censusId) throw new Error('events: a record has no censusId');
    const prefix = `${rec.censusId}/`;
    const stored = Object.keys(out.entries).filter((k) => k.startsWith(prefix));
    const donorIds = (rec.quests || []).filter(hasStage).map((q) => q.stageId);
    if (!(rec.censusId in outAnchors) && donorIds.length) {
      if (stored.some((k) => !/\/w\d+$/.test(k))) {
        throw new Error(`events: ${rec.censusId} has keys in event_ids.json but no anchor in event_anchors.json (the private sidecar next to the records `
          + 'was lost or moved): restore it; re-anchoring would give old stage ids to other quests');
      }
      outAnchors[rec.censusId] = Math.min(...donorIds);
    }
    if (!(rec.censusId in out.rows)) out.rows[rec.censusId] = nextRow++;
    const keys = new Set();
    for (const q of rec.quests || []) {
      const key = questKey(rec, q, outAnchors[rec.censusId]);
      if (keys.has(key)) throw new Error(`events: two quests give the key ${key}`);
      keys.add(key);
    }
    // retiredKeys: stored keys the record gives up (kept in event_ids.json, never re-used, not served)
    const retired = new Set(rec.retiredKeys || []);
    for (const k of retired) {
      if (keys.has(k)) throw new Error(`events: ${rec.censusId}: the key ${k} is retired but a quest of the record still gives it`);
      if (k.startsWith(`${rec.censusId}/r`)) continue; // a donor row key (subRows), checked by allocateRows
      if (!stored.includes(k)) throw new Error(`events: ${rec.censusId}: the retired key ${k} is not stored in event_ids.json`);
    }
    const lost = stored.filter((k) => !keys.has(k) && !retired.has(k));
    if (lost.length) {
      throw new Error(`events: ${rec.censusId}: the stored keys ${lost.slice(0, 5).join(', ')}${lost.length > 5 ? ' ...' : ''} are not given by the record any more `
        + '(anchor in event_anchors.json changed, or a quest removed): check the sidecar and the record before numbering');
    }
    // new keys in JP stage id order (I-416: the client lists an event's quests by stage id, as the original did by JP stage id;
    // record order was alphabetical for some records: «Pt. 10» before «Pt. 2»); quests with no stage (/w<n>) after, in record order
    const offsetOf = (k) => { const m = /\/([+-])(\d+)$/.exec(k); return m ? (m[1] === '-' ? -1 : 1) * Number(m[2]) : Infinity; };
    for (const key of [...keys].sort((x, y) => { const a = offsetOf(x), b = offsetOf(y); return a === b ? 0 : a - b; })) if (!(key in out.entries)) out.entries[key] = nextEntry++;
    out.checks[rec.censusId] = { keys: keys.size, hash: keysHash(keys) };
  }
  checkRoom({ ...out.rows, ...out.subRows }, 'evStage', config.evStageBase, config.evStageMax);
  checkRoom(out.entries, 'stage', config.stageBase, config.stageMax);
  checkNumbers({ ...out.rows, ...out.subRows }, 'row', maxRow);
  checkNumbers(out.entries, 'entry', maxEntry);
  return { ids: out, anchors: outAnchors };
}

// One evStage row per ORIGINAL donor evStage row of a record (Part 2 Task 5, user decision 07-11: the original event list showed
// one banner per row). The donor row that holds the record's number (event_ids.json rows) is frozen in the private sidecar as
// «<censusId>#row» (its donor eventStageId) on the record's first row numbering: the first donor row (record order), unless the
// sidecar already names the row matching the record (Task 5 migration: the row whose banner was the record's card). Every other donor row gets a number in event_ids.json subRows, key «<censusId>/r+<offset of its donor
// eventStageId from that row>» (no donor id in the public file). A stored key the record no longer gives stops the run.
const ROW_ANCHOR = (censusId) => `${censusId}#row`;
const donorRowsOf = (rec) => (rec.evStage || []).filter((r) => Number.isInteger(r.eventStageId));
function allocateRows(rec, ids, anchors, config) {
  const rows = donorRowsOf(rec), cid = rec.censusId, ak = ROW_ANCHOR(cid);
  const out = new Map();
  if (!rows.length) return out;
  if (!(ak in anchors)) {
    if (Object.keys(ids.subRows).some((k) => k.startsWith(`${cid}/r`))) {
      throw new Error(`events: ${cid} has row keys in event_ids.json but no ${ak} in event_anchors.json (the private sidecar was lost or moved): restore it`);
    }
    anchors[ak] = rows[0].eventStageId;
  }
  const anchor = anchors[ak];
  if (!rows.some((r) => r.eventStageId === anchor)) throw new Error(`events: ${cid}: the donor row that holds its evStage id (${ak} in event_anchors.json) is not in the record any more`);
  const prefix = `${cid}/r`, keys = new Set();
  let next = Math.max(0, ...Object.values(ids.rows), ...Object.values(ids.subRows)) + 1;
  for (const r of rows) {
    if (r.eventStageId === anchor) { out.set(r.eventStageId, config.evStageBase + ids.rows[cid]); continue; }
    const d = r.eventStageId - anchor, key = `${prefix}${d < 0 ? '-' : '+'}${Math.abs(d)}`;
    if (keys.has(key)) throw new Error(`events: two donor rows give the key ${key}`);
    keys.add(key);
    if (!(key in ids.subRows)) ids.subRows[key] = next++;
    out.set(r.eventStageId, config.evStageBase + ids.subRows[key]);
  }
  const retired = new Set(rec.retiredKeys || []); // a donor row the record gave up keeps its number (see allocateIds)
  const lost = Object.keys(ids.subRows).filter((k) => k.startsWith(prefix) && !keys.has(k) && !retired.has(k));
  if (lost.length) throw new Error(`events: ${cid}: the stored row keys ${lost.join(', ')} are not given by the record any more (a donor row removed, or ${ak} changed)`);
  checkRoom({ ...ids.rows, ...ids.subRows }, 'evStage', config.evStageBase, config.evStageMax);
  checkNumbers({ ...ids.rows, ...ids.subRows }, 'row', config.evStageMax - config.evStageBase);
  return out;
}
// the donor row of a quest: its evStageId, else the row whose stage list / range holds its stage id; else the first donor row
function inStageRange(row, stageId) {
  const r = row.stageRange || {};
  if (!Number.isInteger(stageId)) return false;
  if ((r.stageId || []).includes(stageId)) return true;
  return !!r.validStageWidthId && r.stageStartId <= stageId && stageId <= r.stageEndId;
}
// «Name - %d/3» (the Time Missions, short rows of 3 quests): the client puts in %d the place of the stage in its served row. Rows
// grouped into one served row (short rows of every hour) would show «15/3», so the place in the stage's own donor row is written
// into the name (list index, else offset in the range, + 1); a name without %d, or a stage outside its row, stays as it is.
function ordinalName(name, row, stageId) {
  if (typeof name !== 'string' || !name.includes('%d') || !row) return name;
  const r = row.stageRange || {};
  let n = (r.stageId || []).indexOf(stageId) + 1;
  if (!n && r.validStageWidthId && r.stageStartId <= stageId && stageId <= r.stageEndId) n = stageId - r.stageStartId + 1;
  if (!n) return name;
  // «A Certain Kind %d/5» of EV-0742 (Buff & Debuff Challenge!, 6 quests, notice 51105): the donor name kept the «/5» of the older
  // 5-quest series, so the 6th quest read «6/5». A «%d/N» name in a row of more than N stages takes the row's own count (user
  // 02-12-2026: «1/6 ... 6/6», declared in the Notices)
  const total = (r.stageId || []).length || (r.validStageWidthId ? r.stageEndId - r.stageStartId + 1 : 0);
  const m = /%d\/(\d+)/.exec(name);
  const fixed = m && total > Number(m[1]) ? name.replace(`%d/${m[1]}`, `%d/${total}`) : name;
  return fixed.replace('%d', String(n));
}
// -> {row, guess}: guess true when the quest matches no row (the first row is taken; patch() warns)
function rowOfQuest(rows, q) {
  if (!rows.length) return { row: null, guess: false };
  const sid = Number.isInteger(q.stageId) ? q.stageId : q.donorStageOfLaterRun;
  const hit = rows.find((r) => r.eventStageId === q.evStageId) || rows.find((r) => inStageRange(r, sid));
  return { row: hit || rows[0], guess: !hit && rows.length > 1 };
}

const BOARD_TABLES = { sphere: 'sphereBoardId', sphereArray: 'arryId', sphereMasu: 'masuId' };
function checkRanges(master, config) {
  const ranges = { evStage: ['eventStageId', config.evStageBase, config.evStageMax], stage: ['stageId', config.stageBase, config.stageMax],
    ...Object.fromEntries(Object.entries(BOARD_TABLES).map(([t, k]) => [t, [k, eventBoards.ID_BASE, eventBoards.ID_MAX]])), ...hscRanges(config) };
  for (const [table, [key, lo, hi]] of Object.entries(ranges)) {
    const hit = (master[table] || []).find((r) => r[key] >= lo && r[key] <= hi);
    if (hit) throw new Error(`events: ${table} row ${hit[key]} is inside our id range ${lo}-${hi} and is not ours`);
  }
}

// High Score Challenges (Events Part 8 Task 6, spec docs/superpowers/specs/2026-11-10-ranked-rewards-design.md, client fields
// docs/notes/events.md «evStage»). A record of type config.hsc.type with its `hsc` block {era, milestones [{score, rewards}],
// brackets [{startRank, endRank, rewards}], thresholds [{startRank, endRank, score, label, originalScore?}] (one per bracket,
// private calibration, Task 3), scoreBonus [pct] (shown only), bonusMedals [{medalId, rate (hundredths of a percent: 2600 = +26%),
// display (deck panel slot 1..3, 0 = the «Medals» list), name?, source}], donorRankingId} gives, besides its quests:
// - its evStage rows eventCategory config.hsc.eventCategory (4: the tap opens the High Score mode) with rankingId,
//   scoreMedalListId (0 when the record has no bonusMedals) and scoreStartReward..scoreEndReward;
// - master rows: ranking (one, category config.hsc.rankingCategory; startRank..endRank = its rankingReward id range, as
//   scoreStartReward..scoreEndReward: the Task 1 spike reading, not proven), rankingReward (one per bracket, rank order),
//   evScoreReward (one per point milestone, score order), evMedalList (one per named bonus medal, listId = scoreMedalListId);
// - index entry.hsc {era, rankingId, scoreMedalListId, scoreStartReward, scoreEndReward, milestones (+ scoreRewardId), brackets and
//   thresholds lowest bracket -> top (server/ranked-rewards.js order), scoreBonus, donorRankingId}: read by routes-hsc.js (Task 5).
// Ids come from the record's evStage number r (event_ids.json rows, append-only): ranking rankingBase + r, list
// medalListBase + r, row ids <table base> + r * perRecord + i. Held (no row, no card): the private builder's reason (rec.reason
// hscNoQuest / hscRewardUnmapped), no hsc block (hscNoQuest), no thresholds yet (hscNoThresholds), a reward of a type we cannot pay or an item not in our
// master (rewardTypeUnknown / rewardItemMissing). Thresholds that do not stand for the brackets stop the run.
const HSC_TABLES = { ranking: 'rankingId', rankingReward: 'rankingRewardId', evScoreReward: 'scoreRewardId', evMedalList: 'evMedalListId' };
const HSC_LABELS = ['original', 'scaled', 'interpolated'];
const HSC_SLOTS = 10;
function hscRanges(config) {
  const h = config.hsc;
  if (!h) return {};
  const n = config.evStageMax - config.evStageBase, per = h.perRecord;
  return { ranking: ['rankingId', h.rankingBase, h.rankingBase + n], rankingReward: ['rankingRewardId', h.rankingRewardBase, h.rankingRewardBase + (n + 1) * per - 1],
    evScoreReward: ['scoreRewardId', h.scoreRewardBase, h.scoreRewardBase + (n + 1) * per - 1], evMedalList: ['evMedalListId', h.medalRowBase, h.medalRowBase + (n + 1) * per - 1] };
}
// why an HSC record is not built (a reasonText key) or null
function hscHoldOf(rec) {
  if (['hscNoQuest', 'hscRewardUnmapped'].includes(rec.reason)) return rec.reason;
  if (!rec.hsc) return 'hscNoQuest';
  if (!(rec.hsc.thresholds || []).length) return 'hscNoThresholds';
  return null;
}
// -> {hsc: the checked block with our item ids, brackets and thresholds lowest bracket -> top} or {reason, detail}
const HSC_THRESHOLD_FIELDS = ['startRank', 'endRank', 'score', 'label', 'originalScore'];
function hscPrepare(rec, resolve, payable, aliases = null) {
  const h = rec.hsc, cid = rec.censusId;
  const lowFirst = (a, b) => b.startRank - a.startRank;
  const brackets = [...(h.brackets || [])].sort(lowFirst), thresholds = [...h.thresholds].sort(lowFirst);
  if (thresholds.length !== brackets.length) throw new Error(`events: ${cid}: ${thresholds.length} thresholds for ${brackets.length} rank brackets`);
  thresholds.forEach((t, i) => {
    const b = brackets[i];
    if (t.startRank !== b.startRank || t.endRank !== b.endRank) throw new Error(`events: ${cid}: thresholds do not match the rank brackets (${t.startRank}-${t.endRank} vs ${b.startRank}-${b.endRank})`);
    if (!Number.isFinite(t.score) || t.score < 0) throw new Error(`events: ${cid}: thresholds: score ${t.score} of ranks ${t.startRank}-${t.endRank}`);
    if (i && t.score < thresholds[i - 1].score) throw new Error(`events: ${cid}: thresholds go down at ranks ${t.startRank}-${t.endRank}`);
    if (!HSC_LABELS.includes(t.label)) throw new Error(`events: ${cid}: threshold label ${t.label} (ranks ${t.startRank}-${t.endRank}) is not ${HSC_LABELS.join(' / ')}`);
  });
  const missing = [], unknown = [];
  // reward types the server pays as another type (rewardTypeAliases, as the quest rewards: aliasRewardTypes)
  const alias = (d) => (d && d.type && aliases && aliases[String(d.type)] ? { ...d, type: aliases[String(d.type)], origType: d.type } : d);
  const item = (d0, where) => {
    const d = alias(d0);
    if (payable && !payable.types.has(d.type)) unknown.push(`${where} type ${d.type}`);
    return resolve ? resolve(d, missing) : d;
  };
  const list = (rs, where) => {
    if ((rs || []).length > HSC_SLOTS) throw new Error(`events: ${cid}: ${where}: ${rs.length} rewards (${HSC_SLOTS} slots)`);
    return (rs || []).map((r) => ({ ...item(r, where) }));
  };
  const milestones = [...(h.milestones || [])].sort((a, b) => a.score - b.score).map((m) => ({ ...m, rewards: list(m.rewards, `milestone ${m.score}`) }));
  const bks = brackets.map((b) => ({ ...b, rewards: list(b.rewards, `ranks ${b.startRank}-${b.endRank}`) }));
  // score-bonus medals (docs/notes/events.md «High Score Challenge: client behaviour»): the battle score is multiplied by
  // (10000 + the rates of the deck's medals) / 10000, so the rate is copied exactly; a deck slot 1..3 holds one medal (the client
  // overwrites a second one), 0 = the extra rows of the «Medals» list
  const slots = new Set();
  const medals = (h.bonusMedals || []).map((x) => {
    if (!Number.isInteger(x.medalId) || !Number.isInteger(x.rate) || x.rate < 0) throw new Error(`events: ${cid}: bonus medal ${x.medalId}: rate ${x.rate} is not a whole number of hundredths of a percent`);
    if (![0, 1, 2, 3].includes(x.display)) throw new Error(`events: ${cid}: bonus medal ${x.medalId}: display ${x.display} is not 0..3`);
    if (x.display && slots.has(x.display)) throw new Error(`events: ${cid}: bonus medal ${x.medalId}: deck slot ${x.display} given twice`);
    slots.add(x.display);
    const id = item({ type: 3, id: x.medalId, num: 1, ...(x.name ? { name: x.name } : {}) }, 'bonus medal').id;
    return { medalId: id, rate: x.rate, display: x.display, ...(x.name ? { name: x.name } : {}) };
  });
  if (unknown.length) return { reason: 'rewardTypeUnknown', detail: [...new Set(unknown)].join('; ') };
  if (missing.length) return { reason: 'rewardItemMissing', detail: [...new Set(missing)].join('; ') };
  return { hsc: { era: h.era, milestones, brackets: bks, thresholds: thresholds.map((t) => Object.fromEntries(HSC_THRESHOLD_FIELDS.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]))), medals, scoreBonus: h.scoreBonus || [], donorRankingId: h.donorRankingId || null,
    ...(h.damageContest ? { damageContest: h.damageContest } : {}) } };
}
// I-352 (user rulings 02-12-2026): the Swiftstriker time trials. server/time_trials.json (versioned, ours; opts.timeTrials in the
// tests) {trials: {censusId: {run, name, quests: [quest keys whose clear time counts], source, brackets, thresholds}}}: brackets and
// thresholds lowest bracket -> top, a threshold {startRank, endRank, time (hundredths of a second, the unit of /stage/clear
// conditions["37_0"]), label, originalTime?}; the times go DOWN towards the top (lower is better, server/ranked-rewards.js lower).
// -> the entry's timeTrial block {run, name, source, stageIds, brackets, thresholds}, null when no listed quest is served. The table
// is ours: any error in it stops the run.
const TIME_LABELS = ['original', 'scaled', 'interpolated', 'estimated'];
const TIME_MAX = 360000; // the client caps the battle clock at 3600 s
const loadTimeTrials = () => readJson(path.join(__dirname, 'time_trials.json'), { trials: {} }).trials || {};
function timeTrialPrepare(cid, t, entry, resolve, payable) {
  const fail = (m) => { throw new Error(`events: ${cid}: time trial: ${m}`); };
  const quests = (t.quests || []).map((k) => entry.quests.find((q) => q.key === k) || fail(`quest ${k} is not a quest of this event`));
  const brackets = t.brackets || [], thresholds = t.thresholds || [];
  if (!thresholds.length || thresholds.length !== brackets.length) fail(`${thresholds.length} thresholds for ${brackets.length} rank brackets`);
  thresholds.forEach((x, i) => {
    const b = brackets[i];
    if (x.startRank !== b.startRank || x.endRank !== b.endRank) fail(`thresholds do not match the rank brackets (${x.startRank}-${x.endRank} vs ${b.startRank}-${b.endRank})`);
    if (!Number.isInteger(x.time) || x.time <= 0 || x.time > TIME_MAX) fail(`time ${x.time} of ranks ${x.startRank}-${x.endRank} is not 1..${TIME_MAX} hundredths`);
    if (i && x.time > thresholds[i - 1].time) fail(`time thresholds go up at ranks ${x.startRank}-${x.endRank} (lower is better)`);
    if (i && x.startRank >= thresholds[i - 1].startRank) fail(`brackets not lowest -> top at ranks ${x.startRank}-${x.endRank}`);
    if (!TIME_LABELS.includes(x.label)) fail(`label ${x.label} (ranks ${x.startRank}-${x.endRank}) is not ${TIME_LABELS.join(' / ')}`);
  });
  const missing = [];
  for (const b of brackets) {
    for (const r of b.rewards || []) {
      if (payable && !payable.types.has(r.type)) fail(`ranks ${b.startRank}-${b.endRank}: reward type ${r.type} is not payable`);
      if (resolve) { const d = resolve(r, missing); if (d.id !== r.id) fail(`ranks ${b.startRank}-${b.endRank}: reward type ${r.type} id ${r.id} is another id in the master`); }
    }
  }
  if (missing.length) fail(`rewards not in the master: ${[...new Set(missing)].join('; ')}`);
  const served = quests.filter((q) => q.served);
  if (!served.length) return null;
  return { run: t.run, name: t.name, source: t.source, stageIds: served.map((q) => q.stageId), brackets, thresholds };
}
const hscSlots = (rs, f) => { const a = rs.map(f); while (a.length < HSC_SLOTS) a.push(0); return a; };
const hscItems = (rs) => ({ type: hscSlots(rs, (r) => r.type), id: hscSlots(rs, (r) => r.id || 0), skillType: hscSlots(rs, (r) => (r.skillId ? 1 : 0)),
  skillId: hscSlots(rs, (r) => r.skillId || 0), skillLv: hscSlots(rs, (r) => r.skillLv || 0) });
// the master rows and the index block of a prepared HSC record whose evStage rows are `rows` (built), record number r
function hscRows(p, r, cfg, rows, cid) {
  const per = cfg.perRecord;
  if (p.brackets.length > per || p.milestones.length > per || p.medals.length > per) throw new Error(`events: ${cid}: more than ${per} brackets, milestones or bonus medals`);
  const rankingId = cfg.rankingBase + r, listId = p.medals.length ? cfg.medalListBase + r : 0;
  const rwBase = cfg.rankingRewardBase + r * per, scBase = cfg.scoreRewardBase + r * per, mdBase = cfg.medalRowBase + r * per;
  const byRank = [...p.brackets].sort((a, b) => a.startRank - b.startRank);
  const rankingReward = byRank.map((b, i) => ({ rankingRewardId: rwBase + i, startRank: b.startRank, endRank: b.endRank, validReward: b.rewards.length, ...hscItems(b.rewards),
    burstUpperNumber: hscSlots([], () => 0), num: hscSlots(b.rewards, (x) => x.num || 0) }));
  const milestones = p.milestones.map((m, i) => ({ ...m, scoreRewardId: scBase + i }));
  const evScoreReward = milestones.map((m) => ({ scoreRewardId: m.scoreRewardId, score: m.score, validReward: m.rewards.length, ...hscItems(m.rewards), num: hscSlots(m.rewards, (x) => x.num || 0) }));
  const evMedalList = p.medals.map((m, i) => ({ evMedalListId: mdBase + i, listId, medalId: m.medalId, rate: m.rate, display: m.display, isDeleted: 0 }));
  const z5 = [0, 0, 0, 0, 0];
  // the ranking window covers every built row of the record (earliest start, latest end)
  const startDatetime = rows.map((x) => x.startTime).sort()[0], endDatetime = rows.map((x) => x.endTime).sort().pop();
  const ranking = [{ rankingId, category: cfg.rankingCategory, startDatetime, endDatetime,
    startRank: rankingReward.length ? rankingReward[0].rankingRewardId : 0, endRank: rankingReward.length ? rankingReward[rankingReward.length - 1].rankingRewardId : 0,
    unionStartRank: [...z5], unionEndRank: [...z5], validReward: rankingReward.length ? 1 : 0 }];
  const fields = { rankingId, scoreMedalListId: listId, scoreStartReward: milestones.length ? milestones[0].scoreRewardId : 0,
    scoreEndReward: milestones.length ? milestones[milestones.length - 1].scoreRewardId : 0 };
  const block = { era: p.era, ...fields, milestones, brackets: p.brackets, thresholds: p.thresholds, bonusMedals: p.medals, scoreBonus: p.scoreBonus, donorRankingId: p.donorRankingId,
    ...(p.damageContest ? { damageContest: p.damageContest } : {}) };
  return { fields, block, tables: { ranking, rankingReward, evScoreReward, evMedalList } };
}

const mapKeyOf = (q) => {
  const m = q.map || {};
  return m.key || m.stageBinId || q.stageId;
};
// Enemy ids a quest needs: its enemies, targets and the enemy of an objective on an enemy id (idType 1)
const enemyIdsOf = (q) => [...new Set([...(q.enemies || []).map((e) => e.id), ...(q.targets || []).map((t) => t.id),
  ...(q.objectives || []).filter((o) => o.idType === 1).map((o) => o.id)])];

// Objective text as the client shows it: the wiki writes «<br>» before «(No borrowed Medals)», which the client prints
// literally (user, 13-11: Critical Event objectives); the original rows put a space there
// «Trigger the skill N» (code 14, idType 6): the original rows write «Trigger the skill %s» and the client fills in the skill name;
// a record text with the bare id printed «Trigger the skill 1104» (bench 23-11, WoFF Avatar Quest: Beginner)
const objText = (s, o = {}) => {
  if (typeof s !== 'string') return s;
  const t = s.replace(/\s*<br\s*\/?>\s*/gi, ' ');
  return o.code === 14 && o.idType === 6 && o.id && t === `Trigger the skill ${o.id}` ? 'Trigger the skill %s' : t;
};
// I-520: khuxwiki has one page «High Score Event» for many runs (the objectives and prizes of a 2019 run: «Defeat 4 or more enemies»
// shown on a quest that asks for 25). A quest where the number in a page text contradicts the number served takes the original texts and
// prizes the record keeps beside them (donorText, donorReward) for all its objectives; other wording differences stay with the page
const contradicts = (o) => { const n = /\d[\d,]*/.exec(o.donorText ? o.text || '' : ''); return !!n && Number(n[0].replace(/,/g, '')) !== o.num; };
const ownObjectives = (records) => records.map((r) => (!(r.quests || []).some((q) => (q.objectives || []).some(contradicts)) ? r : { ...r,
  quests: r.quests.map((q) => (!(q.objectives || []).some(contradicts) ? q : { ...q,
    objectives: q.objectives.map((o) => ({ ...o, text: o.donorText || o.text, reward: o.donorReward || o.reward })) })) }));
// I-595: from Oct. 21, 2020 the original code of the Platinum Ticket is the Draw Ticket (ticket-codes.js)
const ticketCodes = (records) => records.map((r) => (!r.quests ? r : { ...r, quests: r.quests.map((q) => ({ ...q,
  ...(q.objectives ? { objectives: q.objectives.map((o) => ({ ...o, reward: ourReward(o.reward, r.start) })) } : {}),
  ...(q.firstClear ? { firstClear: q.firstClear.map((x) => ourReward(x, r.start)) } : {}) })) }));
// Objectives of the record, in the submission field layout of the stage table. A medal reward with an assigned skill (I-348:
// the donor row 78520 «Skills for Beginners» pays Scrooge medals with Attack Boost II LV 15 ...: reward {skillId, skillLv,
// skillType}) writes it in submissionSkill* as the original row; server.js objectiveReward gives the medal that skill
function questSubs(q, where) {
  const list = q.objectives || [];
  if (list.length > 3) throw new Error(`events: ${where}: ${list.length} objectives`);
  const each = (f) => list.map(f);
  const rw = (o) => o.reward || {};
  return { validSubmission: list.length, submissionRequire: each((o) => o.code), submissionName: each((o) => objText(o.text, o)), submissionDataType: each((o) => o.dataType),
    submissionIdType: each((o) => o.idType), submissionId: each((o) => o.id), submissionNum: each((o) => o.num), submissionRewardType: each((o) => rw(o).type || 0),
    submissionItemId: each((o) => rw(o).id || 0), submissionSkillType: each((o) => (rw(o).skillId ? rw(o).skillType || 1 : 0)), submissionSkillId: each((o) => rw(o).skillId || 0),
    submissionSkillLv: each((o) => (rw(o).skillId ? rw(o).skillLv || 0 : 0)), submissionItemNum: each((o) => rw(o).num || 0) };
}
// AP by period (I-348 part 5, user ruling 04-12-2026, Proud+ Quests): a record quest whose AP changed over time keeps its AP at release
// in `ap` (the stage row's useAp) and lists the later values in apPeriods [{from, to, ap}] (Pacific days, inclusive, in order, not
// overlapping, each AP an integer 0..ap: an AP campaign can lower the cost, never raise it). The index item gets {from, to, ap}; make-campaigns.js
// serves each period as AP campaign rows on its days (campaigns.js: the client shows and the server charges that AP). Anything else stops.
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
function apPeriodsOf(q, where) {
  const list = q.apPeriods, base = Number(q.ap);
  const bad = (why) => new Error(`events: ${where}: apPeriods ${why}`);
  if (!Array.isArray(list) || !list.length) throw bad('must be a non-empty list');
  let prev = null;
  return list.map((p) => {
    if (!p || !ISO_DAY.test(p.from) || !ISO_DAY.test(p.to) || p.to < p.from) throw bad(`${JSON.stringify(p)}: from / to must be days, from <= to`);
    if (!Number.isInteger(p.ap) || p.ap < 0 || p.ap > base) throw bad(`${JSON.stringify(p)}: ap must be an integer from 0 to the AP at release (${base})`);
    if (prev && p.from <= prev.to) throw bad(`${JSON.stringify(p)}: periods out of order or overlapping`);
    prev = p;
    return { from: p.from, to: p.to, ap: p.ap };
  });
}
function firstClearOf(q) {
  const list = q.firstClear || [];
  const each = (f) => list.map(f);
  return { validClearGetItem: list.length, clearGetItemType: each((x) => x.type), clearGetItemId: each((x) => x.id || 0), clearGetAssignSkillType: each(() => 1),
    clearGetAssignSkillId: each(() => 0), clearGetAssignSkillLv: each(() => 1), clearGetItemNum: each((x) => x.num || 1) };
}

// Map enemy swaps (event_config.json mapEnemySwaps {mapKey: [{from, to}]}, user ruling 06-11: the WW enemy where the JP map
// differs from the WW quest): a copy of the quest with the enemy id replaced in its enemies, targets, objectives on an enemy id
// and drops, the name from the master; recon/tools/import_event_stages.py patches the same ids in the map file. Label wwEnemy, or the
// swap's own `label`.
function swapEnemies(q, swaps, names) {
  if (!swaps || !swaps.length) return null;
  const to = new Map(swaps.map((w) => [w.from, w.to]));
  const id = (x) => (to.has(x) ? to.get(x) : x);
  const c = JSON.parse(JSON.stringify(q));
  c.enemies = (c.enemies || []).map((e) => (to.has(e.id) ? { ...e, id: id(e.id), name: names.get(id(e.id)) || e.name } : e));
  c.targets = (c.targets || []).map((t) => (to.has(t.id) ? { ...t, id: id(t.id), name: names.get(id(t.id)) || t.name } : t));
  c.objectives = (c.objectives || []).map((o) => (o.idType === 1 ? { ...o, id: id(o.id) } : o));
  if (c.drops) c.drops.enemies = (c.drops.enemies || []).map((d) => ({ ...d, enemy: id(d.enemy) }));
  return c;
}
// reward ids of a map POI (stage_poi.py format)
const poiRewards = (poi) => [...new Set([...(poi.enemies || []).map((e) => e.reward), ...(poi.chests || []).map((c) => c.reward)])].sort((a, b) => a - b);
// original drop rows of a quest (record drops: enemies [{rewardId, rows}], chests [{reward, rows}]) -> {rewardId: rows}
// empty: true = the original row has no items (donor validReward 0: Proud Quest bosses, I-348 part 5); rows [] alone = unknown
function dropRows(q) {
  const out = new Map();
  const add = (id, rows, empty) => {
    if (!id || !rows || (!rows.length && !empty)) return;
    const key = JSON.stringify(rows.map((r) => [r.type, r.id || 0, r.num, r.odds]));
    if (out.has(id) && out.get(id).key !== key) out.set(id, { conflict: true, key });
    else if (!out.has(id)) out.set(id, { rows, key });
  };
  for (const e of (q.drops || {}).enemies || []) add(e.rewardId, e.rows, e.empty === true);
  for (const c of (q.drops || {}).chests || []) add(c.reward, c.rows, c.empty === true);
  return out;
}
// a reward row of the master layout (as rewardRow of make-game-tables.js) with the original contents and odds
// a row with no items keeps one zero position, as the original rows (validReward 0, type / id / num / odds 0)
const rewardRowOf = (rewardId, items) => withoutMythril(rewardRowOfItems(rewardId, items, items.length ? items : [{ type: 0, id: 0, num: 0, odds: 0 }]));
const rewardRowOfItems = (rewardId, items, rows) => ({ rewardId, validReward: items.length, display: rows.map(() => (items.length ? 1 : 0)), type: rows.map((r) => r.type), id: rows.map((r) => r.id || 0),
  assignSkillType: rows.map(() => 0), assignSkillId: rows.map(() => 0), assignSkillLv: rows.map(() => 0), num: rows.map((r) => r.num), odds: rows.map((r) => r.odds) });

// Serve selection: config.serve {censusIds, types} (a record is built when its id or its type is listed); the old onlyCensusIds
// (ids only) still works. Neither: every record.
function selector(config) {
  if (config.serve) {
    const ids = new Set(config.serve.censusIds || []), types = new Set(config.serve.types || []);
    return (rec) => ids.has(rec.censusId) || types.has(rec.type);
  }
  if (Array.isArray(config.onlyCensusIds)) { const ids = new Set(config.onlyCensusIds); return (rec) => ids.has(rec.censusId); }
  return () => true;
}

// Reward items (Part 2): the donor master numbers medals differently from ours. A medal whose id is not in our medal master is
// resolved by name: «Name N★» -> our row named Name with rarity N (one match; on a tie the row whose medalId == imageId); the served
// reward uses our id. A gem material must be in the material table. Without master.medal / master.material (unit fixtures of
// Part 1) nothing is checked.
// Part 4 Task 4: a title (7), an avatar part (20) or a Spirit part (33) must be in its table (title, avatarParts, petParts) when
// that table has rows (grantItem would hand out a row the client does not know).
function itemResolver(master) {
  const has = (t) => Array.isArray(master[t]) && master[t].length > 0;
  const owned = { 7: ['title', 'titleId'], 20: ['avatarParts', 'avatarPartsId'], 33: ['petParts', 'petPartsId'] };
  const ownedIds = Object.fromEntries(Object.entries(owned).filter(([, [t]]) => has(t)).map(([type, [t, k]]) => [type, new Set(master[t].map((r) => r[k]))]));
  if (!master.medal && !master.material && !Object.keys(ownedIds).length) return null;
  const medalIds = new Set((master.medal || []).map((m) => m.medalId)), materialIds = new Set((master.material || []).map((m) => m.materialId));
  const byName = new Map();
  for (const m of master.medal || []) {
    const k = `${m.name}|${m.rare}`;
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k).push(m);
  }
  const medalOf = new Map((master.medal || []).map((m) => [m.medalId, m]));
  const medal = (d) => {
    const mt = /^(.*) (\d+)★$/.exec(String(d.name || ''));
    // the donor id is ours when it names the same medal (or the record gives no «Name N★» to compare)
    if (medalIds.has(d.id)) {
      const own = medalOf.get(d.id);
      // Events Part 10a: «KH Sora A» (donor) = «KH Sora Ver. A» (ours): the 2016 WW medal names, same medal
      const verless = (n) => String(n).replace(/ Ver\. ([A-Z])$/, ' $1');
      if (!mt || (verless(own.name) === verless(mt[1]) && String(own.rare) === mt[2])) return d.id;
      // remaining-quests audit 23-11 (EV-0123): WW «Pence A» 11046 = our «Pence» 11046: the same id and rarity, the donor name is
      // ours + « A» (the A added once a B medal came out): the same medal even when our «Pence B» exists
      if (`${own.name} A` === mt[1] && String(own.rare) === mt[2]) return d.id;
    }
    if (!mt) return null;
    let rows = byName.get(`${mt[1]}|${mt[2]}`) || [];
    // census 23-11: «Pence A» (donor) is our 2016 «Pence» when no «Pence B» exists (the A was added once a B medal came out)
    const bare = /^(.*) A$/.exec(mt[1]);
    if (!rows.length && bare && !byName.has(`${bare[1]} B|${mt[2]}`)) rows = byName.get(`${bare[1]}|${mt[2]}`) || [];
    if (rows.length > 1) {
      // on a tie the row whose medalId == imageId; after the I-225 renumbering no row may match: then the normal row (no groupId),
      // never a boosted twin
      const same = rows.filter((m) => m.medalId === m.imageId);
      rows = same.length ? same : rows.filter((m) => !m.groupId);
    }
    return rows.length === 1 ? rows[0].medalId : null;
  };
  return (d, missing) => {
    if (d && ownedIds[d.type]) {
      if (!ownedIds[d.type].has(d.id)) missing.push(`type ${d.type} id ${d.id}${d.name ? ` (${d.name})` : ''}`);
      return d;
    }
    if (!d || (d.type !== 3 && d.type !== 5)) return d;
    let id = d.id;
    if (d.type === 3 && master.medal) id = medal(d);
    else if (d.type === 5 && master.material) id = materialIds.has(d.id) ? d.id : null;
    if (id === null) { missing.push(`type ${d.type} id ${d.id}${d.name ? ` (${d.name})` : ''}`); return d; }
    return id === d.id ? d : { ...d, id };
  };
}
// Payable reward types of the config (Part 4 Task 4): {types, drop, booster} or null (no type check)
// built: the emblem ids of the built Boosters (game_data/boosters.json, Part 6): such a Booster is paid as a type-34 reward
const payableOf = (config, built = null) => (config.payableTypes ? { types: new Set(config.payableTypes), drop: new Set(config.payableDropTypes || config.payableTypes),
  booster: Number.isInteger(config.boosterType) ? config.boosterType : BOOSTER_TYPE, built: built || new Set() } : null);
// copy of the quest with our item ids in its first-clear items, objective rewards and drop rows (resolve null: ids kept). payable
// (payableOf): a Booster (reward.booster, objective.booster or the booster type) is taken out of the copy, its objective pays
// nothing here (reward null: type 0 in the stage row), and listed in boosters [{objective (0: first clear, with slot), emblemName}] for
// player.pendingBoosters (Part 6 grants it); any other type outside payable.types (objectives, first clear) or payable.drop (drop
// and chest rows) is listed in unknownTypes: the caller holds the quest, so the type never reaches a row of the client.
// Part 6: a Booster whose emblem id is built (payable.built) stays a type-34 reward with that id (not resolved: the id is the
// emblem row's), listed in built; only the unbuilt ones go to boosters (boosterLater / boosterOnly).
function remapItems(q, resolve, payable = null) {
  const missing = [], boosters = [], unknown = [], built = [];
  const res = resolve || ((d) => d);
  const c = JSON.parse(JSON.stringify(q));
  const isBooster = (d, o) => !!((o && o.booster) || (d && (d.booster || (payable && d.type === payable.booster))));
  const nameOf = (d, o) => ((o && o.booster) || (d && d.booster) || {}).name || (d && d.name) || 'Booster';
  const builtId = (d, o) => { const id = Number((((o && o.booster) || (d && d.booster) || {}).emblemId) || (d && d.type === BOOSTER_TYPE && d.id) || 0); return payable && payable.built.has(id) ? id : 0; };
  const check = (d, set, where) => { if (payable && d && d.type && !set.has(d.type)) unknown.push(`${where} type ${d.type}`); };
  c.firstClear = (c.firstClear || []).filter((x, slot) => {
    if (!payable || !isBooster(x)) return true;
    if (builtId(x)) return true;
    boosters.push({ objective: 0, slot, emblemName: nameOf(x) }); // slot: its position among the first-clear items (two stay two)
    return false;
  }).map((x, slot) => {
    const bid = payable && isBooster(x) ? builtId(x) : 0;
    if (bid) { built.push({ objective: 0, emblemId: bid }); return { type: BOOSTER_TYPE, id: bid, num: 1 }; }
    check(x, payable && payable.types, 'first-clear item'); return res(x, missing);
  });
  c.objectives = (c.objectives || []).map((o, i) => {
    if (payable && isBooster(o.reward, o) && builtId(o.reward, o)) {
      const bid = builtId(o.reward, o);
      built.push({ objective: i + 1, emblemId: bid });
      const { booster, ...rest } = o;
      return { ...rest, reward: { type: BOOSTER_TYPE, id: bid, num: 1 } };
    }
    if (payable && isBooster(o.reward, o)) {
      boosters.push({ objective: i + 1, emblemName: nameOf(o.reward, o) });
      const { booster, ...rest } = o;
      return { ...rest, reward: null };
    }
    if (!o.reward) return o;
    check(o.reward, payable && payable.types, `objective ${i + 1}`);
    return { ...o, reward: res(o.reward, missing) };
  });
  if (c.drops) {
    const rows = (list, where) => (list || []).map((e) => ({ ...e, rows: (e.rows || []).map((r) => { check(r, payable && payable.drop, where); return res(r, missing); }) }));
    c.drops.enemies = rows(c.drops.enemies, 'drop row');
    c.drops.chests = rows(c.drops.chests, 'chest row');
  }
  return { q: c, missing: [...new Set(missing)], boosters, built, unknownTypes: [...new Set(unknown)] };
}
// what makes two records' quests the same quest (Part 4 Task 4, map_key_shared_quest): everything the stage row and the map are
// built from, not the name, window or labels
// the drops without the builder's annotations (inOurMaster: whether the enemy row was in our master when the record was built; remaining-
// quests audit 23-11, EV-0529 / EV-1237 on EV-0783's maps): two quests sharing a map compare what is paid, never a note
const DROP_NOTES = new Set(['inOurMaster']);
const dropsOf = (drops) => (drops ? JSON.parse(JSON.stringify(drops, (k, v) => (DROP_NOTES.has(k) ? undefined : v))) : null);
// boosters: the unbuilt Boosters remapItems took out of q (I-253): a rerun paying one is not the twin of a row without it (the
// pending Booster would never be recorded). Left out of the list when there are none, so every other signature is unchanged
const questSig = (q, mapKey, boosters = []) => JSON.stringify([mapKey, q.worldId, q.level, q.ap, q.addLevel || 0, (q.targets || []).map((t) => t.id),
  (q.objectives || []).map((o) => [o.code, o.dataType, o.idType, o.id, o.num, (o.reward || {}).type || 0, (o.reward || {}).id || 0, (o.reward || {}).num || 0]),
  (q.firstClear || []).map((x) => [x.type, x.id || 0, x.num || 1]), (q.enemies || []).map((e) => [e.id, e.level, e.count]), q.restrictions || {}, dropsOf(q.drops),
  [(q.drama || {}).beforeIds || [], (q.drama || {}).afterIds || []], q.combined ? 1 : 0,
  ...(boosters.length ? [boosters.map((b) => [b.objective, b.slot === undefined ? -1 : b.slot, b.emblemName])] : [])]);
// quizDramas entry of a quest key: {ids, reconstructed, label} | null (a bare list: ids). dramas: the drama ids available in our
// resources (buildEvents opts.dramas); a listed id not among them, or no such list, stops the run (fix round 1, M2). label: the
// board's label (QUIZ_BOARD_LABELS; default quizBoard when reconstructed, none for a bare list), another one stops the run
function quizDramaOf(config, key, dramas, dr) {
  const v = (config.quizDramas || {})[key];
  if (!v) return null;
  const ids = Array.isArray(v) ? v : v.ids;
  if (!Array.isArray(ids) || !ids.length || !ids.every(Number.isInteger)) throw new Error(`events: quizDramas ${key} has no list of drama ids`);
  if (!dramas) throw new Error(`events: quizDramas ${key} lists dramas but no list of available dramas was given (KHUX_EVENT_DRAMAS / config.availableDramas)`);
  const off = ids.filter((id) => !dramas.has(id));
  if (off.length) throw new Error(`events: quizDramas ${key}: drama ${off.join(', ')} is not among the available dramas`);
  const reconstructed = !Array.isArray(v) && !!v.reconstructed;
  const label = Array.isArray(v) ? null : (v.label || (reconstructed ? 'quizBoard' : null));
  if (label && !QUIZ_BOARD_LABELS.includes(label)) throw new Error(`events: quizDramas ${key}: label ${label} is not a quiz board label (${QUIZ_BOARD_LABELS.join(', ')})`);
  // after (I-375d, 3rd Anniv. Pop Quiz 2/3/6): our own boards for the quest's original after scenes (the JP text-only boards
  // 19005NN), one per after id of the record, every id among the available dramas
  const after = Array.isArray(v) || v.after === undefined ? [] : v.after;
  if (!Array.isArray(after) || !after.every(Number.isInteger)) throw new Error(`events: quizDramas ${key}: after is not a list of drama ids`);
  const ownAfter = (dr && dr.afterIds) || [];
  if (after.length && after.length !== ownAfter.length) throw new Error(`events: quizDramas ${key}: ${after.length} after boards for ${ownAfter.length} after scenes of the quest`);
  const offAfter = after.filter((id) => !dramas.has(id));
  if (offAfter.length) throw new Error(`events: quizDramas ${key}: after drama ${offAfter.join(', ')} is not among the available dramas`);
  return { ids, reconstructed, label, after };
}

// sceneDramas entry of a quest key (I-348 part 1, user ruling 02-12-2026): {ids, label} | null. The original before scenes of a
// (non-quiz) quest, served once their files are in our resources: ids must be the quest's own before drama ids (beforeIds of the
// record, in order), every id among the available dramas (KHUX_EVENT_DRAMAS), label one of SCENE_LABELS; anything else stops the run
function sceneDramaOf(config, key, dr, dramas) {
  const v = (config.sceneDramas || {})[key];
  if (!v) return null;
  const ids = v.ids, own = (dr && dr.beforeIds) || [];
  if (!Array.isArray(ids) || !ids.length || !ids.every(Number.isInteger)) throw new Error(`events: sceneDramas ${key} has no list of drama ids`);
  if (JSON.stringify(ids) !== JSON.stringify(own)) throw new Error(`events: sceneDramas ${key}: ${ids.join(', ')} are not the quest's own before scenes (${own.join(', ') || 'none'})`);
  if ((dr.afterIds || []).length) throw new Error(`events: sceneDramas ${key}: the quest has after scenes too (not handled)`);
  if (!dramas) throw new Error(`events: sceneDramas ${key} lists dramas but no list of available dramas was given (KHUX_EVENT_DRAMAS / config.availableDramas)`);
  const off = ids.filter((id) => !dramas.has(id));
  if (off.length) throw new Error(`events: sceneDramas ${key}: drama ${off.join(', ')} is not among the available dramas`);
  if (!SCENE_LABELS.includes(v.label)) throw new Error(`events: sceneDramas ${key}: label ${v.label} is not a scene label (${SCENE_LABELS.join(', ')})`);
  return { ids, label: v.label };
}

// wwScenes entry of a quest key (I-375, 02-12-2026): {before, beforeTypes, after, afterTypes} | null. The original before and after
// scenes of a (non-quiz) quest whose worldwide files the resources already serve (the WW index names_v4.tsv or the generated pack:
// opts.wwDramas): the original files, so no label (label sceneTranscript: the I-375 event scenes, JP scripts with the English
// transcript, written into the generated pack by make_quiz_dramas.py / event_scene_texts.py). before / after must be the quest's own drama ids (record, in order), the types
// those of the original stage row (0, 1 or 2, one per id), every id among opts.wwDramas; anything else stops the run
const WW_SCENE_TYPES = [0, 1, 2];
function wwSceneOf(config, key, dr, wwDramas) {
  const v = (config.wwScenes || {})[key];
  if (!v) return null;
  if (v.unionTwinOf !== undefined) throw new Error(`events: wwScenes ${key}: unionTwinOf on a quest with scenes of its own`);
  const out = {};
  for (const side of ['before', 'after']) {
    const ids = v[side] || [], types = v[`${side}Types`] || [], own = (dr && dr[`${side}Ids`]) || [];
    if (!Array.isArray(ids) || !ids.every(Number.isInteger)) throw new Error(`events: wwScenes ${key}: ${side} is not a list of drama ids`);
    if (JSON.stringify(ids) !== JSON.stringify(own)) throw new Error(`events: wwScenes ${key}: ${side} ${ids.join(', ') || 'none'} are not the quest's own ${side} scenes (${own.join(', ') || 'none'})`);
    if (!Array.isArray(types) || types.length !== ids.length || !types.every((t) => WW_SCENE_TYPES.includes(t))) throw new Error(`events: wwScenes ${key}: ${side}Types must give one type (${WW_SCENE_TYPES.join(', ')}) per id`);
    out[side] = ids; out[`${side}Types`] = types;
  }
  if (!out.before.length && !out.after.length) throw new Error(`events: wwScenes ${key} lists no scene`);
  if (v.label !== undefined && !WW_SCENE_LABELS.includes(v.label)) throw new Error(`events: wwScenes ${key}: label ${v.label} is not a scene label (${WW_SCENE_LABELS.join(', ')})`);
  if (v.label) out.label = v.label;
  if (!wwDramas) throw new Error(`events: wwScenes ${key} lists scenes but no list of served worldwide dramas was given (KHUX_RESOURCE_NAMES / opts.wwDramas)`);
  const off = [...out.before, ...out.after].filter((id) => !wwDramas.has(id));
  if (off.length) throw new Error(`events: wwScenes ${key}: drama ${off.join(', ')} is not served by the resources`);
  return out;
}

// wwScenes {unionTwinOf: source quest key} of a Union twin (I-375 follow-up, 02-12-2026): a Union quest rebuilt from another
// Union's row (record unionTwinOf = that quest's donor stage id, no scenes of its own) takes the source quest's wwScenes as they
// are. A type-1 scene is a per-Union cutscene: the client plays id + unionId - 1 (WW files 2420801..2420805, one per Union, as
// The Darkest Darklings 2420101 and the story's Combat 102 2001001; JP 4.3.1 sizes follow each Union's opponent), so the twin's
// own variant (id + its unionId - 1) must be served too; type-0 scenes are shared. Anything else stops the run
function wwTwinSceneOf(config, key, rec, q0, unionOfStage, keyOf, wwDramas) {
  const v = (config.wwScenes || {})[key];
  if (!v || v.unionTwinOf === undefined) return null;
  // a quest that is no Union twin (no scenes, no unionTwinOf) is not checked, as the other wwScenes / sceneDramas keys
  if (!q0.unionTwinOf) return null;
  const src = (rec.quests || []).find((q) => q.stageId === q0.unionTwinOf);
  if (!src) throw new Error(`events: wwScenes ${key}: unionTwinOf ${q0.unionTwinOf} is no quest of ${rec.censusId}`);
  if (keyOf(src) !== v.unionTwinOf) throw new Error(`events: wwScenes ${key}: unionTwinOf ${v.unionTwinOf} is not the quest it is rebuilt from (${keyOf(src)})`);
  const u = unionOfStage.get(q0.stageId), us = unionOfStage.get(src.stageId);
  if (!u || !us || u === us) throw new Error(`events: wwScenes ${key}: the twin and its source need two different Unions (unionQuests)`);
  const scenes = wwSceneOf(config, v.unionTwinOf, src.drama || {}, wwDramas);
  if (!scenes) throw new Error(`events: wwScenes ${key}: the source ${v.unionTwinOf} has no wwScenes`);
  for (const side of ['before', 'after']) {
    scenes[side].forEach((id, i) => {
      const t = scenes[`${side}Types`][i];
      if (t === 1 && !wwDramas.has(id + u - 1)) throw new Error(`events: wwScenes ${key}: the Union variant ${id + u - 1} of ${side} ${id} is not served by the resources`);
      if (t !== 0 && t !== 1) throw new Error(`events: wwScenes ${key}: ${side} ${id} has type ${t} (a Union twin takes types 0 and 1 only)`);
    });
  }
  return scenes;
}

// datesOf (Part 5 Task 3, user decision 10-11-2026): a schedule line that dates another record (EV-0913 «The Keyblade War Pt. 1»
// dates EV-0929 from 2019-09-03, gem.json untouched). -> a copy of the records where the target starts on datesOf.start (when it has
// no start or a later one) and, with no end of its own, ends on the Pacific day its last donor row ends (datesOf.end when given);
// the target keeps datesFrom = the census id of the line. A target not among the records stops the run.
function applyDatesOf(records) {
  const lines = records.filter((r) => r.datesOf);
  if (!lines.length) return records;
  const out = records.slice();
  for (const line of lines) {
    const d = line.datesOf, i = out.findIndex((r) => r.censusId === d.censusId);
    if (i < 0) throw new Error(`events: ${line.censusId} datesOf ${d.censusId}, which is not in the records`);
    if (!d.start) throw new Error(`events: ${line.censusId} datesOf ${d.censusId} without a start`);
    const t = { ...out[i], datesFrom: line.censusId };
    // fix round 1: only the quests the line names (datesOf.quests: Pt. 1, 740900-740904) open on its start; the others keep the
    // Pacific day their own donor row opened (origStart, Pt. 2 on 2019-09-20): index quest openFrom, read by event-calendar.js
    const starts = donorRowsOf(t).filter((r) => r.startTime).map((r) => ptDate(utcMs(r.startTime))).sort();
    const origStart = t.start || starts[0] || null;
    if (Array.isArray(d.quests) && origStart && d.start < origStart) { t.datesOfQuests = d.quests; t.origStart = origStart; }
    if (!t.start || d.start < t.start) t.start = d.start;
    if (!t.end) {
      const ends = donorRowsOf(t).filter((r) => r.endTime).map((r) => ptDate(utcMs(r.endTime))).sort();
      const last = ends.length ? ends[ends.length - 1] : null;
      t.end = d.end || (last && last >= t.start ? last : null);
    }
    out[i] = t;
  }
  return out;
}

// Reward types the server pays as another type (event_config.json rewardTypeAliases {"18": 20, "19": 20}, Part 5 Task 3): the
// avatar sets (18) and style avatar parts (19) of the original rows are avatarParts rows, paid as type 20 (an avatar part, the type
// the client shows in an objective list: the Special quests serve their sets and styles as 20, ♂ and ♀ on two objectives, and
// grantItem adds the id to player.avatarParts once). -> a copy of the quest with the aliased types in its objectives and first-clear
// items (drops never carry them)
function aliasRewardTypes(q, aliases) {
  if (!aliases || !Object.keys(aliases).length) return q;
  const as = (d) => (d && d.type && aliases[String(d.type)] ? { ...d, type: aliases[String(d.type)], origType: d.type } : d);
  const hit = [...(q.objectives || []).map((o) => o.reward), ...(q.firstClear || [])].some((d) => d && aliases[String(d.type)]);
  if (!hit) return q;
  return { ...q, objectives: (q.objectives || []).map((o) => (o.reward ? { ...o, reward: as(o.reward) } : o)), firstClear: (q.firstClear || []).map(as) };
}

// Rare enemies (owner 15-12-2026): the Gift Shadow of the coin quests is a RARE enemy in the original («Spawn the rare Gift Shadow
// more effectively with the Rare Enemy Perk and collect more coins!», Event Coins Galore notices 04/2019 and 06/2019; khuxwiki
// {{chance}} on it in the 2019 Event Coins Galore pages; none of the original runs checked on 15-12 shows it). A squad made only of
// rare names becomes a chance squad (server.js stageRandomEnemies, rate 1/2 or the entry's own) on the flat generated maps and on
// the original maps; never when the quest's target is a rare name (Quiz / Surprise / Lure Gift Shadows: the Gift Shadow IS the
// quest) or an objective counts a rare row. The multi-area khuxwiki maps (genAreas) keep the page's own {{chance}} marks.
// The Rare Enemy Perk (avatar parts luxCategory 3, luxAddRate +N x 100) raises the rate as in the original: server.js rareEnemyLuck
// (owner 16-12-2026, official notice 20192: chance x (100% + the worn perks)).
const RARE_NAMES = new Set(['gift shadow']);
const isRareName = (n) => RARE_NAMES.has(String(n || '').trim().toLowerCase());
function rareRuleApplies(q, nameOf) {
  if (isRareName(((q.targets || [])[0] || {}).name)) return false;
  return !(q.objectives || []).some((o) => o.idType === 1 && Number.isInteger(o.id) && isRareName(nameOf(o.id)));
}
// squad uids of an original map's POI whose members are all rare names, not the target's squad. Every event map lists a squad
// record, then its enemies with the next uids (team uid u, enemies u+1..u+count: checked on all 2,930 imported maps, 15-12-2026),
// so a run of consecutive enemy uids of one part is one squad and its uid is the first enemy's minus one.
function rareSquadsOf(poi, nameOf, targetId) {
  const ens = [...((poi && poi.enemies) || [])].sort((a, b) => (a.map - b.map) || (a.uid - b.uid));
  const squads = [];
  for (const e of ens) {
    const last = squads[squads.length - 1];
    const prev = last && last.members[last.members.length - 1];
    if (prev && prev.map === e.map && prev.uid === e.uid - 1) last.members.push(e);
    else squads.push({ uid: e.uid - 1, members: [e] });
  }
  const target = squads.find((s) => s.members.some((e) => e.enemyId === targetId));
  return { uids: squads.filter((s) => s !== target && s.members.every((e) => isRareName(nameOf(e.enemyId)))).map((s) => s.uid),
    target: target ? target.uid : null };
}
// random_squads.json entry of a map + its rare squads -> the merged entry (null when neither has a squad)
function withRareSquads(rs, rare) {
  if (!rare || !rare.uids.length) return rs || null;
  const uids = [...new Set([...((rs && rs.uids) || []), ...rare.uids])].sort((a, b) => a - b);
  const target = rs && Number.isInteger(rs.target) ? rs.target : rare.target;
  return { ...(rs || {}), uids, ...(Number.isInteger(target) ? { target } : {}) };
}

// Generated map of a quest with no original map (map.source 'generate', Part 5 Task 3, plan call 1, user 10-11-2026: every source
// searched first, map.searched): the khuxwiki enemies (wikiEnemies {name: count}, the target counted once among them) in the
// khuxwiki room of the quest's world, placed by recon/tools/gen_story_maps.py (config key `events`, the rules of the Special
// quests). Names -> enemy ids by the rule of make-special.js mapEnemyId (event rows never answer: target 1xxxx, others 8xxxx,
// else the smallest id); an objective on an enemy id (idType 1) puts that id on the map for as many members of its name as the
// objective counts (the objective counts that id). Enemies are never substituted: a name with no row -> missing.
// look {byName(name) -> [ids] sorted (no event rows), eventByName?(name) -> the event rows of the name (reported only), nameOf(id), statsOf(id)}. -> {entry (event_gen_maps.json, gen_story_maps «special» list shape), enemies
// (record shape, for the stage row and the checks), targets, missing: [names]}
function genMapOf(q, stageId, look) {
  const target = ((q.targets || [])[0] || {}).name || null;
  const counts = new Map(Object.entries(q.wikiEnemies || {}).map(([n, c]) => [n, Number(c) || 0]));
  const missing = [];
  // fix round 1 (review of Task 3): never a silent pick among same-name rows. An explicit id of the record wins (wikiEnemyIds
  // {name: enemy id}, the target's targets[0].id; Task 4 pins them); else the rows of the name (target 1xxxx / others 8xxxx when
  // the name has such rows, else all its non-event rows): one row, or rows with the same stats (hp, attack, defense, baseLv,
  // growth), give that id; rows with different stats -> ambiguous (the quest is held: enemyAmbiguous, the candidates in why)
  const explicit = q.wikiEnemyIds || {};
  // a genAreas member may name its own row (enemyId: HSC pages with one path per attribute, khuxwiki {{e|Pumpkin Soldier|1|s}} =
  // the Speed row 9043, |p 43, |m 8043; EV-0067, 16-11-2026): a name whose every member has one needs no name lookup
  const ownIds = new Map();
  for (const a of (q.genAreas || {}).areas || []) {
    for (const g of a.groups || []) {
      if (g.chance && !g.target) continue; // chance squads (genAreasOf): own ids, outside the page counts
      for (const x of g.members || []) {
        if (!ownIds.has(x.name)) ownIds.set(x.name, []);
        ownIds.get(x.name).push(Number.isInteger(x.enemyId) ? x.enemyId : null);
      }
    }
  }
  const ambiguous = [];
  const mapId = (name, isTarget) => {
    const own = ownIds.get(name);
    if (!isTarget && !Number.isInteger(explicit[name]) && own && own.length && own.every(Number.isInteger)) {
      const bad = own.filter((i) => look.nameOf(i) !== name);
      if (bad.length) { missing.push(`${name} (genAreas enemyId ${bad.join(', ')} is not a row of that name)`); return -1; }
      return own[0];
    }
    const pinned = isTarget ? ((q.targets || [])[0] || {}).id : explicit[name];
    if (Number.isInteger(pinned)) return pinned;
    const ids = look.byName(name);
    const inBand = (i) => (isTarget ? i >= 10000 && i < 20000 : i >= 80000 && i < 90000);
    const band = ids.filter(inBand);
    // the band's rows are event rows only (Lexaeus X target Wandering Spook: 10233 is an event row; the fallback took 160110233, the
    // Marluxia I run row, silently): never a fallback to the name's other rows, held with both lists until the record names the id
    const evBand = !band.length && look.eventByName ? look.eventByName(name).filter(inBand) : [];
    if (evBand.length) { ambiguous.push({ name, ids: [...evBand, ...ids], eventOnly: true }); return -1; }
    const cand = band.length ? band : ids;
    // a name whose only rows are event rows (Lexaeus X Ringmaster 97 / 10097: Events Part 5, 11-11-2026): it IS in the master, but an
    // event row never answers a name lookup, so it needs an explicit id; held as enemyAmbiguous with those rows (eventOnly), never
    // reported «not in the master» (the old message, which hid the row) and never picked
    if (!cand.length) {
      const ev = look.eventByName ? look.eventByName(name) : [];
      if (ev.length) { ambiguous.push({ name, ids: ev, eventOnly: true }); return -1; }
      return 0;
    }
    if (new Set(cand.map((i) => look.statsOf(i))).size > 1) { ambiguous.push({ name, ids: cand }); return -1; }
    return cand[0];
  };
  if (!target) missing.push('the target (no name)');
  if (target && counts.has(target)) counts.set(target, Math.max(0, counts.get(target) - 1));
  const tPin0 = ((q.targets || [])[0] || {}).id;
  // objective enemies: name -> {id, n}
  // I-344 Part D (29-11-2026): «Defeat the X within N turns» (code 12) counts turns in its num, not enemies: it names the row of
  // one member. On a genAreas map the per-name counts are the page's (checked in genAreasOf); I-350 (02-12-2026): the flat maps too
  // (they placed one enemy more than the khuxwiki page: EV-0683 Enhancement Support, EV-0742 / EV-0880 A Certain Kind)
  const TURN_CODES = new Set([12]);
  const objOf = new Map();
  for (const o of q.objectives || []) {
    if (o.idType !== 1 || !Number.isInteger(o.id)) continue;
    const name = look.nameOf(o.id);
    if (!name) continue; // not in the master: enemyIdsOf lists it (enemyMissing)
    const k = [...counts.keys()].find((n) => n.toLowerCase() === name.toLowerCase()) || name;
    const prev = objOf.get(k);
    const num = TURN_CODES.has(o.code) ? 1 : Math.max(1, Number(o.num) || 1);
    objOf.set(k, { id: o.id, n: Math.max(prev ? prev.n : 0, num) });
    if (!counts.has(k)) counts.set(k, 0);
  }
  // chance squads (genAreas groups chance: true, plan 2026-11-23-chance-spawns-materials): a name placed only in chance groups is
  // not a fixed member (the page may count it: khuxwiki lists the rows); an objective on its own enemy id is met by those squads
  // across runs (23-11, repo change b: EV-0172 Gold Tricholoma, EV-0108 Fireworks) when they are enough (+ the target when it is
  // that row), else held
  const chanceOf = new Map(), fixedNames = new Set();
  for (const a of (q.genAreas || {}).areas || []) {
    for (const g of a.groups || []) {
      let tSeen = !g.target;
      for (const x of g.members || []) {
        // the target itself (first member of its name in the target group) is counted apart, not as a fixed member
        if (!tSeen && x.name === target && (Number(x.n) || 1) === 1) { tSeen = true; continue; }
        if (g.chance && !g.target) {
          if (!chanceOf.has(x.name)) chanceOf.set(x.name, []);
          for (let k = 0; k < (Number(x.n) || 1); k++) chanceOf.get(x.name).push(x.enemyId);
        } else fixedNames.add(x.name);
      }
    }
  }
  for (const [name, ids] of chanceOf) {
    if (fixedNames.has(name)) continue;
    const ob = objOf.get(name) || [...objOf.entries()].find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];
    if (ob) {
      const have = ids.filter((i) => i === ob.id).length + (Number.isInteger(tPin0) && tPin0 === ob.id ? 1 : 0);
      if (have < ob.n) missing.push(`chance squads of ${name} ${have} for its objective ${ob.n}`);
      for (const k of [...objOf.keys()]) if (k.toLowerCase() === name.toLowerCase()) objOf.delete(k);
    }
    for (const k of [...counts.keys()]) if (k.toLowerCase() === name.toLowerCase()) counts.delete(k);
  }
  const members = [];
  // the target pinned to the objective's own enemy id is one of the members that objective counts (Larxene I / IV JP maps: «Defeat
  // 5 Shadows that have little HP» = 4 run rows + the run-row target; Events Part 5, user 10-11-2026): one member fewer is placed
  const tPin = ((q.targets || [])[0] || {}).id;
  for (const [name, n0] of counts) {
    const ob = objOf.get(name);
    const obN = ob ? ob.n - (Number.isInteger(tPin) && tPin === ob.id && name.toLowerCase() === String(target || '').toLowerCase() ? 1 : 0) : 0;
    const n = Math.max(n0, obN);
    const own = ob ? Math.min(n, obN) : 0;
    const rest = n - own;
    const id = rest > 0 ? mapId(name, false) : 0;
    if (id === -1) continue;
    if (rest > 0 && !id) { missing.push(name); continue; }
    for (let k = 0; k < own; k++) members.push({ name, enemyId: ob.id });
    for (let k = 0; k < rest; k++) members.push({ name, enemyId: id });
  }
  const tId = target ? mapId(target, true) : 0;
  const targetId = tId > 0 ? tId : 0;
  if (target && !tId) missing.push(target);
  if (q.genAreas) return genAreasOf(q, stageId, { target, targetId, members, missing, ambiguous, look });
  // genLayout (Part 5 Task 4 follow-up 2, user 10-11-2026): the start and the placement read on an original map of the same room or
  // on the original footage ({room, start, groups, target, arena, targetWith {name: n}, source, why}). targetWith: members that
  // fight in the target's own team (taken out of the normal groups, entry.targetWith); the rest goes to gen_story_maps.py as
  // entry.layout (apply_layout). No genLayout -> the entry is as before.
  const lay = q.genLayout || null;
  const tWith = [];
  for (const [name, n] of Object.entries((lay && lay.targetWith) || {})) {
    for (let k = 0; k < (Number(n) || 0); k++) {
      const i = members.map((m) => m.name).lastIndexOf(name);
      if (i < 0) { missing.push(`${name} (genLayout.targetWith: not among the quest's enemies)`); break; }
      const [m] = members.splice(i, 1);
      const last = tWith[tWith.length - 1];
      if (last && last.enemyId === m.enemyId) last.n++;
      else tWith.push({ name, enemyId: m.enemyId, n: 1, reward: 1 });
    }
  }
  // groups: the members in record order, at most GEN_GROUP_MAX per group, same enemy id merged ({name, enemyId, n, reward 1: the
  // no-drop row, the data-hole quests have no drop rows})
  const groups = [];
  for (let i = 0; i < members.length; i += GEN_GROUP_MAX) {
    const g = [];
    for (const m of members.slice(i, i + GEN_GROUP_MAX)) {
      const last = g[g.length - 1];
      if (last && last.enemyId === m.enemyId) last.n++;
      else g.push({ name: m.name, enemyId: m.enemyId, n: 1, reward: 1 });
    }
    groups.push(g);
  }
  const room = (q.wikiRooms || [])[0] || ((q.room || [])[0] || {}).name || null;
  // thumbRoomCodes (Part 5 Task 4 follow-up): the room of the donor stage row's thumbId (room*10000 + variant*100 + sub, the quest's
  // start room) comes before the khuxwiki room-name codes
  const roomCodes = [...new Set([...(q.thumbRoomCodes || []), ...(room ? ((q.wikiRoomCodes || {})[room] || []) : [])])];
  const entry = { stageId, world: q.worldId, name: q.name, room, roomCodes, target, targetId, level: q.level || 1,
    enemies: groups, treasures: [], rooms: 1 };
  // rare squads (RARE_NAMES, owner 15-12-2026): a group made only of rare names is a chance squad (gen_story_maps.py build_part lists
  // its uid in the POI random; the placement is the same)
  if (rareRuleApplies(q, look.nameOf)) {
    const ch = groups.map((g, i) => (g.length && g.every((m) => isRareName(m.name)) ? i : -1)).filter((i) => i >= 0);
    if (ch.length) entry.chance = ch;
  }
  // material spots of a one-room generated map (record genMaterials [{materialId, n}], 14-12-2026: the khuxwiki infobox totals;
  // gen_story_maps.py build_part places them, ceil(n / 2) spots each, as on the multi-area maps)
  if (Array.isArray(q.genMaterials) && q.genMaterials.length) entry.materials = q.genMaterials.map((m) => ({ materialId: m.materialId, n: m.n }));
  // a genLayout with no start carries only targetWith (Ferry Reaper EV-0877, owner 15-12-2026: the escorts fight inside the target
  // battle in the original footage; the generator keeps placing the start and the target by its rules, no entry.layout)
  if (lay && lay.start) {
    entry.layout = { room: lay.room, start: lay.start, groups: lay.groups || [], target: lay.target || [], source: lay.source || null };
    if (lay.arena) entry.layout.arena = lay.arena;
    if (lay.members) entry.layout.members = lay.members; // I-423 (user review 11-12-2026): pinned members of a normal group
  }
  if (lay) entry.targetWith = tWith;
  const enemies = [...groups.flat().concat(tWith).map((m) => ({ id: m.enemyId, name: m.name, level: q.level, count: m.n, reward: 1, target: false })),
    ...(targetId ? [{ id: targetId, name: target, level: q.level, count: 1, reward: 1, target: true }] : [])];
  return { entry, enemies, targets: targetId ? [{ id: targetId, name: target }] : [], missing: [...new Set(missing)], ambiguous };
}

// Multi-area generated map (Events Part 5, multi-room generator, 11-11-2026): a quest whose khuxwiki page lists its map as several
// areas («Corridor of Darkness x5», «Frozen Forest C/B/A + Entrance», enemy rows «Corridor of Darkness (3)») carries genAreas
// {areas: [{label, room (room code), groups: [{members: [{name, n, level?}], target, level?}], chests, layout?, next?}], backExits, source, why} (private
// Org XIII builder, from the khuxwiki page and the original maps of the same rooms). The ids of a name are those of the flat rule
// above (genMapOf members: objective ids first, then the name's row), handed out over the areas in page order; the per-name counts
// of the areas must equal the page's wikiEnemies (else held, enemyMissing with the difference). Exactly one group is the target's:
// its first member of the target's name is the target, the others fight in its team (targetWith). -> the genMapOf result with
// entry.areas [{room (area label), roomCodes [code], enemies (groups), chests, layout?}], targetArea, backExits, layoutSource, rooms
// = the number of areas (recon/tools/gen_story_maps.py build_event_areas: one MAP part per area). A group's (or member's) level
// (the page's «LV n», HSC 16-11-2026) is written on each member of the entry ({..., level}) and on the record-shape enemies; members
// of one id at two levels are not merged; without it the quest level, as before.
// khuxwiki {{caution}} row = a CAUTION team (squad record +0x18 = 2: the label over the enemy, the team strikes first; JP 706830
// guard teams, bench 11-11-2026)
const CAUTION_KIND = 2;
// a levelShifted quest: its map file is copied under its own stage id (mapKey = stageId below, fromKey the JP file): the map key it names
// is only the source of the copy
const isOwnCopy = (q) => !!(q.map || {}).levelShifted;
// I-397 ruling (user 07-12-2026): a generated map with several areas has doors back to the previous area, as the JP originals (all 18
// JP maps joining Tea Party Garden and Fork in the Road; 381 of 499 multi-part JP event maps). Not on a branched map (one path per
// attribute: gen_story_maps.py refuses it) and not where two following areas are the same room («Corridor (1) / (2) / (3)», a room
// repeated x3 / x5: the originals JP 706830 / 69720 have no way back there); a record may still say noBackExits: true
// portals (I-397 follow-up, user 07-12: khuxwiki «a portal behind the Cannon Guns leads straight to the target»): an area's
// `portals` [later area indexes] are extra exits beside its door to the next area; the generator gets next = [k + 1, ...portals]
// and the way back still follows the chain. A branched map (its own `next`, HSC paths per attribute) has no way back.
const portalsOf = (a, k, n) => (Array.isArray(a.portals) && a.portals.length && k < n - 1 ? a.portals : null);
function backExitsOf(ga) {
  const areas = ga.areas || [];
  if (ga.backExits === true) return true;
  if (ga.noBackExits === true || areas.length < 2 || areas.some((a) => Array.isArray(a.next))) return false;
  return areas.every((a, k) => k === 0 || a.room !== areas[k - 1].room);
}
function genAreasOf(q, stageId, { target, targetId, members, missing, ambiguous, look }) {
  const ga = q.genAreas;
  const queue = new Map();
  for (const m of members) { if (!queue.has(m.name)) queue.set(m.name, []); queue.get(m.name).push(m.enemyId); }
  const merge = (list) => {
    const g = [];
    for (const m of list) {
      const last = g[g.length - 1];
      if (last && last.enemyId === m.enemyId && (last.level || 0) === (m.level || 0)) last.n += m.n;
      else g.push({ name: m.name, enemyId: m.enemyId, n: m.n, reward: 1, ...(m.level ? { level: m.level } : {}) });
    }
    return g;
  };
  // per-name counts of the areas (the target counted apart) vs the page
  const inAreas = new Map();
  const tGroups = [];
  ga.areas.forEach((a, k) => (a.groups || []).forEach((g) => {
    if (g.chance && !g.target) return; // chance squads: not in the page counts (khuxwiki «chance» rows, plan 2026-11-23)
    if (g.target) tGroups.push(k);
    let tSeen = !g.target;
    for (const x of g.members || []) {
      const n = (Number(x.n) || 0) - (!tSeen && x.name === target ? 1 : 0);
      if (!tSeen && x.name === target) tSeen = true;
      inAreas.set(x.name, (inAreas.get(x.name) || 0) + Math.max(0, n));
    }
  }));
  const res = (entry) => ({ entry, enemies: entry ? [...entry.enemies.flat(), ...entry.targetWith].map((m) => ({ id: m.enemyId, name: m.name, level: m.level || q.level, count: m.n, reward: 1, target: false }))
    .concat(targetId ? [{ id: targetId, name: target, level: q.level, count: 1, reward: 1, target: true }] : []) : [],
  targets: targetId ? [{ id: targetId, name: target }] : [], missing: [...new Set(missing)], ambiguous });
  // a name with no row or several rows: held for that cause (the counts below need every id)
  if (missing.length || ambiguous.length) return res(null);
  if (tGroups.length !== 1) missing.push(`genAreas: ${tGroups.length} target groups (one expected)`);
  // the generator ends the map at the target (recon/tools/gen_story_maps.py build_event_areas); a branched map (HSC pages with one
  // path per attribute, 16-11-2026: JP 300370 / 300390 / 300400) lists in `next` the later areas an area's exits lead to
  // a graph map (explicit doors, build_event_graph) may hold the target in any area (14-12-2026: Treasure Hunt Pt. 7 starts in the
  // target's room, as original JP maps whose target part is not the last)
  else if (ga.graph !== true && tGroups[0] !== ga.areas.length - 1) missing.push(`genAreas: the target area ${tGroups[0]} must be the last (${ga.areas.length - 1})`);
  ga.areas.forEach((a, k) => {
    if (a.portals !== undefined && (Array.isArray(a.next) || !Array.isArray(a.portals) || a.portals.some((n) => !Number.isInteger(n) || n <= k + 1 || n >= ga.areas.length))) {
      missing.push(`genAreas: area ${k} portals ${JSON.stringify(a.portals)} (later areas past the next one, not with next)`);
    }
    if (a.next === undefined || a.next === null) return;
    if (!Array.isArray(a.next) || !a.next.length || a.next.some((n) => !Number.isInteger(n) || n <= k || n >= ga.areas.length)) {
      missing.push(`genAreas: area ${k} next ${JSON.stringify(a.next)} (later areas only)`);
    }
  });
  const page = new Map([...queue].map(([n, ids]) => [n, ids.length]));
  for (const n of new Set([...page.keys(), ...inAreas.keys()])) {
    if ((page.get(n) || 0) !== (inAreas.get(n) || 0)) missing.push(`genAreas: ${n} ${inAreas.get(n) || 0} in the areas, ${page.get(n) || 0} on the page`);
  }
  // chance squads (plan 2026-11-23-chance-spawns-materials): every member names its own row; material spots [{materialId, n}]
  ga.areas.forEach((a, k) => {
    for (const g of a.groups || []) {
      if (!g.chance || g.target) continue;
      for (const x of g.members || []) {
        if (!Number.isInteger(x.enemyId) || !look.nameOf(x.enemyId)) missing.push(`genAreas: chance member ${x.name} without enemyId (a master row)`);
        // I-414 (09-12-2026): a «within N turns» objective (code 12) on the target's row counts every enemy of that row: a chance
        // squad on it made Classic Goofy: Intermediate met only by a one-turn clear (original maps never repeat that row, 137 / 137)
        else if (Number.isInteger(targetId) && x.enemyId === targetId && (q.objectives || []).some((o) => o.code === 12 && o.idType === 1 && o.id === targetId)) {
          missing.push(`genAreas: chance member ${x.name} on the target row ${targetId} of a turn objective (use the name's other row)`);
        }
      }
    }
    if (a.materials !== undefined && (!Array.isArray(a.materials) || a.materials.some((m) => !(Number.isInteger(m.materialId) && m.materialId > 0 && Number.isInteger(m.n) && m.n > 0)))) {
      missing.push(`genAreas: area ${k} materials ${JSON.stringify(a.materials)} (materialId and n > 0 expected)`);
    }
  });
  if (missing.length) return res(null);
  // a group's level (khuxwiki «LV n» of its enemy row, HSC 16-11-2026) goes to each of its members; none: the quest level
  // a member's own enemyId (see ownIds in genMapOf) replaces the name's id; the name's queue is still consumed (same counts)
  const take = (name, n, level, own) => Array.from({ length: n }, () => {
    const id = queue.get(name).shift();
    return { name, enemyId: Number.isInteger(own) ? own : id, n: 1, level: Number(level) || 0 };
  });
  let targetWith = [];
  const areas = ga.areas.map((a, ak) => {
    const groups = [], chance = [], kinds = [];
    let targetKind;
    for (const g of a.groups || []) {
      if (g.chance && !g.target) {
        chance.push(groups.length);
        kinds.push(g.caution ? CAUTION_KIND : 0);
        groups.push(merge((g.members || []).map((x) => ({ name: x.name, enemyId: x.enemyId, n: Number(x.n) || 1, level: Number(x.level || g.level) || 0 }))));
        continue;
      }
      let list = [];
      let tSeen = !g.target;
      for (const x of g.members || []) {
        let n = Number(x.n) || 0;
        if (!tSeen && x.name === target) { tSeen = true; n -= 1; }
        list = list.concat(take(x.name, n, x.level || g.level, x.enemyId));
      }
      if (g.target) { targetWith = merge(list); if (g.caution) targetKind = CAUTION_KIND; } else if (list.length) { kinds.push(g.caution ? CAUTION_KIND : 0); groups.push(merge(list)); }
    }
    return { room: a.label, roomCodes: [a.room], enemies: groups, chests: Number(a.chests) || 0, ...(a.layout ? { layout: a.layout } : {}),
      ...(Array.isArray(a.next) ? { next: a.next } : portalsOf(a, ak, ga.areas.length) ? { next: [ak + 1, ...a.portals], portals: a.portals } : {}),
      ...(chance.length ? { chance } : {}), ...(a.materials ? { materials: a.materials } : {}),
      // the enemy name whose team guards the area's portal (next[1:], I-397 follow-up): gen_story_maps.py places that team at the portal
      ...(typeof a.shortcutGuard === 'string' && a.shortcutGuard ? { shortcutGuard: a.shortcutGuard } : {}),
      // portal hubs (owner 18-12-2026): portalDoors (true or [areas]) = the purple vortex on those exits, chestAtDoors = a chest
      // right of each door (gen_story_maps.py build_event_areas)
      ...(a.portalDoors === true || Array.isArray(a.portalDoors) ? { portalDoors: a.portalDoors } : {}), ...(a.chestAtDoors === true ? { chestAtDoors: true } : {}),
      // khuxwiki treasure codes of the area's chests (a1-a3 orange, h1-h3 green: gen_story_maps.py CHEST_OF_CODE), bench 25-11
      ...(Array.isArray(a.chestCodes) && a.chestCodes.length ? { chestCodes: a.chestCodes } : {}),
      // team kinds of the khuxwiki {{caution}} rows (04-12-2026: «pre-emptive strike» teams; gen_story_maps.py writes them on the
      // squad record +0x18), one per group of the area in order (0 = the default), targetKind for the target's team
      ...(kinds.some((k) => k) ? { kinds } : {}), ...(targetKind ? { targetKind } : {}) };
  });
  const entry = { stageId, world: q.worldId, name: q.name, room: areas[0].room, roomCodes: areas[0].roomCodes, target, targetId, level: q.level || 1,
    enemies: areas.flatMap((a) => a.enemies), treasures: [], rooms: areas.length, areas, targetArea: tGroups[0], targetWith,
    backExits: ga.graph === true ? false : backExitsOf(ga), layoutSource: ga.source || null,
    // a hub map whose areas list their own doors (genAreas.graph, every area's layout.doors: gen_story_maps.py build_event_graph,
    // user 13-12-2026 EV-0030): no chain, no back doors of the chain
    ...(ga.graph === true ? { graph: true } : {}) };
  // one area: gen_story_maps.py builds it from the top-level list (chance indexes into entry.enemies, the same as the area's)
  if (areas.length === 1 && areas[0].chance) entry.chance = areas[0].chance;
  if (areas.length === 1 && areas[0].materials) entry.materials = areas[0].materials;
  // the chance squads' rate to appear (server.js stageRandomEnemies, default 1/2): only where the record names one (user 23-11:
  // the 2016 Countdown Fireworks 0.9, whose «x15» / «x7» objectives need almost every squad)
  if (Number.isFinite(ga.chanceRate) && ga.chanceRate > 0 && ga.chanceRate <= 1) entry.chanceRate = ga.chanceRate;
  return res(entry);
}

// Chance squads of an original map (server/random_squads.json {stageBinId: {uids, target, source}}, plan 2026-11-23-chance-spawns-
// materials): only squads a source says «can appear»; the served POI gets random (the uids, the target's dropped with a warning) and
// target, read by server.js stageRandomEnemies (removed with p 1/2 at /stage/start). A copy: the import POI object stays as it is.
function withRandomSquads(mapKey, poi, rs) {
  if (!rs || !poi) return poi;
  const target = Number.isInteger(rs.target) ? rs.target : null;
  const uids = (rs.uids || []).filter((u) => {
    if (u !== target) return true;
    console.warn(`events: random_squads.json ${mapKey}: uid ${u} is the target squad, never random (dropped)`);
    return false;
  });
  return { ...poi, random: uids, ...(target !== null ? { target } : {}) };
}

// Completion rewards of the records (Part 5 Task 3: EV-0941 completionReward, The Keyblade War Challenge Campaign, notice 61226):
// merged into the bonus list (opts.bonus, the private community_bonus.json) entry with the same censusId and noticeId, or added;
// the record's census id goes into alsoIn (its quests are counted too) and its questUnion {quest name: null | {Union: donor stage
// id}} with it (unionRule: only the player's own Union version counts). Only selected records.
function mergeCompletion(bonus, records, selected) {
  const out = (bonus || []).map((b) => ({ ...b }));
  for (const rec of records) {
    const cr = rec.completionReward;
    if (!cr || !selected(rec)) continue;
    let b = out.find((x) => x.censusId === cr.censusId && x.noticeId === cr.noticeId);
    if (!b) { b = { ...cr }; out.push(b); }
    b.alsoIn = [...new Set([...(b.alsoIn || []), rec.censusId])];
    if (cr.questUnion) b.questUnion = cr.questUnion;
  }
  return out;
}

// records, config (event_config.json), master {stage, evStage, enemy, reward?, sphere tables?, item tables?} without our own rows,
// ids (event_ids.json), anchors, maps (null: no map check, unit tests; else {status: Map(mapKey -> {status, why}), poi: {mapKey: poi}}
// of import_event_stages.py), boardSets (null: no event board; else the board sets {sets} of KHUX_EVENT_BOARDS)
// -> {evStage, stage, reward, sphere, sphereArray, sphereMasu, poi, maps, ids, boardReport, index: {entries, reasons, boardSets}}
// opts: {dramas} the drama ids available in our resources (a list or a Set; checked against quizDramas); {wwDramas} the drama ids
// the resources serve (WW index + generated pack; checked against wwScenes)
// the original music of an event quest over the story row's (see the header): {} when neither the record nor the overlay has it
function questMusic(q, over) {
  const own = q.bgm ? [q.bgm.field, q.bgm.battle, q.bgm.boss] : null;
  const sid = Number.isInteger(q.stageId) ? q.stageId : q.donorStageOfLaterRun;
  const m = own || ((over[String(sid)] || {}).bgm) || null;
  if (!m) return {};
  if (m.length !== 3 || !m.every((x) => Number.isInteger(x) && x > 0)) throw new Error(`events: music of stage ${sid} is not three sound ids: ${JSON.stringify(m)}`);
  return { bgmField: m[0], bgmBattle: m[1], bgmBoss: m[2] };
}

// Avatar boards in the Event Catalog (Events Part 7 Task 5, plan docs/superpowers/plans/2026-11-15-events-part7-avatar-boards.md):
// the private board records (KHUX_AVATAR_BOARDS, avatar-boards.js reads the same file) give one BOARD entry per census id, or per
// entry key when only khuxwiki dates the window (windowFromWiki, censusId null): that id is the value the Event Catalog keeps
// (player.events.kept) and avatar-boards.js isKept reads. An event record with the same census id lists its boards on its own
// entry. A BOARD entry has no evStage row and no quest; its number is a `rows` number of event_ids.json (append-only, the same
// space as the event rows: a census id that gets quests later keeps it). entry.avatarBoards [{key, group, type, window, price,
// labels, boards [{donorId, name}]}]; which board is served (and at which price) or held is joined at run time from
// game_data/avatar_boards.json (avatar-boards.js catalogIndex). The builder's held boards go to the entry whose window their note
// names (entry.held), else, with the unmapped ones, to index.avatarHeld (listed at the end of the catalogue with the reason).
// The level boards are not dated: no entry.
const BOARD_GROUP_TITLE = { outfit: 'Avatar Boards', gem: 'Gem Boards', skill: 'Skill Enhancement Boards', medal: 'Medal Boards', avatarCoin: 'Avatar Coin Boards',
  jewelBooster: 'Jewel Booster Boards', avatarCoinBooster: 'Avatar Coin Booster Boards', drawTicket: 'Draw Ticket Boards',
  vipCoin: 'Limited VIP Boards' };
const BOARD_NAMED = new Set(['outfit', 'medal', 'vipCoin']);
function boardEntryName(windows) {
  return [...new Set(windows.map((w) => w.group))].map((g) => {
    const t = BOARD_GROUP_TITLE[g] || 'Avatar Boards';
    if (!BOARD_NAMED.has(g)) return t;
    // Limited VIP boards (I-330, user 03-12): the set's name once, not «Set 1, Set 2, ...» (it hid the Remove button of Kept now)
    const short = (n) => (g === 'vipCoin' ? n.replace(/\s+\d+$/, '') : n);
    const names = [...new Set(windows.filter((w) => w.group === g).flatMap((w) => w.boards.map((b) => short(String(b.name)))))];
    return `${t}: ${names.length > 4 ? `${names.slice(0, 4).join(', ')} and ${names.length - 4} more` : names.join(', ')}`;
  }).join(' & ');
}
// a notice of the records with no quest and no card, not listed in the catalogue: the one rule of calendar-util.js (event-pages.js too)
const informativeEntry = require('./calendar-util').informative;
const heldWindow = (why) => { const m = /\(windows: (\d{4}-\d\d-\d\d)\.\.(\d{4}-\d\d-\d\d)\)/.exec(String(why || '')); return m ? [m[1], m[2]] : null; };
function avatarCatalog(out, records, ids, config, textOf) {
  const dated = ((records && records.entries) || []).filter((e) => e.group !== 'level' && Array.isArray(e.window) && e.window.length === 2);
  const byId = new Map();
  for (const e of dated) {
    const cid = e.censusId || e.key;
    if (!cid) throw new Error('events: an avatar board record has neither censusId nor key');
    if (!byId.has(cid)) byId.set(cid, []);
    byId.get(cid).push({ key: e.key, group: e.group, type: e.type, window: [...e.window], price: Number(e.price) > 0 ? Number(e.price) : null, labels: [...(e.labels || [])],
      boards: (e.boards || []).map((b) => ({ donorId: b.donorId, name: b.name })) });
  }
  let next = Math.max(0, ...Object.values(ids.rows), ...Object.values(ids.subRows || {})) + 1;
  const made = [];
  for (const [cid, windows] of byId) {
    const own = out.index.entries.find((x) => x.censusId === cid);
    if (!(cid in ids.rows)) ids.rows[cid] = next++;
    const evStageId = config.evStageBase + ids.rows[cid];
    const start = windows.map((w) => w.window[0]).sort()[0], end = windows.map((w) => w.window[1]).sort().slice(-1)[0];
    const board = { censusId: cid, evStageId, name: boardEntryName(windows), type: 'BOARD', start, end, stageIds: [], useAp: null, label: 'original', labels: [], noticeIds: [],
      banner: `/web/event/img/v${config.imgVersion}/${evStageId}.png`, boardSet: null, available: false, reason: 'avatarBoards', noQuests: 'avatarBoards', why: textOf('avatarBoards'),
      quests: [], avatarBoards: windows };
    // an event of the records lists the boards on its own entry; a record that is only an informative notice (noQuests 'board' /
    // 'notice', a scheduleLineOf line: event-pages.js hides it) becomes the BOARD entry itself, same number, so its boards are shown
    if (own && informativeEntry(own)) {
      const was = { noQuests: own.noQuests || null, ...(own.scheduleLineOf ? { scheduleLineOf: own.scheduleLineOf } : {}) }, notices = own.noticeIds || [];
      for (const k of Object.keys(own)) delete own[k];
      Object.assign(own, board, { noticeIds: notices, fromNotice: was });
      continue;
    }
    if (own) { own.avatarBoards = windows; continue; }
    made.push(board);
  }
  // the Avatar Board Catalog banner (Task 5b, user 15-11): in the Special tab, next to the Special Catalog banner, as the Event
  // Catalog banner above (the Training Grounds of the Special Catalog, eventType 0, Details -> the catalogue); its number is a
  // `rows` number under config.avatarCatalogKey (append-only, after the records seen so far); only when there are board entries
  // and the Training Grounds row (out.index.catalog). Its picture: an original banner (make_avatar_catalog_banner.py)
  if (config.avatarCatalogKey && byId.size && out.index.catalog) {
    if (!(config.avatarCatalogKey in ids.rows)) ids.rows[config.avatarCatalogKey] = next++;
    const id = config.evStageBase + ids.rows[config.avatarCatalogKey], cat = out.index.catalog;
    const row = evStageRow(id, [...cat.stageIds], { eventType: 0, detailUrl: config.avatarCatalogUrl });
    row.eventCategory = Number(config.avatarCatalogCategory) || 1;
    row.bannerUrl = `/web/event/img/v${config.imgVersion}/${id}.png`;
    out.avatarCatalogEvStage = row;
    out.index.avatarCatalog = { evStageId: id, stageIds: [...cat.stageIds], useAp: [...cat.useAp] };
  }
  checkRoom({ ...ids.rows, ...(ids.subRows || {}) }, 'evStage', config.evStageBase, config.evStageMax);
  checkNumbers({ ...ids.rows, ...(ids.subRows || {}) }, 'row', config.evStageMax - config.evStageBase);
  out.index.entries.push(...made.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.evStageId - b.evStageId)));
  // the builder's held boards: to the entry of their window, else listed apart
  const withBoards = out.index.entries.filter((x) => x.avatarBoards);
  out.index.avatarHeld = [];
  for (const h of (records && records.held) || []) {
    const w = heldWindow(h.why);
    const to = w && withBoards.find((x) => x.avatarBoards.some((b) => b.window[0] === w[0] && b.window[1] === w[1]));
    const item = { donorId: h.donorId, name: h.name, why: h.why };
    if (to) (to.held ||= []).push(item);
    else out.index.avatarHeld.push(item);
  }
  for (const u of (records && records.unmapped) || []) out.index.avatarHeld.push({ donorId: u.donorId, name: u.name, why: u.why });
}

// dateFixes (event_config.json, user 22-11): a record whose notice date is a typo (end before start: EV-0124 «2016-01-26»,
// EV-1123 «2020-03-17») takes the corrected date given there, with its source; the records are not touched
function applyDateFixes(records, fixes = {}) {
  return records.map((r) => {
    const f = fixes[r.censusId];
    return f ? { ...r, ...(f.start ? { start: f.start } : {}), ...(f.end ? { end: f.end } : {}) } : r;
  });
}

function buildEvents(records0, config, master, ids, anchors = {}, maps = null, boardSets = null, opts = {}) {
  const records = ticketCodes(ownObjectives(applyDatesOf(applyDateFixes(records0, config.dateFixes))));
  const dramas = opts.dramas ? new Set(opts.dramas) : null;
  const wwDramas = opts.wwDramas ? new Set(opts.wwDramas) : null;
  const bgmOver = (opts.bgm && opts.bgm.quests) || {};
  const timeTrials = opts.timeTrials !== undefined ? opts.timeTrials || {} : loadTimeTrials();
  checkRanges(master, config);
  const { ids: allIds, anchors: allAnchors } = allocateIds(records, ids, config, anchors);
  // board sets: census id -> set key (sets[].censusIds); every board numbered (append-only), rows kept for the sets handed out
  const sets = (boardSets && boardSets.sets) || [];
  const setOf = new Map();
  for (const st of sets) {
    for (const c of st.censusIds || []) {
      if (setOf.has(c) && setOf.get(c) !== st.setKey) throw new Error(`events: ${c} feeds two board sets (${setOf.get(c)}, ${st.setKey})`);
      setOf.set(c, st.setKey);
    }
  }
  if (boardSets) {
    for (const rec of records) {
      if (rec.boardSet && setOf.get(rec.censusId) !== rec.boardSet) {
        throw new Error(`events: ${rec.censusId} has boardSet ${rec.boardSet} but the board sets list it under ${setOf.get(rec.censusId) || 'none'}`);
      }
      // a challenge event's own boardSetKey (Part 4, the month's set, cited in the record): the board sets may not say otherwise
      if (rec.boardSetKey && setOf.has(rec.censusId) && setOf.get(rec.censusId) !== rec.boardSetKey) {
        throw new Error(`events: ${rec.censusId} has boardSetKey ${rec.boardSetKey} but the board sets list it under ${setOf.get(rec.censusId)}`);
      }
      // ... nor lack it (fix round 1, M3: a typo would send the coins to a balance no board ever reads)
      if (rec.boardSetKey && !sets.some((st) => st.setKey === rec.boardSetKey)) {
        throw new Error(`events: ${rec.censusId} has boardSetKey ${rec.boardSetKey}, which is not a set of the board sets (KHUX_EVENT_BOARDS)`);
      }
    }
  }
  const eb = boardSets ? eventBoards.buildEventBoards({ sets, master, ids: allIds, boosters: opts.builtBoosters || null, art: config.boardArt || {} }) : null;
  if (eb) allIds.boards = eb.ids.boards;
  const builtBoards = (k) => ((eb && eb.bySet[k]) || []);
  const enemies = new Set((master.enemy || []).map((e) => e.enemyId));
  const names = new Map((master.enemy || []).map((e) => [e.enemyId, e.name]));
  const masterRewards = new Set((master.reward || []).map((r) => r.rewardId));
  const ownRewards = new Map(); // rewardId -> {row, key} written by this run
  // Events Part 10b: the master's reward rows by id with their contents key (genDrops may reuse an original row, never alter it)
  const masterRewardKey = new Map((master.reward || []).map((r) => [r.rewardId, JSON.stringify((r.type || []).map((ty, k) => [ty, (r.id || [])[k] || 0, (r.num || [])[k], (r.odds || [])[k]]))]));
  const refs = storyRefs(master.stage);
  if (!refs.story.length) throw new Error('events: no story rows in the stage table');
  const thumbOf = playedThumb(maps, opts.thumbs || null);
  // map key -> a stage row of the master that loads it (stageBinId, or its own id when the bin is 0)
  const byMap = new Map();
  for (const s of master.stage || []) byMap.set(s.stageBinId || s.stageId, s);
  // I-348 (02-12-2026): the base master (stage_base.json) keeps one WW event row, 78510 «Equipping Medals for Beginners», that no
  // evStage row lists: the quest's own original row (same stage id and name), not a raid / Special stage nor another quest's map
  const listedStages = new Set();
  for (const r of master.evStage || []) {
    (r.stageId || []).slice(0, r.validStageId || 0).forEach((x) => listedStages.add(x));
    if (r.validStageWidthId && r.stageStartId && r.stageEndId) listedStages.add(`${r.stageStartId}-${r.stageEndId}`);
  }
  const listed = (id) => listedStages.has(id) || [...listedStages].some((k) => typeof k === 'string' && id >= Number(k.split('-')[0]) && id <= Number(k.split('-')[1]));
  const ownStubRow = (s, q) => !!(s && hasStage(q) && s.stageId === q.stageId && s.name === q.name && s.stageId < RAID_SPECIAL[0] && !listed(s.stageId));
  // skill ids of the master (a medal reward with an assigned skill must name one; no skill table: not checked)
  const skillIds = Array.isArray(master.skill) && master.skill.length ? new Set(master.skill.map((x) => x.skillId)) : null;
  const selected = selector(config);
  const resolveItem = itemResolver(master);
  const payable = payableOf(config, opts.builtBoosters ? new Set([...opts.builtBoosters].map(Number)) : null);
  const quizTypes = new Set(config.quizTypes || ['QUIZ']);
  const builtQuests = new Map(); // donor stage id -> {stageId, censusId, sig}: the same quest in a later record is served by that row
  const reasonText = config.reasonText || {};
  const textOf = (r) => { if (!reasonText[r]) throw new Error(`events: reason ${r} has no reasonText in event_config.json`); return reasonText[r]; };
  // name lookups of the generated maps (genMapOf): the master's enemy rows without the event rows (make-event-enemies.js: an event
  // row never answers a name lookup; opts.eventEnemyIds in the tests), built on first use
  let genLook = null;
  const lookGen = () => {
    if (genLook) return genLook;
    const evIds = opts.eventEnemyIds ? new Set(opts.eventEnemyIds) : require('./make-event-enemies').eventIds();
    const byName = new Map();
    const evByName = new Map(); // the event rows of a name: only to report them (genMapOf eventOnly), never an answer
    // the Part 3 Coliseum rows (make-colosseum.js PART3_ENEMY_IDS; opts.part3EnemyIds in the tests) answer a name only when it has no
    // other row: the rule row 21534 «Barrier Master» made EV-0682 / EV-0744 ambiguous against the story row 11534 (Coliseum Part 3)
    const coliByName = new Map();
    const p3 = opts.part3EnemyIds ? new Set(opts.part3EnemyIds) : new Set([...require('./make-colosseum').PART3_ENEMY_IDS, ...require('./make-colosseum').PART3B_ENEMY_IDS, ...require('./make-colosseum').PART4_ENEMY_IDS]);
    const coliId = (id) => p3.has(id);
    for (const e of master.enemy || []) {
      if (!e.name) continue;
      const to = evIds.has(e.enemyId) ? evByName : coliId(e.enemyId) ? coliByName : byName;
      const k = String(e.name).trim().toLowerCase();
      if (!to.has(k)) to.set(k, []);
      to.get(k).push(e.enemyId);
    }
    for (const v of [...byName.values(), ...evByName.values(), ...coliByName.values()]) v.sort((a, b) => a - b);
    const rowOf = new Map((master.enemy || []).map((e) => [e.enemyId, e]));
    const statsOf = (id) => { const e = rowOf.get(id) || {}; return JSON.stringify([e.hp, e.attack, e.defense, e.baseLv, e.validGrowth]); };
    genLook = { byName: (n) => byName.get(String(n).trim().toLowerCase()) || coliByName.get(String(n).trim().toLowerCase()) || [], eventByName: (n) => evByName.get(String(n).trim().toLowerCase()) || [], nameOf: (id) => names.get(id) || null, statsOf };
    return genLook;
  };
  const aliases = config.rewardTypeAliases || null;
  const isHsc = (rec) => !!config.hsc && rec.type === config.hsc.type;
  const out = { evStage: [], stage: [], reward: [], sphere: [], sphereArray: [], sphereMasu: [], ranking: [], rankingReward: [], evScoreReward: [], evMedalList: [],
    poi: {}, maps: [], genMaps: [], ids: allIds, anchors: allAnchors, skipped: [],
    boardReport: eb ? eb.report : null, index: { entries: [], reasons: {}, boardSets: {} }, thumbCopies: thumbOf.copies };
  const used = new Set();
  const builtMaps = new Map(); // map key -> our stage id built on it in this run

  // eventType served on /stage/event (bench 08-11): the client turns 1 into the board mode with the «Event Boards» button and 2 into
  // the raid mode (Raid Boards); original videos show no button on the quest list of a non-board event (Defeat Titan, donor 1).
  // A row of an entry whose board set is handed out and whose donor value is the board type (1): config.boardEventType (1), the Event
  // Boards button. A feeder with another donor value (a challenge event, donor 3) keeps it: no button. Otherwise a donor value in
  // config.servedEventTypes stays, except the board type, and anything else gives config.eventType (3, plain list); the donor value
  // stays in origEventType.
  const servedType = (t, boardSet) => {
    if (boardSet && t === config.boardEventType) return config.boardEventType;
    return Number.isInteger(t) && t !== config.boardEventType && (config.servedEventTypes || []).includes(t) ? t : config.eventType;
  };
  // processing order (Part 4 Task 4): the records numbered first come first, by the lowest stage number of their quests
  // (event_ids.json is append-only), so a quest served before keeps its map and its stage row when a newer record has the same
  // quest (the newer one shares it, sharedWith) or the same map key (the newer one waits, mapKeyUsed), whatever the file order.
  // The outputs are put back in record order after the loop.
  const rankOf = (rec) => Math.min(Infinity, ...(rec.quests || []).map((q) => allIds.entries[questKey(rec, q, allAnchors[rec.censusId])] || Infinity));
  const order = records.map((rec, i) => ({ rec, i, k: rankOf(rec) })).sort((a, b) => a.k - b.k || a.i - b.i);
  // the donor stage ids of every record quest (I-344 Part A rowShare: a map key that is one of them is a quest's own map)
  const ownStages = new Set(records.flatMap((rec) => (rec.quests || []).map((q) => q.stageId)));
  const ixMap = new Map();
  let recIx = 0;
  const put = (arr, obj) => { ixMap.set(obj, recIx); arr.push(obj); };
  for (const { rec, i } of order) {
    recIx = i;
    if (!selected(rec)) { put(out.skipped, { censusId: rec.censusId, reason: 'notSelected' }); continue; }
    const evStageId = config.evStageBase + allIds.rows[rec.censusId];
    const donorTypes = [...new Set((rec.evStage || []).map((r) => r.eventType))];
    const entry = { censusId: rec.censusId, evStageId, name: rec.name, type: rec.type, start: rec.start, end: rec.end, stageIds: [], useAp: null, label: 'original', labels: [],
      noticeIds: rec.notices || [], banner: `/web/event/img/v${config.imgVersion}/${evStageId}.png`, origEventType: donorTypes.length === 1 ? donorTypes[0] : donorTypes,
      eventType: servedType(donorTypes.length === 1 ? donorTypes[0] : null, null), boardSet: null,
      available: false, why: null, quests: [] };
    if (setOf.has(rec.censusId)) entry.boardSetKey = setOf.get(rec.censusId);
    else if (rec.boardSetKey) entry.boardSetKey = rec.boardSetKey;
    if (rec.sharedWith) entry.sharedWith = rec.sharedWith;
    // Task B of 02-12-2026 (user ruling): the beginner events listed from the start, whatever the Story week (event-calendar.js)
    if ((config.alwaysListed || []).includes(rec.censusId)) entry.alwaysListed = true;
    if (rec.cumulativeRows) entry.cumulativeRows = true; // I-344 Part B (ruling R2 (a)): day rows that list their stages cumulatively
    if (rec.noQuests) entry.noQuests = rec.noQuests;
    // Part 5 Task 3: the Event Catalog name of a record whose catalogue row the original banner names otherwise (EV-1089, banner
    // «Challenge Organization XIII Pt.1»; event_ids.json keys unchanged), and the record a datesOf line dated
    if (rec.catalogName) entry.catalogName = rec.catalogName;
    if (rec.datesFrom) entry.datesFrom = rec.datesFrom;
    // a second notice of an event (scheduleLineOf, Part 5 call 4: EV-0648 / EV-0678 beside EV-0647 / EV-0679, EV-0913 beside EV-0929):
    // never a row, a card or a catalogue row of its own (one card per event); its quests, if any, are the other record's
    const lineOf = rec.scheduleLineOf ? (typeof rec.scheduleLineOf === 'object' ? rec.scheduleLineOf.censusId : rec.scheduleLineOf) : null;
    if (lineOf) entry.scheduleLineOf = lineOf;
    // a record that builds no quest of its own: noQuests (board, coin, undated), a shared notice (built with the other row), no date
    const noBuild = rec.noQuests || (lineOf ? 'scheduleLine' : rec.sharedWith ? 'shared' : (!rec.start ? 'undated' : null));
    if (noBuild) {
      entry.reason = noBuild;
      entry.why = textOf(noBuild);
      put(out.index.entries, entry);
      continue;
    }
    // a High Score Challenge (Part 8 Task 6, hscPrepare): held without its thresholds or with a reward we cannot pay
    let hsc = null;
    if (isHsc(rec)) {
      const held = hscHoldOf(rec);
      const p = held ? null : hscPrepare(rec, resolveItem, payable, aliases);
      if (held || p.reason) {
        entry.reason = held || p.reason;
        entry.why = held ? textOf(held) : `${textOf(p.reason)} (${p.detail})`;
        put(out.index.entries, entry);
        continue;
      }
      hsc = p.hsc;
    }
    const labels = new Set();
    // the score thresholds stand for the original leaderboard (spec 1): a deviation, declared
    if (hsc) labels.add('hscThresholds');
    // a Damage Contest (Part 10c): the same High Score mode, scored on the damage of the run; the mark goes to the index
    if (hsc && hsc.damageContest) labels.add('damageContest');
    // time windows inside the day (Part 10c Task 5, event-time-windows.js): copied to the entry; reconstructed open hours and a Bonus
    // Time factor the notice does not give are declared
    if (rec.timeWindows) {
      try { timeWindows.check(rec.timeWindows); } catch (e) { throw new Error(`events: ${rec.censusId}: ${e.message}`); }
      entry.timeWindows = rec.timeWindows.map((w) => ({ ...w }));
      if (rec.timeWindows.some((w) => w.effect === 'open' && w.reconstructed)) labels.add('openWindowsReconstructed');
      // review I1: a Bonus Time boosts only drops below 100% (server.js rollDropTypes); a record with none: bonusHoursLater
      const boostable = (rec.quests || []).some((q) => [...(((q.drops || {}).enemies) || []), ...(((q.drops || {}).chests) || [])]
        .concat(Object.values((q.genDrops || {}).rows || {}).map((rows) => ({ rows })))
        .some((d) => (d.rows || []).some((r) => Number(r.odds) < 10000)));
      if (rec.timeWindows.some((w) => w.effect === 'dropBoost')) {
        if (!boostable) labels.add('bonusHoursLater');
        else if (rec.timeWindows.some((w) => w.effect === 'dropBoost' && w.factorAssumed)) labels.add('bonusHoursFactor');
      }
    }
    // an event whose original open hours are unknown, kept open all day (user 23-11-2026, Classic Donald): declared
    if (rec.openAllDay) labels.add('openAllDay');
    // short windows of the donor rows: open the whole Pacific day (label wholeDay, not original). A `shortWindow` record whose rows
    // are all whole days (the Surprise events) was open that whole Pacific day in the original too: oneDay, no label
    const shortDays = new Set();
    let cutWindow = false;
    for (const r of rec.evStage || []) {
      if (!shortWindowRow(rec, r, config.shortWindowHours)) continue;
      shortDaysOf(r, config.shortWindowHours).forEach((d) => shortDays.add(d));
      if (isShort([r.startTime, r.endTime], config.shortWindowHours)) cutWindow = true;
    }
    if (shortDays.size) {
      entry.days = [...shortDays].sort();
      if (rec.shortWindow && !cutWindow) entry.oneDay = true;
      else labels.add('wholeDay');
    }

    // a raid or Special quest: the whole record is left to make-raid / make-special
    const raidish = (rec.quests || []).map((q) => {
      for (const k of [q.stageId, mapKeyOf(q)]) {
        if (k >= RAID_SPECIAL[0] && k <= RAID_SPECIAL[1]) return `stage ${k}`;
        // a map copied under the quest's own key (levelShifted) is not the Special stage that serves the same file
        // (EV-0050 590060 on JP 60422 +10, which the Adamantite Treasure Trove Pt. 3 Special stage 971012 also uses; I-397)
        if (k !== q.stageId && isOwnCopy(q)) continue;
        const s = byMap.get(k);
        if (s && s.stageKind === STAGE_KIND && !ownStubRow(s, q)) return `stage ${s.stageId}`;
      }
      return enemyIdsOf(q).includes(EGGCOGNITO) ? `quest ${q.stageId} (Eggcognito)` : null;
    }).find(Boolean);

    let apMin = null;
    const donorRows = donorRowsOf(rec);
    const srcOf = new Map(); // index quest -> its record quest
    // the Union of a quest (unionQuests: donor stage id -> Union id), the player's own Union version only (routes-events.js)
    const unionOfStage = new Map();
    for (const [qname, byUnion] of Object.entries(rec.unionQuests || {})) {
      for (const [u, sid] of Object.entries(byUnion || {})) unionOfStage.set(sid, unionIdOf(u, `${rec.censusId} unionQuests «${qname}»`));
    }
    for (const q0 of rec.quests || []) {
      const key = questKey(rec, q0, allAnchors[rec.censusId]), stageId = config.stageBase + allIds.entries[key];
      // a quest with no original map in any source (map.source 'generate', Part 5 call 1): its own generated map, stageBinId = its
      // own stage id (as make-special.js); a JP 4.3.1 map of the same quest found by content (map.source 'jpTwin'): label jpTwinMap,
      // and levelShifted when the same layout is used at the quest's own level (map.levelShifted, user 10-11-2026)
      // A levelShifted map is a copy of the JP file with every enemy level shifted: it gets its own key (its own stage id, the JP
      // file in fromKey for recon/tools/import_event_stages.py), since the JP file itself may be the own map of another quest at its
      // original level (Demyx II 66950, the Daily XIII maps)
      const srcMap = (q0.map || {}).source, gen = srcMap === 'generate', shifted = !!(q0.map || {}).levelShifted;
      const mapKey = gen || shifted ? stageId : mapKeyOf(q0);
      const fromKey = shifted ? mapKeyOf(q0) : null;
      const qLabels = labelIds(q0.label, config.labelPhrases);
      const ensure = (l) => { if (!qLabels.includes(l)) qLabels.push(l); };
      if (gen) { ensure('wikiRoom'); const k = qLabels.indexOf('mapIncomplete'); if (k >= 0) qLabels.splice(k, 1); }
      // several areas from the khuxwiki page, laid out on original maps of the same rooms where they survive (genAreasOf)
      if (gen && q0.genAreas) ensure('wikiAreas');
      // chance squads (removed at random at /stage/start) and rebuilt material spots (plan 2026-11-23-chance-spawns-materials)
      const gAreas = (gen && q0.genAreas && q0.genAreas.areas) || [];
      // the chance squads of an original map: random_squads.json + its rare squads (RARE_NAMES, owner 15-12-2026)
      const randSq = !gen && maps ? withRareSquads((opts.randomSquads || {})[String(mapKey)],
        rareRuleApplies(q0, (id) => names.get(id) || null) ? rareSquadsOf(maps.poi[String(mapKey)], (id) => names.get(id) || null, ((q0.targets || [])[0] || {}).id) : null) : null;
      if (gAreas.some((a) => (a.groups || []).some((g) => g.chance && !g.target)) || randSq) ensure('chanceSpawns');
      if (gAreas.some((a) => Array.isArray(a.materials) && a.materials.length)) ensure('materialSpots');
      if (srcMap === 'jpTwin') ensure('jpTwinMap');
      if ((q0.map || {}).levelShifted) ensure('levelShifted');
      // a same-series layout twin (Events Part 5, user decision 7, 10-11-2026; map.layoutTwin {fromKey, swaps [{from, to}], why}): the
      // quest's own map file is lost; the JP map of another run of the same series (same room, enemies and target, map level 1) is
      // copied under the quest's own key with the enemy id of that run replaced by this run's own row (recon/tools/import_event_stages.py
      // enemySwaps). Layout reconstructed, enemy row original: label seriesLayoutTwin; served only once the import marks it layoutTwin
      const lt = (q0.map || {}).layoutTwin || null;
      // label null (EV-1433 / EV-1501, user 04-12-2026): the WW master names the copied map as the quest's own (stageBinId 743680),
      // so the copy under the quest's key is its original map: no label
      if (lt && lt.label !== null) ensure(lt.label || 'seriesLayoutTwin'); // jpReplayLayoutTwin: the JP replay map of the same stage (Org XIII 2016-17)
      const swaps = (config.mapEnemySwaps || {})[String(fromKey || mapKey)];
      const swapped = swapEnemies(q0, swaps, names);
      // a swap may name its own label (I-344 Part F 29-11: 740249, the target swapped to its April row read from footage, hpCupFootage)
      if (swapped) for (const w of swaps) ensure(w.label || 'wwEnemy');
      // AP of the khuxwiki page of this run over the surviving stage row (private builder rule, conflict recorded in the record)
      if ((q0.conflicts || []).some((c) => c.kind === 'ap' && c.resolution === 'khuxwiki')) qLabels.push('wikiAp');
      // Events Part 10c Task 4: the original clear could summon a raid boss (record raidSummon {boss, why}); no served raid row of that
      // boss has the HP of the period (spec: only such a row may be summoned), so the quest is served without it, declared
      if (q0.raidSummon) ensure('raidSummonLater');
      let q = swapped || q0;
      const wiki = qLabels.includes('wikiQuest');
      const { row: donorRow, guess: rowGuess } = rowOfQuest(donorRows, q0);
      const item = { key, donorStageId: q.stageId, donorRow: donorRow ? donorRow.eventStageId : null, ...(rowGuess ? { rowGuess: true } : {}), stageId, name: q.displayName || q.name, ap: q.ap, level: q.level, window: q.window || null, served: false, status: NOT_SERVED,
        why: null, labels: qLabels, mapKey, mapStatus: gen ? 'generated' : (q.map || {}).status || null };
      // I-494: a wrong year (EV-0124, 2017-01-19 .. 2016-01-26) made a week-long challenge open on one weekday only
      if (q.window && utcMs(q.window[1]) < utcMs(q.window[0])) throw new Error(`events: ${rec.censusId} quest ${q.stageId ?? key}: the window ends before it starts (${q.window.join(' .. ')})`);
      if (q.window && isShort(q.window, config.shortWindowHours)) item.days = daysOf(q.window);
      if (q0.apPeriods !== undefined) item.apPeriods = apPeriodsOf(q0, `${rec.censusId} quest ${q0.stageId}`);
      if (unionOfStage.has(q0.stageId)) item.union = unionOfStage.get(q0.stageId);
      // a quest of a datesOf target that the line does not name opens on its own original day (applyDatesOf)
      if (rec.datesOfQuests && !rec.datesOfQuests.includes(q0.stageId)) item.openFrom = rec.origStart;
      // a quest the original notice opened later than its event (record quest openFrom, a Pacific day; I-344 Part G2: EV-0178 Pt. 16-30
      // «available starting from Apr. 20, 2017», notice 27133): listed from the Shop week that reaches that day, as above
      else if (typeof q0.openFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q0.openFrom) && (!rec.start || q0.openFrom > rec.start)) item.openFrom = q0.openFrom;
      if ((q0.map || {}).levelShifted) { const ls = q0.map.levelShifted; item.levelShift = { from: ls.from, to: ls.to, delta: ls.delta }; }
      entry.quests.push(item);
      srcOf.set(item, q0);
      qLabels.forEach((l) => used.add(l));
      if (raidish) { item.reason = 'raidSpecial'; item.why = 'raid or Special quest'; continue; }
      // a quest rebuilt from the wiki page only: with no map key or no enemy id there is nothing to build
      if (wiki && (!Number.isInteger(mapKey) || !(q.enemies || []).some((e) => Number.isInteger(e.id)))) { item.reason = 'wikiEmpty'; item.why = textOf('wikiEmpty'); continue; }
      // an objective known only as text (code null): held with its text, never a stopgap code (plan Global Constraints)
      const unmapped = (q.objectives || []).filter((o) => o.code === null || o.code === undefined);
      if (unmapped.length) { item.reason = 'objectiveUnmapped'; item.why = `${textOf('objectiveUnmapped')} (${unmapped.map((o) => `«${o.text || '?'}»`).join('; ')})`; continue; }
      // Events Part 10a: a data-hole quest whose map is generated in Part 10b (map.source 'generateLater'): held, never listed for generation yet
      if ((q0.map || {}).source === 'generateLater') { item.reason = 'mapUnusable'; item.why = 'map not usable: map to generate (Events Part 10b)'; continue; }
      let genEntry = null;
      if (gen) {
        // no world: no room to generate the map in
        if (!Number.isInteger(q.worldId)) { item.reason = 'wikiEmpty'; item.why = textOf('wikiEmpty'); continue; }
        // the JP table names a «variant» target (亜種: the Ω form, Part 5 Task 2) where the record keeps the plain khuxwiki name: the
        // plain row would be another enemy (plan: a variant is its own enemy, never substituted); held until the record names the Ω row
        const tname = ((q.targets || [])[0] || {}).name || '';
        const jpT = String((q.jpTable || {}).target || '');
        // A target read on worldwide footage (source 'footage', owner 17-12-2026: Xemnas XI 701510 shows the plain Trickmaster, model and
        // HP) rules over the JP table: the WW run did not use the variant
        const seen = ((q.targets || [])[0] || {}).source === 'footage';
        if (/variant/i.test(jpT) && !/Ω/.test(tname) && !seen) { item.reason = 'enemyMissing'; item.why = `enemies not in the master: ${tname} variant (JP table «${jpT}»: the Ω form, not named in the record)`; continue; }
        const g = genMapOf(q, stageId, lookGen());
        if (g.missing.length) { item.reason = 'enemyMissing'; item.why = `enemies not in the master: ${g.missing.join(', ')}`; continue; }
        if (g.ambiguous.length) {
          item.reason = 'enemyAmbiguous';
          item.why = `${textOf('enemyAmbiguous')} (${g.ambiguous.map((a) => `${a.name}: ${a.eventOnly ? 'event rows only, an explicit id is needed: ' : ''}${a.ids.join(', ')}`).join('; ')})`; continue;
        }
        // «Collect all materials» needs materials on the map: the khuxwiki pages give none for a generated map, so the objective
        // could never be met as the original (nothing half-served)
        // (Part 10c review: code 18 counts enemy material drops, not chests: page treasures do not help)
        // Since plan 2026-11-23-chance-spawns-materials the map's own material spots (MAP materials, STG [15], as the 20 served
        // original maps with this objective) are rebuilt from the infobox totals (genAreas areas[].materials): then it is served
        const chests = (q.objectives || []).filter((o) => o.code === 18);
        const hasSpots = (g.entry.areas || []).some((a) => Array.isArray(a.materials) && a.materials.length);
        if (chests.length && !hasSpots) { item.reason = 'mapUnusable'; item.why = `map not usable: a generated map has no materials for «${chests[0].text}» (no treasure on the khuxwiki page)`; continue; }
        // «Open all treasure chests» (code 17) needs chests on the map (04-12-2026, tester: Going the Distance R1 had none): a generated
        // map gets them only from the khuxwiki areas (genAreas areas[].chests); none (a flat entry, or a page listing no treasure) holds it
        const open = (q.objectives || []).filter((o) => o.code === 17);
        const nChests = (g.entry.areas || []).reduce((n, a) => n + (Number(a.chests) || 0), 0);
        if (open.length && !nChests) { item.reason = 'mapUnusable'; item.why = `map not usable: a generated map has no chests for «${open[0].text}» (no treasure on the khuxwiki page)`; continue; }
        genEntry = g.entry;
        // rare squads of a flat generated map (RARE_NAMES, owner 15-12-2026)
        if (genEntry.chance && !qLabels.includes('chanceSpawns')) { qLabels.push('chanceSpawns'); used.add('chanceSpawns'); item.labels = qLabels; }
        // Events Part 10b: calibrated drops of a generated map (record genDrops {byName {name: rewardId}, target, rows {rewardId: rows}})
        const gd = q.genDrops;
        if (gd) {
          // a byName value may be a list of rows, given in turn to the squads of that name (enemies, then targetWith): one name can
          // carry more items than a row holds (24-11, EV-0123 Nova Fest)
          const byName = gd.byName || {}, turn = new Map();
          const rowOf = (name) => {
            const v = byName[name];
            if (!Array.isArray(v)) return v;
            const k = turn.get(name) || 0;
            turn.set(name, k + 1);
            return v[k % v.length];
          };
          for (const m of [...genEntry.enemies.flat(), ...(genEntry.targetWith || [])]) if (byName[m.name]) m.reward = rowOf(m.name);
          const first = (name) => (Array.isArray(byName[name]) ? byName[name][0] : byName[name]);
          for (const e of g.enemies) e.reward = e.target ? gd.target || 1 : first(e.name) || 1;
          if (gd.target) genEntry.targetReward = gd.target;
          // item chests of the notice's medal (genDrops.chests {code: rewardId}, 25-11): on every area holding that code
          if (gd.chests) for (const ar of genEntry.areas || []) {
            const crw = Object.fromEntries(Object.entries(gd.chests).filter(([c]) => (ar.chestCodes || []).includes(c)));
            if (Object.keys(crw).length) ar.chestRewards = crw;
          }
          // rows paying Event Coins (type 15) are rebuilt coin drops (I-297, user 25-11), not a drop the notice named
          // a drop the khuxwiki page names (label wikiDrop, I-344 Part E ruling R-E7) is not a calibrated one
          // I-344 Part G batch G3 (user 30-11-2026): the quest's own original drop rows (the 1.x reward table of 2016, genDrops.original)
          // given to the enemies of its rebuilt map: label originalDrops, whatever they pay (medals or Event Coins)
          const dl = gd.original ? 'originalDrops'
            : Object.values(gd.rows || {}).some((rows) => rows.some((x) => x.type === 15)) ? 'coinDropsRebuilt' : 'dropsCalibrated';
          if (!qLabels.includes(dl) && !(dl === 'dropsCalibrated' && qLabels.includes('wikiDrop'))) { qLabels.push(dl); item.labels = qLabels; }
          // original rows with some members (or chests) kept on their earlier rebuilt row (genDrops.rebuilt {names, chests, rows}, patch #24,
          // user 30-11-2026): both labels, the rebuilt one by what those rows pay
          if (gd.original && gd.rebuilt) {
            const rl = (gd.rebuilt.rows || []).some((r0) => ((gd.rows || {})[String(r0)] || []).some((x) => x.type === 15)) ? 'coinDropsRebuilt' : 'dropsCalibrated';
            if (!qLabels.includes(rl)) { qLabels.push(rl); item.labels = qLabels; }
          }
        }
        q = { ...q, enemies: g.enemies, targets: g.targets };
      }
      // an enemy or target without an integer id cannot be looked up: on an unusable map the map is the cause, else it is listed by name
      const noId = wiki ? [] : [...new Set([...(q.enemies || []), ...(q.targets || [])].filter((e) => !Number.isInteger(e.id)).map((e) => `${e.name || 'unnamed'} (no id)`))];
      const missing = [...enemyIdsOf(q).filter((id) => Number.isInteger(id) && !enemies.has(id)), ...noId];
      if (missing.length) {
        const rep = maps ? maps.status.get(mapKey) : null;
        const stat = (q.map || {}).status;
        const unusable = maps ? (!rep || rep.status !== 'imported') : (stat !== undefined && stat !== null && stat !== 'ok');
        if (unusable && missing.length === noId.length) { item.reason = 'mapUnusable'; item.why = `map not usable: ${stat || (rep && rep.status) || 'not imported'}`; continue; }
        item.reason = 'enemyMissing'; item.why = `enemies not in the master: ${missing.join(', ')}`; continue;
      }
      // a quest whose khuxwiki objective text contradicts the donor code (private record, Task 1 ruling): held until confirmed
      if ((q0.objectiveMismatch || []).length) { item.reason = 'objectiveMismatch'; item.why = textOf('objectiveMismatch'); continue; }
      // rewards (Part 4 Task 4): our item ids, a type we cannot pay holds the quest (never passed to the client), Boosters later
      const paid = remapItems(aliasRewardTypes(q, aliases), resolveItem, payable);
      if (paid.unknownTypes.length) { item.reason = 'rewardTypeUnknown'; item.why = `${textOf('rewardTypeUnknown')} (${paid.unknownTypes.join('; ')})`; continue; }
      if (paid.missing.length) { item.reason = 'rewardItemMissing'; item.why = `${textOf('rewardItemMissing')} (${paid.missing.join('; ')})`; continue; }
      const noSkill = skillIds ? (paid.q.objectives || []).map((o) => (o && o.reward) || {}).filter((r) => r.skillId && !skillIds.has(r.skillId)) : [];
      if (noSkill.length) { item.reason = 'rewardItemMissing'; item.why = `${textOf('rewardItemMissing')} (${noSkill.map((r) => `skill ${r.skillId}`).join('; ')})`; continue; }
      q = paid.q;
      // «Booster only»: no objective or first-clear reward but Boosters. Drops are not counted (fix round 1, M5: a quest with drops
      // and only a Booster objective is held too; docs/notes/events.md)
      const otherRewards = (q.objectives || []).filter((o) => (o.reward || {}).type).length + (q.firstClear || []).length;
      if (paid.boosters.length && !otherRewards) { item.reason = 'boosterOnly'; item.why = textOf('boosterOnly'); continue; }
      // a quiz quest asks its question on a board shown in its before drama: served only with that drama (config quizDramas)
      const dr = q.drama || {};
      // a quest of another record type flagged `quiz` (I-344 Part E ruling R-E1: the KHIII Pop Quiz of the CELEB EV-1091) too
      const quiz = (quizTypes.has(rec.type) || q0.quiz === true) && !!(dr.before || (dr.beforeIds || []).length);
      const quizDrama = quiz ? quizDramaOf(config, key, dramas, dr) : null;
      // a quest with before scenes of its own (the key of a quest without any is not checked, as quizDramas)
      const sceneDrama = quiz || !(dr.before || (dr.beforeIds || []).length) ? null : sceneDramaOf(config, key, dr, dramas);
      // a quest whose original before / after scenes the worldwide resources serve (I-375): its own ids and types (config wwScenes)
      if (quiz && (config.wwScenes || {})[key]) throw new Error(`events: wwScenes ${key}: a quiz quest takes its board from quizDramas`);
      if (sceneDrama && (config.wwScenes || {})[key]) throw new Error(`events: wwScenes ${key}: listed in sceneDramas too`);
      // (the key of a quest without scenes of its own is not checked, as sceneDramas)
      const ownScenes = !!(dr.before || dr.after || (dr.beforeIds || []).length || (dr.afterIds || []).length);
      // a Union twin without scenes of its own: those of the quest it is rebuilt from (wwScenes unionTwinOf)
      const wwScene = quiz || sceneDrama ? null : ownScenes ? wwSceneOf(config, key, dr, wwDramas)
        : wwTwinSceneOf(config, key, rec, q0, unionOfStage, (q) => questKey(rec, q, allAnchors[rec.censusId]), wwDramas);
      // the bookkeeping of a served quest (its own stage row, or the row of the same quest in an earlier record)
      const coins = [...(q.objectives || []).map((o) => o.reward || {}), ...(q.firstClear || []), ...((q.drops || {}).enemies || []).flatMap((e) => e.rows || []),
        ...((q.drops || {}).chests || []).flatMap((e) => e.rows || [])].some((x) => x.type === COIN_TYPE);
      const markServed = (sid) => {
        item.served = true; item.status = 'served';
        if (sid !== stageId) item.stageId = sid;
        if (!entry.stageIds.includes(sid)) entry.stageIds.push(sid);
        apMin = apMin === null ? q.ap : Math.min(apMin, q.ap);
        if (paid.boosters.length) { item.boosters = paid.boosters.map((x) => ({ ...x })); item.labels.push('boosterLater'); }
        if (paid.built.length) { item.boosterRewards = paid.built.map((x) => ({ ...x })); item.labels.push('boosterEffect'); }
        if (quizDrama && quizDrama.label) item.labels.push(quizDrama.label);
        if (sceneDrama) item.labels.push(sceneDrama.label);
        if (wwScene && wwScene.label) item.labels.push(wwScene.label);
        item.labels.forEach((l) => { labels.add(l); used.add(l); });
        const offIds = quizDrama || sceneDrama ? [] : dr.beforeIds || [];
        if (!wwScene && ((dr.before && !quizDrama && !sceneDrama) || (dr.after && !(quizDrama && quizDrama.after.length)))) { item.drama = { beforeIds: offIds, afterIds: dr.afterIds || [] }; labels.add('dramaOff'); }
        // Event Coins go to the entry's board set (boardSetKey); without one they are logged, not paid (noBoardSet)
        if (coins) labels.add(entry.boardSetKey ? 'eventCoins' : 'noBoardSet');
      };
      // the same quest in an earlier record (a rerun: same donor stage, same values): served by that stage row (sharedWith); its
      // objectives are paid once, as any quest's
      const sig = questSig(q, mapKey, paid.boosters);
      const twin = hasStage(q0) ? builtQuests.get(q0.stageId) : null;
      // a quest paying Event Coins is shared only between entries of the same board set (fix round 1, I2: its coins go to the set
      // of the entry that built it); otherwise the later one waits (mapKeyUsed below)
      const sameSet = !coins || (twin && (twin.setKey || null) === (entry.boardSetKey || null));
      // a High Score quest is never shared: its score counts for its own event (routes-hsc.js finds the event by stage)
      if (twin && twin.censusId !== rec.censusId && twin.sig === sig && !quiz && sameSet && !hsc && !twin.hsc) {
        item.sharedWith = twin.censusId;
        markServed(twin.stageId);
        continue;
      }
      const clash = byMap.get(mapKey);
      if (clash && !ownStubRow(clash, q0)) { item.reason = 'mapKeyUsed'; item.why = `map key ${mapKey} is the map of stage ${clash.stageId}`; continue; }
      // a generated map (genMapOf): listed in event_gen_maps.json (recon/tools/gen_story_maps.py, config key `events`), served or
      // not; with the map report (live run) served only once gen_story_maps.py has written it (maps.generated, its report): a stage
      // row never points at a map file the resources do not have. Its POI (no drops: reward row 1) is written by gen_story_maps.py
      // calibrated drop rows (genDrops): a row the master or this run holds with other contents holds the quest (never overwritten)
      const genRows = [];
      if (gen && q.genDrops) {
        const bad = [];
        // the client reads a reward row as int[4]: a longer row holds the quest (one such row made the server drop the whole table)
        const long = Object.entries(q.genDrops.rows || {}).filter(([, rows]) => rows.length > 4).map(([r0]) => r0);
        if (long.length) { item.reason = 'rewardRowTooLong'; item.why = `calibrated reward rows over 4 items: ${long.join(', ')}`; continue; }
        // our item ids (itemResolver, as every other reward): the original 2016 rows carry the 2016 medal ids (Christmas Sora 5★ =
        // 23115, tester report 08-12: a medal the client does not know crashed the result screen and showed «unloading» medals)
        const missingIds = [];
        const genDropRows = Object.entries(q.genDrops.rows || {}).map(([r0, rows]) => [r0, resolveItem ? rows.map((x) => resolveItem(x, missingIds)) : rows]);
        if (missingIds.length) { item.reason = 'rewardItemMissing'; item.why = `${textOf('rewardItemMissing')} (${[...new Set(missingIds)].join('; ')})`; continue; }
        for (const [r0, rows] of genDropRows) {
          const r = Number(r0), key = JSON.stringify(rows.map((x) => [x.type, x.id || 0, x.num, x.odds]));
          const prev = masterRewardKey.has(r) ? masterRewardKey.get(r) : (ownRewards.get(r) || {}).key;
          if (prev !== undefined && prev !== key) bad.push(r);
          else if (prev === undefined) genRows.push([r, rows, key]);
        }
        if (bad.length) { item.reason = 'rewardRowsMissing'; item.why = `reward rows missing: ${bad.join(', ')} (calibrated drop row id held by other contents)`; continue; }
      }
      if (gen) {
        put(out.genMaps, { ...genEntry, censusId: rec.censusId });
        if (maps && !(maps.generated || new Set()).has(stageId)) {
          item.reason = 'mapUnusable'; item.why = 'map not usable: generated map not built yet (recon/tools/gen_story_maps.py, config key events)'; continue;
        }
      }
      // difficulty variants of one record share a donor map (same stageBinId, map and POI written once: the POI holds only the
      // uid -> reward rows of the map file, the level of a variant is its stage row's addLevel); another record or other drops: not served
      const prior = gen ? null : builtMaps.get(mapKey);
      const dropsKey = JSON.stringify(dropsOf(q.drops));
      // quiz answer maps (Part 4 Task 6, coordinator ruling): every original quiz run sent its stages to the same answer maps
      // (720510 / 720520 / 720530, 740260-740262), so a quiz stage of another quiz record shares the map key when the drops are equal
      const quizShare = !!(prior && quiz && prior.quiz && prior.dropsKey === dropsKey);
      // Surprise event maps (user 10-11-2026): every Surprise run used the same map (741710; 743840 for the Holiday Draw Tickets),
      // so a quest of another `shortWindow` record shares the map key whatever its objective rewards (each keeps its own stage row);
      // the drops are in the shared map file, so they must still be equal (the check below)
      const surpriseShare = !!(prior && rec.shortWindow && prior.shortWindow);
      // a JP twin map (Part 5 Task 3, map.source 'jpTwin': the map of the same quest, same enemies, counts, target and level) may be the
      // own map of another record's quest (the Daily XIII maps): one map file for both, so the drops must be equal (the check below);
      // data-hole records only (rec.dataHole, fix round 1), as binShare
      const twinShare = !!(prior && rec.dataHole && (srcMap === 'jpTwin' || prior.jpTwin));
      // a record rebuilt from the surviving stage rows of the 2016-17 data hole (rec.dataHole, Part 5): the original stage row of a
      // quest loaded another stage's map (its stageBinId: the Daily XIII quests of EV-0333 on the maps of the monthly runs, user
      // 10-11-2026), so it shares that map file; the drops must be equal (the check below). Records without that evidence keep the Part 4 rule
      const donorBin = (q0.map || {}).stageBinId;
      // census 23-11 (C1: EV-0529 on EV-0783's maps, EV-1119 on EV-1019's): on any record when the map is the holder quest's own
      // map (its donor stage id is the key), not only in the data hole
      const binShare = !!(prior && !gen && !shifted && Number.isInteger(donorBin) && donorBin === mapKey && donorBin !== q0.stageId
        && (rec.dataHole || prior.ownKey === mapKey) && !(prior.shortWindow && !rec.shortWindow));
      // (a Surprise map, held by a shortWindow record, is shared by shortWindow records only, whatever the processing order)
      // the same evidence in the other processing order (I-344 Part B, 28-11): the holder quest's own map came first through a quest
      // whose stage row loads it (EV-1180 Stitch 2020 on the maps of EV-1085's Chip & Dale quests); the drops must be equal
      const ownerShare = !!(prior && !gen && !shifted && q0.stageId === mapKey && prior.binUser && !(prior.shortWindow && !rec.shortWindow)
        // the holder's map item must be the plain file: its part sources / layout twin / swaps would apply to this quest too
        && !prior.mapItem.partSources && !prior.mapItem.layoutTwin && !(prior.mapItem.enemySwaps || []).length);
      // from now on the key is the owner's (a later quest whose stage row loads it shares it through binShare)
      if (ownerShare) prior.ownKey = q0.stageId;
      // I-344 Part A (28-11-2026): runs of one quest (same name, other donor stages) whose original stage rows all load this map (the map's own stage, or a
      // stageBinId naming it, when the key is the own stage of a record quest: «Daily Event: Avatar Coins» 743680 / 743830 /
      // 744210) share it whatever the processing order; the
      // drops must be equal (the check below)
      const namesKey = !gen && !shifted && (q0.stageId === mapKey || (Number.isInteger(donorBin) && donorBin === mapKey));
      const rowShare = !!(prior && namesKey && prior.namesKey && ownStages.has(mapKey) && q0.stageId !== prior.ownKey && prior.mapItem.name === q.name);
      if (prior && prior.censusId !== rec.censusId && !quizShare && !surpriseShare && !twinShare && !binShare && !rowShare && !ownerShare) { item.reason = 'mapKeyUsed'; item.why = `map key ${mapKey} is the map of event stage ${prior.stageId} too`; continue; }
      if (prior && prior.dropsKey !== dropsKey) { item.reason = 'mapKeyUsed'; item.why = `map key ${mapKey} is shared with event stage ${prior.stageId} but the drops differ`; continue; }
      // every candidate goes into event_maps.json (the list import_event_stages.py imports), served or not
      const mapItem = prior ? prior.mapItem : { stageId, key: mapKey, mapStatus: item.mapStatus, censusId: rec.censusId, world: q.worldId, name: q.name, rooms: q.room || [], level: q.level, addLevel: q.addLevel || 0,
        targets: (q.targets || []).map((t) => t.id), enemies: (q.enemies || []).map((e) => ({ name: e.name, enemyId: e.id, level: e.level, n: e.count, reward: e.reward, rooms: e.rooms || [], target: !!e.target })),
        drops: q.drops || null, served: false, ...(item.levelShift ? { levelShift: item.levelShift, fromKey } : {}),
        ...(lt ? { fromKey: lt.fromKey, enemySwaps: lt.swaps || [], layoutTwin: true } : {}),
        // map parts the JP dump dropped as dedup stubs, taken from their source part (recon/tools/import_event_stages.py partSources)
        ...((q.map || {}).partSources ? { partSources: q.map.partSources } : {}) };
      if (!prior) { builtMaps.set(mapKey, { stageId, censusId: rec.censusId, dropsKey, mapItem, quiz, shortWindow: !!rec.shortWindow, jpTwin: srcMap === 'jpTwin', ownKey: q0.stageId, namesKey,
        binUser: !gen && !shifted && Number.isInteger(donorBin) && donorBin === mapKey && donorBin !== q0.stageId }); if (!gen) put(out.maps, mapItem); }
      const newRewards = [];
      if (maps && !gen) {
        // the original map file (recon/tools/import_event_stages.py report): not imported -> not served
        const st = maps.status.get(mapKey);
        if (!st || st.status !== 'imported') { item.reason = 'mapUnusable'; item.why = mapItem.why = `map not usable: ${st ? `${st.status}, ${st.why}` : 'not imported (recon/tools/import_event_stages.py)'}`; continue; }
        // the same JP layout at the quest's own level (levelShift, event_maps.json): the import must have applied the shift to the
        // copied map (report levelShifted), else the enemies would fight at the JP level
        if (lt && !st.layoutTwin) { item.reason = 'mapUnusable'; item.why = mapItem.why = `map not usable: layout twin of ${lt.fromKey} not applied by recon/tools/import_event_stages.py`; continue; }
        if (item.levelShift && !st.levelShifted) { item.reason = 'mapUnusable'; item.why = mapItem.why = `map not usable: level shift ${item.levelShift.from} -> ${item.levelShift.to} not applied by recon/tools/import_event_stages.py`; continue; }
        // the map's rooms must be of the quest's world (roomWorlds by room prefix; a prefix missing there is another world).
        // neutralRooms {prefix: home world}: fits its home world, or any world when another room of the map is of the quest's
        // world. worldExceptions {mapKey: why}: maps checked by hand (EV-0282, EV-0293: donor world kept on another world's rooms)
        const worldOf = (rm) => (config.roomWorlds || {})[rm.slice(0, 2)], neutral = config.neutralRooms || {};
        const ownRoom = (st.rooms || []).some((rm) => !(rm.slice(0, 2) in neutral) && worldOf(rm) === q.worldId);
        const off = (st.rooms || []).filter((rm) => (rm.slice(0, 2) in neutral ? !(neutral[rm.slice(0, 2)] === q.worldId || ownRoom) : worldOf(rm) !== q.worldId));
        if (off.length && !(String(mapKey) in (config.worldExceptions || {}))) {
          item.reason = 'worldMismatch'; item.why = mapItem.why = `rooms of another world than ${q.worldId}: ${[...new Set(off)].join(', ')}`; continue;
        }
        // map data restored from the JP dedup stubs and rooms completed by the room build: declared (mapRestoreLabels)
        for (const l of mapRestoreLabels(st, config)) if (!qLabels.includes(l)) { qLabels.push(l); used.add(l); }
        // reward rows of the map's enemies and chests: the master's, or the original rows of the record's drops (written here); else not served
        const known = dropRows(q), missing = [];
        for (const r of poiRewards(maps.poi[String(mapKey)] || {})) {
          if (masterRewards.has(r)) continue;
          const d = known.get(r);
          if (!d || d.conflict) { missing.push(r); continue; }
          const own = ownRewards.get(r);
          if (own && own.key !== d.key) { missing.push(r); continue; }
          if (!own) newRewards.push([r, d]);
        }
        if (missing.length) { item.reason = 'rewardRowsMissing'; item.why = mapItem.why = `reward rows missing: ${missing.join(', ')}`; continue; }
      }
      // last, so the quiz quests held for their board are otherwise ready (the quiz boards task draws those first)
      if (quiz && !quizDrama) { item.reason = 'quizTextMissing'; item.why = textOf('quizTextMissing'); continue; }
      for (const [r, rows, key] of genRows) { if (ownRewards.has(r)) continue; const row = rewardRowOf(r, rows); ownRewards.set(r, { row, key }); put(out.reward, row); }
      if (maps && !gen) {
        for (const [r, d] of newRewards) { const row = rewardRowOf(r, d.rows); ownRewards.set(r, { row, key: d.key }); put(out.reward, row); }
        out.poi[String(mapKey)] = withRandomSquads(mapKey, maps.poi[String(mapKey)], randSq);
      }
      mapItem.served = true;

      const r = q.restrictions || {};
      const ref = refs.of(q.worldId);
      const room = genEntry ? { name: genEntry.room } : (q.room || [])[0] || {};
      const thumb = thumbOf(gen, stageId, mapKey, q.worldId);
      const before = quizDrama ? quizDrama.ids : sceneDrama ? sceneDrama.ids : wwScene ? wwScene.before : [];
      const beforeTypes = wwScene ? wwScene.beforeTypes : before.map(() => 0);
      const after = wwScene ? wwScene.after : quizDrama ? quizDrama.after : [], afterTypes = wwScene ? wwScene.afterTypes : after.map(() => 0);
      put(out.stage, { ...JSON.parse(JSON.stringify(ref)), stageId, stageBinId: mapKey, id: stageId, name: ordinalName(q.name, donorRow, q0.stageId), mapName: room.name || ref.mapName, useAp: q.ap,
        chapterId: Math.floor(stageId / 1000), worldId: q.worldId, onlyDrama: 0, stageKind: STAGE_KIND, noPartner: r.noPartner || 0,
        // not the story row's hideIcon (a story boss quest hides its target: «???» on every event card of that world, bench 23-11)
        hideIcon: 0,
        validBeforeDrama: before.length, beforeDramaId: [...before], beforeDramaType: [...beforeTypes], validAfterDrama: after.length, afterDramaId: [...after],
        afterDramaType: [...afterTypes], branchType: 0,
        disableContinue: r.disableContinue || 0,
        // a generated map already holds the quest's own level: no addLevel on top (LV 400 + 390 shown as 790, bench 23-11)
        addLevel: genEntry ? 0 : q.addLevel || 0, holdKeyblade: r.holdKeyblade || 0, hardmodeRequire: r.hardmodeRequire || 0,
        hardmodeName: r.hardmodeName || 'strDummy', hardmodeComparison: r.hardmodeComparison === undefined ? 1 : r.hardmodeComparison, hardmodeNum: r.hardmodeNum || 0,
        validClearGetTitle: 0, clearGetTitle: 0, validClearGetSphere: 0, clearGetSphere: 0, resetClearGet: 0, ...firstClearOf(q), resetSubMission: 0,
        ...questSubs(q, key), combinedSubmissionFlag: q.combined ? 1 : 0, raidBoss: 0, ...questMusic(q0, bgmOver),
        ...(thumb !== null ? { thumbId: thumb } : {}) });
      if (hasStage(q0) && !builtQuests.has(q0.stageId)) builtQuests.set(q0.stageId, { stageId, censusId: rec.censusId, sig, setKey: entry.boardSetKey || null, item, hsc: !!hsc });
      markServed(stageId);
    }
    // stagesOf (Part 5 Task 3, The Keyblade War Pt. 3, EV-0941): quests of another record that the original row of this one also
    // listed (its stage range held parts 1-2 of EV-0929). They are built once, by that record; here they are listed on this record's
    // card with sharedWith (their objectives are paid once, by stage). A quest the other record does not serve is not listed.
    if (rec.stagesOf && !raidish) {
      const so = rec.stagesOf;
      for (const sid of so.stageIds || []) {
        const t = builtQuests.get(sid);
        if (!t || t.censusId !== so.censusId) continue;
        const { row: dr } = rowOfQuest(donorRows, { stageId: sid });
        const src = t.item;
        const item = { key: src.key, donorStageId: sid, donorRow: dr ? dr.eventStageId : null, stageId: t.stageId, name: src.name, ap: src.ap, level: src.level, window: null,
          served: true, status: 'served', why: null, labels: [], mapKey: src.mapKey, mapStatus: src.mapStatus, sharedWith: t.censusId, stagesOf: true };
        entry.quests.push(item);
        if (!entry.stageIds.includes(t.stageId)) entry.stageIds.push(t.stageId);
        apMin = apMin === null ? src.ap : Math.min(apMin, src.ap);
      }
    }
    // the entry's board set: handed out when it has a built board and this entry a served quest
    // Events Part 10b: a data-hole record has no donor evStage row (its event type is lost): its board set makes it a board event,
    // only when a served quest of it pays Event Coins (review 22-11: EV-0153, whose coins were drops, would show boards it cannot fill)
    const holeBoard = !!rec.dataHole && !(rec.evStage || []).length;
    // 30-11 (user report, Moana EV-0090; also EV-0074, EV-0153): the rebuilt coin drops (coinDropsRebuilt, I-297 25-11, later than the
    // 22-11 review) pay Event Coins into the set, so a served quest with them fills the boards as an eventCoins objective does
    // the original drop rows of a quest (originalDrops) pay Event Coins into the set when a row of them is type 15
    const origCoins = new Set((rec.quests || []).filter((q) => q.genDrops && q.genDrops.original
      && Object.values(q.genDrops.rows || {}).some((rows) => rows.some((x) => x.type === 15))).map((q) => q.stageId));
    const paysCoins = labels.has('eventCoins') || entry.quests.some((x) => x.served && ((x.labels || []).includes('coinDropsRebuilt')
      || ((x.labels || []).includes('originalDrops') && origCoins.has(x.donorStageId))));
    if (entry.boardSetKey && !raidish && entry.stageIds.length && builtBoards(entry.boardSetKey).length && (!holeBoard || paysCoins)) {
      entry.boardSet = entry.boardSetKey;
      const boardType = [].concat(entry.origEventType).includes(config.boardEventType) || holeBoard;
      entry.eventType = servedType(boardType ? config.boardEventType : null, entry.boardSet);
    }
    if (raidish) entry.why = `raid or Special ${raidish}: served by make-raid / make-special`;
    else if (!entry.stageIds.length) {
      entry.why = `no quest served yet (${entry.quests.length} ${NOT_SERVED})`;
      const rs = [...new Set(entry.quests.map((x) => x.reason))];
      if (entry.quests.length && rs.length === 1 && rs[0]) { entry.reason = rs[0]; entry.why = textOf(rs[0]); }
    }
    // one row per donor row (allocateRows); a record without donor rows: one row, as before Task 5. Short rows (Part 4 Task 4,
    // short_rows_one_per_day): the short donor rows that start on one Pacific day are ONE row (the first of them), with the quests
    // of all of them, once: a Surprise event that ran 3 times a day with the same stages is one card of that day. Every donor
    // row keeps its number (allocateRows, append-only); the merged ones get no evStage row and no card.
    const rowIds = allocateRows(rec, allIds, allAnchors, config);
    const recEnd = rec.end || null;
    const shortRow = (d) => shortWindowRow(rec, d, config.shortWindowHours);
    const groups = [], byDay = new Map();
    for (const d of donorRows) {
      if (!shortRow(d)) { groups.push([d]); continue; }
      const day = ptDate(utcMs(d.startTime));
      if (byDay.has(day)) { byDay.get(day).push(d); continue; }
      const g = [d];
      byDay.set(day, g);
      groups.push(g);
    }
    // the quests of a group: by their donor row; a short group also by the stage list / range of each member and the quest's other
    // rows (alsoInRows of the record), so the run of every day lists them
    // a record with cumulativeRows (I-344 Part B, EV-0728): every row lists the quests of its alsoInRows too, at any length
    const inGroup = (g, x) => g.some((m) => x.donorRow === m.eventStageId || (shortRow(m) && (inStageRange(m, x.donorStageId)
      || ((srcOf.get(x) || {}).alsoInRows || []).includes(m.eventStageId)))
      || (rec.cumulativeRows && ((srcOf.get(x) || {}).alsoInRows || []).includes(m.eventStageId)));
    entry.rows = (donorRows.length ? groups : [[null]]).map((g) => {
      const d = g[0];
      const id = d ? rowIds.get(d.eventStageId) || null : evStageId;
      const quests = entry.quests.filter((x) => (d ? inGroup(g, x) : true));
      const r = { evStageId: id, donorEvStageId: d ? d.eventStageId : null, start: rec.start, end: rec.end, eventType: entry.eventType, origEventType: d ? d.eventType : entry.origEventType,
        origCategory: d ? d.eventCategory : null, parentEventStageId: d ? d.parentEventStageId || 0 : 0, bannerKey: d ? d.bannerKey || null : null,
        noticeId: d ? d.detailNoticeId || null : null, stageIds: [...new Set(quests.filter((x) => x.served).map((x) => x.stageId))], quests: quests.length, available: false };
      if (g.length > 1) r.runs = g.length;
      if (d) {
        r.eventType = servedType(d.eventType, entry.boardSet);
        // own dates (Pacific) when the record has several rows (a single row keeps the record's dates and days, as before Task 5);
        // a window past the record's end (the permanent category 1 rows, until 2037) ends with the record
        if (donorRows.length > 1 && d.startTime && d.endTime) {
          r.start = ptDate(utcMs(d.startTime));
          r.end = [...g.map((m) => ptDate(utcMs(m.endTime || m.startTime)))].sort().pop();
          if (recEnd && r.end > recEnd) r.end = recEnd < r.start ? r.start : recEnd;
          if (shortRow(d)) r.days = [...new Set(g.flatMap((m) => shortDaysOf(m, config.shortWindowHours)))].sort();
        }
      }
      if (!r.days && entry.days && !(d && donorRows.length > 1)) r.days = entry.days;
      for (const x of quests) if (x.evStageId === undefined) x.evStageId = id;
      return r;
    });
    if (!raidish && entry.stageIds.length) {
      for (const r of entry.rows) {
        if (!r.stageIds.length) continue;
        // Details of the card: the original notice of the event (event-pages.js noticePage; «not available» without its text)
        const row = evStageRow(r.evStageId, r.stageIds, { eventType: r.eventType, detailUrl: entry.noticeIds.length ? `/web/event/notice/${r.evStageId}` : '' });
        row.eventCategory = config.eventCategory;
        row.bannerUrl = `/web/event/img/v${config.imgVersion}/${r.evStageId}.png`;
        put(out.evStage, row);
        r.available = true;
      }
      entry.available = true;
      // a High Score Challenge: its rows open the High Score mode, its ranking / reward tables, the hsc block (hscRows)
      if (hsc) {
        const mine = out.evStage.filter((x) => entry.rows.some((r) => r.available && r.evStageId === x.eventStageId));
        const h = hscRows(hsc, allIds.rows[rec.censusId], config.hsc, mine, rec.censusId);
        for (const x of mine) Object.assign(x, { eventCategory: config.hsc.eventCategory }, h.fields);
        for (const [t, list] of Object.entries(h.tables)) for (const x of list) put(out[t], x);
        entry.hsc = h.block;
      }
      // I-352: a Swiftstriker time trial (time_trials.json): its time thresholds, read by routes-swift.js
      const tt = timeTrials[rec.censusId] ? timeTrialPrepare(rec.censusId, timeTrials[rec.censusId], entry, resolveItem, payable) : null;
      if (tt) { entry.timeTrial = tt; labels.add('timeThresholds'); }
      // the entry covers its built rows (a donor row may start before the census dates)
      const built = entry.rows.filter((r) => r.available);
      const lo = built.map((r) => r.start).filter(Boolean).sort()[0], hi = built.map((r) => r.end).filter(Boolean).sort().pop();
      if (lo && entry.start && lo < entry.start) entry.start = lo;
      if (hi && entry.end && hi > entry.end) entry.end = hi;
    }
    entry.useAp = apMin;
    entry.labels = [...labels];
    entry.label = entry.labels.length ? 'reconstructed' : 'original';
    entry.labels.forEach((l) => used.add(l));
    put(out.index.entries, entry);
  }
  for (const arr of [out.skipped, out.index.entries, out.maps, out.reward, out.stage, out.evStage, ...Object.keys(HSC_TABLES).map((t) => out[t])]) arr.sort((a, b) => ixMap.get(a) - ixMap.get(b));
  // board sets handed out: their rows and the index; a member entry of a set not handed out says why (label)
  // a set is handed out only when one of its entries is served as eventType 1 (donor 1); a feeder alone does not hand it out, its
  // coins still accrue to the set (boardSetKey). The entries of a set not handed out go back to the plain list.
  const handed = new Set(out.index.entries.filter((e) => e.boardSet && e.eventType === config.boardEventType).map((e) => e.boardSet));
  for (const e of out.index.entries) {
    if (!e.boardSet || handed.has(e.boardSet)) continue;
    e.boardSet = null;
    e.eventType = servedType([].concat(e.origEventType).length === 1 ? e.origEventType : null, null);
    for (const r of e.rows) {
      r.eventType = r.donorEvStageId !== null ? servedType(r.origEventType, null) : e.eventType;
      const row = out.evStage.find((x) => x.eventStageId === r.evStageId);
      if (row) row.eventType = r.eventType;
    }
  }
  if (eb) {
    for (const st of sets) {
      if (!handed.has(st.setKey)) continue;
      const boardIds = builtBoards(st.setKey), mine = new Set(boardIds);
      out.index.boardSets[st.setKey] = { boardIds, chains: Object.fromEntries(Object.entries(eb.chains).filter(([id]) => mine.has(Number(id)))), censusIds: [...(st.censusIds || [])] };
      out.sphere.push(...eb.sphereRows.filter((r) => mine.has(r.sphereBoardId)));
      out.sphereArray.push(...eb.arrayRows.filter((r) => mine.has(r.arryId)));
      out.sphereMasu.push(...eb.masuRows.filter((r) => mine.has(r.masuId)));
      // card pictures of the boards handed out (event_config.json boardArt); a card from the wiki or cut from a screenshot: label boardArt
      const art = eb.art.filter((a) => mine.has(a.sphereBoardId));
      out.boardArt = [...(out.boardArt || []), ...art];
      if (art.some((a) => a.loc)) for (const e of out.index.entries) if (e.boardSet === st.setKey && !e.labels.includes('boardArt')) { e.labels.push('boardArt'); used.add('boardArt'); }
    }
    for (const e of out.index.entries) {
      if (!e.boardSetKey || e.boardSet || handed.has(e.boardSetKey)) continue;
      const l = builtBoards(e.boardSetKey).length ? 'noCoinSource' : 'boardsLater';
      if (!e.labels.includes(l)) e.labels.push(l);
      e.label = 'reconstructed';
      used.add(l);
    }
  }
  // community-goal bonus (user rule 10-11-2026): some 2020 events paid every player who cleared ALL their objectives a bonus sized
  // by how many players did it worldwide. opts.bonus (private community_bonus.json events: censusId, noticeId, count, tiers
  // [{min, max, rewards}] or perPlayer {type, id, name, roundUpTo}, result?, questPrefix?) -> entry.communityBonus {noticeId, count,
  // stageIds (the counted served quests), rewards (the tier the original reached), ready}: routes-events.js pays it once into the
  // Presents when every objective of those quests is cleared. No count: waiting (no rewards); a counted quest not served: not ready.
  // Label communityBonus (declared: the original count was of all players) on a ready entry. A typo in the data stops the run.
  // Fixed completion rewards (user 10-11-2026, same mechanism): kind 'completion', rewards [...] (no count, no tiers: every player
  // who completed all the challenges got them, notice 61226), quests? [name prefixes] the counted quests named by the notice ->
  // communityBonus {kind: 'completion', count: null, rewards, ready, missing?}. Ready when every prefix has a quest and every counted
  // quest is served; label completionReward (an original reward: entry label unchanged). An entry with no quest at all (an undated
  // record, quests []) is not ready (`missing` lists every prefix); a prefix list that matches none of its quests stops the run.
  // Part 5 Task 3: a completion reward may count quests of other records too (alsoIn: the record whose completionReward was merged,
  // mergeCompletion) and per Union (questUnion {quest name prefix: {Union: donor stage id}}: only the player's own Union version
  // counts, user 10-11-2026) -> communityBonus also gets byUnion {unionId: [served stage ids of its own versions]} and readyUnions
  // [unionIds whose quests are all served]; ready = every Union ready (routes-events.js pays a player of a ready Union).
  for (const b of mergeCompletion(opts.bonus, records, selected)) {
    const e = out.index.entries.find((x) => x.censusId === b.censusId);
    // a record that exists but is not selected by `serve` (pilot / onlyCensusIds runs) has no entry: skip its bonus (I-253 (3));
    // a census id that is no record at all is a typo and stops the run
    if (!e && records.some((r) => r.censusId === b.censusId)) continue;
    if (!e) throw new Error(`events: community bonus ${b.censusId} is not a record`);
    const fixed = b.kind === 'completion';
    if (b.kind && !fixed) throw new Error(`events: community bonus ${b.censusId}: unknown kind ${b.kind}`);
    const named = (q) => String(q.name || '');
    const prefixes = fixed && b.quests ? b.quests : null;
    // the quests counted: this entry's and those of the alsoIn entries (a quest listed twice, stagesOf, counted once)
    const pool = [];
    for (const x of [e, ...(b.alsoIn || []).filter((c) => c !== e.censusId).map((c) => out.index.entries.find((y) => y.censusId === c)).filter(Boolean)]) {
      for (const q of x.quests || []) if (!pool.some((p) => p.stageId === q.stageId)) pool.push(q);
    }
    const qu = (fixed && b.questUnion) || null;
    const isUnionPrefix = (p) => !!(qu && qu[p] && typeof qu[p] === 'object');
    const common = prefixes ? prefixes.filter((p) => !isUnionPrefix(p)) : null;
    const byUnion = {}, unionMissing = {};
    if (qu) {
      for (const u of Object.values(UNION_IDS)) { byUnion[u] = []; unionMissing[u] = []; }
      for (const p of (prefixes || []).filter(isUnionPrefix)) {
        for (const [uname, sid] of Object.entries(qu[p])) {
          const u = unionIdOf(uname, `community bonus ${b.censusId} questUnion «${p}»`);
          const q = pool.find((x) => x.donorStageId === sid && named(x).startsWith(p));
          if (q) byUnion[u].push(q); else unionMissing[u].push(p);
        }
      }
    }
    const unionQuests = Object.values(byUnion).flat();
    const counted = [...pool.filter((q) => (common ? common.some((p) => named(q).startsWith(p)) : !b.questPrefix || named(q).startsWith(b.questPrefix))), ...unionQuests];
    const noQuests = !pool.length;
    if (!counted.length && !(fixed && noQuests)) {
      const what = prefixes ? ` named ${prefixes.map((p) => `«${p}...»`).join(', ')}` : b.questPrefix ? ` named «${b.questPrefix}...»` : '';
      throw new Error(`events: community bonus ${b.censusId}: no quest${what}`);
    }
    let rewards = [];
    if (fixed) {
      if (!(b.rewards || []).length) throw new Error(`events: community bonus ${b.censusId}: a completion reward without rewards`);
      rewards = b.rewards.map((r) => ({ ...r }));
    } else if (b.count !== null && b.count !== undefined) {
      if (b.perPlayer) {
        const p = b.perPlayer;
        rewards = [{ type: p.type, id: p.id, num: Math.ceil(b.count / p.roundUpTo) * p.roundUpTo, name: p.name }];
      } else {
        const t = (b.tiers || []).find((x) => b.count >= x.min && (x.max === null || x.max === undefined || b.count <= x.max));
        if (!t) throw new Error(`events: community bonus ${b.censusId}: count ${b.count} is in no tier`);
        rewards = t.rewards.map((r) => ({ ...r }));
      }
      if (b.result && JSON.stringify(b.result) !== JSON.stringify(rewards)) {
        throw new Error(`events: community bonus ${b.censusId}: the result of the notice ${JSON.stringify(b.result)} is not what its rule gives ${JSON.stringify(rewards)}`);
      }
    }
    // the prefixes of the notice with no quest of the record (a part of the event not in our data)
    const missing = prefixes ? prefixes.filter((p) => !counted.some((q) => named(q).startsWith(p))) : [];
    const waiting = !rewards.length;
    let ready = !waiting && counted.length > 0 && !missing.length && counted.every((q) => q.served);
    let unionPart = {};
    if (qu) {
      const commonQ = counted.filter((q) => !unionQuests.includes(q));
      const commonOk = !waiting && !missing.length && commonQ.every((q) => q.served);
      const readyUnions = Object.keys(byUnion).map(Number).filter((u) => commonOk && !unionMissing[u].length && byUnion[u].length > 0 && byUnion[u].every((q) => q.served));
      ready = readyUnions.length === Object.keys(UNION_IDS).length;
      unionPart = { byUnion: Object.fromEntries(Object.entries(byUnion).map(([u, qs]) => [u, qs.filter((q) => q.served).map((q) => q.stageId)])), readyUnions };
    }
    e.communityBonus = { ...(b.name ? { name: b.name } : {}), noticeId: b.noticeId, ...(fixed ? { kind: 'completion' } : {}), count: waiting || fixed ? null : b.count,
      stageIds: [...new Set(counted.filter((q) => q.served && !unionQuests.includes(q)).map((q) => q.stageId))], rewards, ready, ...unionPart,
      ...(b.questPrefix && !fixed ? { questPrefix: b.questPrefix } : {}), ...(missing.length ? { missing } : {}), ...(waiting ? { waiting: true } : {}) };
    if ((ready || (unionPart.readyUnions || []).length) && fixed) { e.labels.push('completionReward'); used.add('completionReward'); }
    else if (ready) { e.labels.push('communityBonus'); e.label = 'reconstructed'; used.add('communityBonus'); }
  }
  // shared notices: the stage rows of the row they share (built once), no evStage row of their own
  for (const e of out.index.entries) {
    if (!e.sharedWith) continue;
    const target = out.index.entries.find((x) => x.censusId === e.sharedWith);
    if (target) Object.assign(e, { stageIds: [...target.stageIds], useAp: target.useAp, sharedEvStageId: target.evStageId });
    else if (!records.some((r) => r.censusId === e.sharedWith)) throw new Error(`events: ${e.censusId} shares with ${e.sharedWith}, which is not in the records`);
    else console.warn(`events: ${e.censusId} shares with ${e.sharedWith}, which is not selected: no quests for it`);
  }
  // Event Catalog banner (Task 5): as the Raid Catalog banner of make-raid.js (CATALOG_EV), an evStage holding the Training
  // Grounds of the Special Catalog (our own quest, no Lux, no drops: a tap always opens the banner's quest list), eventType 0,
  // Details -> the catalogue. Kept apart from the event rows; emitted only when that stage row is in the master.
  const training = (master.stage || []).find((r) => r.stageId === config.catalogStage);
  out.catalogEvStage = null;
  if (training && config.catalogEvStage) {
    const row = evStageRow(config.catalogEvStage, [config.catalogStage], { eventType: 0, detailUrl: config.catalogUrl });
    row.eventCategory = config.eventCategory;
    row.bannerUrl = `/web/event/img/v${config.imgVersion}/${config.catalogEvStage}.png`;
    out.catalogEvStage = row;
    out.index.catalog = { evStageId: config.catalogEvStage, stageIds: [config.catalogStage], useAp: [Number(training.useAp) || 0] };
  }
  out.avatarCatalogEvStage = null;
  if (opts.avatarBoards) avatarCatalog(out, opts.avatarBoards, allIds, config, textOf);
  // I-359: the KIND of every Event Quests entry (event-kinds.js name rules, then config.kindOverrides); none when nothing fits
  // (patch stops on a listed one)
  for (const e of out.index.entries) { const k = kindOf(e, config.kindOverrides); if (k) e.kind = k; }
  for (const e of out.index.entries) for (const r of [e.reason, ...e.quests.map((x) => x.reason)]) if (r && !REASONS.includes(r)) throw new Error(`events: unknown reason ${r}`);
  for (const l of [...used].sort()) {
    const why = (config.reconstructedWhy || {})[l];
    if (!why) throw new Error(`events: label ${l} has no reconstructedWhy text in event_config.json`);
    out.index.reasons[l] = why;
  }
  return out;
}

// I-316: (generated?, stageId, map key, worldId) -> the thumbId of the room the quest starts in, or null (unknown room or no icon:
// the story row's thumbId stays). maps: loadMaps (status rooms, genRooms); thumbs: Set of '<worldId>_<thumbId>' or null.
// I-317: the closest served icon of that room, a room of another world through a copied icon (quest-thumbs.js picker; the copies
// in the returned function's .copies, written to game_data/event_thumbs.tsv by patch)
function playedThumb(maps, thumbs) {
  const pick = require('./quest-thumbs').picker(thumbs);
  const f = (gen, stageId, mapKey, worldId) => {
    if (!maps || !thumbs) return null;
    const room = gen ? (maps.genRooms || new Map()).get(stageId) : (((maps.status || new Map()).get(mapKey) || {}).rooms || [])[0];
    return pick(room, worldId);
  };
  f.copies = pick.copies;
  return f;
}
// the served stage icons (resource index, JP data and the 2016 bundle, outside the repo: quest-thumbs.js defaultServed); none -> null
function defaultThumbs() {
  return require('./quest-thumbs').defaultServed();
}

// I-397 (07-12-2026): the quests of a multi-day series have one khuxwiki page per day («Daily Challenge Event (01/03/2017)»); a
// record whose quests share one such dated page took every page-derived field (rooms, enemies, target, chests) from that one day.
// -> [{censusId, page, stageIds}] of the dated pages two or more quests of a record share (patch() warns; the private builders pin
// the day page of each quest: tmp/events/genmaps_fix/dc_day_pins.json)
const DATED_PAGE = /\(\d{2}\/\d{2}\/\d{4}\)\s*$/;
function sharedDayPages(records) {
  const out = [];
  for (const r of records || []) {
    const by = new Map();
    for (const q of r.quests || []) if (typeof q.wiki === 'string' && DATED_PAGE.test(q.wiki)) by.set(q.wiki, [...(by.get(q.wiki) || []), q.stageId]);
    for (const [page, stageIds] of by) if (stageIds.length > 1) out.push({ censusId: r.censusId, page, stageIds });
  }
  return out;
}

// A missing file gives dflt where the caller allows it (dflt undefined: it stops the run); a corrupt one always stops it.
function readJson(p, dflt) {
  let text;
  try { text = fs.readFileSync(p, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT' && dflt !== undefined) return dflt;
    throw new Error(`events: ${p} not readable (${e.code || e.message})`);
  }
  try { return JSON.parse(text); } catch (e) { throw new Error(`events: ${p} is corrupt: ${e.message}`); }
}
const IDS_FILE = path.join(__dirname, 'event_ids.json');
const IDS_NOTE = 'Append-only: event ids live in saves and in the master. Numbers are written by make-events.js; a key that disappears stays, its number is never reused. rows: evStage = evStageBase + r (the record; it stays on one donor row of the record, frozen in the private sidecar). subRows ("<censusId>/r+<offset of a donor evStage row from that row>"): the other original evStage rows of the record, same number space. entries ("<censusId>/+<offset from the anchor of the record>", no donor id; anchors in the private event_anchors.json next to the records): stage = stageBase + n (bases in event_config.json).';
const ANCHORS_NAME = 'event_anchors.json';
const readIds = (file) => readJson(file, { note: IDS_NOTE, rows: {}, entries: {} });
function writeIds(file, ids) {
  const text = JSON.stringify({ note: IDS_NOTE, ...ids }, null, 1) + '\n';
  let old = null;
  try { old = fs.readFileSync(file, 'utf8'); } catch { /* first run */ }
  if (old === null || old.replace(/\r\n/g, '\n') !== text) fs.writeFileSync(file, text);
}
// The map import of recon/tools/import_event_stages.py (private, D:\Progetto_Restauro_KH_UX\stage_gen\event_stages; KHUX_EVENT_MAPS
// overrides it): report.json (status per map key) and stage_poi_events.json. Absent: every quest is «map not usable».
const MAPS_DIR = process.env.KHUX_EVENT_MAPS || path.join('D:', path.sep, 'Progetto_Restauro_KH_UX', 'stage_gen', 'event_stages');
// Generated maps (Part 5 Task 3): the report of recon/tools/gen_story_maps.py run with the `events` key (its entries with event
// true and a stageId; KHUX_EVENT_GEN_REPORT overrides <dir>/gen_report.json). Absent: no generated-map quest is served.
const GEN_REPORT = (dir) => process.env.KHUX_EVENT_GEN_REPORT || path.join(dir, 'gen_report.json');
function loadMaps(dir) {
  const gen = readJson(GEN_REPORT(dir), null);
  const genList = (Array.isArray(gen) ? gen : []).filter((r) => r && r.event && Number.isInteger(r.stageId));
  const generated = new Set(genList.map((r) => r.stageId));
  // the room each generated map starts in (its first folder: I-316 thumbnails)
  const genRooms = new Map(genList.filter((r) => r.folder).map((r) => [r.stageId, r.folder]));
  const rep = readJson(path.join(dir, 'report.json'), null);
  if (!rep) { console.warn(`events: no map import report in ${dir} (recon/tools/import_event_stages.py): no event quest is served`); return { status: new Map(), poi: {}, generated, genRooms }; }
  // levelShifted: the import applied the level shift of the map item (event_maps.json levelShift) to the copied map
  // partSources: the parts filled from their JP dedup-stub source ({client name: {from, reconstructed, basis}}, mapRestoreLabels)
  return { status: new Map((rep.stages || []).map((s) => [s.key, { status: s.status, why: s.why || '', rooms: s.rooms || [], levelShifted: !!s.levelShifted, layoutTwin: !!s.layoutTwin,
    ...(s.partSources ? { partSources: s.partSources } : {}) }])),
    poi: readJson(path.join(dir, 'stage_poi_events.json'), {}), generated, genRooms };
}
// The records: a file (a list of records) or a folder (every *.json except the anchors file, sorted by name, concatenated).
// The anchors sidecar is next to the file, or inside the folder.
function readRecords(src) {
  const files = fs.statSync(src).isDirectory()
    ? fs.readdirSync(src).filter((f) => f.endsWith('.json') && f !== ANCHORS_NAME).sort().map((f) => path.join(src, f)) : [src];
  const out = [], seen = new Set();
  for (const f of files) {
    const list = readJson(f);
    if (!Array.isArray(list)) throw new Error(`events: ${f} is not a list of records`);
    for (const r of list) {
      if (r.censusId && seen.has(r.censusId)) throw new Error(`events: record ${r.censusId} is given twice (${f})`);
      seen.add(r.censusId);
      out.push(r);
    }
  }
  return out;
}
const anchorsPathOf = (src) => path.join(fs.existsSync(src) && fs.statSync(src).isDirectory() ? src : path.dirname(src), ANCHORS_NAME);
const loadConfig = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'event_config.json'), 'utf8'));
// the drama ids the resources serve (I-375 wwScenes), as make-game-tables.js reads them: SEQ scripts and lwf cutscenes of the WW
// index (KHUX_RESOURCE_NAMES, default names_v4.tsv) plus the generated pack (KHUX_GEN_PACK, default stage_gen\files; 0 = off).
// null when the index is not there
function servedDramaIds() {
  const names = process.env.KHUX_RESOURCE_NAMES || 'D:\\Progetto_Restauro_KH_UX\\resource_data\\names_v4.tsv';
  if (!fs.existsSync(names)) { console.warn(`events: no resource index ${names}: no worldwide scenes (wwScenes)`); return null; }
  const out = new Set();
  for (const line of fs.readFileSync(names, 'utf8').split('\n')) {
    const m = /^(?:img\/light\/SEQ\/(\d+)\.l|lwf\/drama\/(\d+)\/)/.exec(line);
    if (m) out.add(Number(m[1] || m[2]));
  }
  const pack = process.env.KHUX_GEN_PACK || 'D:\\Progetto_Restauro_KH_UX\\stage_gen\\files';
  if (pack !== '0') for (const id of require('./story-drama-closing').packDramas(pack)) out.add(id);
  return out;
}

// Appends the rows to the master tables and writes game_data/events.json and event_maps.json. Returns null (nothing written)
// with KHUX_EVENTS=0 or without the records. opts: records, config, gameDataDir, idsFile, anchorsFile, maps (tests: {status, poi};
// records given without maps: no map check). Also appends the event reward rows to reward.json and merges the POI of the served
// event maps into game_data/stage_poi.json (own keys of the previous run dropped first; a key of another stage stops the run), so
// POI and reward rows land together in the master run (make-game-tables.js skips the reward ids and POI keys listed in `own`).
function patch(masterDir, opts = {}) {
  if (process.env.KHUX_EVENTS === '0') { console.log('events: off (KHUX_EVENTS=0)'); return null; }
  let records = opts.records;
  if (!records) {
    const src = process.env.KHUX_EVENT_SRC;
    if (!src) { console.warn('events: skipped, KHUX_EVENT_SRC not set (the private event quest records): no event rows'); return null; }
    try { records = readRecords(src); } catch (e) { console.warn(`events: skipped, ${e.message}: no event rows`); return null; }
  }
  const gameData = opts.gameDataDir || path.join(__dirname, 'game_data');
  const prev = readJson(path.join(gameData, 'events.json'), {}).own || {};
  const keyOf = { stage: 'stageId', evStage: 'eventStageId', reward: 'rewardId', ...BOARD_TABLES, ...HSC_TABLES };
  const load = (table, dflt) => {
    const mine = new Set(prev[table] || []);
    return readJson(path.join(masterDir, `${table}.json`), dflt).filter((r) => !mine.has(r[keyOf[table]]));
  };
  const had = Object.fromEntries(['reward', ...Object.keys(BOARD_TABLES), ...Object.keys(HSC_TABLES)].map((t) => [t, fs.existsSync(path.join(masterDir, `${t}.json`))]));
  const master = { stage: load('stage'), evStage: load('evStage'), reward: load('reward', []), enemy: readJson(path.join(masterDir, 'enemy.json')).filter((e) => !hscScore.isScoreRow(e.enemyId)),
    medal: readJson(path.join(masterDir, 'medal.json'), null), material: readJson(path.join(masterDir, 'material.json'), null),
    ...Object.fromEntries([...Object.keys(BOARD_TABLES), ...Object.keys(HSC_TABLES)].map((t) => [t, load(t, [])])),
    // skill: the skill medal cells of the event boards (event-boards.js cellMatch, the Radiant Rewards Board of EV-1187)
    ...Object.fromEntries(['title', 'avatarParts', 'petParts', 'skill'].map((t) => [t, readJson(path.join(masterDir, `${t}.json`), [])])) };
  // the private board sets (KHUX_EVENT_BOARDS, or opts.boardSets in the tests): none -> no event board, every entry as before
  let boardSets = opts.boardSets !== undefined ? opts.boardSets : null;
  if (opts.boardSets === undefined && process.env.KHUX_EVENT_BOARDS) boardSets = readJson(process.env.KHUX_EVENT_BOARDS);
  if (!boardSets && !opts.records) console.warn('events: KHUX_EVENT_BOARDS not set (the private board sets): no event board, every entry served as a plain list');
  const idsFile = opts.idsFile || IDS_FILE;
  // the anchors sidecar: next to the records (private), or opts.anchorsFile; records given in opts without a file: game_data
  const anchorsFile = opts.anchorsFile || (opts.records ? path.join(gameData, 'event_anchors.json') : anchorsPathOf(process.env.KHUX_EVENT_SRC));
  const config = opts.config || loadConfig();
  const maps = opts.maps !== undefined ? opts.maps : (opts.records ? null : loadMaps(MAPS_DIR));
  // the drama ids available in our resources (quiz boards, quizDramas): opts.dramas, else the list file KHUX_EVENT_DRAMAS, else
  // config.availableDramas; none: a quizDramas entry stops the run
  const dramas = opts.dramas || (process.env.KHUX_EVENT_DRAMAS ? readJson(process.env.KHUX_EVENT_DRAMAS) : config.availableDramas) || null;
  // the dramas the resources serve (wwScenes, I-375): opts.wwDramas, else (live run) the WW index and the generated pack, read as
  // make-game-tables.js does; records given in opts without it: none (a wwScenes entry of those records stops the run)
  const wwDramas = opts.wwDramas || (opts.records ? null : servedDramaIds());
  // the community-goal bonus data (private): opts.bonus, else KHUX_EVENT_BONUS, else community_bonus.json in the folder above the
  // records folder (tmp/events/community_bonus.json next to tmp/events/records); none: no bonus
  let bonus = opts.bonus;
  if (bonus === undefined && !opts.records) {
    const file = process.env.KHUX_EVENT_BONUS || path.join(path.dirname(anchorsPathOf(process.env.KHUX_EVENT_SRC)), '..', 'community_bonus.json');
    const data = readJson(file, null);
    if (!data) console.warn(`events: no community bonus data (${file}): no community-goal bonus`);
    bonus = data ? data.events || [] : [];
  }
  // the original music of the event quests (private overlay, see the header): opts.bgm, else KHUX_EVENT_BGM, else event_bgm.json
  // next to community_bonus.json; none: every event quest keeps its story row's music
  let bgm = opts.bgm;
  if (bgm === undefined && !opts.records) {
    const file = process.env.KHUX_EVENT_BGM || path.join(path.dirname(anchorsPathOf(process.env.KHUX_EVENT_SRC)), '..', 'event_bgm.json');
    bgm = readJson(file, null);
    if (!bgm) console.warn(`events: no event music overlay (${file}): event quests keep the music of their story row`);
  }
  // the built Boosters (make-emblems.js, Part 6): game_data/boosters.json byId; none: every Booster stays boosterLater / boosterOnly
  const builtBoosters = opts.builtBoosters || Object.keys(readJson(path.join(__dirname, 'game_data', 'boosters.json'), { byId: {} }).byId || {}).map(Number);
  // the avatar board records (Part 7, private: KHUX_AVATAR_BOARDS, as avatar-boards.js patch): the BOARD entries of the Event Catalog;
  // none: no BOARD entry (their event_ids.json numbers stay)
  let avatarBoards = opts.avatarBoards;
  if (avatarBoards === undefined) avatarBoards = process.env.KHUX_AVATAR_BOARDS ? readJson(process.env.KHUX_AVATAR_BOARDS) : null;
  if (!avatarBoards && !opts.records) console.warn('events: KHUX_AVATAR_BOARDS not set (the private avatar board records): no BOARD entry in the Event Catalog');
  const shared = sharedDayPages(records);
  if (shared.length) console.warn(`events: I-397 ${shared.length} dated khuxwiki page(s) shared by several quests of one record (each day has its own page): `
    + shared.map((x) => `${x.censusId} «${x.page}» x${x.stageIds.length}`).join('; '));
  const out = buildEvents(records, config, master, readIds(idsFile), readJson(anchorsFile, {}), maps, boardSets, { dramas, wwDramas, bonus, bgm, builtBoosters, avatarBoards, randomSquads: readJson(path.join(__dirname, 'random_squads.json'), {}),
    // I-316: the served stage icons (opts.thumbs in the tests; records given in opts without thumbs: thumbnails unchanged)
    thumbs: opts.thumbs !== undefined ? opts.thumbs : (opts.records ? null : defaultThumbs()) });
  // I-359: every Event Quests entry the Event Catalog lists has a KIND (event-kinds.js), so a new event is classified before it is
  // served: a name rule or a kindOverrides entry of event_config.json; nothing is written otherwise
  const noKind = require('./event-kinds').unkinded(require('./event-pages').eventEntriesOf(out.index));
  if (noKind.length) throw new Error(`events: ${noKind.map((e) => `${e.censusId} «${e.name}»`).join(', ')} has no KIND: add a name rule (event-kinds.js) or a kindOverrides entry (event_config.json)`);
  // I-493: the rebuilt High Score Challenge maps get enemy rows with the points of their time (hsc-score.js)
  const scored = hscScore.apply(out.genMaps, out.index.entries, master.enemy, { items: out.maps, full: config.hscImportedFull || {}, original: config.hscOriginalPoints || {}, footage: config.hscFootageHp || {},
    table: (require('./enemy-counters-2021').readDonor() || {}).enemies });
  if (scored.rows.length) console.log(`events: ${scored.rows.length} High Score enemy rows for ${scored.report.filter((r) => r.factor !== 1).length} rebuilt challenges`);
  fs.writeFileSync(path.join(masterDir, 'enemy.json'), JSON.stringify([...master.enemy, ...scored.rows]));
  const added = { stage: out.stage, evStage: [...(out.catalogEvStage ? [out.catalogEvStage] : []), ...(out.avatarCatalogEvStage ? [out.avatarCatalogEvStage] : []), ...out.evStage], reward: out.reward,
    sphere: out.sphere, sphereArray: out.sphereArray, sphereMasu: out.sphereMasu, ...Object.fromEntries(Object.keys(HSC_TABLES).map((t) => [t, out[t]])) };
  const clashR = out.reward.find((r) => master.reward.some((m) => m.rewardId === r.rewardId));
  if (clashR) throw new Error(`events: reward row ${clashR.rewardId} is in the master already`);
  // I-397: every check before the first write (a run stopped by the POI check had written its master rows already, so the next run
  // found them «not ours» in its id ranges)
  // POI of the served event maps into stage_poi.json (the server reads an event stage's POI by its stageBinId)
  const poiFile = path.join(gameData, 'stage_poi.json');
  const poiAll = readJson(poiFile, {});
  for (const k of prev.poi || []) delete poiAll[k];
  // a key in our own stage id range (config.stageBase..stageMax) is ours whoever wrote it: a quest whose generated map
  // (gen_story_maps.py merges its POI here, build-resources.ps1) now has an imported copy under the same key (I-397: EV-0210 507060
  // 4004190 became a levelShifted JP twin) takes it over; any other key of another stage stops the run
  const ours = (k) => Number(k) >= config.stageBase && Number(k) <= config.stageMax;
  for (const k of Object.keys(out.poi)) if (k in poiAll && !ours(k)) throw new Error(`events: stage_poi.json key ${k} is not ours (map of another stage)`);
  // reward and sphere tables: written when the file is there, or when there are rows to add
  for (const [t, rows] of Object.entries(added)) if (!(t in had) || had[t] || rows.length) fs.writeFileSync(path.join(masterDir, `${t}.json`), JSON.stringify([...master[t], ...rows]));
  fs.mkdirSync(gameData, { recursive: true });
  const own = Object.fromEntries(Object.entries(added).map(([t, rows]) => [t, rows.map((r) => r[keyOf[t]])]));
  if ((prev.poi || []).length || Object.keys(out.poi).length) {
    fs.writeFileSync(poiFile, JSON.stringify(Object.fromEntries(Object.entries({ ...poiAll, ...out.poi }).sort((a, b) => Number(a[0]) - Number(b[0])))));
  }
  own.poi = Object.keys(out.poi).sort((a, b) => a - b);
  fs.writeFileSync(path.join(gameData, 'events.json'), JSON.stringify({ entries: out.index.entries, reasons: out.index.reasons, ...(out.index.catalog ? { catalog: out.index.catalog } : {}),
    ...(out.index.avatarCatalog ? { avatarCatalog: out.index.avatarCatalog } : {}),
    boardSets: out.index.boardSets, ...(out.index.avatarHeld ? { avatarHeld: out.index.avatarHeld } : {}), own }, null, 1));
  fs.writeFileSync(path.join(gameData, 'event_maps.json'), JSON.stringify(out.maps, null, 1));
  // Event Board card pictures (event-boards.js artLines), imported by tools/ldplayer/session/build-resources.ps1
  fs.writeFileSync(path.join(gameData, 'event_board_art.tsv'), eventBoards.artLines(out.boardArt || []));
  // I-317: icons of rooms of another world copied under the row's world (tools/ldplayer/session/build-resources.ps1)
  fs.writeFileSync(path.join(gameData, 'event_thumbs.tsv'), require('./quest-thumbs').copyLines(out.thumbCopies, 'event quest'));
  // the generated maps (Part 5 Task 3): the list of recon/tools/gen_story_maps.py, config key `events` (the «special» list shape)
  fs.writeFileSync(path.join(gameData, 'event_gen_maps.json'), JSON.stringify(out.genMaps, null, 1));
  // anchors first (only grow: allocateIds never changes one), so ids are never written with keys whose anchor is not saved
  if (JSON.stringify(readJson(anchorsFile, {})) !== JSON.stringify(out.anchors)) fs.writeFileSync(anchorsFile, JSON.stringify(out.anchors, null, 1) + '\n');
  writeIds(idsFile, out.ids);
  const e = out.index.entries, qs = e.flatMap((x) => x.quests);
  console.log(`events: ${e.length} entries, ${e.filter((x) => x.available).length} with a served quest; ${qs.filter((q) => q.served).length} of ${qs.length} quests served, `
    + `${qs.filter((q) => !q.served).length} ${NOT_SERVED}; +${out.stage.length} stage, +${out.evStage.length} evStage, +${out.reward.length} reward, ${own.poi.length} POI keys, ${out.genMaps.length} generated maps listed`);
  const byReason = {};
  for (const q of qs.filter((x) => !x.served)) byReason[q.reason || 'other'] = (byReason[q.reason || 'other'] || 0) + 1;
  const entryReasons = {};
  for (const x of e) if (x.reason) entryReasons[x.reason] = (entryReasons[x.reason] || 0) + 1;
  console.log(`events: quests not served by reason ${JSON.stringify(byReason)}; entries by reason ${JSON.stringify(entryReasons)}; ${out.skipped.length} records not selected`);
  const skipped = e.filter((x) => !x.available).map((x) => `${x.censusId} (${x.why})`);
  if (skipped.length) console.log(`events: no evStage row: ${skipped.join(', ')}`);
  if (out.boardReport) {
    const bs = out.index.boardSets, byType = {};
    for (const x of e) byType[x.eventType] = (byType[x.eventType] || 0) + 1;
    console.log(`events: event boards: ${Object.keys(bs).length} sets handed out (${Object.keys(bs).join(', ') || '-'}), +${out.sphere.length} sphere rows (type 4); `
      + `${out.boardReport.unmatched.length} cells left off, ${out.boardReport.skipped.length} boards skipped; entries by eventType ${JSON.stringify(byType)}`);
    const later = [...new Set(e.filter((x) => x.boardSetKey && !bs[x.boardSetKey]).map((x) => x.boardSetKey))];
    if (later.length) console.log(`events: board sets not handed out: ${later.join(', ')}`);
  }
  // I-393: map items the import report does not hold yet (a record patch added them): the import, then this run again
  const unimported = maps && maps.status.size ? [...new Set(out.maps.filter((m) => !maps.status.has(m.key)).map((m) => m.key))] : [];
  if (unimported.length) console.warn(`events: ${unimported.length} map keys of event_maps.json not in the import report (${unimported.slice(0, 8).join(', ')}${unimported.length > 8 ? ', ...' : ''}): `
    + 'run python -I recon/tools/import_event_stages.py --stage-dir <stage_gen>/files/stage, then this master run again, then the resources build');
  const guesses = qs.filter((q) => q.rowGuess);
  if (guesses.length) console.warn(`events: ${guesses.length} quests match no donor row of their record (first row taken): ${guesses.slice(0, 8).map((q) => q.key).join(', ')}`);
  if (!out.catalogEvStage) console.warn(`events: no Event Catalog banner: the Training Grounds stage ${config.catalogStage} is not in the master (make-special first)`);
  return out;
}

if (require.main === module) patch(process.argv[2] || path.join(__dirname, 'master_data'));

module.exports = { buildEvents, informativeEntry, questMusic, ordinalName, patch, readRecords, anchorsPathOf, REASONS, allocateIds, allocateRows, labelIds, mapRestoreLabels, daysOf, swapEnemies, dropRows, GENERATED_LABELS, NOT_SERVED,
  applyDatesOf, aliasRewardTypes, genMapOf, rareSquadsOf, withRareSquads, rareRuleApplies, mergeCompletion, loadMaps, playedThumb, UNION_IDS, questSig, sharedDayPages, backExitsOf, isOwnCopy };
