// Title screen «Save User Data» (I-018): after the KHUX tables the WW 4.3.1 client logs in to the Dark Road side (POST /dark/login)
// and records its responses for the later version (the data-carry path, I-327). Our generic fallback answers by path only, so
// GET /dark/user (action 273) got the PUT /dark/user schema (279: darkUser only) and the client, reading darkUserGetBp.getBpDate
// with no null check, crashed (SIGSEGV, research 03-12, private tmp/i018); GET /dark/material (303) needs darkUserMaterials as an
// array. Every string / datetime field must be present (the client copies them with no check). Values: a fresh Dark Road player.
'use strict';

function darkResponse(method, apiPath, { ret, serverTime, userName }) {
  const p = String(apiPath || '').split('?')[0].toLowerCase();
  const m = String(method || '').toUpperCase();
  if (m === 'GET' && p === '/dark/user') {
    return {
      ret: ret(),
      darkUser: { userId: 1, userName: String(userName || ''), nativeTagName: '', isAdult: 1 },
      darkUserStatus: { level: 1, hp: 100, attack: 10, defense: 10, magic: 10, resistMagic: 10 },
      darkUserAsset: { bp: 0, key1: 0, key2: 0, drawTicket: 0, amulet: 0, shopPoint: 0 },
      darkUserGetBp: { getBpDate: serverTime() },
      darkStageResumption: { worldStageId: 0, bossStageId: 0, eventStageId: 0, pveStageId: 0 },
    };
  }
  if (m === 'GET' && p === '/dark/material') return { ret: ret(), darkUserMaterials: [] };
  return null;
}

module.exports = { darkResponse };
