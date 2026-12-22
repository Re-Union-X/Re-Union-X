// Animazioni originali degli speciali (burst-anim-fix.js): node server/test-burst-anim.js
'use strict';
const fs = require('fs'); const path = require('path');
const fix = require('./burst-anim-fix');
const errors = []; const check = (ok, msg) => { if (!ok) errors.push(msg); };
const mapping = fix.readMapping();
const ORIG = process.env.KHUX_ORIG_BURST || 'D:\\Progetto_Restauro_KH_UX\\external\\thethiny_2026-10-13\\KHUx-Server\\data\\burst.json';
const origBursts = new Map(JSON.parse(fs.readFileSync(ORIG, 'utf8')).map((b) => [b.burstId, b]));
const bursts = JSON.parse(fs.readFileSync(path.join(__dirname, 'master_data', 'burst.json'), 'utf8'));
const sn = require('./supernova');
sn.assignSnMotions(bursts);   // as make-game-tables / the CLI: the 5.0.1 rotation first, the mapping's 2021 Supernova rows after (I-410)
fix.applyBurstAnim(bursts, mapping, { origBursts, texts: true });
const again = fix.applyBurstAnim(bursts, mapping, { origBursts, texts: true });
check(again.patched === 0 && again.texts === 0, `seconda esecuzione: ${JSON.stringify(again)}`);
// colpi dell'animazione = «Deals N hits» del testo, su ogni speciale di medaglia
const used = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'master_data', 'medal.json'), 'utf8')).map((m) => m.burstId));
const textHits = (d) => { const h = /Deals (\d+)\b[^.]*?\bhits?\b/i.exec(d || ''); return h ? +h[1] : null; };
const bad = bursts.filter((b) => used.has(b.burstId) && textHits(b.description) != null && textHits(b.description) !== b.hitCount);
check(bad.length === 0, `colpi diversi dal testo: ${bad.slice(0, 5).map((b) => `${b.burstId} ${b.name} ${b.hitCount}`).join('; ')} (${bad.length})`);
const ars = bursts.find((b) => b.burstId === 3002013);
check(ars && ars.motionId === 10416 && ars.hitCount === 13, `Ars Solum EX: ${ars && [ars.motionId, ars.hitCount]}`);
// I-410 (2021 master): Marluxia B «Merciless Thorns» and Blade of Glory on their own motions (WW 2018 container), not the generic 10365
const byId = new Map(bursts.map((b) => [b.burstId, b]));
for (const [id, motion] of [[3000724, 11005], [3000725, 11006], [3000726, 11006], [3000883, 10975], [3000885, 10976]]) {
  const b = byId.get(id);
  check(b && b.motionId === motion && b.effectId === 100000 + motion, `I-410 ${id}: motion ${b && b.motionId}, effect ${b && b.effectId} (want ${motion})`);
}
// I-465: an attack without an effect on the enemy in the original (buff Medals: Vivi, DiZ, KH II Kairi) keeps none, not the template's thunder
const none = Object.entries(mapping).filter(([id, e]) => e.effectFrom === 'none' && fix.usable(e) && byId.has(Number(id)));
const thunder = none.filter(([id]) => byId.get(Number(id)).effectId !== 0);
check(none.length > 300 && thunder.length === 0, `I-465: ${thunder.length} of ${none.length} attacks have an effect the original lacks`);
// Supernova: every served row on its 2021 motion (the mapping's «ww2021-sn» rows win over the 5.0.1 rotation)
const snRows = bursts.filter((b) => b.burstId >= 4000000 && b.burstId < 5000000);
const snBad = snRows.filter((b) => { const e = mapping[b.burstId]; return !e || e.source !== 'ww2021-sn' || b.motionId !== e.motionId || b.hitCount !== e.hitCount; });
check(snRows.length > 0 && snBad.length === 0, `Supernova not on the 2021 motion: ${snBad.slice(0, 5).map((b) => `${b.burstId} m${b.motionId} h${b.hitCount}`).join('; ')} (${snBad.length})`);
// ogni cartella usata e' servita (WW) o importata (originals.tsv)
const tsv = fs.readFileSync(path.join(__dirname, '..', 'recon', 'tools', 'originals.tsv'), 'utf8').split(/\r?\n/).map((l) => l.split('\t')[0]);
const NAMES = process.env.KHUX_NAMES || 'D:\\Progetto_Restauro_KH_UX\\resource_data\\names_v4.tsv';
const served = new Set(fs.readFileSync(NAMES, 'utf8').split('\n').map((l) => (/^(lwf\/burst\/(motion|effect)\/[a-z]+_\d+\/)/.exec(l) || [])[1]).filter(Boolean));
const missing = [...fix.neededFolders(mapping)].filter((f) => !served.has(f) && !tsv.includes(f));
check(missing.length === 0, `cartelle non servite: ${missing.slice(0, 5).join(', ')} (${missing.length})`);
if (errors.length) { console.log(`ERRORI (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1); }
console.log('OK: burst anim');
