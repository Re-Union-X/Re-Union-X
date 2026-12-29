'use strict';
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {openGameplay}=require('./gameplay-boundary');
if (!process.argv[2]) {
  const d=mkdtempSync(join(tmpdir(),'rx-coins-'));
  try {
    for(const phase of ['first','restart']) assert.equal(spawnSync(process.execPath,[__filename,phase,join(d,'coins.sqlite')],{stdio:'inherit'}).status,0);
  } finally {rmSync(d,{recursive:true,force:true});}
  process.exit(0);
}
const rows={multi:[{multiId:5,stageStartId:[42],stageEndId:[42],weight:[1]}],
 multiStage:[{multiStageId:42,validTimemission:1,timemissionStartId:[7],timemissionEndId:[7],clearmissionRewardType:32,clearmissionItemNum:3}],
 multiTimemission:[{timemissionId:7,rewardType:32,itemNum:7}]};
let rejectCommit=false;
const g=openGameplay(process.argv[3],{
 initialMultiPoint:id=>process.argv[2]==='first'?id*100:9999,
 coopNow:()=>1000,
 multiContext:(_,p)=>({ret:()=>({code:0}),serverTime:()=> '2000-01-01',masterRows:k=>rows[k]||[],
   userPointData:()=>({multiPoint:p.multiPoint}),rnd:()=>0}),
 beforeCommit:({identity,path,response})=>{
   if(rejectCommit && identity===1 && path==='/multi/clear') {
     assert.equal(response.body.balance,110); // proof exact stock mutation had already happened
     throw new Error('injected pre-commit failure after Cross Coin grant');
   }
 }
});
const run={multiRoomId:1,multiStageId:42};
const req=(who,path,body)=>g.dispatch(who,'/multi/'+path,'POST',body);
const balance=id=>g.inspect().players.get(id).multiPoint;
if(process.argv[2]==='first') {
 assert.equal(req(1,'create',{multiId:5}).body.multiRoomId,1);
 assert.equal(req(2,'join',run).status,200);
 assert.equal(req(1,'start',run).body.userData.userPoint.multiPoint,100);
 assert.equal(req(2,'start',run).body.userData.userPoint.multiPoint,200);
 rejectCommit=true;
 assert.throws(()=>req(1,'clear',{...run,timeMissionIds:[7]}),/injected pre-commit failure/);
 assert.equal(balance(1),100); assert.equal(balance(2),200);
 assert.equal(g.inspect().coop.rooms.get(1).receipts.size,0);
 assert.equal(g.inspect().players.get(1).missions.union,undefined);
 rejectCommit=false;
 assert.equal(req(1,'clear',{...run,timeMissionIds:[7]}).body.balance,110);
 assert.equal(balance(2),200);
 assert.equal(req(2,'clear',run).body.balance,203);
 assert.equal(balance(1),110); assert.equal(balance(2),203);
} else {
 assert.equal(balance(1),110); assert.equal(balance(2),203);
 assert.equal(req(1,'clear',run).body.balance,110);
 assert.equal(req(2,'clear',{...run,timeMissionIds:[7]}).body.balance,203);
 assert.equal(balance(1),110); assert.equal(balance(2),203);
 assert.equal(g.inspect().players.get(1).missions.union,1);
 assert.equal(g.inspect().players.get(2).missions.union,1);
 assert.equal(g.inspect().coop.rooms.get(1).receipts.size,2);
}
g.close();
console.log('PASS in-process Cross Coin '+process.argv[2]);
