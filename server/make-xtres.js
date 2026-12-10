// x3 [ex tres] master tables (I-391, routes-xtres.js): lsiGame (the Classic Kingdom mini-games) and xtresMisc.
//   require('./make-xtres').main(OUT)   (make-game-tables.js)
// - lsiGame: the rows of the last game data (5.0.1, a local reference file, never versioned: KHUX_LSI_SRC, default
//   <project>/apk501/extra_files/lsiGame). helpUrl -> our «How to Play» page (routes-xtres.js serves the archived text of the original page).
//   A row without an English explanation (Musical Farmer Game B: a placeholder) takes the one of its group's first row.
//   Source missing: the table written before stays; none -> [] (the x3 top then lists no game).
// - xtresMisc: the rows the client reads without a check on the x3 top and in Classic Kingdom (a missing row crashes):
//   1 ticker scroll time (value / 10000 s, our choice), 2000 days before the challenge end date when «Issue within» shows
//   (our choice; the challenge never ends here), 2001 Jewels for a game's first clear (600, original notice).
'use strict';
const fs = require('fs');
const path = require('path');

const MISC = [
  { miscId: 1, value: 100000 },
  { miscId: 2000, value: 3 },
  { miscId: 2001, value: 600 },
];

// the original help page name (…/extress/classic_FF.html?=…) -> our page on the game server (routes-xtres.js); none -> ""
const WEB_BASE = process.env.KHUX_XTRES_WEB_BASE || 'http://api-s.sp.kingdomhearts.com';
function helpUrlOf(url) {
  const m = String(url || '').match(/\/(classic_[A-Za-z]{2})\.html/);
  return m ? `${WEB_BASE}/web/xtres/help/${m[1]}.html` : '';
}

function lsiRows(src) {
  const rows = JSON.parse(fs.readFileSync(src, 'utf8'));
  if (!Array.isArray(rows) || !rows.length) throw new Error(`make-xtres: ${src}: no rows`);
  const ascii = (t) => typeof t === 'string' && /^[\x20-\x7e]*$/.test(t) && t.trim() !== '';
  return rows.map((r) => {
    const first = rows.find((x) => x.groupId === r.groupId && ascii(x.explanation));
    return { gameId: r.gameId, groupId: r.groupId, sortId: r.sortId, challenge: r.challenge, name: r.name, modeName: r.modeName || '',
      explanation: ascii(r.explanation) ? r.explanation : (first ? first.explanation : ''), helpUrl: helpUrlOf(r.helpUrl), targetScore: r.targetScore,
      bgm: r.bgm, status: r.status };
  });
}

function main(OUT, src = process.env.KHUX_LSI_SRC || path.join(__dirname, '..', '..', '..', 'apk501', 'extra_files', 'lsiGame')) {
  fs.writeFileSync(path.join(OUT, 'xtresMisc.json'), JSON.stringify(MISC));
  const out = path.join(OUT, 'lsiGame.json');
  if (!fs.existsSync(src)) {
    let old = [];
    try { old = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { /* none */ }
    if (!Array.isArray(old)) old = [];
    fs.writeFileSync(out, JSON.stringify(old));
    console.log(`make-xtres: lsiGame source not found (${src}): ${old.length} rows kept`);
    return { lsiGame: old.length, xtresMisc: MISC.length };
  }
  const rows = lsiRows(src);
  fs.writeFileSync(out, JSON.stringify(rows));
  console.log(`make-xtres: lsiGame ${rows.length} rows, xtresMisc ${MISC.length} rows`);
  return { lsiGame: rows.length, xtresMisc: MISC.length };
}

module.exports = { main, lsiRows, MISC, helpUrlOf };
if (require.main === module) main(process.argv[2] || path.join(__dirname, 'master_data'), process.argv[3]);
