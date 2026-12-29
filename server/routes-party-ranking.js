// Party (giocatore senza party, Union Cross/Photon offline: I-056) e classifiche della home
// (Rankings). Azioni di json/server_api.json (docs/notes/server.md#party-ranking).
//
// Classifiche (risposta con la chiave di radice indicata, rankingStatus 2 = elenco, 1/3 = messaggio;
// il client sceglie la richiesta per scheda: propria posizione, prime posizioni o confine):
// - Lux, 129 /ranking/weekly/user (luxRankingWeekly), 130 /ranking/monthly/user
//   (luxRankingMonthly), 131/132 .../own (luxRankingWeeklyOwn/MonthlyOwn), 133 /ranking/lux e
//   134 /ranking/lux/own (luxRanking), 178 /ranking/lux/border (luxRankingBorder):
//   {rankingDatas[], rankingStatus int, rankingTermStart, rankingTermEnd "YYYY-MM-DD HH:MM:SS",
// lastRank int}; elemento = {userData: {user (senza
// nativeTagName), userDetail}, userAvatar, lux uint64,
//   rank int}.
//   Senza la 133: «200 ERROR :133» toccando Rankings (banco 14-10).
// - High score, 135/136/179 (highscoreRanking,...Own,...Border): server/routes-hsc.js (elemento = record completo del giocatore).
// - Party, 137/138/184 (partyRanking,...Own,...Border): rankingDatas, rankingStatus,
//   lastRank, updateTime, nextUpdateTime.
// - Coliseum, 139/140/180 (colosseumRanking,...Own,...Border): server/routes-colosseum.js.
// Un solo giocatore sul server: le classifiche Lux hanno lui al 1° posto, le altre sono vuote.
//
// Party: 83 /party, 86 /party/member/list, 81 PUT /party/notice e 24 /payment/info hanno gia' uno
// schema verificato (api_responses_ww431.json). Qui:
// - 82 POST /party/login: userParty; party/partyLeader si leggono solo
// se userParty.partyId != 0, isAbsenceLeader int.
// - 87 GET /party/search/active: partyList[]; vuoto = nessun party da proporre.
// Il crash di Party/Party Search (dopo /party/login) non e' nelle risposte: il client
// carica il layout PartyTopScene_ver131.json, assente da ogni risorsa WW:
// layout originali JP in recon/tools/jp_coco_layouts.txt.
//
// Party di un solo giocatore (15-10, schemi in docs/notes/server.md#party-ranking): Create Party salva
// player.party; il giocatore e' leader e unico membro (userId, leaderUserId e supportUserId 1: il pannello
// destro cerca il leader in partyUserList, senza di lui legge fuori dall'array). Catena:
// 83 /party, 86 /party/member/list, 81 /party/notice, 84 /party/detail (solo con partyId), 82 /party/login.
// - 79 POST /party/create {name, message, playStyle, agreeType}: userParty, party, firstReward int.
// - party: chatId 1 e chatEndpointUrl = servizio di chat di routes-chat.js (I-210; prima 0 e vuoto, chat non servita).
// - 86 con getDetail: ogni elemento = elemento giocatore + (userKeyblade,
//   userRanking, lastStageId, comment, linkPlatformId, userColosseumRanking/userPvpRanking int, raidHelpNumber).
// - 84 GET /party/detail: {rank uint}.
// - 80 POST /party/update e 85 POST /party/leave: solo userParty.

const discovery = require('./party-discovery');
const membership = require('./party-membership');
const identity = require('./party-pair-view');

const LUX_KEYS = {
  '/ranking/weekly/user': 'luxRankingWeekly', '/ranking/monthly/user': 'luxRankingMonthly',
  '/ranking/weekly/user/own': 'luxRankingWeeklyOwn', '/ranking/monthly/user/own': 'luxRankingMonthlyOwn',
  '/ranking/lux': 'luxRanking', '/ranking/lux/own': 'luxRanking', '/ranking/lux/border': 'luxRankingBorder',
};
// High Score (135/136/179) is answered by routes-hsc.js (Events Part 8 Task 5), the Coliseum (139/140/180) by routes-colosseum.js
// (Coliseum Part 1 Task 3)
const EMPTY_KEYS = {
  '/ranking/party': 'partyRanking', '/ranking/party/own': 'partyRankingOwn', '/ranking/party/border': 'partyRankingBorder',
};

function routePartyRanking(p) {
  if (p === '/party/login') return 'partylogin';
  if (p === '/party/create') return 'partycreate';
  if (p === '/party/application/160310') return 'partyemptylist';
  if (p === '/party/applicant/agree') return 'partyemptylist';
  if (PARTY_EMPTY_LISTS[p]) return 'partyemptylist';
  if (p === '/party/update') return 'partyupdate';
  if (p === '/party/leave') return 'partyleave';
  if (p === '/party') return 'party';
  if (p === '/party/member/list') return 'partymembers';
  if (p === '/party/detail') return 'partydetail';
  if (p === '/party/search/active') return 'partysearch';
  if (LUX_KEYS[p] || EMPTY_KEYS[p]) return 'rankinglist';
  return null;
}

// periodo della classifica: settimana o mese in corso (ora del server, "YYYY-MM-DD HH:MM:SS"). I-131: with the 08:00 UTC
// resets of the Weeklies and of the month (clock.weekStartOf/weekEnd, monthEndOf/monthEnd), shown in fake time (serverTimeAt)
function term({ realNow, serverTimeAt, clock }, monthly) {
  const r = realNow();
  const start = monthly ? clock.monthEndOf(clock.monthIndex(r) - 1) : clock.weekStartOf(clock.weekIndex(r));
  const end = monthly ? clock.monthEnd(r) : clock.weekEnd(r);
  return { start: serverTimeAt(start), end: serverTimeAt(end - 1000) };
}

const PARTY_ID = 1;
const FIRST_PARTY_JEWELS = 100;
// Elenchi del party sempre vuoti (un solo giocatore sul server; schemi del 15-10):
// 89 91 98 con la chiave partyUserList (stringa), 100 102
const PARTY_EMPTY_LISTS = {
  '/party/application/list': { partyApplicants: [], partyList: [] },
  '/party/applicant/list': { partyApplicants: [], partyUserList: [] },
  '/party/invite/search': { partyUserList: [] },
  '/party/invite/list': { partyOffers: [], partyUserList: [] },
  '/party/offer/list': { partyOffers: [], partyList: [] },
};

// deps: send, ret, serverTime, serverTimeAt, realNow, clock, player, userObject, userDetailData, userAvatarData, savePlayer,
// selfElement(now, partyId), keyblade()
function respondPartyRanking(deps, res, kind, p, body) {
  const { send, ret, serverTime, player } = deps;
  const now = serverTime();
  let firstReward = 0;
  if (deps.weeklyBoard && player.party && (kind === 'partycreate' || kind === 'partyleave'))
    require('./party-lux').disband(deps);
  if (kind === 'partycreate') {
    membership.cancelOutgoing(deps);
    player.party = {
      name: String(body?.name || `${player.name}'s Party`), message: String(body?.message || ''),
      playStyle: Number(body?.playStyle) || 0, agreeType: Number(body?.agreeType) || 0, createDate: deps.realNow(),
    };
    deps.onPartyChange?.(); // I-365: the Weekly party total starts from the creation
    // «Receive 100 Jewels for joining your first party!» (PartyTop_Initial): una sola volta per giocatore, nei
    // Presents (resourceType 2 = jewel): il client non rilegge i jewel dopo la 79
    firstReward = player.partyFirstRewardDone ? 0 : 1;
    if (firstReward) { player.partyFirstRewardDone = 1; deps.addPresent(2, 0, FIRST_PARTY_JEWELS, 'First Party Bonus'); }
    deps.savePlayer();
    console.log(`  [party] creato «${player.party.name}» (playStyle ${player.party.playStyle}, agreeType ${player.party.agreeType})` +
      (firstReward ? `, primo party: ${FIRST_PARTY_JEWELS} jewel nei Presents` : ''));
  }
  // 80 POST /party/update (stesso corpo di create) e 85 POST /party/leave: solo userParty
  if (kind === 'partyupdate' && player.party) {
    for (const k of ['name', 'message']) if (typeof body?.[k] === 'string') player.party[k] = body[k];
    for (const k of ['playStyle', 'agreeType']) if (body && k in body) player.party[k] = Number(body[k]) || 0;
    deps.savePlayer();
    console.log(`  [party] modificato: ${JSON.stringify(player.party)}`);
  }
  if (kind === 'partyleave' && player.party) {
    console.log(`  [party] sciolto «${player.party.name}»`);
    delete player.party;
    deps.onPartyChange?.(); // I-365: leaving drops the Weekly party total
    deps.savePlayer();
  }
  if (kind === 'partyleave') membership.leave(deps);
  const pt = player.party;
  const shared = membership.member(deps);
  const selfId = identity.localUserId(deps.partyDiscovery);
  const partyId = deps.weeklyBoard && pt ? selfId : PARTY_ID;
  const week = () => deps.clock.weekIndex(deps.realNow());
  const userParty = shared && !pt
    ? { userId: selfId, partyId: PARTY_ID, isJoin: 1, isLeader: 0, isAdmin: 0, flagFirstReward: 0, joinDate: now }
    : pt
    ? { userId: selfId, partyId, isJoin: 1, isLeader: 1, isAdmin: 0, flagFirstReward: player.partyFirstRewardDone ? 1 : 0, joinDate: deps.outTime(pt.createDate) }
    : { userId: selfId, partyId: 0, isJoin: 0, isLeader: 0, isAdmin: 0, flagFirstReward: player.partyFirstRewardDone ? 1 : 0, joinDate: now };
  let party = pt && {
    partyId, unionId: player.unionId || 0, rank: 1, name: pt.name, playStyle: pt.playStyle,
    agreeType: pt.agreeType, message: pt.message, memberCount: 1, leaderUserId: selfId, adminUserIds: [],
    leaderAppointDate: deps.outTime(pt.createDate), newcomerDate: deps.outTime(pt.createDate), chatId: 1, chatEndpointUrl: deps.chatUrl || '',
  };
  if (shared) party = pt ? { ...party, memberCount: 2 } : shared.party;
  if (kind === 'partycreate' || kind === 'partyupdate' || kind === 'partyleave' || kind === 'partylogin')
    discovery.publish(deps, pt ? { ...party, memberCount: 1 } : null, () => ({ ...deps.selfElement(now, partyId),
      userKeyblade: deps.keyblade?.() || {}, userRanking: { lux: deps.weeklyLux?.() || 0, rank: 1 },
      lastStageId: deps.lastStoryQuest?.() || 0, comment: player.comment || '', linkPlatformId: '',
      userColosseumRanking: 0, userPvpRanking: 0, raidHelpNumber: 0 }));
  function withParty(o) {
    // Discovery snapshots can predate a clear or refer to another season.
    if (o.partyUserList?.length && deps.colosseumRanks) {
      const ranks = deps.colosseumRanks();
      o.partyUserList = o.partyUserList.map(user => ({
        ...user, userColosseumRanking: ranks.get(user.supportUserId) || 0,
      }));
    }
    return party ? { ret: ret(), userParty, party, ...o } : { ret: ret(), userParty, ...o };
  }
  if (kind === 'partyemptylist' && p === '/party/application/160310') {
    const result = membership.apply(deps, body, now), target = membership.state(deps)?.host;
      return send(res, 200, { ret: ret(), userParty: result.failedStatus ? userParty
        : { ...userParty, partyId: target.party.agreeType === 1 ? target.party.partyId : 0,
          isJoin: target.party.agreeType === 1 ? 1 : 0 },
        party: membership.member(deps)?.party || target?.party || party || null,
        firstReward: 0, ...result }); }
  if (kind === 'partyemptylist' && p === '/party/applicant/agree') { const result = membership.agree(deps, body);
    return send(res, 200, withParty({ ...result, party: result.failedStatus ? party : { ...party, memberCount: 2 } })); }
  if (kind === 'partyemptylist' && p === '/party/applicant/list') {
    const s = membership.state(deps);
    const users = s?.request && membership.pending(deps) ? [s.request.user] : [];
    return send(res, 200, withParty({ partyApplicants: users, partyUserList: users }));
  }
  if (kind === 'partyemptylist' && p === '/party/application/list') {
    const s = membership.state(deps), request = s?.ownRequest;
    const active = request && s?.host?.generation && request.generation === s.host.generation && !s.joined;
    return send(res, 200, withParty({ partyApplicants: active ? [request.user] : [],
      partyList: active ? [{ party: s.host.party, partyLeader: s.host.partyLeader }] : [] }));
  }
  if (kind === 'partyemptylist') return send(res, 200, { ret: ret(), ...PARTY_EMPTY_LISTS[p] });
  if (kind === 'partycreate') return send(res, 200, withParty({ firstReward }));
  if (kind === 'party' || kind === 'partyupdate' || kind === 'partyleave') return send(res, 200, withParty({}));
  if (kind === 'partydetail') {
    const rank = deps.weeklyBoard?.party('detail', week()) || 0;
    return send(res, 200, { ret: ret(), rank });
  }
  if (kind === 'partymembers') {
    // An unjoined guest can inspect the published leader before sending a request.
    if (!party && (body?.partyId === 1 || body?.partyId === '1')) {
      const [target] = discovery.search(deps, {});
      if (target?.party.partyId === 1 && target.party.leaderUserId === 1 &&
          target.partyLeader.supportUserId === 1 && target.partyLeader.partyId === 1)
        return send(res, 200, withParty({ party: target.party, partyUserList: [target.partyLeader] }));
    }
    const partyUserList = party ? [{
      ...deps.selfElement(now, partyId),
      userKeyblade: deps.keyblade(), userRanking: { lux: deps.weeklyLux(), rank: 1 }, lastStageId: deps.lastStoryQuest(),
      comment: player.comment || '', linkPlatformId: '', userColosseumRanking: 0, userPvpRanking: 0, raidHelpNumber: 0,
    }] : [];
    if (shared) {
      partyUserList[0].supportUserId = shared.isLeader ? 1 : 2;
      partyUserList.push({ ...shared.other, userId: shared.isLeader ? 2 : 1,
        supportUserId: shared.isLeader ? 2 : 1 });
    }
    if (deps.weeklyBoard) for (const user of partyUserList)
      user.userRanking = deps.weeklyBoard.member(user.supportUserId, week());
    return send(res, 200, withParty({ partyUserList }));
  }
  if (kind === 'partylogin') {
    return send(res, 200, party
      ? withParty({ isAbsenceLeader: 0, partyLeader: shared?.leader
        ? { ...shared.leader, userId: 1, supportUserId: 1 }
        : deps.selfElement(now, partyId) })
      : { ret: ret(), userParty, isAbsenceLeader: 0 });
  }
  if (kind === 'partysearch') return send(res, 200, { ret: ret(), partyList: shared ? [] : discovery.search(deps, body) });
  const t = term(deps, /monthly/.test(p));
  const base = { rankingStatus: 2, rankingTermStart: t.start, rankingTermEnd: t.end, lastRank: 0,
    updateTime: now, nextUpdateTime: t.end };
  if (EMPTY_KEYS[p] && deps.weeklyBoard) {
    const action = p.endsWith('/border') ? 'border' : p.endsWith('/own') ? 'own' : 'top';
    const board = deps.weeklyBoard.party(action, week());
    return send(res, 200, { ret: ret(), [EMPTY_KEYS[p]]: { ...base, ...board } });
  }
  if (LUX_KEYS[p] && deps.weeklyBoard && !p.includes('/monthly/')) {
    const weekly = p.startsWith('/ranking/weekly/');
    const action = p.endsWith('/border') ? 'border'
      : p.endsWith('/own') ? (weekly ? 'weekly-own' : 'own') : (weekly ? 'weekly' : 'top');
    const board = deps.weeklyBoard.view(action, week());
    return send(res, 200, { ret: ret(), [LUX_KEYS[p]]: { ...base, ...board } });
  }
  if (LUX_KEYS[p]) {
    // userData.user (il client cerca "user" dentro "userData") e userData.userDetail,
    // come in GET /user; con user e userDetail piatti: «200 ERROR:133» (banco 14-10)
    const me = { userData: { user: deps.userObject(now), userDetail: deps.userDetailData() },
      userAvatar: deps.userAvatarData(), lux: player.lux || 0, rank: 1 };
    return send(res, 200, { ret: ret(), [LUX_KEYS[p]]: { ...base, rankingDatas: [me], lastRank: 1 } });
  }
  return send(res, 200, { ret: ret(), [EMPTY_KEYS[p]]: { ...base, rankingDatas: [] } });
}

module.exports = { routePartyRanking, respondPartyRanking, LUX_KEYS, EMPTY_KEYS };
