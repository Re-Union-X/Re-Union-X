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
    for (const phase of ['initial','rollover','restart']) {
      const r = spawnSync(process.execPath,[__filename,phase,join(dir,'test.sqlite')],{stdio:'inherit'});
      assert.equal(r.status,0);
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
  console.log('PASS all three weekly isolated process phases');
  process.exit(0);
}
const multiRows = {
  multi: [{multiId: 5,stageStartId:[42],stageEndId:[42],weight:[1]}],
  multiStage: [{multiStageId:42,validTimemission:1,timemissionStartId:[7],timemissionEndId:[7],
    clearmissionRewardType:3,clearmissionItemId:111,clearmissionItemNum:1}],
  multiTimemission: [{timemissionId:7,rewardType:32,itemNum:5}],
};
const day = process.argv[2] === 'initial' ? 14 : 21;
const pvpRows = {
  pvp: [{ pvpId:7,rankingId:70,validHoldKeyblade:1,holdKeyblade:[100],startTime:'2018-01-01 00:00:00',scoreStartReward:1,scoreEndReward:1 }],
  pvpScoreReward: [{scoreRewardId:1,score:100,validReward:2,type:[3,3],id:[901,902],num:[2,1]}],
  rankingReward: [{rankingRewardId:31,startRank:1,endRank:1,validReward:2,type:[4,4],id:[123,124],num:[5,1]},{rankingRewardId:32,startRank:2,endRank:2,validReward:1,type:[4],id:[125],num:[1]}],
  rankingPvp: [{rankingId:70,pvpStartRank:[31],pvpEndRank:[32]}],
};
let fail = null;
const g = openGameplay(process.argv[3], {
  multiContext: (_,p)=>({ret:()=>({code:0}), serverTime:()=> '2026-12-21', masterRows:k=>multiRows[k]||[],
    userPointData:()=>({multiPoint:p.multiPoint}),rnd:()=>0}),
  pvpContext: (id) => ({
    masterRows:n=>pvpRows[n]||[], realNow:()=>day, clock:{dayIndex:d=>d,weekIndex:d=>Math.floor(d/7)},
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
const win = (id, resultType) => {
  const rival = call(id, '/pvp/vs_list').body.vsUsers.find(x => x.supportUser.userName === 'Synthetic ' + (3-id));
  const start = call(id,'/pvp/start',{vsUserId:rival.supportUser.supportUserId}).body;
  assert.ok(start.battleReceipt);
  if (resultType) assert.equal(call(id,'/pvp/clear',{battleReceipt:start.battleReceipt,resultType}).status,200);
  return start.battleReceipt;
};
const weekly = id => player(id).presents.filter(x=>x.comment.startsWith('PvP week prize'));
const oldRank = () => [...g.inspect().ladder.get('2:7').entries.values()]
  .sort((a,b)=>a.rank-b.rank).map(x=>[x.id,x.rank,x.point]);
if (process.argv[2]==='initial') {
  call(2,'/pvp/entry',{});
  call(1,'/pvp/entry',{});
  assert.equal(win(1,1),'1:1');
  assert.equal(win(2,2),'2:1');
  assert.equal(win(2),'2:2'); // never settled before rollover
  assert.deepEqual(oldRank(),[[1,1,100],[2,2,10]]);
  assert.equal(weekly(1).length,0);
  assert.equal(player(2).pending,'2:2');
} else if (process.argv[2]==='rollover') {
  fail=item=>item.type==='present' && item.fields[1]===124;
  assert.throws(()=>call(1,'/pvp'),/synthetic award failure/);
  assert.equal(weekly(1).length,0);
  assert.equal(player(1).pvp.settledBefore,2);
  assert.equal(player(1).pvp.results?.length || 0,0);
  assert.equal(player(1).presentLastId,2);
  assert.deepEqual(oldRank(),[[1,1,100],[2,2,10]]);
  fail=null;
  call(1,'/pvp');
  assert.deepEqual(weekly(1).map(x=>[x.userPresentId,x.resourceId,x.number]), [[3,123,5],[4,124,1]]);
  const late=call(2,'/pvp/clear',{battleReceipt:'2:2',resultType:1});
  assert.equal(late.status,409);
  assert.equal(late.body.error,'Expired PvP battle receipt');
  assert.equal(player(2).pending,null);
  assert.equal(player(2).pvp.battle,null);
  assert.deepEqual(oldRank(),[[1,1,100],[2,2,10]]);
  assert.deepEqual(weekly(2).map(x=>[x.resourceId,x.number]),[[125,1]]);
  assert.equal(player(1).pvp.results.length,1);
  assert.equal(player(2).pvp.results.length,1);
  for (const [id,rank,bracket] of [[1,1,31],[2,2,32]]) {
    const popup=call(id,'/ranking/reward/check',{type:6}).body;
    assert.equal(popup.lastRankingResults[0].lastRank,rank);
    assert.deepEqual(popup.rankingRewardIds,[bracket]);
    assert.deepEqual(call(id,'/ranking/reward/check',{type:6}).body.lastRankingResults,[]);
  }
} else {
  assert.deepEqual(oldRank(),[[1,1,100],[2,2,10]]);
  for (const [id,count] of [[1,2],[2,1]]) {
    assert.deepEqual(call(id,'/ranking/reward/check',{type:6}).body.lastRankingResults,[]);
    assert.equal(weekly(id).length,count);
    assert.equal(player(id).pvp.settledBefore,3);
  }
  assert.equal(call(2,'/pvp/clear',{battleReceipt:'2:2',resultType:1}).status,409);
  assert.deepEqual(oldRank(),[[1,1,100],[2,2,10]]);
}
g.close();
console.log('PASS weekly ' + process.argv[2]);
