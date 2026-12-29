'use strict';
const fs = require('node:fs'), path = require('node:path');
module.exports = directory => (generation, partyApplicantId, approved = true) => {
  const save = (file, data) => fs.writeFileSync(path.join(directory, file + '.json'), JSON.stringify(data));
  save('party-0', { generation, party: { partyId: 1, name: '<team>' }, partyLeader: { userName: 'Oak' } });
  save('party-request-1', { generation, hostSlot: '0', user: { partyApplicantId, userName: '</script>' } });
  if (approved) save('party-approval-1', { generation, hostSlot: '0' });
};
