'use strict';
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {mkdtempSync,rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {openGameplay} = require('./gameplay-boundary');
if (!process.argv[2]) {
  const dir=mkdtempSync(join(tmpdir(),'rx-waiting-'));
  try {
    for (const phase of ['first','restart']) assert.equal(spawnSync(process.execPath,[__filename,phase,join(dir,'rooms.sqlite')],{stdio:'inherit'}).status,0);
  } finally {rmSync(dir,{recursive:true,force:true});}
  process.exit(0);
}
const rows={multi:[{multiId:5,stageStartId:[42],stageEndId:[42],weight:[1]}],
  multiStage:[{multiStageId:42,clearmissionRewardType:32,clearmissionItemNum:7}]};
let time=process.argv[2]==='first'?1000:1100;
const g=openGameplay(process.argv[3],{waitingTtlMs:100,coopNow:()=>time,
  multiContext:(_,p)=>({ret:()=>({code:0}),serverTime:()=> '2000-01-01',masterRows:k=>rows[k]||[],
    userPointData:()=>({multiPoint:p.multiPoint}),userKeybladesData:()=>[11],rnd:()=>0})});
const routes=(who,path,body)=>g.dispatch(who,'/multi/'+path,body===undefined?'GET':'POST',body);
const discover=who=>routes(who,'matching/member/list').body.matchingMemberList;
const run=id=>({multiRoomId:id,multiStageId:42});
const create=(id,path='create',prevMultiRoomId)=>routes(id,path,{multiId:5,prevMultiRoomId}).body.multiRoomId;
const info=id=>({...run(id),multiId:5,occupied:1,capacity:2});
const reject=(id,path,room,error)=>{const out=routes(id,path,run(room)); assert.equal(out.status,409);assert.equal(out.body.error,error);};
if (process.argv[2]==='first') {
  assert.deepEqual(discover(3),[]);
  assert.equal(create(1),1);
  assert.deepEqual(discover(1),[]);
  assert.deepEqual(discover(3),[info(1)]);
  reject(3,'retire',1,'not_in_room');
  assert.equal(routes(2,'join',run(1)).status,200);
  assert.deepEqual(discover(3),[]);
  reject(3,'join',1,'room_full');
  assert.equal(routes(2,'retire',run(1)).status,200);
  assert.deepEqual(discover(3),[info(1)]);
  assert.equal(routes(2,'join',run(1)).status,200);
  assert.equal(routes(2,'recreate',{prevMultiRoomId:1,multiId:5}).body.error,'cannot_recreate');
  assert.equal(routes(1,'recreate',{prevMultiRoomId:99,multiId:5}).body.error,'cannot_recreate');
  assert.equal(create(1,'recreate',1),2);
  assert.equal(g.inspect().coop.active.has(2),false);
  assert.deepEqual(discover(2),[info(2)]);
  for (const [path,error] of [['join','cannot_join'],['start','not_in_room'],['clear','not_in_room']]) reject(2,path,1,error);
  assert.equal(routes(2,'join',run(2)).status,200);
  assert.equal(routes(1,'retire',run(2)).status,200);
  assert.equal(g.inspect().coop.active.size,0);
  reject(2,'join',2,'cannot_join');
  reject(1,'start',2,'not_in_room');
  reject(1,'clear',2,'not_in_room');
  assert.equal(create(2),3);
  assert.equal(routes(1,'join',run(3)).status,200);
  assert.equal(routes(2,'start',run(3)).status,200);
  reject(1,'retire',3,'already_started');
  assert.deepEqual(routes(1,'continue',run(3)).body.userKeyblades,[11]);
  assert.deepEqual(discover(3),[]);
  assert.equal(routes(2,'clear',run(3)).body.balance,7);
  assert.equal(routes(1,'clear',run(3)).body.balance,7);
  assert.equal(create(2),4);
  assert.deepEqual(discover(3),[info(4)]);
  time=1099;
  assert.deepEqual(discover(3),[info(4)]);
  time=1100;
  assert.deepEqual(discover(3),[]);
  assert.equal(g.inspect().coop.rooms.get(4).closeReason,'expired');
  assert.equal(g.inspect().coop.active.size,0);
  assert.equal(routes(2,'clear',run(3)).body.balance,7);
} else {
  assert.equal(g.inspect().coop.rooms.get(4).closeReason,'expired');
  assert.equal(g.inspect().coop.active.size,0);
  assert.deepEqual(discover(3),[]);
  reject(3,'join',4,'cannot_join');
  assert.equal(create(2),5);
  assert.deepEqual(discover(3),[info(5)]);
  assert.equal(routes(2,'clear',run(3)).body.balance,7);
  assert.equal(g.inspect().players.get(2).missions.union,1);
  assert.equal(g.inspect().players.get(1).multiPoint,7);
}
g.close();
console.log('PASS waiting lifecycle '+process.argv[2]);
