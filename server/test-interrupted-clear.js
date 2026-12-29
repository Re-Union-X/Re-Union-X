'use strict';
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {join} = require('node:path');
const [phase, database] = process.argv.slice(2);
if (!phase) {
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'interrupted-clear-'));
  try {
    for (const step of ['before-restart', 'after-restart']) {
      const run = spawnSync(process.execPath, [__filename, step, join(dir, 'players.sqlite')], { stdio: 'inherit' });
      assert.equal(run.status, 0, step);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  process.exit(0);
}
const { openGameplay } = require('./gameplay-boundary');
const rows={multi:[{multiId:5,stageStartId:[42],stageEndId:[42],weight:[1]}],
 multiStage:[{multiStageId:42,clearmissionRewardType:32,clearmissionItemNum:7}]};
const g=openGameplay(database,{
 coopNow:()=>1000,initialMultiPoint:id=>id*100,
 multiContext:(id,p)=>({ret:()=>({code:0}),serverTime:()=> '2000-01-01',masterRows:k=>rows[k]||[],
   userPointData:()=>({multiPoint:p.multiPoint}),userKeybladesData:()=>[id*11],rnd:()=>0})});
const room={multiRoomId:1,multiStageId:42};
const post=(id,route,body=room)=>g.dispatch(id,'/multi/'+route,'POST',body);
const balances=()=>[1,2].map(i=>g.inspect().players.get(i).multiPoint);
try {
  if(phase==='before-restart'){
    assert.equal(post(1,'create',{multiId:5}).body.multiRoomId,1);
    assert.equal(post(2,'join',room).status,200);
    assert.equal(post(1,'start',room).status,200);
    assert.equal(post(2,'start',room).status,200);
    assert.equal(post(1,'clear',room).body.balance,107);
    assert.deepEqual(balances(),[107,200]);
    assert.equal(g.inspect().coop.rooms.get(1).receipts.size,1);
    assert.equal(g.inspect().coop.rooms.get(1).started,true);
    assert.equal(g.inspect().coop.active.get(2),1);
  } else {
    assert.deepEqual(balances(),[107,200]);
    assert.equal(g.inspect().coop.active.get(2),1);
    assert.deepEqual(post(2,'continue',room).body.userKeyblades,[22]);
    assert.equal(post(1,'clear',room).body.balance,107);
    assert.equal(post(2,'clear',room).body.balance,207);
    assert.equal(post(2,'clear',room).body.balance,207);
    assert.deepEqual(balances(),[107,207]);
    assert.equal(g.inspect().coop.active.size,0);
    assert.equal(g.inspect().coop.rooms.get(1).receipts.size,2);
    assert.equal(g.inspect().coop.rooms.get(1).closed,true);
  }
  console.log('PASS interrupted two-player clear '+phase);
} finally {g.close();}
