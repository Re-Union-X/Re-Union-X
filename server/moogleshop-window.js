// I-164: which Moogle Shop rows are on sale. The shop opened with Version 3.4.0 (2019-09-19), the date of story quest 881:
// before it the list is empty (the client writes «No items available.»). After it a row is listed when its original window
// (story days, game_data/moogleshop_windows.json, written by make-moogleshop.js) overlaps the player's Shop week
// (gachaData.shopWindow); a row with no window is always listed.
'use strict';
const fs = require('fs');
const path = require('path');

const OPEN_QUEST = 881;
const WINDOWS = path.join(__dirname, 'game_data', 'moogleshop_windows.json');

// -> Map(moogleshopId -> [fromDay, toDay]); a missing file -> empty Map (every row listed)
function loadWindows(file = WINDOWS) {
  try {
    return new Map(Object.entries(JSON.parse(fs.readFileSync(file, 'utf8'))).map(([k, v]) => [Number(k), v]));
  } catch {
    // every row would be listed at once (VIP rows and all past sales): say so once (make-moogleshop.js writes the file)
    if (!loadWindows.warned) { loadWindows.warned = true; console.warn(`[moogle shop] ${file} not readable: every row listed`); }
    return new Map();
  }
}

// Pure: rows on sale for storyQuest (last cleared story quest number) in the week {from, to} (days, inclusive)
// vip: the weekly VIP benefit is active; a window's third value 'only' needs it (the WJE / VIP Exclusive offers), 'not' is
// the single purchase the original gave players without it
function listed(rows, windows, storyQuest, week, vip = false) {
  if (!(storyQuest >= OPEN_QUEST)) return [];
  return rows.filter((r) => {
    const w = windows.get(r.moogleshopId);
    if (!w) return true;
    if ((w[2] === 'only' && !vip) || (w[2] === 'not' && vip)) return false;
    return w[0] <= week.to && w[1] >= week.from;
  });
}

module.exports = { OPEN_QUEST, loadWindows, listed };
