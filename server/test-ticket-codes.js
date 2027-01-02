// The ticket codes of the original tables by their day (ticket-codes.js, I-595), and the tables made from them.
//   node server/test-ticket-codes.js
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const t = require('./ticket-codes');
const wallet = require('./seasonal-wallet');
assert.strictEqual(t.isDrawTicket40(40, '2020-10-20'), false, 'the last day of the Platinum Ticket');
assert.strictEqual(t.isDrawTicket40(40, '2020-10-21 07:00:00'), true);
assert.strictEqual(t.isDrawTicket40(41, '2020-11-02'), false);
assert.deepStrictEqual(t.ourReward({ type: 40, id: 40, num: 2, name: 'Platinum Ticket' }, '2020-11-09'), { type: 41, id: 0, num: 2, name: 'Draw Ticket' });
const old = { type: 40, id: 0, num: 1, name: 'Platinum Ticket' };
assert.strictEqual(t.ourReward(old, '2019-04-01'), old, 'the 3rd Anniversary Platinum Tickets stay');
assert.strictEqual(t.ourReward(undefined, '2020-11-09'), undefined);
assert.deepStrictEqual([t.ourLogin(41, 39, '2020-10-12'), t.ourLogin(41, 42, '2020-12-07'), t.ourLogin(41, 46, '2021-02-08'), t.ourLogin(41, 36, '2020-09-03'), t.ourLogin(40, 44, '2021-01-18'), t.ourLogin(2, 0, '2020-11-02')],
  [[41, 2], [41, 1], [41, 3], [41, 0], [41, 0], [2, 0]]);

assert.strictEqual(t.noExpiry('Free Spooky Cookie!\n- Valid until Nov. 2, 23:59 (PST)\n- Item will be deleted when the event ends.'), 'Free Spooky Cookie!\n- No expiry date: use it whenever you like.');
assert.strictEqual(t.noExpiry('Halloween Campaign gift!\n- Item expires Nov. 2, 23:59 (PST)'), 'Halloween Campaign gift!');
assert.deepStrictEqual([t.noExpiry(undefined), t.noExpiry('Daily Jewels: Dec. 1 - 6\nx')], ['', 'Daily Jewels: Dec. 1 - 6\nx']);

// the tables of this server, when they are there: the reward says what its own text says
const read = (f) => { try { const j = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); return Array.isArray(j) ? j : j.rows || j; } catch { return null; } };
const login = read('master_data/loginBonus.json'), stage = read('master_data/stage.json'), masu = read('master_data/sphereMasu.json');
if (login && stage && masu) {
  const NAME = [[/holiday draw ticket/i, 1], [/spooky cookie/i, 2], [/moogle points/i, 3], [/draw ticket/i, 0]];
  const tickets = login.filter((r) => r.rewardType === 40 || r.rewardType === 41);
  for (const r of tickets) {
    const want = NAME.find(([re]) => re.test(r.description));
    assert.ok(r.rewardType === 41 && r.rewardId === (want ? want[1] : 0), `login ${r.loginBonusId} «${r.title}»: ${r.rewardType}/${r.rewardId}`);
  }
  assert.ok(!login.some((r) => /valid until|expires|deleted/i.test(`${r.description} ${r.comment}`)), 'a login bonus still says that it expires');
  assert.ok(tickets.length >= 27, 'login bonuses with tickets');
  // no objective that says «Draw Ticket» pays a Platinum one, and the Platinum Tickets of April 2019 are still there
  const plat = stage.filter((s) => (s.submissionRewardType || []).includes(40) || [].concat(s.clearGetItemType || []).includes(40));
  assert.ok(plat.length === 8 && plat.every((s) => s.stageId >= 4000001 && s.stageId <= 4000019), `Platinum Ticket quests: ${plat.map((s) => s.stageId)}`);
  assert.ok(!masu.some((m) => m.rewardSelect.includes(40)), 'no board cell pays a Platinum Ticket');
  // the client gets the seasonal ones as the material rows with their name and picture
  const served = wallet.servedRows('loginBonus', login).filter((r) => r.rewardType === 5 && wallet.ticketIdOf(r.rewardId));
  assert.ok(served.length === 10, `${served.length} seasonal login bonuses served with their own picture`);
}
console.log('test-ticket-codes: OK');
