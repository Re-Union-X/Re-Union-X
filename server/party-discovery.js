const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function config(deps) {
  const directory = deps.partyDiscovery?.directory || process.env.KHUX_PARTY_DIR;
  const slot = deps.partyDiscovery?.slot ?? process.env.KHUX_PARTY_SLOT;
  return directory && (slot === '0' || slot === '1') ? { directory, slot } : null;
}

function file(c, slot) { return path.join(c.directory, `party-${slot}.json`); }

function publish(deps, party, getLeader) {
  const c = config(deps);
  if (!c) return;
  try {
    const target = file(c, c.slot);
    if (!party) {
      try { fs.unlinkSync(target); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      return;
    }
    const old = (() => { try { return JSON.parse(fs.readFileSync(target, 'utf8')); } catch { return null; } })();
    const createdAt = deps.player.party?.createDate;
    const generation = old?.generation && old.createdAt === createdAt
      ? old.generation : randomUUID();
    const record = { generation, createdAt, party: { ...party, chatId: 0, chatEndpointUrl: '' }, partyLeader: getLeader() };
    fs.mkdirSync(c.directory, { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    try { fs.writeFileSync(tmp, JSON.stringify(record), { flag: 'wx' }); fs.renameSync(tmp, target); }
    finally { try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
  } catch (e) { console.warn(`[party-discovery] publish failed: ${e.code || 'INVALID'}`); }
}

function search(deps, body) {
  const c = config(deps);
  // Only slot 0 can lead the shared pair. Slot 1 may still own a solo Party.
  if (!c || c.slot !== '1' || deps.player.party) return [];
  let row;
  try { row = JSON.parse(fs.readFileSync(file(c, '0'), 'utf8')); }
  catch { return []; }
  const p = row?.party;
  if (!p || !row.partyLeader || typeof p.name !== 'string' ||
      !Number.isInteger(p.unionId) || !Number.isInteger(p.memberCount) ||
      p.memberCount < 1 || p.memberCount >= 30 || p.unionId !== deps.player.unionId) return [];
  for (const key of ['playStyle', 'rank', 'agreeType']) {
    const wanted = Number(body?.[key]) || 0;
    if (wanted && wanted !== p[key]) return [];
  }
  const count = Number(body?.memberCount) || 0;
  if (count && !(count === 1 && p.memberCount <= 10 ||
    count === 2 && p.memberCount >= 11 && p.memberCount <= 20 ||
    count === 3 && p.memberCount >= 21 && p.memberCount <= 29)) return [];
  return [{ party: row.party, partyLeader: row.partyLeader }];
}

module.exports = { publish, search };
