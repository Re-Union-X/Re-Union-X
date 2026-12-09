// I-413 audit: for every served non-story quest, the room code of its served map (part 00 header, +0x0c) vs its quest-list
// thumbnail. Reports quests whose thumbnail is not the icon the picker gives for the map's own room.
//   node recon/tools/audit_quest_thumbs.js   (list in D:/Progetto_Restauro_KH_UX/tmp/i164/thumb_audit.txt)
'use strict';
const fs = require('fs');
const path = require('path');
const SRV = require('path').join(__dirname, '..', '..', 'server');
const STAGE_DIR = 'D:/Progetto_Restauro_KH_UX/stage_gen/files/stage';
const stage = JSON.parse(fs.readFileSync(path.join(SRV, 'master_data/stage.json'), 'utf8'));
const pick = require(path.join(SRV, 'make-special.js')).defaultThumbOf().room;

const roomOf = (bin) => {
  for (const n of [`mappoi_stg${bin}_00.bin`, `mappoi_stg${String(bin).padStart(5, '0')}_00.bin`]) {
    const p = path.join(STAGE_DIR, n);
    if (fs.existsSync(p)) { const b = fs.readFileSync(p); return b.slice(0x0c, 0x1c).toString('latin1').replace(/\0.*$/, ''); }
  }
  return null;
};
const kindOf = (id) => (id >= 970000 && id < 980000 ? 'special' : id >= 4000000 && id < 5000000 ? 'event' : id >= 8000000 && id < 9000000 ? 'raid' : id >= 1000 && id < 10000 ? 'story' : 'other');
const out = {}, bad = [];
for (const r of stage) {
  const k = kindOf(r.stageId);
  if (k === 'story') continue;
  const room = roomOf(r.stageBinId || r.stageId);
  const o = (out[k] ||= { n: 0, noMap: 0, noIcon: 0, ok: 0, bad: 0 });
  o.n++;
  if (!room) { o.noMap++; continue; }
  const want = pick(room, r.worldId);
  if (want === null || want === undefined) { o.noIcon++; continue; }
  if (want === r.thumbId) o.ok++; else { o.bad++; bad.push(`${k} ${r.stageId} ${r.name} | ${room} | thumb ${r.thumbId} want ${want}`); }
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync('D:/Progetto_Restauro_KH_UX/tmp/i164/thumb_audit.txt', bad.join('\n') + '\n');
console.log(`${bad.length} mismatches -> tmp/i164/thumb_audit.txt`);
console.log(bad.slice(0, 15).join('\n'));
