'use strict';
const assert = require('assert');
const b = require('./buff-cap');
assert.deepStrictEqual([0, 1, 570, 571, 810, 811, 979].map(b.capFor), [3, 3, 3, 7, 7, 15, 15]);
assert.deepStrictEqual(b.servedMisc([{ miscId: 311, value: 1 }, { miscId: 312, value: 15 }], 600), [{ miscId: 311, value: 1 }, { miscId: 312, value: 7 }]);
console.log('test-buff-cap: OK');
