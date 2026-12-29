'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { openGameplay } = require('./gameplay-boundary');
const { pvpDeckId } = require('./pvp-rules');
if (!process.argv[2]) {
  const dir = mkdtempSync(join(tmpdir(),'rx-gameplay-'));
  try {
    for (const phase of ['initial','restart']) {
      const r = spawnSync(process.execPath,[__filename,phase,join(dir,'test.sqlite')],{stdio:'inherit'});
      assert.equal(r.status,0);
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
  console.log('PASS both isolated process phases');
  process.exit(0);
}
const multiRows = {
  multi: [{multiId: 5,stageStartId:[42],stageEndId:[42],weight:[1]}],
  multiStage: [{multiStageId:42,validTimemission:1,timemissionStartId:[7],timemissionEndId:[7],
    clearmissionRewardType:3,clearmissionItemId:111,clearmissionItemNum:1}],
  multiTimemission: [{timemissionId:7,rewardType:32,itemNum:5}],
};
const pvpRows = {
  pvp: [{ pvpId:7,rankingId:70,validHoldKeyblade:1,holdKeyblade:[100],startTime:'2018-01-01 00:00:00',scoreStartReward:1,scoreEndReward:1 }],
  pvpScoreReward: [{scoreRewardId:1,score:100,validReward:2,type:[3,3],id:[901,902],num:[2,1]}],
  rankingReward: [{rankingRewardId:31,startRank:1,endRank:1,validReward:1,type:[4],id:[123],num:[5]}],
  rankingPvp: [{rankingId:70,pvpStartRank:[31],pvpEndRank:[31]}],
};
let fail = null;
const g = openGameplay(process.argv[3], {
  multiContext: (_,p)=>({ret:()=>({code:0}), serverTime:()=> '2026-12-21', masterRows:k=>multiRows[k]||[],
    userPointData:()=>({multiPoint:p.multiPoint}),rnd:()=>0}),
  pvpContext: (id) => ({
    masterRows:n=>pvpRows[n]||[], realNow:()=>14, clock:{dayIndex:d=>d,weekIndex:d=>Math.floor(d/7)},
    serverTime:()=> '2026-12-21',storyDate:()=> '2020-01-01',ownedSeries:()=>new Set([100]),seriesOf:x=>x,ret:()=>({code:0}),
    petOn:()=>false, ownedKeyblades:()=>[{userKeybladeId:5,keybladeId:100}], deckMedals:()=>[{userMedalId:11,attack:id*100}],
    normalDeck:()=>[11],slots:()=>1,clearBody:()=>({}),
    playerSnapshot:()=>({element:{supportUserId:id,userName:'Synthetic '+id}, userData:{user:{userId:id,userName:'Synthetic '+id},userDetail:{}},
      guiltBurstLv:2,userKeyblades:[{userKeybladeId:5,keybladeId:100}],userMedals:[{userMedalId:11,medalId:800+id}],
      power:{11:{attack:id*100,defense:id*100}},userAvatar:{gender:id},emblemIds:[]}),
  }),
  beforeAward: (_,item)=>{ if (fail && fail(item)) throw new Error('synthetic award failure'); },
});
const call=(id,path,body)=>g.dispatch(id,path,body===undefined?'GET':'POST',body);
const room=(id=1)=>({multiRoomId:id,multiStageId:42,timeMissionIds:[7]});
const player=(id)=>g.inspect().players.get(id);
const ladder=()=>call(2,'/ranking/pvp').body.pvpRanking.rankingDatas.map(x=>[x.userData.user.userId,x.userPvpRanking.rank,x.userPvpRanking.point]);
const offer=()=>call(1,'/pvp/vs_list').body.vsUsers.find(x=>x.supportUser.userName==='Synthetic 2');
if (process.argv[2]==='initial') {
  assert.equal(call(1,'/multi/create',{multiId:5}).body.multiRoomId,1);
  assert.equal(call(2,'/multi/join',room()).status,200);
  assert.equal(call(1,'/multi/start',room()).status,200);
  assert.equal(call(2,'/multi/start',room()).status,200);
  fail=(item)=>item.type==='cross-coins'; // after a staged item, before credit
  assert.equal(call(1,'/multi/clear',room()).status,409);
  assert.deepEqual(player(1).items,[]);
  assert.equal(player(1).multiPoint,0);
  fail=null;
  assert.equal(call(1,'/multi/clear',room()).body.balance,5);
  assert.equal(call(2,'/multi/clear',room()).body.balance,5);
  assert.equal(player(1).missions.union,1);
  assert.equal(player(2).missions.union,1);
  assert.equal(g.inspect().coop.active.size,0);
  call(2,'/pvp/keyblade',{userDecks:[{userDeckId:pvpDeckId(5),medals:[11]}]});
  call(2,'/pvp/entry',{userId:9999}); // payload identity cannot override request scope
  call(1,'/pvp/entry',{});
  assert.deepEqual(ladder(),[[2,1,0],[1,2,0]]);
  const start=call(1,'/pvp/start',{vsUserId:offer().supportUser.supportUserId}).body;
  assert.equal(start.pvp.userMedals[0].medalId,802);
  assert.equal(start.battleReceipt,'1:1');
  fail=(item)=>item.type==='present' && item.fields[1]===902; // first of two prizes has been staged
  assert.throws(()=>call(1,'/pvp/clear',{battleReceipt:'1:1',resultType:1}),/synthetic award failure/);
  assert.deepEqual(ladder(),[[2,1,0],[1,2,0]]);
  assert.equal(player(1).items.length,1);
  assert.equal(player(1).pending,'1:1');
  assert.equal(player(1).missions.pvp,undefined);
  fail=null;
  assert.equal(call(1,'/pvp/clear',{battleReceipt:'1:1',resultType:1}).body.userPvpRanking.rank,1);
  assert.deepEqual(ladder(),[[1,1,100],[2,2,0]]);
  assert.equal(player(1).items.length,1);
  assert.equal(player(1).presents.length,2);
  console.log('PASS initial: co-op and PvP shared interactions, no partial awards or rankings after synthetic failure');
} else {
  assert.deepEqual(ladder(),[[1,1,100],[2,2,0]]);
  assert.equal(player(1).multiPoint,5);
  assert.equal(player(2).multiPoint,5);
  assert.equal(player(1).items.length,1);
  assert.equal(player(1).presents.length,2);
  assert.equal(player(1).missions.pvp,1);
  assert.equal(call(2,'/multi/create',{multiId:5}).body.multiRoomId,2);
  assert.equal(call(1,'/multi/join',room(2)).status,200);
  assert.equal(call(1,'/multi/clear',room()).body.balance,5); // replay old room during new room
  assert.equal(call(2,'/multi/start',room(2)).status,200);
  assert.equal(call(1,'/multi/clear',room(2)).body.balance,10);
  assert.equal(call(2,'/multi/clear',room(2)).body.balance,10);
  assert.equal(player(1).missions.union,2);
  assert.equal(g.inspect().coop.active.size,0);
  const next=call(1,'/pvp/start',{vsUserId:offer().supportUser.supportUserId}).body;
  assert.equal(next.pvp.userMedals[0].medalId,802); // retained defender across process restart
  assert.equal(next.battleReceipt,'1:2');
  assert.equal(call(1,'/pvp/clear',{battleReceipt:'1:1',resultType:2}).body.userPvpRanking.point,100);
  assert.equal(player(1).pending,'1:2');
  assert.equal(call(2,'/pvp/clear',{battleReceipt:'1:2',resultType:1}).status,409);
  assert.equal(call(1,'/pvp/clear',{battleReceipt:'1:2',resultType:2}).body.userPvpRanking.point,110);
  assert.equal(player(1).missions.pvp,2);
  assert.equal(player(1).presents.length,2);
  assert.deepEqual(ladder(),[[1,1,110],[2,2,0]]);
  console.log('PASS restart: durable rank, deck, balances, receipts; second co-op run; old PvP replay isolated from new battle');
}
g.close();
