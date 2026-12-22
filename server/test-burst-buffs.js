// burst-buffs.js: Supernovas that renew the others (recurringAttribute: bit 0-4 = Power/Speed/Magic/Upright/Reversed).
//   node server/test-burst-buffs.js
'use strict';
const assert = require('assert');
const { buffFields } = require('./burst-buffs');
const of = (SelfBuffs) => buffFields({ Text: '', SelfBuffs }, 1);
assert.strictEqual(of({ Renew: 'Speed' }).out.recurringAttribute, 2);
assert.strictEqual(of({ RenewPower: 'Yes', RenewMagic: 'Yes' }).out.recurringAttribute, 5);
// «Medals: SN Renew» (SN++ - MoM Kairi, Kun 22-12-2026): every Medal, whatever its attribute
assert.strictEqual(of({ Renew: 'General' }).out.recurringAttribute, 7);
assert.deepStrictEqual(of({ Renew: 'General' }).skipped, []);
assert.deepStrictEqual(of({ Renew: 'Other' }).skipped, ['Renew']);
console.log('ok burst-buffs');
