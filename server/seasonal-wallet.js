'use strict';
// I-389 (user 04-12): Holiday Draw Ticket, Spooky Cookie and Moogle Point were one currency in the original, renamed by the
// event (reward type 41). The server keeps them in one wallet (gacha.js walletKey: player.drawTickets.seasonal) and its own
// tables keep paying them as type 41 id 1 / 2 / 3. The client draws every type 41 reward with the one IncentiveIcon_41 and the
// name «Draw Ticket», so the tables SERVED to the client pay them as our material rows 901-903 instead: a material reward
// shows the row's name and img/material/material_<id> (the JP 4.3.1 IncentiveIcon_41 revisions, originals.tsv section 70).
// The server never stores these materials (grantItem pours them into the wallet), so the Materials list never shows them.

const MATERIAL_BASE = 900; // material id = 900 + the type 41 item id (gacha.TICKET_CURRENCIES index)
const MATERIAL_ROWS = [
  { materialId: 901, category: 3, sortId: 901, name: 'Holiday Draw Ticket', description: 'A festive ticket for the Holiday Draw Tickets Deal in the Shop.', sell: 0 },
  { materialId: 902, category: 3, sortId: 902, name: 'Spooky Cookie', description: 'A spooky treat for the Spooky Cookies Deal in the Shop.', sell: 0 },
  { materialId: 903, category: 3, sortId: 903, name: 'Moogle Point', description: 'A point for the Moogle Points Deal in the Shop.', sell: 0 },
];
const IDS = new Set(MATERIAL_ROWS.map((r) => r.materialId));

// type 41 item id -> material id (0 = not seasonal: id 0 and the donor's generic 41 are the Draw Ticket)
const materialOf = (itemId) => (IDS.has(MATERIAL_BASE + Number(itemId)) ? MATERIAL_BASE + Number(itemId) : 0);
// material id -> type 41 item id (0 = not one of ours)
const ticketIdOf = (materialId) => (IDS.has(Number(materialId)) ? Number(materialId) - MATERIAL_BASE : 0);

// one reward the server sends itself (Presents): [type, id] as the client draws it
const servedReward = (type, id) => (type === 41 && materialOf(id) ? [5, materialOf(id)] : [type, id]);

// [type field, id field] pairs per served table; arrays are parallel, scalars are one reward
const FIELDS = {
  stage: [['submissionRewardType', 'submissionItemId']],
  sphereMasu: [['rewardSelect', 'rewardId']],
  rankingReward: [['type', 'id']],
  loginBonus: [['rewardType', 'rewardId']], // I-595
};

function remapRow(row, pairs) {
  let out = row;
  for (const [tk, ik] of pairs) {
    const types = row[tk], ids = row[ik];
    if (Array.isArray(types) && Array.isArray(ids)) {
      if (!types.some((t, i) => t === 41 && materialOf(ids[i]))) continue;
      const nt = types.slice(), ni = ids.slice();
      types.forEach((t, i) => { const m = t === 41 ? materialOf(ids[i]) : 0; if (m) { nt[i] = 5; ni[i] = m; } });
      out = { ...out, [tk]: nt, [ik]: ni };
    } else if (types === 41 && materialOf(ids)) out = { ...out, [tk]: 5, [ik]: materialOf(ids) };
  }
  return out;
}

// rows of a master table as served to the client
function servedRows(name, rows) {
  if (name === 'material') return rows.some((r) => IDS.has(r.materialId)) ? rows : [...rows, ...MATERIAL_ROWS];
  const pairs = FIELDS[name];
  return pairs ? rows.map((r) => remapRow(r, pairs)) : rows;
}

module.exports = { MATERIAL_ROWS, materialOf, ticketIdOf, servedReward, servedRows };
