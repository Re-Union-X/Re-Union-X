#!/usr/bin/env node
// Weekly in due serie alternate (spec orologio finto 3.3): 3001-3010 settimane pari, 3011-3020
// dispari. Ognuna riceve nel master servito la scadenza della SUA prossima settimana, cosi' al cambio
// di settimana a gioco aperto le missioni nuove hanno gia' il conto alla rovescia giusto.
// I-330 (user 03-12): one more Weekly per series, 3030 (series A) and 3031 (series B), «complete the other Weekly Missions»,
// paying Limited VIP Coins (client reward type 36); its progress is derived by server.js (VIP_COIN_WEEKLY, conditionId 90).
//   node server/make-weekly-series.js   (poi alzare KHUX_REVISION)
'use strict';
const fs = require('fs');
const path = require('path');
const VIP_IDS = [3030, 3031], VIP_COINS = 150;
const VIP_NAME = 'Bonus: complete the other 10 Weekly Missions';
for (const file of [path.join(__dirname, 'tables', 'mission.json'), path.join(__dirname, 'master_data', 'mission.json')]) {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8')).filter((r) => !(r.id >= 3011 && r.id <= 3020) && !VIP_IDS.includes(r.id));
  const a = rows.filter((r) => r.id >= 3001 && r.id <= 3010);
  const b = a.map((r) => ({ ...r, id: r.id + 10 }));
  const vip = VIP_IDS.map((id) => ({ ...a[0], id, sortId: 11, conditionId: 90, missionName: VIP_NAME, targetType: [0], targetId: [0],
    targetNum: [a.length], rewardType: 36, itemId: 0, itemNum: VIP_COINS }));
  fs.writeFileSync(file, JSON.stringify([...rows, ...b, ...vip].sort((x, y) => x.id - y.id), null, 1) + '\n');
  console.log(`${file}: ${a.length} Weekly A + ${b.length} B + ${vip.length} Limited VIP Coin Weekly`);
}
