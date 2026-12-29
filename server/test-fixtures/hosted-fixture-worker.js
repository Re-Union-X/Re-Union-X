'use strict';
const { Worker } = require('node:worker_threads');
// Substitute the synthetic web adapter only in these test workers.
module.exports = class extends Worker {
  constructor(file, options) {
    super(file, { ...options, execArgv: ['--require', require.resolve('./hosted-fixture-entry')] });
  }
};
