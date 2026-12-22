// Other > Legal Information (I-109): popup Legal.json
// con due pulsanti che aprono la WebView su un link di /system/login:
// - UserAgreementButton: titolo testo 104040001, URL = link "agreement" (LOGIN_LINKS[5]);
// - LicenseButton: titolo testo 104040003, URL = link "license".
// Con i link vuoti la WebView restava bianca (banco 14-10). Pagine nostre, stile di /web/notices:
// condizioni del server di restauro e licenze dei componenti di terze parti citati dal client.

const STYLE = '<style>body{margin:0;background:#174a5c;color:#e8f2f6;font:18px sans-serif;padding:6px 14px 40px}'
  + 'h1{color:#fff;font-size:22px;margin:12px 0 4px}h2{color:#5fe0f0;font-size:19px;margin:18px 0 6px}'
  + 'p,li{line-height:1.45}ul{padding-left:22px}.n{color:#8fb3c0;font-size:15px}'
  + '.c{border-bottom:2px dotted #8fb3c0;padding:8px 0}</style>';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const page = (body) => '<!doctype html><html><head><meta charset="utf-8">'
  + '<meta name="viewport" content="width=device-width,initial-scale=1">' + STYLE + '</head><body>' + body + '</body></html>';

function agreementPage() {
  const sections = [
    ['About Re-Union X', [
      'Re-Union X is a non-commercial fan restoration of KINGDOM HEARTS Union χ[Cross] that works completely offline, made so that the game can still be played after the end of the official service. The small server the game talks to runs on your own phone or computer: nothing goes online.',
      'It is not operated, endorsed or supported by SQUARE ENIX or Disney. KINGDOM HEARTS and all characters, images, music and texts of the game belong to their respective owners.']],
    ['Your data', [
      'Your progress is saved only on the phone or computer that runs the game. Nothing is sent to SQUARE ENIX or to any other service.',
      'Backing up the save file is your responsibility: deleting it erases your progress.']],
    ['Purchases', [
      'There are no real-money purchases. Jewels, Medals and items come only from quests, missions, presents and events of this server.']],
    ['No warranty', [
      'The server is provided as it is, without any warranty. Some features of the original game may be missing or behave differently.']],
  ];
  return page('<h1>User Agreement</h1><p class="n">KINGDOM HEARTS Union χ[Cross] offline restoration</p>'
    + sections.map(([h, ps]) => `<h2>&#9632; ${esc(h)}</h2>` + ps.map((p) => `<p>${esc(p)}</p>`).join('')).join(''));
}

// componenti open source le cui stringhe stanno in libcocos2dcpp.so 4.3.1 (licenze dei progetti)
const COMPONENTS = [
  ['cocos2d-x', 'MIT License'],
  ['LWF (Lightweight SWF)', 'zlib License'],
  ['libcurl', 'curl License (MIT/X derivative)'],
  ['OpenSSL', 'OpenSSL / SSLeay License'],
  ['zlib', 'zlib License'],
  ['libpng', 'libpng License'],
  ['libogg / libvorbis', 'BSD 3-Clause License'],
  ['Photon (Exit Games)', 'Photon SDK License'],
  ['RapidJSON', 'MIT License'],
  ['TinyXML-2', 'zlib License'],
  ['FreeType', 'FreeType License (FTL)'],
  ['Chipmunk2D', 'MIT License'],
];

function licensePage() {
  return page('<h1>License</h1><p class="n">Open source software used by the game client</p>'
    + COMPONENTS.map(([n, l]) => `<div class="c"><b>${esc(n)}</b><br><span class="n">${esc(l)}</span></div>`).join('')
    + '<h2>&#9632; Restoration server</h2><p>The restoration server and its tools are original code written for this project.</p>');
}

// Other > Help (I-110) and Other > Credits (I-112): login links "help" and "staff" (LOGIN_LINKS[3], [4]), same style.
// Safety rules (user 05-11, I-110 row): the game name only to describe it, with the non-affiliation line; no logos, art
// or copied texts; nothing on where to get the client or game files, on the DNS redirect or on the protector; no request
// for logs or personal data; NO links and no names of the project's channels (Discord, site, GitHub, e-mail).
// TODO (user 05-11): a «Common problems» section, written also for players on phones.
const NOT_AFFILIATED = 'Re-Union X is a fan restoration of KINGDOM HEARTS Union χ[Cross]. It is not affiliated with, endorsed or supported by SQUARE ENIX or Disney.';
const section = ([h, ps]) => `<h2>&#9632; ${esc(h)}</h2>` + ps.map((p) => (Array.isArray(p)
  ? `<p><b>${esc(p[0])}</b><br>${esc(p[1])}</p>` : `<p>${esc(p)}</p>`)).join('');

function helpPage() {
  const sections = [
    ['What is Re-Union X', [
      NOT_AFFILIATED,
      'It brings back the single-player game after the end of the official service: the original game talks to a small restoration server that runs on your own device, and your progress stays there.']],
    ['Frequently asked questions', [
      ['Why does the game download data?', 'The first start downloads the game resources (a few GB). After an update of the server only the game data is downloaded again (some MB): tap Download when the popup asks.'],
      ['Why do events come back on their own dates?', 'Events, raids and campaigns return on a reconstructed calendar. The Notices explain how it works.'],
      ['Can I play with other players?', 'No: the restoration is single player. You are the only member of your party, you are alone in your Union Cross rooms, and PvP opponents are generated; the Notices say what changes in their place.'],
      ['Is the Coliseum back?', 'Yes, the PvE Coliseum, from Story Quest 130: every season from April 2016 to June 2021, single player, with the ranking rewards as score thresholds. The PvP Coliseum is back too, against generated opponents (see the PvP notice). The Coliseum notice explains the differences.'],
      ['Where are the raid bosses?', 'In the Events tab: the Raid Catalog lists the raids you can keep and play again.'],
      ['Can I buy Jewels?', 'No. There are no real-money purchases: Jewels, Medals and items come from quests, missions, presents and events.']]],
    ['Your save', [
      ['Where is it?', 'On PC it is the file player.json in the folder %LOCALAPPDATA%\\Re-Union X\\save.'],
      ['Backup', 'Close the game first, then copy player.json somewhere safe. To restore it, close the game and copy it back.'],
      ['Start over', 'Close the game and delete player.json: the next start creates a new player. This cannot be undone.'],
      ['Updates', 'A new version of the game keeps your save.']]],
    ['Differences from the original', [
      'Every feature that works differently from the original game is explained in the in-game Notices.']],
  ];
  return page('<h1>Help</h1><p class="n">Re-Union X</p>' + sections.map(section).join(''));
}

// Credits in the style of the companion app's Credits (user 09-12; the app follows the site's #sec-credits, variant H1): a sky
// background, full-width cards with a diagonal gradient, dashed rings with the initial, cyan labels, gold names, the gold card
// for thethiny, the purple testers' card with a two-column grid, the pink «From the heart» card. Same people and texts as the
// app, with no links, pictures or channel names (rules above).
const TESTERS = ['aryna', 'Bepporn', 'Chunchunmaru', 'Cynical', 'D3ADLY', 'Drybomber', 'emestus', 'JCastro', 'LuxHollow', 'Luxe', 'Maria', 'Mufi (Mufyaki)', 'NanoCupcakes', 'numnums', 'O_Rob_IV', 'Pizzino Ossicino-Cristian', 'Richard(GUSTU)', 'sjorakh14', 'Vincent Morietti (Sean)', 'WizardOfCerne', 'Yozora Leonstrife']; // Trusted role, 01-12 (thethiny is above)
const CREDITS_CSS = '<style>*{box-sizing:border-box}body{margin:0;color:#eef4f7;font:17px/1.55 sans-serif;letter-spacing:.2px;padding:14px 16px 40px;'
  + 'background:linear-gradient(180deg,#1d5fa8 0,#0f3d78 40%,#0a2754 100%) fixed}'
  + 'h1{margin:4px 0 2px;text-align:center;font-size:28px;color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.4)}.sub{margin:0 0 14px;text-align:center;color:#b9cfe0;font-size:14px}'
  + 'b.g{color:#ffcf6b}.card{margin:0 0 12px;padding:13px 15px;border-radius:14px;border:1.5px solid rgba(63,134,207,.4);'
  + 'background:linear-gradient(135deg,#0f4c8c,#0a3466);box-shadow:0 4px 10px rgba(0,0,0,.3)}.card p{margin:6px 0 0}'
  + '.head{display:flex;align-items:center;gap:10px}.ring{flex:none;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;'
  + 'background:#0b4f8f;border:2.5px dashed #5fe0f0;font-weight:bold;font-size:16px;color:#fff}'
  + '.kick{display:block;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#5fe0f0}.nm{display:block;font-size:18px;font-weight:bold;color:#ffcf6b}'
  + '.team{text-align:center;border-color:rgba(63,134,207,.4);background:linear-gradient(135deg,#124f93,#0a3466)}.team .nm{color:#fff}'
  + '.intro{text-align:center;margin:4px auto 14px;max-width:680px;color:#dcebf3}.intro .st{display:block;color:#ffcf6b;font-size:20px;line-height:1}'
  + '.gold{border:2px solid #ffcf6b;background:linear-gradient(135deg,#5a3c10,#2c2410,#16243e)}.gold .ring{width:44px;height:44px;font-size:20px;background:#4a3208;border-color:#ffcf6b}'
  + '.gold .kick{color:#ffcf6b}.gold .nm{font-size:24px;font-style:italic}'
  + '.sec{margin:18px 0 8px;text-align:center}.sec .kick{color:#5fe0f0}.sec .nm{color:#fff;font-size:20px}'
  + '.member{display:flex;gap:9px;margin-top:10px;padding:10px;border-radius:12px;background:#072a52;border:1px solid rgba(95,224,240,.33)}'
  + '.member .ring{width:32px;height:32px;font-size:14px}.mname{font-weight:bold;color:#fff}.mrole{display:inline-block;margin-left:7px;padding:0 10px;font-size:12px;'
  + 'font-weight:bold;border-radius:12px;color:#5fe0f0;border:1px solid #3f9fb0}.member p{margin:3px 0 0;font-size:15px}'
  + '.testers{text-align:center;border-color:rgba(181,123,208,.4);background:linear-gradient(135deg,#4a2a7a,#2a1a52)}.testers .kick{color:#e0a8f0}.testers .nm{color:#fff;font-size:20px}'
  + '.grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px;text-align:left}.tok{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:10px;'
  + 'background:#2a1a52;border:1px solid rgba(181,123,208,.33);font-weight:bold;font-size:15px;color:#f1e2fb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '.tok .ring{width:26px;height:26px;font-size:12px;background:#3b2152;border-color:#e0a8f0}'
  + '.heart{text-align:center;border-color:rgba(255,143,168,.4);background:linear-gradient(135deg,#5a1f3f,#2a1a52)}.heart .h{color:#ff8fa8;font-size:30px;line-height:1}'
  + '.heart .kick{color:#ffb3c4}.heart .nm{color:#fff;font-size:21px}.heart i{color:#5fe0f0}.sign{margin-top:10px;color:#ffcf6b;font-style:italic;font-weight:bold}'
  + '.orig{margin-top:18px;text-align:center;color:#b9cfe0;font-size:14px}.n{color:#b9cfe0;font-size:14px}</style>';

function creditsPage() {
  const k = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="g">$1</b>'); // *words* in gold
  const head = (initial, kick, name) => `<div class="head"><span class="ring">${esc(initial)}</span><div><span class="kick">${esc(kick)}</span><span class="nm">${esc(name)}</span></div></div>`;
  const friend = (initial, kick, name, text, extra = '') => `<div class="card">${head(initial, kick, name)}<p>${k(text)}</p>${extra}</div>`;
  const member = (initial, name, role, text) => `<div class="member"><span class="ring">${esc(initial)}</span><div>`
    + `<span class="mname">${esc(name)}</span><span class="mrole">${esc(role)}</span><p>${k(text)}</p></div></div>`;
  const body = '<h1>Credits</h1><p class="sub">Re-Union X</p>'
    + `<div class="card team"><span class="kick">Re-Union X Project</span><span class="nm">The restoration team</span><p>${k('The restoration server, its tools and these pages were made by the *Re-Union X Project* team.')}</p></div>`
    + `<div class="intro"><span class="st">&#10022;</span>${k('This restoration stands on the work of people who *preserved* and *documented* the game long before us.')}</div>`
    + `<div class="card gold">${head('t', 'Special thanks', 'thethiny')}<p>${k('Without thethiny this project would most likely never have got off the ground. His tools *opened the game\'s data*, his server showed that *bringing it back was possible*, and his public work gave us the map we have followed since the very first day. *We are deeply, truly grateful.*')}</p></div>`
    + '<div class="sec"><span class="kick">With the help of</span><span class="nm">Friends of the restoration</span></div>'
    + friend('R', 'Database', 'Roboloid & Ultimadei', 'The Roboloid KHUχ database: *medal data, multipliers, special attack conditions*.')
    + friend('K', 'Wiki', 'KHUX Wiki', '*Quests, medals, special attacks and events* used as references.')
    + friend('K', 'Wiki', 'KH Wiki', 'The wider *Kingdom Hearts reference*.')
    + friend('S', 'Videos', 'SmellyOctopus', 'Thank you for teaching so many of us to *play free-to-play wisely*, and for keeping us company back then with *videos full of joy*. Those KHUX videos are now *a huge help* as references and information for the restoration.')
    + friend('R', 'Research', 'ReLux Team', 'Research on the game\'s *events, raids, Union Cross and campaigns*, the *archive and index of the official notices*, player-made calculators and pointers to community references, guiding the restoration of the event modes, and their *index of the enemy graphics*, which rebuilt the enemy animations, special attacks and hit effects exactly as the game drew them. *Union Cross* plays on their data of the 2017-2021 events and on their *room server*, reused with their permission.',
      member('L', 'LuxHollow', 'Lead developer', '*A steady support to this project.* The ReLux companion package gave us *a late worldwide master snapshot*: the schedule, quest and enemy rows of the 2018-2021 events (Org XIII, The Keyblade War, challenge events), and the reference for Coliseum seasons and boards, Union Cross, PvP, rankings, event boards and Boosters.')
      + member('D', 'Drybomber', 'Team member', 'ReLux Team member and our *most prolific tester*: *dozens of detailed bug reports* on every build. Researched *events, Coliseum and Union Cross*, archived the official notices, and *brought the Re-Union X and ReLux projects together*.'))
    + `<div class="card testers"><span style="display:block;color:#e0a8f0;font-size:20px;line-height:1">&#10022;</span><span class="kick">Testers</span><span class="nm">Dandelions of testing</span>`
    + `<p>${k('They played every new piece of the restoration before anyone else and *reported what broke*, so that everyone else would find it working. *Thank you!*')}</p>`
    + `<div class="grid">${TESTERS.map((n) => `<span class="tok"><span class="ring">${esc(n[0].toUpperCase())}</span>${esc(n)}</span>`).join('')}</div></div>`
    + `<div class="card heart"><div class="h">&#9829;</div><span class="kick">From the heart</span><span class="nm">To our community</span>`
    + `<p>${k('Thank you to *every player who never let this game go*. To everyone who *kept videos, screenshots and guides* of the game, who *shares information and screenshots* about how it worked, or simply asked ')}<i>“is it coming back?”</i>${k(': you are the reason this restoration keeps going.')}</p>`
    + `<p>${k('Every memory you share helps us rebuild a piece of the world exactly as it was. Kingdom Hearts has always been about the bonds we keep, and you have proven it: *this game lives on because of you*.')}</p>`
    + '<div class="sign">May your heart be your guiding key.</div></div>'
    + `<div class="orig"><p>${esc('KINGDOM HEARTS Union χ[Cross] was developed and published by SQUARE ENIX. KINGDOM HEARTS and all its characters, images, music and texts belong to SQUARE ENIX and Disney.')}</p><p class="n">${esc(NOT_AFFILIATED)}</p></div>`;
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + CREDITS_CSS + '</head><body>' + body + '</body></html>';
}

// links of the x3 menu to sites of the original service (Official Site, Official Twitter, The Road to KINGDOM HEARTS III)
function closedPage() {
  return page('<h1>Service no longer available</h1><p>This button opened a website or a video of the original game service, which closed in 2021.</p>'
    + '<p>There is nothing to open here any more. Close this page to go back to the game.</p>');
}

module.exports = { closedPage, agreementPage, licensePage, helpPage, creditsPage, NOT_AFFILIATED, TESTERS };
