'use strict';
const fs = require('node:fs'), path = require('node:path');
const { address, embeddedHttp } = require('./hosted-loopback');

// The operator supplies two existing, writable test copies. Never create a player.
module.exports = ({ profiles, state, http }) => {
  const invalid = () => { throw Error('Two isolated test profiles and a new state directory are required'); };
  if (!Array.isArray(profiles) || profiles.length !== 2 || !path.isAbsolute(state)) invalid();
  const seen = new Set();
  try {
    for (const file of profiles) {
      if (!path.isAbsolute(file)) invalid();
      const stat = fs.lstatSync(file);
      const key = stat.dev + ':' + stat.ino;
      if (!stat.isFile() || stat.nlink !== 1 || seen.has(key) || fs.existsSync(file + '.tmp')) invalid();
      seen.add(key);
      fs.accessSync(file, fs.constants.R_OK | fs.constants.W_OK);
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!data || Array.isArray(data) || typeof data !== 'object' || !Object.keys(data).length) invalid();
    }
    const create = dir => { fs.mkdirSync(dir, { mode: 0o700 }); return dir; };
    const directory = create(path.join(create(state), 'party'));
    return profiles.map((file, slot) => ({
      KHUX_SAVE: file, KHUX_LOG_DIR: create(path.join(state, 'logs-' + slot)),
      KHUX_PARTY_SLOT: String(slot), KHUX_PARTY_DIR: directory, KHUX_BIND_HOST: address,
      KHUX_PUBLIC_URL: embeddedHttp(http) ? process.env.KHUX_PUBLIC_URL : 'https://' + address,
    }));
  } catch { invalid(); }
};
