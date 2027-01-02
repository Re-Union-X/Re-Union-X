'use strict';
// I-595: the ticket codes of the original tables, by their day. The original had few reward codes for its tickets and used them
// again: type 40 was the Platinum Ticket until its draw ended (2020-10-20), then the Draw Ticket of the Ticket Draws (the
// banners, notices and objective texts of Nov. 2020 - Feb. 2021 say «Draw Ticket»; khuxwiki says so for 17 event groups with that
// code); type 41 was one ticket renamed by the event, in the login bonuses with a code per campaign. Ours: type 40 = Platinum
// Ticket, type 41 id 0 Draw Ticket, 1 Holiday Draw Ticket, 2 Spooky Cookie, 3 Moogle Point (gacha.js TICKET_CURRENCIES).
const PLATINUM_UNTIL = '2020-10-20';
const LOGIN_CODES = { 39: 2, 42: 1, 46: 3 }; // Halloween Campaign, Winter Campaign, Monday SP Login Bonus (Moogle Points)

// a reward type of a table row of day `start` (YYYY-MM-DD...): true = type 40 that is a Draw Ticket
const isDrawTicket40 = (type, start) => Number(type) === 40 && String(start).slice(0, 10) > PLATINUM_UNTIL;
// a reward {type, id, ...} of an event record -> ours
const ourReward = (r, start) => (r && isDrawTicket40(r.type, start) ? { ...r, type: 41, id: 0, ...(r.name ? { name: 'Draw Ticket' } : {}) } : r);
// [type, id] of a special login bonus -> ours
function ourLogin(type, id, start) {
  if (isDrawTicket40(type, start)) return [41, 0];
  return Number(type) === 41 ? [41, LOGIN_CODES[id] || 0] : [type, id];
}

// The original texts said «Valid until Nov. 2 / Item will be deleted when the event ends» and, in the Presents, «Item expires ...»:
// here tickets and Presents never expire (owner 02-01). The popup says so in their place, the Present loses the line
const noExpiry = (text) => String(text ?? '').replace(/\n- (?:Valid until|Item expires) [^\n]*/g, '').replace(/\n- Item will be deleted when the event ends\.?/g, '\n- No expiry date: use it whenever you like.');

module.exports = { noExpiry, PLATINUM_UNTIL, LOGIN_CODES, isDrawTicket40, ourReward, ourLogin };
