'use strict';
const { workerData, parentPort } = require('node:worker_threads');
const hosted = !!workerData?.hostedPlayer;
const allowed = [
  /^\[colosseum\] (top|own|border|list|tile|clear|profile|members) slot=[01] course=\d+ rows=(none|[12]:\d+:[12](,[12]:\d+:[12])?)$/,
  /^\[union-lux\] (current|parade|notice) slot=[01] week=\d+ rows=(none|[1-5]:\d+:[1-5](,[1-5]:\d+:[1-5]){4})$/,
  /^\[weekly-party\] (top|own|border|detail) slot=[01] week=\d+ rows=(none|[12]:\d+:[12](,[12]:\d+:[12])?)$/,
  /^\[weekly-lux\] (top|own|weekly|weekly-own|border|profile) slot=[01] week=\d+ rows=(none|[12]:\d+:[12](,[12]:\d+:[12])?)$/,
  /^\[photon\] \(\d+ ms\) response to op 226: rc 32764, 0 events$/,
  /^\[quest-support\] (share|list|start) slot=[01] owner=[012] userMedal=\d+ medal=\d+ stage=\d+$/,
  /^\[party-stage\] (create|start|cleanup-failed) actor=[12] multi=\d+ room=\d+ stage=\d+ missions=[\d,]*$/,
  /^\[party-lobby\] slot=[01] action=(ready|cancel) multi=\d+ ready=[01]{2}$/,
  /^\[party-room\] actor=[12] room=\d+ stage=\d+ actors=1,2$/,
  /^\[party-pair\] actor=[12] room=\d+ launch=[a-f0-9]{16} session=[a-f0-9]{16}$/,
  /^\[party-event\] (tx|rx) room=\d+ from=[12] to=[12] code=\d+ seq=\d+ digest=[a-f0-9]{16}$/,
  /^\[party-input\] actor=[12] room=\d+ channel=\d+ seq=\d+$/,
  /^\[party-channel\] type=\d+ channel=\d+ barrier=(none|\d+) seq=\d+$/,
];
const safe = line => typeof line === 'string' && line.length < 256 && allowed.some(rule => rule.test(line));
function print(...args) {
  if (!hosted) return console.log(...args);
  const receipt = require('node:util').format(...args);
  if (safe(receipt)) parentPort.postMessage({ receipt });
}
module.exports = { hosted, safe, print };
