// Other > Help (I-110) and Other > Credits (I-112): the pages exist and follow the safety rules of the I-110 row
// (no links, no project channels, no request for logs, non-affiliation line), and login serves their links.
//   node server/test-help-pages.js
'use strict';
const lp = require('./legal-pages');

const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };

for (const [name, html] of [['help', lp.helpPage()], ['credits', lp.creditsPage()]]) {
  const text = html.toLowerCase();
  check(html.startsWith('<!doctype html>'), `${name}: not a full page`);
  check(html.includes('not affiliated with, endorsed or supported by SQUARE ENIX or Disney'), `${name}: no non-affiliation line`);
  check(!/<a\b|href=|https?:|www\./.test(text), `${name}: has a link or URL`);
  check(!/discord|github|reddit|youtube|twitter|@[a-z]|e-mail|email/.test(text), `${name}: names a project channel or an e-mail`);
  // «bug reports» alone is allowed (I-321: Drybomber's credit, «dozens of detailed bug reports»); asking for them is not
  check(!/\blogs?\b|play\.log|server\.log|report a bug|(send|submit|post|file|make|write)( us)?( a| your| the)? bug reports?/.test(text), `${name}: asks for logs or bug reports`);
  check(!/apk|obb|\bdns\b|protector|liapp|download (the )?(game|client)/.test(text), `${name}: talks about getting the client or the redirect`);
  check(!/<img|<script|url\(/.test(text), `${name}: has images, scripts or external styles`);
}
check(lp.helpPage().includes('player.json'), 'help: no save section');
check(lp.helpPage().includes('%LOCALAPPDATA%\\Re-Union X\\save'), 'help: save folder path lost its backslashes (bench 05-11)');
check(lp.creditsPage().includes('Re-Union X Project'), 'credits: no project team');
check(lp.TESTERS.length > 0 && lp.TESTERS.every((n) => lp.creditsPage().includes(n)) && !lp.TESTERS.includes('thethiny'), 'credits: testers missing');

// the login links help and staff point to the pages
const src = require('fs').readFileSync(require('path').join(__dirname, 'server.js'), 'utf8');
check(/body\.help = `[^`]*\/web\/help`/.test(src) && /body\.staff = `[^`]*\/web\/credits`/.test(src), 'login links help/staff not served');
check(src.includes("p === '/web/help'") && src.includes("p === '/web/credits'"), 'routes /web/help, /web/credits missing');

// x3 menu: Official Site, Official Twitter and The Road to KH III did nothing with an empty link (Leytrx, 22-12; I-470)
check(/no longer available/i.test(lp.closedPage()), 'closed service page');
for (const k of ['officialSite', 'officialTwitter', 'movie']) check(new RegExp(`'${k}'`).test((/CLOSED_LINKS = \[([^\]]*)\]/.exec(src) || [])[1] || ''), `login link ${k} still empty`);
check(src.includes("p === '/web/closed'") && /closedpage: legalPages\.closedPage/.test(src), 'route /web/closed missing');

if (errors.length) { console.log(`ERRORS (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1); }
console.log('OK: help-pages');
