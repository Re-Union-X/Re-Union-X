// Story-enemy counters and counter moves from the donated 2021 WW master (enemy-counters-2021.js, I-207, user 27-11):
//   node server/test-enemy-counters-2021.js [master folder]
// The unit part always runs; the donor part (the 3 counters that differed from the wiki, a suspended move restored) and the
// master part need the private donor master (KHUX_DONOR_MASTER), otherwise they are skipped.
'use strict';
const fs = require('fs'); const path = require('path');
const c21 = require('./enemy-counters-2021');
const errors = []; const check = (ok, msg) => { if (!ok) errors.push(msg); };
const U = (e) => JSON.stringify([e.validUrgency, e.urgency, e.urgencyValue, e.urgencyFrequency, e.urgencySkillId]);

// 1. leading elements: only the first n values count, the rest (junk past the read length) becomes 0, our length is kept
check(JSON.stringify(c21.leading([2, 0, 10000, 0, 20000, 0], 1, 3)) === '[2,0,0]', `leading 1/3 ${c21.leading([2, 0, 10000, 0, 20000, 0], 1, 3)}`);
check(JSON.stringify(c21.leading([5, 2, 150000, 0, 375000, 0], 2, 3)) === '[5,2,0]', 'leading 2/3');
check(JSON.stringify(c21.leading([3, 1, 2, 9, 9, 9], 3, 0)) === '[3,1,2]', 'leading 3 on an empty array: at least n');
check(JSON.stringify(c21.leading(undefined, 0, 3)) === '[0,0,0]', 'leading 0');
check(c21.donorEntries({ validUrgency: 2, urgency: [2, 6, 1, 0, 1, 0], urgencyValue: [8, 0, 1, 0, 1, 0], urgencyFrequency: [0, 0, 1, 0, 1, 0],
  urgencySkillId: [21305, 21320, 1, 0, 1, 0] }).map((x) => x.skillId).join() === '21305,21320', 'donorEntries cuts at validUrgency');
check(c21.donorEntries({ validUrgency: 9, urgency: [] }).length === 0, 'donorEntries: corrupt validUrgency (>6) gives none');

// 2. merge on synthetic tables
const att = (id, o = {}) => ({ enemyAttackId: id, name: 'Attack', attackMotion: 1, hitEffect: 1001, attackTarget: 0, power: 10000, hitCount: 1, ...o });
const mk = (id, displayId, u = {}) => ({ enemyId: id, name: `E${id}`, displayId, validSkill: 1, skillId: [10, 0, 0, 0], validUrgency: 0,
  urgency: [0, 0, 0], urgencyValue: [0, 0, 0], urgencyFrequency: [0, 0, 0], urgencySkillId: [0, 0, 0], ...u });
const donor = {
  enemies: new Map([
    [1, { enemyId: 1, validUrgency: 1, urgency: [2, 0, 10000, 0, 20000, 0], urgencyValue: [3, 0, 10000, 0, 20000, 0], urgencyFrequency: [1, 0, 10000, 0, 20000, 0], urgencySkillId: [500, 0, 10000, 0, 20000, 0] }],
    [2, { enemyId: 2, validUrgency: 2, urgency: [5, 2, 150000, 0, 0, 0], urgencyValue: [0, 1, 150000, 0, 0, 0], urgencyFrequency: [0, 0, 150000, 0, 0, 0], urgencySkillId: [501, 502, 150000, 0, 0, 0] }],
    [3, { enemyId: 3, validUrgency: 1, urgency: [3, 0, 7, 7, 7, 7], urgencyValue: [20, 0, 7, 7, 7, 7], urgencyFrequency: [0, 0, 7, 7, 7, 7], urgencySkillId: [503, 0, 7, 7, 7, 7] }],
    [4, { enemyId: 4, validUrgency: 1, urgency: [2, 0, 0, 0, 0, 0], urgencyValue: [4, 0, 0, 0, 0, 0], urgencyFrequency: [0, 0, 0, 0, 0, 0], urgencySkillId: [500, 0, 0, 0, 0, 0] }],
    [9, { enemyId: 9, validUrgency: 1, urgency: [2, 0, 0, 0, 0, 0], urgencyValue: [9, 0, 0, 0, 0, 0], urgencyFrequency: [0, 0, 0, 0, 0, 0], urgencySkillId: [500, 0, 0, 0, 0, 0] }],
  ]),
  attacks: new Map([
    [500, att(500, { attackMotion: 2, attackTarget: 3, power: 0, heal: 3000, hitEffect: 2014 })],
    [501, att(501, { attackMotion: 2, attackTarget: 4, power: 0, hitEffect: 2099 })],
    [502, att(502, { attackTarget: 0, power: 2500, poison: 10000 })],
    [503, att(503, { attackMotion: 2, power: 12500 })],
  ]),
};
const rows = [
  // 1: counter differs from ours (wiki 2/2, frequency 0) -> donor 2/3, frequency 1, own move 500
  mk(1, 100, { validUrgency: 1, urgency: [2, 0, 0], urgencyValue: [2, 0, 0], urgencySkillId: [992070010, 0, 0] }),
  // 2: suspended (validUrgency 0) -> two entries, 501 and 502 (502 missing from our attacks: imported from the donor)
  mk(2, 200),
  // 3: its move needs atkSp, which model 300 lacks -> stays suspended and listed
  mk(3, 300),
  // 4: our array has length 0 -> at least 3 long
  { ...mk(4, 100), urgency: [], urgencyValue: [], urgencyFrequency: [], urgencySkillId: [] },
  // 9: not a story row -> untouched
  mk(9, 100),
];
const atts = [att(10), att(601, { name: 'Powerful Attack', power: 17500, display: 1, hitEffect: 1004 }),
  // 500 is a template stub of ours (not an original row): replaced by the donor row
  att(500, { name: 'Powerful Attack', power: 17500, display: 1, hitEffect: 1004 }),
  att(992070010, { attackTarget: 3, heal: 3000 }), att(992070009, { heal: 1 })];
const opts = { storyIds: new Set([1, 2, 3, 4]), origIds: new Set([10, 601]), servedHits: new Set([1001, 2014]),
  anims: new Set(['100/atkSp', '200/atkSp']) };
const rep = c21.applyDonorCounters(rows, atts, donor, opts);
const byId = new Map(rows.map((e) => [e.enemyId, e]));
const aById = () => new Map(atts.map((a) => [a.enemyAttackId, a]));
check(U(byId.get(1)) === '[1,[2,0,0],[3,0,0],[1,0,0],[500,0,0]]', `row 1 (differing counter) ${U(byId.get(1))}`);
check(U(byId.get(2)) === '[2,[5,2,0],[0,1,0],[0,0,0],[501,502,0]]', `row 2 (suspended restored) ${U(byId.get(2))}`);
check(U(byId.get(3)) === '[0,[0,0,0],[0,0,0],[0,0,0],[0,0,0]]', `row 3 (no atkSp: stays suspended) ${U(byId.get(3))}`);
check(byId.get(4).urgency.length === 3 && byId.get(4).validUrgency === 1, `row 4 length ${U(byId.get(4))}`);
check(U(byId.get(9)) === '[0,[0,0,0],[0,0,0],[0,0,0],[0,0,0]]', 'row 9 (not story) untouched');
const A = aById();
check(A.get(500).heal === 3000 && A.get(500).attackTarget === 3 && A.get(500).power === 0 && A.get(500).attackMotion === 2
  && A.get(500).hitEffect === 2014, `stub 500 replaced by the donor row ${JSON.stringify(A.get(500))}`);
check(A.get(502) && A.get(502).poison === 10000 && A.get(502).power === 2500, 'missing move 502 imported from the donor');
check(A.get(501) && A.get(501).hitEffect === 1004, `501: unserved hit effect keeps the template one ${A.get(501) && A.get(501).hitEffect}`);
check(!A.has(992070010) && !A.has(992070009), 'unreferenced invented copies 99207xxxx dropped');
check(!A.has(503), 'the move of a suspended entry is not imported');
check(A.get(10).power === 10000 && A.get(601).power === 17500, 'original rows untouched');
check(rep.rows === 4 && rep.suspendedAnim.length === 1 && rep.suspendedAnim[0].enemyId === 3 && rep.suspendedAnim[0].need === '300/atkSp',
  `report ${JSON.stringify(rep)}`);
check(rep.changed === 3 && rep.filled === 2, `changed/filled ${rep.changed}/${rep.filled}`);
const snapR = JSON.stringify(rows), snapA = JSON.stringify(atts);
c21.applyDonorCounters(rows, atts, donor, opts);
check(JSON.stringify(rows) === snapR && JSON.stringify(atts) === snapA, 'not idempotent');
// a 99207xxxx copy still cited by some enemy is kept
const atts2 = [att(992070001)], rows2 = [mk(77, 100, { skillId: [992070001, 0, 0, 0] })];
c21.applyDonorCounters(rows2, atts2, donor, { ...opts, storyIds: new Set() });
check(atts2.length === 1, 'cited 99207xxxx kept');

// 2b. regression (27-11 regen, Shadow 285 / 285021): a move id that is an original row (origIds, e.g. an event attack) but
// absent from our attack table is still imported, with the original row when we have it, else the donor's; never «no move»
{
  const donorB = { enemies: new Map([
    [5, { enemyId: 5, validUrgency: 1, urgency: [4, 0, 9, 9, 9, 9], urgencyValue: [0, 0, 9, 9, 9, 9], urgencyFrequency: [0, 0, 9, 9, 9, 9], urgencySkillId: [504, 0, 9, 9, 9, 9] }],
    [6, { enemyId: 6, validUrgency: 1, urgency: [2, 0, 0, 0, 0, 0], urgencyValue: [3, 0, 0, 0, 0, 0], urgencyFrequency: [0, 0, 0, 0, 0, 0], urgencySkillId: [505, 0, 0, 0, 0, 0] }],
  ]), attacks: new Map([[504, att(504, { attackMotion: 2, hitCount: 4, power: 12500 })], [505, att(505, { power: 3000 })]]) };
  const rowsB = [mk(5, 100), mk(6, 100)];
  const attsB = [att(601, { name: 'Powerful Attack', power: 17500, hitEffect: 1004 })];
  const repB = c21.applyDonorCounters(rowsB, attsB, donorB, { storyIds: new Set([5, 6]), origIds: new Set([601, 504, 505]),
    origRows: [att(504, { attackMotion: 2, hitCount: 4, power: 12600 })], servedHits: new Set([1001]), anims: new Set(['100/atkSp']) });
  const AB = new Map(attsB.map((a) => [a.enemyAttackId, a]));
  check(repB.noMove.length === 0 && rowsB.every((e) => e.validUrgency === 1), `original-but-missing move: ${JSON.stringify(repB)}`);
  check(AB.get(504) && AB.get(504).power === 12600 && AB.get(504).hitCount === 4, `504 from the original row ${JSON.stringify(AB.get(504))}`);
  check(AB.get(505) && AB.get(505).power === 3000, `505 (original id, no original row at hand) from the donor ${JSON.stringify(AB.get(505))}`);
}

// 2c. I-351 (user 02-12): a family clone takes the whole donor row: curves cut at validGrowth (padding junk -> 0), skills at
// validSkill, flavor and buffs from the donor; enemyId, displayId and name stay ours; a skill whose move needs an animation the
// model lacks leaves the list; a row outside wholeIds keeps its stats
{
  const dRow = (id, o = {}) => ({ enemyId: id, name: 'Donor Name', displayId: 999, attribute: 3, flavor: 'orig text', bufTurn: 2,
    validGrowth: 2, baseLv: [1, 9999, 5, 5, 5, 5], hp: [500, 61123, 7, 7, 7, 7], attack: [10, 20, 7, 7, 7, 7], defense: [1, 2, 7, 7, 7, 7],
    exp: [1, 1, 7, 7, 7, 7], money: [3, 4, 7, 7, 7, 7], raidPoint: [0, 0, 7, 7, 7, 7], lux: [1, 1, 7, 7, 7, 7], score: [5, 6, 7, 7, 7, 7],
    validSkill: 2, skillId: [700, 701, 150000, 0], skillOdds: [10000, 5000, 15000, 0], skillRequire: [2, 4, 15000, 0], skillRequireArg: [0, 5000, 15000, 0],
    statusAilmentsCount: 0, statusAilments: [42, 42], validUrgency: 0, urgency: [9, 9, 9, 9, 9, 9], urgencyValue: [9, 9, 9, 9, 9, 9],
    urgencyFrequency: [9, 9, 9, 9, 9, 9], urgencySkillId: [9, 9, 9, 9, 9, 9], ...o });
  const donorC = { enemies: new Map([[20, dRow(20)], [21, dRow(21)]]),
    attacks: new Map([[700, att(700, { power: 4000 })], [701, att(701, { attackMotion: 2, power: 9000 })]]) };
  const ours = (id) => ({ ...mk(id, 100), name: `Ours ${id}`, attribute: 1, validGrowth: 1, hp: [4400, 0, 0, 0, 0], skillId: [10, 0, 0, 0] });
  const rowsC = [ours(20), { ...ours(21), displayId: 300 }, ours(22)];
  const attsC = [att(10), att(601, { name: 'Powerful Attack', power: 17500, hitEffect: 1004 })];
  const repC = c21.applyDonorCounters(rowsC, attsC, donorC, { storyIds: new Set([20, 21, 22]), wholeIds: new Set([20, 21, 22]),
    origIds: new Set([10, 601]), servedHits: new Set([1001]), anims: new Set(['100/atkSp']) });
  const [e20, e21, e22] = rowsC;
  check(e20.name === 'Ours 20' && e20.displayId === 100 && e20.enemyId === 20, 'whole row keeps enemyId, displayId, name');
  check(e20.attribute === 3 && e20.flavor === 'orig text' && e20.bufTurn === 2 && e20.validGrowth === 2, `whole row fields ${JSON.stringify(e20)}`);
  check(JSON.stringify(e20.hp) === '[500,61123,0,0,0,0]' && JSON.stringify(e20.baseLv) === '[1,9999,0,0,0,0]', `curves cut ${e20.hp}`);
  check(JSON.stringify(e20.skillId) === '[700,701,0,0]' && e20.validSkill === 2 && JSON.stringify(e20.skillOdds) === '[10000,5000,0,0]', `skills ${e20.skillId}`);
  check(JSON.stringify(e20.statusAilments) === '[0,0]', 'statusAilments cut at statusAilmentsCount');
  check(e21.validSkill === 1 && JSON.stringify(e21.skillId) === '[700,0,0,0]' && JSON.stringify(e21.skillRequire) === '[2,0,0,0]',
    `model 300 has no atkSp: skill 701 dropped ${e21.skillId}`);
  check(repC.wholeRows.join() === '20,21' && repC.skillsDropped.length === 1 && repC.skillsDropped[0].skillId === 701, `report ${JSON.stringify(repC)}`);
  check(e22.attribute === 1 && e22.hp[0] === 4400, 'a row the donor lacks keeps its stats');
  const AC = new Map(attsC.map((a) => [a.enemyAttackId, a]));
  check(AC.get(700) && AC.get(700).power === 4000 && AC.get(701) && AC.get(701).power === 9000, 'skill moves imported from the donor');
  const snapC = JSON.stringify(rowsC);
  c21.applyDonorCounters(rowsC, attsC, donorC, { storyIds: new Set([20, 21, 22]), wholeIds: new Set([20, 21, 22]),
    origIds: new Set([10, 601]), servedHits: new Set([1001]), anims: new Set(['100/atkSp']) });
  check(JSON.stringify(rowsC) === snapC, 'whole rows not idempotent');
}

// 2d. I-366 group A (user 02-12): a base row equal to the donor up to LV 999 takes the donor's LV 9999 knot (hp, attack,
// defense, exp, money, lux) and keeps its own score / raidPoint extrapolated there; a row that differs below 999 is untouched
{
  const D = { enemyId: 1, validGrowth: 3, baseLv: [1, 999, 9999, 7], hp: [10, 100, 5000, 7], attack: [1, 9, 900, 7], defense: [2, 8, 800, 7],
    exp: [1, 1, 1, 7], money: [3, 39, 195, 7], raidPoint: [0, 0, 0, 7], lux: [1, 3, 15, 7], score: [50, 500, 5000, 7] };
  const ours = { enemyId: 1, validGrowth: 3, baseLv: [1, 999, 1150, 0, 0], hp: [10, 100, 120, 0, 0], attack: [1, 9, 10, 0, 0], defense: [2, 8, 9, 0, 0],
    exp: [1, 1, 1, 0, 0], money: [3, 39, 45, 0, 0], raidPoint: [57, 57, 57, 0, 0], lux: [1, 3, 3, 0, 0], score: [5, 50, 52, 0, 0] };
  check(c21.knot9999(ours, D) === true, 'knot9999 applied');
  check(JSON.stringify(ours.baseLv) === '[1,999,9999,0,0]' && JSON.stringify(ours.hp) === '[10,100,5000,0,0]' && ours.validGrowth === 3, `knot ${ours.baseLv} ${ours.hp}`);
  check(ours.score[2] === Math.round(50 + 2 * (9999 - 999) / 151) && ours.raidPoint[2] === 57, `score/raidPoint ours ${ours.score} ${ours.raidPoint}`);
  check(c21.knot9999(ours, D) === false, 'knot9999 idempotent');
  const off = { ...JSON.parse(JSON.stringify(ours)), hp: [10, 101, 5000, 0, 0] };
  check(c21.knot9999(off, D) === false && off.hp[1] === 101, 'row differing below 999 untouched');
}

// 3. the real donor: the 3 counters that differed from the wiki tables, and a suspended move restored
const real = c21.readDonor();
if (!real) console.log('(donor master not found: donor and master parts skipped)');
else {
  const d = (id) => c21.donorEntries(real.enemies.get(id)).map((x) => [x.urgency, x.value, x.skillId]);
  check(d(10227).length === 1 && d(10227)[0][0] === 3 && d(10227)[0][1] === 50, `Wily Bandit 10227 donor ${JSON.stringify(d(10227))}`);
  check(JSON.stringify(d(11534).map((x) => x.slice(0, 2))) === '[[5,0],[2,1]]', `Barrier Master 11534 donor ${JSON.stringify(d(11534))}`);
  check(d(1612111505)[0][0] === 3 && d(1612111505)[0][1] === 50, `Werewolf 1612111505 donor ${JSON.stringify(d(1612111505))}`);
  check(real.attacks.has(1560040) && real.attacks.has(1561030), 'donor has the suspended moves 1560040 / 1561030');

  // 4. the served master (after the regeneration): every served story row carries the donor counters (leading elements),
  // except the entries whose move animation is not served (listed by the generator)
  const dir = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
  const master = JSON.parse(fs.readFileSync(path.join(dir, 'enemy.json'), 'utf8'));
  const mAtt = new Map(JSON.parse(fs.readFileSync(path.join(dir, 'enemyAttack.json'), 'utf8')).map((a) => [a.enemyAttackId, a]));
  const src = JSON.parse(fs.readFileSync(require('./make-enemy-oltre').SOURCES_PATH, 'utf8')).sources;
  const story = master.filter((e) => src[e.enemyId] && real.enemies.has(e.enemyId));
  const anims = require('./enemy-motion-fix').servedAnims();
  let bad = [], kept = 0;
  for (const e of story) {
    const want = c21.donorEntries(real.enemies.get(e.enemyId)).filter((x) => c21.animOk(e.displayId, mAtt.get(x.skillId) || real.attacks.get(x.skillId), anims));
    const got = c21.donorEntries(e);
    if (JSON.stringify(want) !== JSON.stringify(got)) bad.push(e.enemyId);
    kept += got.length;
    for (const x of got) if (!mAtt.has(x.skillId)) bad.push(`${e.enemyId}:move ${x.skillId} missing`);
  }
  check(bad.length === 0, `story rows not equal to the donor (regenerate the master first): ${bad.length} e.g. ${bad.slice(0, 5)}`);
  check(story.length === 312 && kept > 150, `story rows ${story.length}, counter entries ${kept}`);
  const by = new Map(master.map((e) => [e.enemyId, e]));
  const u0 = (id) => { const e = by.get(id) || {}; return [e.validUrgency, (e.urgency || [])[0], (e.urgencyValue || [])[0]].join(); };
  check(u0(10227) === '1,3,50', `Wily Bandit served ${u0(10227)}`);
  check(u0(1612111505) === '1,3,50', `Werewolf served ${u0(1612111505)}`);
  check(by.get(1502) && by.get(1502).urgencySkillId[0] === 1502020 && mAtt.get(1502020).attackTarget === 3, 'Green Requiem: own heal 1502020');
  // I-351: every family clone the donor has carries the donor's curves (cut at validGrowth) and attribute
  const fam = master.filter((e) => src[e.enemyId] && src[e.enemyId].kind === 'family-clone' && real.enemies.has(e.enemyId));
  const curveBad = fam.filter((e) => { const r = real.enemies.get(e.enemyId);
    return e.attribute !== r.attribute || e.validGrowth !== r.validGrowth || JSON.stringify(e.hp.slice(0, r.validGrowth)) !== JSON.stringify(r.hp.slice(0, r.validGrowth)); });
  check(fam.length >= 223 && curveBad.length === 0, `I-351 family clones ${fam.length}, not the donor row: ${curveBad.slice(0, 5).map((e) => e.enemyId)}`);
  check(![...mAtt.keys()].some((id) => id >= 992070001 && id <= 992070099 && !master.some((e) => [...(e.skillId || []), ...(e.urgencySkillId || [])].includes(id))),
    'invented 99207xxxx copies left unreferenced');
}

if (errors.length) { console.log(`ERRORS (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1); }
console.log('OK: enemy counters 2021');
