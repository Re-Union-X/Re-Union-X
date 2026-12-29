'use strict';
const { receiveMessageOnPort, workerData } = require('node:worker_threads');
const pair = require('./party-pair-view');
const record = require('./hosted-record');

// A private link between the two hosted web workers. Only the selected battle
// medal's ordinary support row crosses it. Standalone play keeps the stock path.
module.exports = (source, { port = workerData?.hostedPlayer && workerData.support,
  id = pair.localUserId(), view = pair.view, print = record.print } = {}) => {
  if (!port) return null;
  let peer, listed, last;
  port.on('message', message => { peer = message; });
  port.unref();

  function receipt(action, row, stage = 0) {
    const m = row?.userMedal;
    print(`[quest-support] ${action} slot=${id - 1} owner=${row?.supportUserId || 0} ` +
      `userMedal=${m?.userMedalId || 0} medal=${m?.medalId || 0} stage=${stage}`);
  }
  function publish() {
    const row = source();
    if (row || last) port.postMessage(row);
    if (row?.userMedal.userMedalId !== last?.userMedal.userMedalId ||
        row?.userMedal.medalId !== last?.userMedal.medalId) receipt('share', row);
    last = row;
  }
  function current() {
    // Consume changes already queued when a synchronous handler starts.
    let next;
    while ((next = receiveMessageOnPort(port))) peer = next.message;
    const membership = view();
    if (!membership || peer?.supportUserId !== 3 - id) return {};
    const { userMedalId, medalId } = peer.userMedal;
    const key = JSON.stringify([membership.generation, membership.users[1].partyApplicantId, userMedalId, medalId]);
    return { key, row: { ...peer, partyId: membership.party.partyId, isParty: 1 } };
  }
  function list(self) {
    const { key, row } = current();
    listed = key;
    const users = [row, self].filter(Boolean);
    for (const u of users) receipt('list', u);
    return users;
  }
  function select(request, stage, self) {
    const owner = Number(request);
    let user;
    if (owner === id) user = self();
    else if (owner === 3 - id && listed) {
      const { key, row } = current();
      if (key === listed) user = row;
    }
    receipt('start', user, stage);
    return user ? [user] : [];
  }
  return { publish, list, select };
};
