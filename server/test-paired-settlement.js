'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
// Reload each profile after every action, in both settlement orders.
function check(order) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'settlement-'));
  const receipts = [];
  try {
    for (const action of ['first', 'repeat', 'fresh', 'verify']) {
      for (const seat of order) {
        const output = execFileSync(process.execPath, [__filename, seat, action], {
          env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir, KHUX_LOG_DIR: dir },
          encoding: 'utf8', timeout: 25000,
        });
        const row = JSON.parse(output);
        if (receipts[seat])
          assert.deepEqual(row.prior, receipts[seat]);
        receipts[seat] = row.after;
      }
    }
    assert.notEqual(receipts[0].lux, receipts[1].lux);
    assert.notEqual(receipts[0].coins, receipts[1].coins);
    console.log('PASS settlement order', order, 'reload, duplicate, fresh payment, isolated saves');
  }
  finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
if (process.argv.length === 2) {
  for (const order of ['01', '10'])
    check(order);
  process.exit(0);
}
const [seat, action] = process.argv.slice(2);
const dir = os.tmpdir();
assert.match(seat, /^[01]$/);
assert(['first', 'repeat', 'fresh', 'verify'].includes(action));
const save = path.join(dir, seat + '.json');
const other = path.join(dir, (1 - Number(seat)) + '.json');
const snapshot = () => fs.existsSync(other) ? fs.readFileSync(other) : null;
const before = snapshot();
process.env.KHUX_MASTER_DIR = path.join(__dirname, 'master_data');
process.env.KHUX_SAVE = save;
console.log = console.warn = () => {};
function run() {
  const t = require('./server')._test;
  const p = t.player;
  function call(fn, body) {
    let raw;
    fn({ writeHead(status) { assert.equal(status, 200); }, end(x) { raw = x; } }, body);
    return JSON.parse(String(raw));
  }
  const name = 'Fixture' + seat;
  if (action === 'first') {
    assert(!fs.existsSync(save));
    call(t.respondUserCreate, { name, unionId: 1 });
    p.multiPoint = seat === '0' ? 20 : 80;
  }
  const rows = t.masterRows('multiTimemission');
  const mission = st => rows.find(r => r.timemissionId >= st.timemissionStartId[0] && r.timemissionId <= st.timemissionEndId[0]);
  const stage = t.masterRows('multiStage').find(r => r.validTimemission > 0 && mission(r));
  const tm = mission(stage);
  const reward = stage.clearmissionItemNum + stage.damagemvpItemNum[0] + stage.nohelpmvpItemNum + tm.itemNum;
  const receipt = value => ({
    lux: value.lux || 0, coins: value.multiPoint || 0, money: value.money || 0,
    mission: value.missions?.[1034]?.count || 0, room: value.multiRoom?.roomId || 0,
    settled: value.multiRoom?.cleared || false
  });
  const read = () => JSON.parse(fs.readFileSync(save));
  const prior = receipt(p);
  if (action !== 'first') {
    assert.equal(p.name, name);
    assert.deepEqual(prior, receipt(read()));
    assert(prior.settled);
    assert.equal(prior.room, action === 'verify' ? 2 : 1);
  }
  if (action !== 'verify') {
    if (action !== 'repeat') {
      p.multiRoomSeq = (p.multiRoomSeq || 0) + 1;
      p.multiRoom = { roomId: p.multiRoomSeq, multiId: 1, multiStageId: stage.multiStageId, eventKey: null,
        created: Date.now(), cleared: false, timeMissionIds: [tm.timemissionId] };
    }
    const lux = seat === '0' ? 84 : 39;
    const answer = call(t.respondMultiClear, { timeMissions: [{ id: tm.timemissionId }], getPoint: { lux, money: 50 } });
    assert(answer.ret && answer.userData?.userPoint);
    assert(Array.isArray(answer.userMedals) && Array.isArray(answer.clearMissionIds));
    const n = Number(action !== 'repeat');
    assert.deepEqual(receipt(p), { lux: prior.lux + n * lux, coins: prior.coins + n * reward, money: prior.money + 50 * n,
      mission: prior.mission + n, room: prior.room + n, settled: true });
    assert.equal(answer.userData.userPoint.multiPoint, p.multiPoint);
    assert.deepEqual(receipt(read()), receipt(p));
  }
  assert.deepEqual(snapshot(), before);
  process.stdout.write(JSON.stringify({ seat, action, stage: stage.multiStageId, prior, after: receipt(p), otherUnchanged: true }) + '\n');
}
run();
