'use strict';
const assert = require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync} = require('node:fs');
const {spawnSync} = require('node:child_process');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const stock = require.resolve('./server');
if (!process.argv[2]) {
  const dir = mkdtempSync(join(tmpdir(),'reunion-owned-coop-'));
  try {
    for (const phase of ['first','restart']) {
      const run = spawnSync(process.execPath,[__filename,phase,join(dir,'players.sqlite')],{stdio:'inherit'});
      assert.equal(run.status,0);
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
  process.exit(0);
}
// Execute the ordinary multi() call site, with scratch injected dependencies.
// Do not boot or inspect the rest of server.js or its transport.
const src=readFileSync(stock,'utf8');
const anchor='function multi(scope)';
assert.ok(src.includes(anchor),'stock multi() does not accept explicit player scope');
const start=src.indexOf('let multiInstance = null;'+String.fromCharCode(10)+anchor);
const end=src.indexOf('// POI of a Union Cross stage:',start);
assert.ok(start>=0 && end>start);
const rows={multi:[{multiId:5,stageStartId:[42],stageEndId:[42],weight:[1]}],
  multiStage:[{multiStageId:42,validTimemission:1,timemissionStartId:[7],timemissionEndId:[7],clearmissionRewardType:32,clearmissionItemNum:3}],
  multiTimemission:[{timemissionId:7,rewardType:32,itemNum:7}]};
const serverTime=()=>'2000-01-01';
const masterRows=key=>rows[key]||[];
let soloWrites=0;
const solo={};
const deps={...require('./multi'),...require('./union-cross-composition'),ret:()=>({code:0}),
  send:(_,status,body)=>({status,body}),serverTime,masterRows,
  userPointData:()=>({}),userKeybladesData:()=>[],schemaResponse:()=>({}),
  player:solo,savePlayer:()=>{soloWrites++;},PUBLIC_URL:'https://example.invalid',
  multiScheduleData:()=>({events:[]}),storyCtx:()=>({storyDay:'2000-01-01'}),
  multiKeep:()=>({keptKey:()=>null,keptBanner:()=>null}),realNow:()=>1000,
  serverTimeAt:()=>serverTime(),clock:{weekEnd:()=>0},multiPoiFor:()=>{},
  startTreasures:()=>[],multiEnemyDrops:()=>[],WEB_BASE:'',multiBoardsData:()=>({})};
const getMulti=new Function(...Object.keys(deps),src.slice(start,end)+'return multi;')(...Object.values(deps));
assert.equal(getMulti(),getMulti());
assert.deepEqual(getMulti().respond('multimembers',null,{}).body.matchingMemberList,[]);
assert.equal(getMulti().respond('multicreate',null,{multiId:5}).body.multiRoomId,1);
assert.equal(soloWrites,1);
for(const bad of [null,{}, {identity:0},{identity:[1,2]}, {identity:1,context:{player:{}}}]) {
  assert.throws(()=>getMulti(bad),/invalid_union_cross_scope/);
}
const {openGameplay}=require('./gameplay-boundary');
let shouldFail=false;
const g=openGameplay(process.argv[3],{
  composeMulti: getMulti,
  initialMultiPoint:id=>id*100,
  coopNow:()=>1000,
  multiContext:(_,p)=>({ret:deps.ret,serverTime,masterRows,userPointData:()=>({multiPoint:p.multiPoint}),rnd:()=>0}),
  beforeCommit({identity,path}) { if(shouldFail&&identity===1&&path==='/multi/clear') throw new Error('award rollback'); }
});
const post=(who,action,body={})=>g.dispatch(who,'/multi/'+action,'POST',body);
const room={multiRoomId:1,multiStageId:42};
const coins=(id)=>g.inspect().players.get(id).multiPoint;
try {
  assert.throws(()=>post(undefined,'create',{identity:1,multiId:5}),/Invalid request context/);
  if(process.argv[2]==='first') {
    assert.equal(post(1,'create',{identity:2,multiId:5}).body.multiRoomId,1);
    assert.equal(g.inspect().coop.rooms.get(1).host,1);
    assert.equal(post(2,'join',room).status,200);
    assert.equal(post(1,'start',room).body.userData.userPoint.multiPoint,100);
    assert.equal(post(2,'start',room).body.userData.userPoint.multiPoint,200);
    assert.equal(post(3,'clear',{...room,identity:1}).status,409);
    assert.equal(g.inspect().players.has(3),false);
    shouldFail=true;
    assert.throws(()=>post(1,'clear',{...room,timeMissionIds:[7]}),/award rollback/);
    assert.equal(coins(1),100); assert.equal(coins(2),200);
    shouldFail=false;
    assert.equal(post(1,'clear',{...room,timeMissionIds:[7]}).body.balance,110);
    assert.equal(post(2,'clear',room).body.balance,203);
  } else {
    assert.equal(post(1,'clear',room).body.balance,110);
    assert.equal(post(2,'clear',{...room,timeMissionIds:[7]}).body.balance,203);
    assert.deepEqual([coins(1),coins(2)],[110,203]);
    assert.deepEqual([1,2].map(id=>g.inspect().players.get(id).missions.union),[1,1]);
    assert.equal(post(2,'create',{multiId:5}).body.multiRoomId,2);
    const next={...room,multiRoomId:2};
    assert.equal(post(1,'join',next).status,200);
    assert.equal(post(2,'start',next).status,200);
    assert.equal(post(1,'start',next).status,200);
    assert.equal(post(2,'clear',next).body.balance,206);
    assert.equal(post(1,'clear',next).body.balance,113);
    assert.deepEqual([coins(1),coins(2)],[113,206]);
  }
  assert.equal(soloWrites,1);
  assert.equal(solo.multiPoint,undefined);
} finally {g.close();}
console.log('PASS exact stock composition '+process.argv[2]);
