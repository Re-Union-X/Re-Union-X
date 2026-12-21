// App update notice (routes-info-album.js appUpdateNotice): pinned on top only while the app is older than RX_APP_LATEST.
//   node server/test-app-update-notice.js
'use strict';
const a = require('assert');
const r = require('./routes-info-album.js');
a.strictEqual(r.appUpdateNotice({}), null, 'no RX_APP_LATEST (PC bench): no notice');
a.strictEqual(r.appUpdateNotice({ RX_APP_LATEST: '0.2.29', RX_APP_VERSION: '0.2.29' }), null, 'same version: no notice');
a.strictEqual(r.appUpdateNotice({ RX_APP_LATEST: '0.2.29', RX_APP_VERSION: '0.2.30' }), null, 'newer app: no notice');
a.ok(r.appUpdateNotice({ RX_APP_LATEST: '0.2.29' }), 'app before 0.2.29 (no RX_APP_VERSION): notice');
a.ok(r.appUpdateNotice({ RX_APP_LATEST: '0.2.29', RX_APP_VERSION: '0.2.9' }).body[0].includes('yours is 0.2.9'), 'numeric compare');
a.ok(r.versionLess('0.2.9', '0.2.29') && !r.versionLess('0.3.0', '0.2.29'));
process.env.RX_APP_LATEST = '0.2.29';
delete process.env.RX_APP_VERSION;
const html = r.noticesPage(Date.now());
a.ok(html.indexOf('New app version: 0.2.29') > 0 && html.indexOf('New app version') < html.indexOf('Differences from the original'), 'first in the list');
console.log('OK: app update notice');
