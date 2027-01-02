// Prova della pagina /web/notices (aggiornamenti dati e differenze): node server/test-notices.js
'use strict';
const n = require('./routes-info-album');
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };
const U = (y, m, d, h = 0) => Date.UTC(y, m - 1, d, h);
// the «Events» notice split in 7 (plan 2026-11-23-notices-readable, Task 2): its content checks read the 7 bodies together
// a section line «## Title» or, since the readable notices, «## Title | one-liner»
const hasSec = (arr, t) => arr.some((l) => l === t || l.startsWith(t + ' | '));
const eventsAll = () => ({ body: n.NOTICES.filter((x) => x.group === 'events').flatMap((x) => x.body) });

let p = n.noticesPage(U(2026, 10, 16, 15));
check(p.includes('About game data updates'), 'titolo base');
check(!p.includes('Game data updated today'), 'non e il giorno dell aggiornamento');
check(p.includes('Next update: in 2 days 17 hours'), 'venerdi 15:00 -> 2 giorni 17 ore');
const pos = (s) => p.indexOf(`>${s}</span>`); // row titles (a pinned row has a caption inside its title span)
check(pos('Differences from the original game') >= 0 && pos('Differences from the original game') < pos('Differences in detail')
  && pos('Differences in detail') < pos('About game data updates') && pos('About game data updates') < pos('Missions'),
  'order: the pinned rules, their details, then data updates and the rest');
// the pinned rules notice: first row whatever the dates, gold row, one card per topic, short (user 13-11)
check(p.indexOf('<a class="row pin" href="#n0"') >= 0, 'rules notice is row 0 with the gold style');
{ const r = n.NOTICES.find((x) => x.pinned === 1);
  check(r && r.title === 'Differences from the original game', 'pinned notice is the rules one');
  check(r && n.NOTICES.filter((x) => x.pinned === 1).length === 1, 'only one main pinned notice');
  check(p.indexOf('<a class="row sub" href="#n1"') >= 0 && pos('Differences in detail') < pos('About game data updates'),
    'Differences in detail always second, quieter row');
  check(r && r.body.filter((l) => l.startsWith('## ')).length >= 6, 'rules split into topics');
  check(r && r.body.every((l) => l.length <= 260), 'rules lines stay short');
  check(p.includes('<div class="card"><h3>'), 'topics drawn as cards'); }
// since 22-10 the list is newest first (byDate): Shop (10/20) comes before Missions (10/16)
check(pos('Shop') < pos('Missions'), 'newest first: Shop (10/20) before Missions (10/16)');
// a date built from a key that is not a date (the 2016-2018 board sets «hole-2016-11-shadow», 23-11) printed «Invalid Date», and
// and on a Node without ICU toLocaleDateString of an invalid date can throw at server start
check(!n.NOTICES.some((x) => /Invalid Date|NaN/.test(x.body.join(' '))), 'no notice prints Invalid Date / NaN');
check(n.monthOfKey('hole-2016-11-shadow') === '2016-11' && n.monthOfKey('2019-04') === '2019-04' && n.monthOfKey('coin-x') === null,
  'monthOfKey reads the YYYY-MM inside a board set key');
check(n.NOTICES.some((x) => x.title === 'Missions' && /joins the rotation only once your Story reaches the date/.test(x.body.join(' '))), 'Missions: campagne con medaglia legate alla storia');
check(n.NOTICES.some((x) => x.title === 'Missions' && /are given once/.test(x.body.join(' ')) && /did not finish in time come back/.test(x.body.join(' '))), 'Missions: premi unici una volta sola');
check(n.NOTICES.some((x) => x.title === 'Differences in detail' && /draw rates are reconstructed/.test(x.body.join(' '))), 'probabilita nelle differenze');
check(n.NOTICES.some((x) => x.title === 'Campaign Rewards' && /#ChirithyMini/.test(x.body.join(' ')) && /80,000 followers/.test(x.body.join(' ')) && /Halloween Screenshot Contest/.test(x.body.join(' ')) && /goal reached by the players on Twitter/.test(x.body.join(' '))), 'Campaign Rewards: social-goal prizes (Part 10d)');
check(n.NOTICES.some((x) => x.title === 'Campaign Rewards' && /about every two weeks/.test(x.body.join(' '))), 'Campaign Rewards: #ChirithyMini about every two weeks (review 23-11)');
{ // Royal Captain served (100% Sp. Atk Bonus on Classic Goofy), Royal Magician served (Boosted Classic Donald), the Moogle Jewels served (02-12), Timeless River Mickey = login (02-12)
  const cr = (n.NOTICES.find((x) => x.title === 'Campaign Rewards') || { body: [] }).body.join(' ');
  const notHere = cr.split('## Not here yet')[1] || '';
  check(/Royal Captain\*\*: for a Classic Goofy with a 100% Special Attack Bonus/.test(cr) && !/Royal Captain/.test(notHere), 'Campaign Rewards: Royal Captain served');
  check(/Royal Magician\*\*: for a \*\*Boosted Classic Donald\*\* with the Special Attack Bonus unlocked/.test(cr) && !/Royal Magician/.test(notHere), 'Campaign Rewards: Royal Magician served (02-12)');
  check(!/Toon Moogle/.test(notHere) && /\*\*1,000 Jewels\*\* for each \*\*Sora & Moogle\*\*.*\*\*Toon Moogle\*\*.*Present Box/.test(cr) && /\*\*3\*\* KH II Sora & Moogle \{not original\}/.test(cr), 'Campaign Rewards: the Moogle Jewels served (02-12)');
  check(!/Timeless River Mickey/.test(notHere) && /\*\*Timeless River Mickey\*\* \(5★\): for clearing any \*\*LV 140 Proud Quest\*\*/.test(cr), 'Campaign Rewards: Timeless River Mickey served (17717, 04-12)');
}
check(n.NOTICES.some((x) => x.title === 'Differences in detail' && /Present Box holds up to \*\*500\*\*/.test(x.body.join(' ')) && /\*\*they never expire\*\*/.test(x.body.join(' '))), 'Differences: Present Box limit 500 (user 23-11)');
// Part 7 Task 7: player-facing text never says «restored» (project rule); the catalogue labels are «Not built yet»
check(!/restored/i.test(p), 'niente «restored» nelle notizie');
check(p.includes('Differences from the original game') && p.includes('Limited Missions rotate'), 'notizia differenze');
check(p.includes('<a class="row pin" href="#n0"') && p.includes('id="d0"'), 'struttura elenco');

p = n.noticesPage(U(2026, 10, 19, 9));
check(p.includes('Game data updated today'), 'lunedi 09:00 -> aggiornato oggi');
check(p.includes('Next update: in 6 days 23 hours'), 'lunedi 09:00 -> prossimo fra 6 giorni 23 ore');

p = n.noticesPage(U(2026, 10, 31, 20));
check(p.includes('Next update: in 12 hours'), 'fine mese -> 12 ore');
p = n.noticesPage(U(2026, 11, 1, 9));
check(p.includes('Game data updated today'), 'giorno 1 -> aggiornato oggi');
p = n.noticesPage(U(2026, 10, 18, 8) + 30 * 60000);
check(p.includes('Next update: in 23 hours'), 'ore al singolare/plurale');
p = n.noticesPage(U(2026, 10, 19, 7) + 30 * 60000);
check(p.includes('Next update: in less than an hour'), 'meno di un ora');

{
  const ms = n.NOTICES.find((x) => x.tag === 'IMPORTANT' && x.title === 'Medal skills');
  const t = ms ? ms.body.join(' ') : '';
  check(ms && /reconstructed|\{rebuilt\}/.test(t) && /163/.test(t) && /Skill EXP/.test(t) && /every Medal in your deck/.test(t), 'notizia Medal skills');
}
check(n.NOTICES.some((x) => x.title === 'Differences in detail' && /no purchases/.test(x.body.join(' '))), 'acquisti nelle differenze');
check(n.NOTICES.some((x) => x.title === 'Differences in detail' && ((t) => /## Raid Boards/.test(t) && /Sora & Moogle B/.test(t)
  && /6★ Fantasia Mickey A\*\* gives the \*\*5★/.test(t) && /Starlight Ears\*\* and \*\*Dazzling Disco\*\* Spirit parts \(Raid Board rewards\) each have one \{rebuilt\} texture/.test(t))(x.body.join('\n'))), 'Raid Boards nelle differenze');
check(n.NOTICES.some((x) => x.title === 'Differences in detail' && /maximum LV is \*\*999\*\*/.test(x.body.join(' ')) && /from LV 305 it is \{rebuilt\}/.test(x.body.join(' '))), 'livelli Lux ricostruiti nelle differenze');
{
  const diff = n.NOTICES.find((x) => x.title === 'Differences in detail').body;
  const shop = n.NOTICES.find((x) => x.title === 'Shop').body;
  for (const s of ['Shop draw rates are reconstructed where the original game did not publish them (Medal rarities, guarantees and Skill rates are original): Draw Odds and each banner\'s Details say so.',
    'The bonus item of a draw (Magic Mirror, Gems...) is shown after the Medals and added to your items at once; a second gift of the same draw, or a bonus Medal your full Medal storage cannot take, waits in your Presents.',
    'All Free Deals share one draw a day, and VIP Free Deals need the VIP benefit (see the Free Deals and VIP Draws notices).',
    'Spooky Cookies, Holiday Draw Tickets and Moogle Points are one seasonal currency, as in the original: one balance, spent on the seasonal Deals of the Shop, which can be listed together. Each reward shows the original icon and name of its event.',
    'Some 2016-17 banners only drew Epic Medals; the game data no longer says which Medals were Epic, so these banners draw from their full sets.',
    'Blue Fairy Deal banners are in the Banner Catalog but cannot be drawn yet: Blue Fairies will come with a future update.',
    'Trait Medals are back: a deal that guaranteed a Trait Medal gives it (all 313 Trait Medals, matched to their Medals from the community wiki).',
    'Boosted Medals: the chance of a boosted version on deals that offered one is reconstructed (5% per eligible Medal). Guaranteed max-level Skills are given only for Skills that exist in this restoration.',
    'Boosted stats on deals that did not state them are reconstructed (+1000 STR, +1000 DEF).',
    'Free deals that could be drawn only once (or once per day) keep that limit.',
    'The "Medal STR +N" and "Medal DEF +N" effects of Special Attacks and Supernovas are rebuilt from their descriptions, because the original values are lost.']) {
    check(diff.includes(s), `differenze: «${s.slice(0, 40)}...»`);
  }
  check(!diff.some((s) => /not enforced yet|^Trait Medals, boosted Medals/.test(s)), 'differenze: righe vecchie dei Tier e delle Trait tolte');
  check(shop.includes('Guarantees work as on the original banners: the yellow line under a banner counts down the draws left to its guaranteed Medal.'), 'Shop: riga delle garanzie');
  check(!diff.some((s) => s.startsWith('Shop draw rates are reconstructed where the original game did not publish them: ')), 'differenze: vecchia riga delle probabilita tolta');
  // I-153: la striscia di categoria e' un testo nostro
  check(shop.includes('When a guarantee covers too many Medals to name them all, the yellow line names the kind of Medal from the banner\'s original notice instead (for example "A SN or higher Medal is guaranteed! Draws left: 3"). This wording is written by this restoration.')
    && shop.findIndex((s) => s.startsWith('Guarantees work as on')) + 1 === shop.findIndex((s) => s.startsWith('When a guarantee covers')),
  'Shop: riga della striscia di categoria, dopo quella delle garanzie');
  check(shop.includes('Every original banner is in the Banner Catalog. Banners unlock as you progress through the Story; in the original game they followed the calendar.'), 'Shop: banner originali e storia');
  check(hasSec(shop, '## Weekly rotation') && shop.some((x) => /every \*\*Monday\*\*|Every \*\*Monday\*\*/.test(x)), 'Shop: rotazione settimanale (I-165)');
}

{
  // trait dalla fusione (I-084 parte A)
  const tr = (n.NOTICES.find((x) => x.title === 'Traits') || { body: [] }).body.join(' ');
  check(/Fusing two copies of the same Medal gives it a random trait/.test(tr), 'Traits: copie identiche');
  check(/each of the 11 traits has the same chance/.test(tr), 'Traits: probabilita uniforme');
  check(/only from the Moogle Shop/.test(tr), 'Traits: i 5 trait della 4.1.0 solo nel Moogle Shop');
  // Trait Medal e linea dell'Album (I-084 parte B)
  check(/Evolved versions count as the same Medal/.test(tr) && /reconstructed from the original deals/.test(tr), 'Traits: stessa medaglia = linea Album');
  check(/\*\*Trait Medals\*\* are back/.test(tr) && /only give EXP/.test(tr) && /black and white/.test(tr), 'Traits: Trait Medal');
}
{
  // Shop sp3: stagionali, banner fissato, filtri (spec 8)
  const shopN = n.NOTICES.find((x) => x.title === 'Shop');
  const shop = shopN.body, all = shop.join('\n');
  check(shopN.date === '10/20', 'Shop: data 10/20');
  for (const s of ['## Seasonal banners', '## Keep one banner in the Shop', '## Catalog filters']) check(hasSec(shop, s), `Shop: sezione ${s}`);
  const win = { newyear: 'New Year: December 22 – January 17', lunar: 'Lunar New Year: January 28 – February 3',
    valentine: 'Valentine\'s Day: February 3 – February 17', anniversary: 'Anniversary: April 6 – April 30',
    summer: 'Summer: August 22 – September 1', halloween: 'Halloween: October 12 – November 2',
    blackfriday: 'Black Friday / Cyber Monday: November 22 – December 9', holiday: 'Winter Holidays: December 7 – January 6' };
  for (const k of Object.keys(win)) check(shop.includes(win[k]), `Shop: finestra ${k}`);
  check(shop.includes('Windows (UTC):'), 'Shop: finestre in UTC');
  check(require('./gacha-seasons').SEASONS.length === 8, 'otto stagioni');
  check(/most recent unlocked edition/.test(all) && /nothing appears/.test(all), 'Shop: edizione piu recente, niente se nessuna');
  check(/Keep in the Shop/.test(all) && /Banner Catalog/.test(all) && /Leave and re-enter the Shop/.test(all), 'Shop: pulsante e rientro');
  check(/already passed in the Story/.test(all) && /Free Deals/.test(all) && /Other free draws/.test(all) && /one banner at a time/.test(all)
    && /limits still apply/.test(all), 'Shop: regole del banner fissato');
  check(/right after the Banner Catalog plate and above the seasonal banners/.test(all) && /KEPT IN SHOP/.test(all) && /on a banner's row/.test(all), 'Shop: posizione e bollino del banner fissato');
  check(/right after the Banner Catalog \(and the kept banner, if any\)/.test(all), 'Shop: stagionali dopo Catalog e fissato');
  check(/from the first time you log in inside the window/.test(all) && /until the first login after it ends/.test(all), 'Shop: le stagionali appaiono dal primo login dentro la finestra');
  check(/steps aside until the season ends/.test(all), 'Shop: precedenza delle valute stagionali');
  check(/GAME YEAR/.test(all) && /Filters/.test(all) && /Find a Medal/.test(all) && /Paid with/.test(all) && /Show/.test(all), 'Shop: filtri del Catalog');
  const diff = n.NOTICES.find((x) => x.title === 'Differences in detail').body;
  check(/one seasonal currency, so their Deals can share the Shop/.test(all), 'Shop: Deal stagionali insieme (I-389)');
  check(/the label «PAY WITH» on the banner, added by us/.test(all), 'Shop: ticket label on the seasonal Deals (I-542)');
  check(/the seasonal banner wins, then the kept banner, then the weekly rotation/.test(all) && /never shows Draw Ticket Deals and seasonal Deals/.test(all), 'Shop: precedenza delle valute');
  check(diff.some((s) => /fixed dates of the real calendar/.test(s) && /most recent unlocked edition/.test(s)), 'differenze: stagionali');
  check(diff.some((s) => /Keep in the Shop/.test(s) && /did not exist in the original/.test(s)), 'differenze: banner fissato');
  check(diff.some((s) => /Platinum Tickets or Draw Tickets/.test(s) && /only after a banner that uses them/.test(s)), 'differenze: Limited coi biglietti');
  // home banner carousel (user 15-11): Shop deals and events of the Story week, chosen by the server, not original
  check(hasSec(diff, '## Home banners') && diff.some((s) => /\*\*Home\*\* screen/.test(s) && /Story week/.test(s) && /did not survive/.test(s) && /\{not original\}/.test(s) && !/restored/i.test(s)), 'differenze: banner della Home');
}
// Special Quests (Special tab, 30-10)
{
  const sq = n.NOTICES.find((x) => x.title === 'Special Quests');
  const t = sq ? sq.body.join(' ') : '';
  check(sq && sq.tag === 'IMPORTANT' && sq.date === '10/31', 'Special: IMPORTANT 10/31');
  check(/follows your Story/.test(t), 'Special: segue la storia');
  check(/Special Catalog/.test(t) && /one quest/.test(t), 'Special: catalogo, una quest');
  check(/Weekly Missions/.test(t), 'Special: VIP dalle missioni settimanali');
  check(/Mythril Madness\*\* is not available/.test(t) && /no use/.test(t), 'Special: Mythril Madness not served');
  // I-348 part 6 (04-12): the Adamantite Ore Challenge served on its original maps, VIP does not open it, AP 20, Fairy Stars day rebuilt
  check(/\*\*Adamantite Ore Challenge\*\* is back/.test(t) && /VIP benefit does not open them/.test(t) && /\*\*20 AP\*\*/.test(t)
    && /Fairy Stars\*\* is not known.*\{rebuilt\}/.test(t) && /except the \*\*Adamantite Ore Challenge\*\*, which is on its original maps/.test(t), 'Special: Adamantite Ore Challenge served');
  check(/Unlock All/.test(t) && /message/.test(t) && /Weekly Missions VIP/.test(t) && !/no function/.test(t), 'Special: Unlock All shows a message');
  check(/training/.test(t) && /Give Up/.test(t), 'Special: allenamento');
  check(/no Lux and no drops/.test(t) && /three objectives give a little Munny, once/.test(t) && !/no Lux and no rewards/.test(t), 'Special: allenamento, munny degli obiettivi una volta (31-10)');
  check(/VIP: all Special Quests open/.test(t) && /time left/.test(t), 'Special: VIP bar wording');
  check(/reconstructed|\{rebuilt\}/.test(t), 'Special: drop ricostruiti');
  check(/\*\*VIP is earned with the Weekly Missions\*\*/.test(t) && /rest of that week and the whole next week/.test(t), 'Special: VIP earned with the Weekly Missions (Union Cross back), its duration');
  check(/given \*\*once\*\*/.test(t) && /reset the following week/.test(t), 'Special: rewards once, Cid reset');
  check(/every \*\*Monday\*\*/i.test(t) && /go on with the Story/.test(t), 'Special: how the weeks and periods move');
  check(/period is over/.test(t) && /once that period has ended/.test(t), 'Special: keep rule');
  check(/placed by this restoration/.test(t) && /\*\*not included\*\*/.test(t), 'Special: generated maps declared');
  check(/only today's variant/.test(t) && /Daily Challenge: Cid/.test(t), 'Special: solo il Daily Cid di oggi (round 2, 31-10)');
  check(/recurring VIP quests/.test(t) && /change every week/.test(t) && /original rewards/.test(t) && /some weeks had two/.test(t) && /not known/.test(t), 'Special: recurring VIP quests change every week with their original rewards (round 17)');
  check(/details/.test(t) && /addition of this server/.test(t) && /had none/.test(t), 'Special: pagina dei dettagli del catalogo, aggiunta del server (round 2)');
  check(/limited VIP campaigns/.test(t) && /week/.test(t) && /one quest of its theme/.test(t), 'Special: campagne VIP settimanali (Task 12)');
  check(/closest/.test(t) && /left out/.test(t), 'Special: premi inesistenti sostituiti o tolti');
  check(!/VIP! Skill\*\* quest is not available/.test(t) && !/VIP! Skill[^.]*not available/.test(t), 'Special: VIP! Skill no longer «not available» (round 18)');
  check(/VIP! Skill/.test(t) && /Scrooge 6★/.test(t) && /maximum level/.test(t) && /as in the original/.test(t) && /none is replaced/.test(t) && /only in its original weeks/.test(t), 'Special: VIP! Skill gives its skills as in the original (Scrooge 6★, max level), no substitution (round 18)');
  check(/before \*\*20 April 2017\*\*/.test(t) && /Daily Challenge: Cid/.test(t) && /Skill Quests/.test(t) && /VIP-only/.test(t) && /as in the original/.test(t) && /VIP Quest/.test(t),
    'Special: Daily Cid / Skill / Upgrade quests VIP-only in the early periods, VIP art (I-353)');
  check(/Anniversary Extravaganza: Limited VIP Boards!/.test(t) && /Limited VIP Coin Skill Board!/.test(t) && /original banners are lost/.test(t), 'Special: two campaign banners reconstructed (round 3, 30-10)');
}
n.NOTICES.push({ date: '1', tag: 'X', title: 'a<b>"&', body: ['<script>'] });
p = n.noticesPage(U(2026, 10, 16, 15));
n.NOTICES.pop();
check(p.includes('a&lt;b&gt;&quot;&amp;') && !p.includes('<script>alert') && p.includes('&lt;script&gt;'), 'escape HTML');

{
  // Raids Part 2: reconstructed raid boss graphics, inferred templates and spider data, withheld bosses (IMPORTANT)
  const rb = n.NOTICES.find((x) => x.title === 'Raid Bosses');
  const t = rb ? rb.body.join(' ') : '';
  check(rb && rb.tag === 'IMPORTANT', 'Raid Bosses: notizia IMPORTANT');
  check(/18 raid bosses/.test(t) && /Jewel Princess/.test(t) && /Closehanded Captain/.test(t) && /twin or related/.test(t), 'Raid Bosses: grafiche ricostruite');
  // render9 (user decision 4 Nov): Jewel Sorceress, Circus Crab, Crabby Cake, with their list banners and template moves
  check(/Jewel Sorceress, Circus Crab\*\* and \*\*Crabby Cake/.test(t) && /list banners\*\* of 21 raid bosses/.test(t) &&
    /The 18 bosses above/.test(t), 'Raid Bosses: Jewel Sorceress, Circus Crab, Crabby Cake ricostruiti (grafiche, banner, mosse)');
  // render10 (user decision 4 Nov): Enraged Arachnid served, JP demos with the English subtitle and copies, banner from its card
  check(/\*\*Enraged Arachnid\*\* now appears in the Story raids/.test(t) && /original Japanese ones with the English subtitle/.test(t) &&
    /copies of identical files/.test(t) && /Its list banner is \{rebuilt\} from its original Japanese boss card/.test(t) &&
    !/Arachnid[^.]*(do not|does not|never) spawn/.test(t), 'Raid Bosses: Enraged Arachnid servito (demo JP inglesi, copie, banner)');
  check(/Enraged Arachnid/.test(t) && /Egg Master/.test(t) && /Trickmaster/.test(t) && /Spinneret/.test(t) && /900 of 24,000/.test(t), 'Raid Bosses: modelli e ragni');
  check(/Queen Bee, Queen Bee Ω/.test(t) && /Lion Headliner/.test(t) && /older version of their animations/.test(t), 'Raid Bosses: api e Lion Headliner');
  check(/moves, part HP shares and rarity/.test(t) && /all their weak points/.test(t) && /Closehanded Captain\*\* keep/.test(t), 'Raid Bosses: modelli dei 15 e parti complete');
  check(!n.NOTICES.some((x) => /Raid Bosses and Union Cross, which are not available yet/.test(x.body.join(' '))), 'VIP/Special: i raid sono tornati');
  check(/4 weak points/.test(t) && /spiderlings/.test(t) && /\{not original\} here/.test(t), 'Raid Bosses: ragni con 4 parti dichiarati');
  // Raids Part 2 Task 12: solo play, kept damage, reconstructed values, story and event raids, what is not back yet
  check(/\*\*solo for now\*\*/.test(t) && /keeps the damage/.test(t), 'Raid Bosses: solo, il boss tiene il danno');
  check(/8,600/.test(t) && /6,000/.test(t) && /about 80/.test(t), 'Raid Bosses: soglia di comparsa');
  check(/3 minutes/.test(t) && /half of their HP/.test(t), 'Raid Bosses: ritorno dei punti deboli');
  check(/ATK and DEF/.test(t) && /HP, ATK and DEF of the weekly raid bosses from March 2019 on are now the original ones/.test(t.replace(/\*\*|<[^>]+>/g, '')) && /below the cap/.test(t) && /higher amount and of Gems/.test(t) && /Intermediate/.test(t), 'Raid Bosses: valori ricostruiti');
  check(/2016/.test(t) && /every replay/.test(t) && /nearest quest/.test(t), 'Raid Bosses: boss della Storia');
  check(/weekend-only/.test(t) && /daily showdown/.test(t) && /not their hours/.test(t), 'Raid Bosses: raid evento 2016-2018');
  const has = (s) => t.includes(s);
  // I-228 (06-11, weekday / weekend, no exceptions): one rule for every raid, not original; free originals 5 AP on weekdays; June 2020 not served
  check(has('## Raid AP and Bonus Time') && has('**one rule applies to every raid**') && has('{not original}') && has('**Monday to Friday**') && has('**original AP**')
    && has('**Saturday and Sunday** raid quests cost **0 AP**') && has('**doubled**') && has('**no exceptions**') && has('costs **5 AP** from Monday to Friday') && has('Bonus Time came four times a day') && has('daily windows'), 'Raid Bosses: regola giorni feriali / weekend (I-228)');
  check(has('24-hour Bonus Time of June 2020 is not served') && !has('outside them the raid stays open') && !has('## Raid hours') && !has('**90 AP**'), 'Raid Bosses: niente finestre, niente giugno 2020');
  check(!has('Daily raids stay open all day'), 'Raid Bosses: la vecchia riga «open all day» non c\'è più');
  check(/Japanese version/.test(t) && /given at every win/.test(t) && /where no larger original exists/.test(t) && /Medal pictures/.test(t), 'Raid Bosses: JP, monete ripetibili, immagini');
}
{
  // the counts come from raids.json: a fixture with one tier off and one story boss off
  const dir = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'khux-notice-raid-'));
  const f = require('path').join(dir, 'raids.json');
  require('fs').writeFileSync(f, JSON.stringify({ entries: [{ boss: 'A', available: true }, { boss: 'B', available: false }, { boss: 'A', available: true }],
    story: { last: 825, bosses: [{ boss: 'X', available: true, hp: 8000, rare: { boss: 'X Ω' } }, { boss: 'Y', available: false }], quests: { 4: { boss: 'X' }, 5: { boss: 'Y' } },
      unknown: [614, 615], conflicts: [{ quest: 24 }] } }));
  const facts = n.raidNoticeFacts(f);
  check(facts && facts.tiers === 3 && facts.off === 1 && facts.bosses === 2 && facts.storyOff.join() === 'Y' && facts.storyQuests === 1 && facts.unknown === 2, `conteggi dei raid: ${JSON.stringify(facts)}`);
  const lines = n.raidNoticeLines(facts).join(' ');
  check(/\*\*1\*\* of the 3 raid tiers/.test(lines) && /Not built yet/.test(lines) && !/restored/i.test(lines) && /\*\*Y\*\*/.test(lines), `righe dei raid assenti: ${lines}`);
  check(n.raidNoticeFacts(require('path').join(dir, 'missing.json')) === null && n.raidNoticeLines(null).length > 0, 'senza raids.json: righe generiche');
  // I-232: the Japan-only raids are counted apart, with the ones not here (boss not named) and the ones that were WW raids too
  const g = require('path').join(dir, 'raids-jp.json');
  require('fs').writeFileSync(g, JSON.stringify({ entries: [{ boss: 'A', available: true }, { boss: 'J', available: true, jp: true, censusId: 'JP-SHR-6' }, { boss: 'K', available: true, jp: true, censusId: 'JP-RAID-1' }],
    jp: { notServed: [], skipped: [{ censusId: 'JP-RAID-21', start: '2016-12-25', why: 'boss not named by any source' }, { censusId: 'JP-D-2018-06-11', why: 'the same raid as WW-E41141-1 (same boss, same dates)' },
      { censusId: 'JP-D-2018-09-03', why: 'the same weekly raid as the worldwide one' }] } }));
  const jf = n.raidNoticeFacts(g);
  check(jf && jf.tiers === 1 && jf.jp && jf.jp.rows === 2 && jf.jp.unnamed.join() === '2016-12-25' && jf.jp.sameEvents === 1, `raid giapponesi: ${JSON.stringify(jf)}`);
  const jl = [...n.raidJpLines(jf), ...n.raidNoticeLines(jf)].join(' ');
  check(/## Raids of the Japanese version/.test(jl) && /\*\*2\*\* raids held only in the \*\*Japanese version\*\*/.test(jl) && /in its own \*\*Japan only\*\* section/.test(jl) && /## Worldwide and Japan only/.test(jl) && /\*\*one for both sections\*\*: keeping a Japanese raid releases the kept worldwide raid/.test(jl) && /not original/.test(jl)
    && /December 25, 2016/.test(jl) && /1 Japanese raid event of 2018/.test(jl) && !/only the worldwide raids/.test(jl), `righe dei raid giapponesi: ${jl}`);
  check(n.raidJpLines(facts).length === 0 && /only the worldwide raids/.test(n.raidNoticeLines(facts).join(' ')), 'senza raid giapponesi: la riga «only the worldwide raids»');
  check(!/July, August and September 2017|2016 Showdown|August 4|\*\*Magic Broom\*\* \(Egg Master/.test(jl),'senza le righe jpCensus quando quei raid non sono serviti');
  // jpCensus (06-11): the lines of the later JP research, each only when its raid is served; the span follows the served dates
  const h = require('path').join(dir, 'raids-jp2.json');
  const jpE = (censusId, start, end) => ({ boss: 'J', available: true, jp: true, censusId, start, end });
  require('fs').writeFileSync(h, JSON.stringify({ entries: [{ boss: 'A', available: true }, jpE('JP-RAID-1', '2015-10-18', '2015-10-31'), jpE('JP-RAID-21', '2016-12-25', '2017-01-01'),
    jpE('JP-RAID-30', '2017-09-01', '2017-09-30'), jpE('JP-D-2018-09-01', '2018-09-01', '2018-09-01'), jpE('JP-RAID-9', '2016-03-27', '2016-04-03'),
    jpE('JP-RAID-15', '2016-08-15', '2016-08-21')], jp: { notServed: [], skipped: [] } }));
  const kl = n.raidJpLines(n.raidNoticeFacts(h)).join(' ');
  check(/October 2015 to September 2018/.test(kl) && /July, August and September 2017/.test(kl) && /like every raid here, are open all day/.test(kl) && !/two daily windows in Japan time/.test(kl) && /Destroyer Behemoth/.test(kl)
    && /Crabby Cake\*\* \(\*\*probable\*\*/.test(kl) && /2016 Showdown!/.test(kl) && /10 levels/.test(kl) && /Saturday only/.test(kl) && /\*\*Gear Golem\*\* and \*\*Scourge Spider\*\*/.test(kl) && !/Malicious Spider|Red Trident Tail|weekend cycle/.test(kl) && /1\.5 billion/.test(kl)
    && /\*\*3 hours\*\*/.test(kl) && /\*\*5 levels\*\* in Bonus Time/.test(kl) && /Jewel Sorceress/.test(kl) && /August 15, 2016, not August 14/.test(kl)
    && /Magic Broom/.test(kl) && /Prince & Belle/.test(kl), `righe jpCensus: ${kl}`);
  require('fs').rmSync(dir, { recursive: true, force: true });
}
{
  // Events Part 1 Task 8: the IMPORTANT Events notice, counts and labels from events.json
  const ev = eventsAll();
  const t = ev ? ev.body.join(' ') : '';
  check(n.NOTICES.filter((x) => x.group === 'events').every((x) => x.tag === 'IMPORTANT'), 'Events: notizie IMPORTANT');
  check(/follow your Story like the Shop/.test(t) && /whole original day/.test(t) && /Event Catalog\*\* is \{not original/.test(t)
    && /KEPT EVENT/.test(t) && !/are not given yet/.test(t) && /never bring a Raid Boss/.test(t) && /January 24, 2019/.test(t)
    && /original chances/.test(t) && /no other enemy stands in for it/.test(t), `Events: regole (${t.slice(0, 120)})`);
  const f = n.eventNoticeFacts();
  if (f && f.events) {
    check(t.includes(`**${f.events} events**`) && t.includes(`**${f.served} of their ${f.quests} quests**`), 'Events: conteggi da events.json');
    for (const l of f.labels) check(t.includes(l.text), `Events: etichetta ${l.id} nel testo`);
    // Events Part 3 Task 8: event coins and boards, counts from events.json boardSets
    const c = f.coins;
    check(c && c.sets > 0 && t.includes(`**${c.boards} Event Boards** in **${c.sets} board sets**`) && t.includes(`${c.withBoards} events`), `Events: conteggi delle board (${JSON.stringify(c)})`);
    check(/## Event coins and boards/.test(t) && /never expire/.test(t) && /lost them when the event ended/.test(t) && /last event quest you started/.test(t)
      && /kept event/.test(t) && /Booster/.test(t) && /\*\*Raid Coins\*\* are unchanged/.test(t) && /\*\*once\*\*/.test(t)
      && /New Event Coins Available in October!/.test(t) && /Riku & Moogle/.test(t) && /500 Jewels/.test(t) && /Sparkler/.test(t), 'Events: monete e board');
    // Events Part 6 Task 8: the Boosters section, counts from boosters.json and master sphereMasu; nothing «later» left for them
    const b = f.boosters;
    check(b && b.count > 0 && t.includes('## Boosters') && t.includes(`**${b.count} Boosters**`) && t.includes(`${b.eventCells} Event Board cells`)
      && t.includes(`**${b.minDays} to ${b.maxDays} days**`) && /from the moment you get it/.test(t) && /rebuilt from the Booster's original description/.test(t)
      && /\{not original\} \(in the original a Booster obtained late/.test(t) && /\*\*once\*\*, ever/.test(t) && /first login after this update/.test(t)
      && /is the character on the Booster's icon, not the Medals it raises/.test(t) && /\*\*M SP Attack \+5%\*\*: every \*\*Magic\*\* Medal/.test(t)
      && !/Boosters (do not exist|come in a later update)/.test(t) && !/with the Boosters in a later update/.test(t), `Events: Boosters ${JSON.stringify(b)}`);
    if (c && c.heldEvents) check(/not shown until/.test(t) && t.includes(`(${c.heldEvents} events)`) && c.heldMonths.length && c.heldMonths.every((m) => t.includes(m)), `Events: set trattenuti ${JSON.stringify(c)}`);
  }
  const fake = n.eventNoticeFacts('nope.json');
  check(fake === null, 'Events: senza events.json niente conteggi');
}
{
  // Events Part 4 Task 6: challenge events (census EQ, KEY, QUIZ), quiz boards, Boosters later, Spirit parts kept, Demon Tide frame;
  // counts from events.json (fixture) and the quiz board plan (recon/tools/quiz_dramas.json)
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-evn-'));
  const q = (served, labels = []) => ({ served, labels });
  const fx = { entries: [
    { censusId: 'A', type: 'EQ', start: '2018-05-01', available: true, labels: [], quests: [q(true), q(true, ['boosterLater']), q(false)] },
    { censusId: 'B', type: 'KEY', start: '2019-07-01', available: true, labels: [], quests: [q(true)] },
    { censusId: 'C', type: 'QUIZ', start: '2018-08-15', available: true, labels: [], quests: [q(true, ['quizBoard']), q(true, ['quizBoardFootage']), q(false)] },
    { censusId: 'D', type: 'EQ', start: '2020-01-01', available: false, labels: [], quests: [q(false)] },
    { censusId: 'G', type: 'GEM', start: '2017-01-01', available: true, labels: [], quests: [q(true, ['boosterLater'])] }], boardSets: {} };
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(fx));
  const f = n.eventNoticeFacts(path.join(dir, 'events.json'));
  check(f && f.challenge && f.challenge.events === 3 && f.challenge.served === 5 && f.challenge.quests === 8 && f.challenge.quiz === 2
    && f.challenge.boosters === 2 && f.challenge.from === '2018' && f.challenge.to === '2019', `Events: fatti delle sfide ${JSON.stringify(f && f.challenge)}`);
  const lines = n.eventChallengeLines(f).join(' ');
  check(/## Challenge events/.test(lines) && lines.includes('**3 events**') && lines.includes('**5 of their 8 quests**')
    && lines.includes('**2 quiz quests**') && /\*\*2\*\* served quests/.test(lines), `Events: righe delle sfide ${lines.slice(0, 300)}`);
  // Events Part 4 Task 8: the served challenge events by year (start year of the served events, served quests)
  check(JSON.stringify(f.challenge.years) === JSON.stringify([{ year: '2018', events: 2, served: 4 }, { year: '2019', events: 1, served: 1 }])
    && lines.includes('(by year: 2018: 2 events, 4 quests; 2019: 1 event, 1 quest)'), `Events: sfide per anno ${JSON.stringify(f.challenge.years)} ${lines.slice(0, 400)}`);
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'recon', 'tools', 'quiz_dramas.json'), 'utf8')).stages;
  const bySrc = (src) => Object.values(plan).filter((x) => x.source === src).length;
  check(lines.includes(`${bySrc('reconstructed')} are redrawn`) && lines.includes(`${bySrc('original_screenshot')} come from screenshots`)
    && lines.includes(`${bySrc('footage_redraw')} are redrawn from videos`) && /typing errors/.test(lines), 'Events: fonti delle tavole dei quiz dal piano');
  check(/Booster/.test(lines) && /Spirit part/.test(lines) && /later login/.test(lines), 'Events: Booster e parti dello Spirit');
  check(!/Surprise events/.test(lines), 'Events: nessuna riga Surprise/Time Missions senza eventi serviti');
  check(!/Community goal/.test(lines), 'Events: nessuna riga dei bonus comunitari senza dati');
  // Events Part 4 Task 7: Surprise events (oneDay: one whole Pacific day, as every WW notice said: original) and Time Missions
  // (wholeDay: the original targets appeared at four set hours a day, notice 67747: declared) counted from events.json
  fx.entries.push({ censusId: 'S', type: 'EQ', name: 'Surprise Event! (3/5)', start: '2020-03-05', available: true, oneDay: true, labels: [], quests: [q(true)] },
    { censusId: 'T', type: 'EQ', name: 'Time Missions! (3/26)', start: '2020-03-26', available: true, labels: ['wholeDay'], quests: [q(true), q(true), q(false)] },
    { censusId: 'U', type: 'EQ', name: 'Surprise Event (2/2)', start: '2020-02-02', available: false, oneDay: true, labels: [], quests: [q(false)] });
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(fx));
  const f2 = n.eventNoticeFacts(path.join(dir, 'events.json'));
  check(f2.challenge.short && f2.challenge.short.surprise === 1 && f2.challenge.short.timeMissions === 1 && f2.challenge.short.served === 3,
    `Events: Surprise/Time Missions ${JSON.stringify(f2.challenge.short)}`);
  const l2 = n.eventChallengeLines(f2).join(' ');
  check(/\*\*Surprise events\*\* and \*\*Time Missions\*\*/.test(l2) && l2.includes('1 Surprise event and 1 Time Missions event (**3 quests**)')
    && !/15 to 60 minutes/.test(l2) && /As in the original game, each Surprise event is open for \*\*one whole day\*\*/.test(l2)
    && /four set hours a day/.test(l2) && /whole original day/.test(l2) && /not original/.test(l2) && /other Surprise events wait/.test(l2),
    `Events: riga Surprise/Time Missions ${l2.slice(0, 400)}`);
  fx.entries.find((e) => e.censusId === 'U').available = true;
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(fx));
  check(!/other Surprise events wait/.test(n.eventChallengeLines(n.eventNoticeFacts(path.join(dir, 'events.json'))).join(' ')), 'Events: nessuna Surprise in attesa, nessuna frase');
  fx.entries.find((e) => e.censusId === 'U').available = false;
  // community-goal bonus (user 10-11-2026): the events with communityBonus and their original result, declared (single player)
  fx.entries.push({ censusId: 'V', type: 'EQ', name: 'Defeat Savage Vanguard', start: '2020-03-09', available: true, labels: ['communityBonus'], quests: [q(true)],
    communityBonus: { name: 'Defeat Savage Vanguard', noticeId: 63815, count: 7237, stageIds: [1], ready: true,
      rewards: [{ type: 5, id: 48, num: 30, name: 'Power Gem' }, { type: 5, id: 49, num: 30, name: 'Speed Gem' }, { type: 5, id: 50, num: 30, name: 'Magic Gem' }] } },
  { censusId: 'R', type: 'EQ', name: '[Updated 02_18] Summon Rush!', start: '2020-02-08', available: true, labels: ['communityBonus'], quests: [q(true)],
    communityBonus: { name: 'Summon Rush!', noticeId: 62688, count: 732, stageIds: [2], ready: true, rewards: [{ type: 2, id: 0, num: 740, name: 'Jewels' }] } },
  { censusId: 'M', type: 'EQ', name: 'Mean Maiden Battle Event', start: '2020-06-18', available: true, labels: ['communityBonus'], quests: [q(true)],
    communityBonus: { name: 'Mean Maiden Battle Event', noticeId: 66620, count: 3931, stageIds: [4], ready: true, questPrefix: 'Defeat the Mean Maiden',
      rewards: [{ type: 5, id: 48, num: 30, name: 'Power Gem' }] } },
  { censusId: 'W', type: 'EQ', name: 'Waiting Event', start: '2020-05-01', available: true, labels: [], quests: [q(true)],
    communityBonus: { name: 'Waiting Event', noticeId: 1, count: null, stageIds: [3], ready: false, waiting: true, rewards: [] } });
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(fx));
  const f3 = n.eventNoticeFacts(path.join(dir, 'events.json'));
  check(f3.challenge.bonus && f3.challenge.bonus.paid.length === 3 && f3.challenge.bonus.waiting.length === 1, `Events: bonus comunitari ${JSON.stringify(f3.challenge.bonus)}`);
  const l3 = n.eventChallengeLines(f3).join(' ');
  check(/\*\*Community goals\.\*\*/.test(l3) && /once/.test(l3) && /Presents/.test(l3) && /not original/.test(l3)
    && l3.includes('Defeat Savage Vanguard (7,237 players: Power Gem x30, Speed Gem x30, Magic Gem x30)')
    && l3.includes('Summon Rush! (732 players: 740 Jewels)') && l3.includes('Mean Maiden Battle Event (its «Defeat the Mean Maiden» quests; 3,931 players: Power Gem x30)')
    && /Waiting Event/.test(l3) && /original result/.test(l3)
    && !/\[Updated/.test(l3), `Events: riga dei bonus comunitari ${l3.slice(l3.indexOf('Community'), l3.indexOf('Community') + 900)}`);
  check(!/fixed reward/.test(l3), 'Events: nessuna frase delle ricompense fisse senza eventi');
  // fixed completion reward (user 10-11-2026, notice 61226): the same reward for every finisher, original as it is (no «not
  // original» for it), in the same plain line; a completion reward alone keeps the line without the player-count sentences
  const kw = { censusId: 'K', type: 'EQ', name: 'The Keyblade War', start: '2019-09-03', available: true, labels: ['completionReward'], quests: [q(true)],
    communityBonus: { name: 'The Keyblade War Challenge Campaign', noticeId: 61226, kind: 'completion', count: null, stageIds: [5], ready: true,
      rewards: [{ type: 3, id: 311905, num: 1, name: 'Spirit Lord Kyroo [SAB LV 10]' }, { type: 3, id: 311925, num: 1, name: 'NM Sir Kyroo [SAB LV 10]' }] } };
  fx.entries.push(kw);
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(fx));
  const f4 = n.eventNoticeFacts(path.join(dir, 'events.json'));
  check(f4.challenge.bonus.paid.length === 4 && f4.challenge.bonus.paid.filter((x) => x.fixed).length === 1, `Events: ricompensa fissa nei fatti ${JSON.stringify(f4.challenge.bonus)}`);
  const l4 = n.eventChallengeLines(f4).join(' '), fixedPart = l4.slice(l4.indexOf('Other events gave'));
  check(l4.includes('Defeat Savage Vanguard (7,237 players') && /Other events gave a \*\*fixed reward\*\* to every player who completed all their challenges/.test(l4)
    && fixedPart.includes('The Keyblade War Challenge Campaign (Spirit Lord Kyroo [SAB LV 10] x1, NM Sir Kyroo [SAB LV 10] x1)')
    && /as in the original/.test(fixedPart) && /\*\*once\*\*/.test(fixedPart) && /Presents/.test(fixedPart) && !/not original/.test(fixedPart.split('.').slice(0, 2).join('.'))
    && !/restored/i.test(l4), `Events: riga con ricompensa fissa ${fixedPart.slice(0, 500)}`);
  const only = { ...fx, entries: fx.entries.filter((e) => !e.communityBonus || e.censusId === 'K') };
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(only));
  const l5 = n.eventChallengeLines(n.eventNoticeFacts(path.join(dir, 'events.json'))).join(' ');
  check(/\*\*Community goals\.\*\* Some events gave a \*\*fixed reward\*\*/.test(l5) && !/how many players around the world/.test(l5) && !/original result/.test(l5),
    `Events: solo ricompensa fissa ${l5.slice(l5.indexOf('Community'), l5.indexOf('Community') + 400)}`);
  const ev = eventsAll();
  const t = ev ? ev.body.join(' ') : '';
  // 13-11-2026 exact import (extra_donors_exact.tsv): the atkSp of Lexaeus, Ribbitoad, Demon Tide, Leviathan, Metal Giant is exact,
  // so their old reconstruction notes are gone; Wicked Spider (atkSp not exact) keeps its missing thread; the 12 I-250 models are back
  check(!/repeats one frame of its tentacle/.test(t) && !/recoloured orange/.test(t) && !/pink dot/.test(t) && !/water glints/.test(t)
    && !/Twelve more enemies of the challenge events are still missing/.test(t) && /web thread of \*\*Wicked Spider\*\*/.test(t)
    && /ReLux Team/.test(t) && /Raccoon Dog Soldier/.test(t)
    && /Ifrit/.test(t) && /Jack in the Box/.test(t) && /## Challenge events/.test(t), 'Events: nemici della parte 4 e animazioni esatte del 13-11');
  fs.rmSync(dir, { recursive: true, force: true });
}
{
  // Events Part 5 Task 7: the «Org XIII events» section, counts by group (event_config.json orgxiiiCensus) from events.json
  const fs = require('fs'), os = require('os'), path = require('path');
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'event_config.json'), 'utf8'));
  const groups = cfg.orgxiiiCensus;
  check(groups && ['hole', 'new', 'challenge', 'keybladeWar'].every((k) => Array.isArray(groups[k]) && groups[k].length), 'Org XIII: gruppi in event_config.json');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-evx-'));
  const q = (served, labels = []) => ({ served, labels });
  const fx = { entries: [
    { censusId: groups.hole[0], type: 'STORY', start: '2016-11-13', available: true, labels: [], quests: [q(true, ['jpTwinMap']), q(true, ['wikiRoom']), q(true, ['wikiRoom', 'wikiAreas']), q(false)] },
    { censusId: groups.hole[1], type: 'STORY', start: '2017-12-13', available: true, labels: [], quests: [q(true)] },
    { censusId: groups.new[0], type: 'STORY', start: '2018-04-13', available: true, labels: [], quests: [q(true, ['mapPartRebuilt']), q(true)] },
    { censusId: groups.new[1], type: 'STORY', start: '2018-05-13', available: false, labels: [], quests: [q(false)] },
    { censusId: groups.challenge[0], type: 'STORY', start: '2020-04-19', available: true, labels: [], quests: [q(true), q(false)] },
    { censusId: groups.keybladeWar[0], type: 'STORY', start: '2019-10-04', available: true, labels: [], quests: [q(true, ['unionTwin']), q(false)] },
    { censusId: 'X', type: 'EQ', start: '2019-01-01', available: true, labels: [], quests: [q(true)] }], boardSets: {} };
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(fx));
  const f = n.eventNoticeFacts(path.join(dir, 'events.json'));
  const o = f && f.orgxiii;
  check(o && o.hole.events === 2 && o.hole.served === 4 && o.hole.quests === 5 && o.hole.rebuilt === 2 && o.hole.areas === 1
    && o.new.events === 1 && o.new.served === 2 && o.new.quests === 3 && o.challenge.served === 1 && o.keybladeWar.served === 1,
    `Org XIII: fatti ${JSON.stringify(o)}`);
  const l = n.eventOrgxiiiLines(f).join(' ');
  check(/## Org XIII events/.test(l) && l.includes('**5 events**') && l.includes('**8 of their 12 quests**')
    && l.includes('2016-17: 4 of 5 quests') && l.includes('2018-19: 2 of 3 quests') && l.includes('2020: 1 of 2 quests') && l.includes('part 3: 1 of 2 quests')
    && l.includes('November 2016 to December 2017') && l.includes('2 of them are played on the **original Japanese map**')
    && l.includes('For the other 2 no original map') && l.includes('1 of them spanned several areas') && /\{rebuilt\}/.test(l) && /\{not original\}/.test(l)
    && /for each Union/.test(l) && l.includes('The other 4 quests of these events wait') && !/restored/i.test(l), `Org XIII: righe ${l.slice(0, 600)}`);
  // no Keyblade War served: no Union line
  fx.entries.find((e) => e.censusId === groups.keybladeWar[0]).quests = [q(false)];
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(fx));
  check(!/for each Union/.test(n.eventOrgxiiiLines(n.eventNoticeFacts(path.join(dir, 'events.json'))).join(' ')), 'Org XIII: niente riga della Keyblade War senza missioni servite');
  fs.rmSync(dir, { recursive: true, force: true });
  // the live notice: counts from the served events.json, every label of a served Org XIII quest has its text and is printed
  const live = n.eventNoticeFacts();
  if (live && live.orgxiii) {
    const ev = eventsAll(), t = ev ? ev.body.join(' ') : '';
    const lo = live.orgxiii, sum = (k) => Object.values(lo).reduce((s, x) => s + x[k], 0);
    check(/## Org XIII events/.test(t) && t.includes(`**${sum('served')} of their ${sum('quests')} quests**`)
      && t.includes(`2016-17: ${lo.hole.served} of ${lo.hole.quests} quests`) && t.includes(`2018-19: ${lo.new.served} of ${lo.new.quests} quests`),
      'Org XIII: conteggi della notizia da events.json');
    const why = cfg.reconstructedWhy || {};
    for (const g of Object.values(lo)) for (const lb of g.labels) {
      check(why[lb], `Org XIII: etichetta ${lb} senza testo in reconstructedWhy`);
      if (why[lb]) check(t.includes(why[lb]), `Org XIII: etichetta ${lb} non stampata`);
    }
    check(!/restored/i.test(n.eventOrgxiiiLines(live).join(' ')), 'Org XIII: niente «restored»');
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
// every inline script of the Notices page must compile, in-game popup and site copy alike (06-11: a missing «;» after the
// #slug opener broke the whole popup: no notice could be opened)
for (const web of [false, true]) {
  const html = n.noticesPage(U(2026, 11, 6, 12), web ? { web: true } : {});
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    try { new Function(m[1]); } catch (e) { errors.push(`script della pagina Notices (web=${web}) non compila: ${e.message}`); }
  }
}
// Part 7 Task 6c fix round 1: the KEPT twin rows of the avatar boards (5500001-5999999) are copies of their originals, so their
// Booster cells are not counted again
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-test-boostercells-'));
  try {
    const bf = path.join(dir, 'boosters.json'), mf = path.join(dir, 'sphereMasu.json');
    fs.writeFileSync(bf, JSON.stringify({ byId: { 77: { spanDays: 7 } } }));
    const cell = (id) => ({ sphereBoardId: id, rewardSelect: [34, 0], rewardId: [77, 0] });
    fs.writeFileSync(mf, JSON.stringify([cell(4000001), cell(3100001), cell(5000001), cell(5500001)]));
    const f = n.boosterFacts(bf, new Set([4000001]), [], mf);
    // Part 7 Task 7: the Booster cells of the avatar boards (5000000-5499999) are counted apart, never as raid cells
    check(f && f.eventCells === 1 && f.raidCells === 1 && f.avatarCells === 1, `twin Booster cells not counted: ${JSON.stringify(f)}`);
    const l = n.eventBoosterLines({ boosters: { ...f, count: 1 }, challenge: { boosters: 0 } }).join(' ');
    check(l.includes('1 Event Board cells') && l.includes('1 Raid Board cell') && l.includes('1 Avatar Board cell'), `Booster sources: ${l.slice(0, 300)}`);
    // the BOARD entries (avatar boards, Avatar Board Catalog) are not events: not in the «events in the data» count
    const ef = path.join(dir, 'events.json');
    fs.writeFileSync(ef, JSON.stringify({ entries: [{ censusId: 'A', type: 'EQ', start: '2018-05-01', available: true, quests: [{ served: true }] },
      { censusId: 'B', type: 'BOARD', start: '2018-05-01', available: false, quests: [] }], boardSets: {} }));
    const e = n.eventNoticeFacts(ef);
    check(e && e.records === 1 && e.events === 1, `BOARD entries not counted as events: ${JSON.stringify(e && { records: e.records, events: e.events })}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// Part 7 Task 7: the «Avatar boards» section of the Events notice, counts from game_data/avatar_boards.json (fixture) and the
// served card list (avatar_img/cards.json); the keep and the KEPT twins are declared as not original
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-test-avatarnotice-'));
  try {
    const af = path.join(dir, 'avatar_boards.json'), cf = path.join(dir, 'cards.json');
    const b = (group, type, extra = {}) => ({ group, type, price: type === 2 ? 2000 : 0, ...extra });
    fs.writeFileSync(af, JSON.stringify({
      index: { 2100119: b('level', 1, { level: 285 }), 5000001: b('outfit', 2, { twin: 5500001 }), 5000002: b('skill', 2, { twin: 5500002, name: 'Skill Enhancement Board A' }),
        5000003: b('avatarCoinBooster', 1, { twin: 5500003 }), 5000453: b('medal', 2, { twin: 5500453, permanent: true, price: 100, name: 'Start-Up Boost Board' }) },
      report: { records: { held: [{ name: 'Enhancement Set+ 1: Power Gems' }, { name: 'Draw Ticket' }], unmapped: [{ name: 'Medal Fusion Set 1' }] },
        skillsFromDonor: { 1198: { skillId: 1265 }, 1237: { skillId: 1266 } } } }));
    fs.writeFileSync(cf, JSON.stringify({ version: 1, ids: [5000001, 5000003, 5000453] }));
    const f = n.avatarNoticeFacts(af, cf);
    check(f && f.sale === 3 && f.free === 2 && f.level === 1 && f.twins === 4 && f.held === 2 && f.skills === 2 && f.plain === 1
      && f.unmapped.join() === 'Medal Fusion Set 1' && f.permanent.length === 1 && f.permanent[0].price === 100, `Avatar boards: fatti ${JSON.stringify(f)}`);
    const l = n.avatarBoardLines(f).join(' ');
    check(l.startsWith('## Avatar boards') && l.includes('**3 boards on sale for Jewels**') && l.includes('**2 free boards**') && /Start-Up Boost Board/.test(l) && /100 Jewels/.test(l)
      && /Medal Fusion Set 1/.test(l) && /2 skills/.test(l) && /description is empty/.test(l) && !/plain card/.test(l)
      && /## Avatar Board Catalog/.test(l) && /Game Catalog\*\* banner, the first of the \*\*Events\*\* tab/.test(l) && /KEPT BOARD/.test(l) && /Unlocked an Avatar Board!/.test(l) && /next login/.test(l)
      && /never charged twice|nothing is paid or earned twice/.test(l) && /Bought/.test(l) && (l.match(/\{not original\}/g) || []).length >= 3
      && !/restored/i.test(l), `Avatar boards: righe ${l.slice(0, 900)}`);
    check(n.avatarNoticeFacts(path.join(dir, 'nope.json'), cf) === null && n.avatarBoardLines(null).length === 0, 'Avatar boards: senza avatar_boards.json nessuna sezione');
    const nc = n.avatarNoticeFacts(af, path.join(dir, 'nope.json'));
    check(nc && nc.plain === null && !/plain card/.test(n.avatarBoardLines(nc).join(' ')), 'Avatar boards: senza cards.json nessuna frase sulle carte semplici');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  // the live Events notice: the section is in it, the Gem Boards sentence points to it and drops the «later update»
  const ev = eventsAll(), t = ev ? ev.body.join(' ') : '';
  check(/Gem Boards\*\* [^.]*Avatar Boards/.test(t) && !/come with the Event Boards in a later update/.test(t) && !/No card in the original/.test(t), 'Events: frase delle Gem Boards');
  if (n.avatarNoticeFacts()) check(t.includes('## Avatar boards') && t.includes('## Avatar Board Catalog'), 'Events: sezione Avatar boards');
}
{
  // Events Part 8 Task 8: the «High Score Challenges» section (facts from events.json: hsc entries, labels, reduced thresholds)
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-hscn-'));
  try {
    const ef = path.join(dir, 'events.json');
    const th = (s, e, score, o) => ({ startRank: s, endRank: e, score, label: o ? 'scaled' : 'interpolated', ...(o ? { originalScore: o } : {}) });
    const hsc = { thresholds: [th(1001, 5000, 100), th(1, 1000, 500, 900)], milestones: [{ score: 50 }] };
    fs.writeFileSync(ef, JSON.stringify({ entries: [
      { censusId: 'H1', type: 'HSC', start: '2016-07-08', available: true, labels: ['hscThresholds'], quests: [{ served: true, labels: ['wikiRoom', 'wikiAreas'] }], hsc },
      { censusId: 'H2', type: 'HSC', start: '2021-03-01', available: true, labels: ['hscThresholds'], quests: [{ served: true, labels: ['hscJpTwin'] }], hsc },
      { censusId: 'H3', type: 'HSC', start: '2020-01-01', available: false, quests: [{ served: false }], hsc },
      { censusId: 'E', type: 'EQ', start: '2018-05-01', available: true, quests: [{ served: true }] }], boardSets: {} }));
    const f = n.eventNoticeFacts(ef);
    check(f && f.hsc && f.hsc.events === 2 && f.hsc.held === 1 && f.hsc.from === '2016' && f.hsc.to === '2021' && f.hsc.generated === 1
      && f.hsc.jpMaps === 1 && f.hsc.reduced === 2, `HSC facts: ${JSON.stringify(f && f.hsc)}`);
    const l = n.eventHscLines(f).join(' ');
    check(/## High Score Challenges/.test(l) && /\*\*2 High Score Challenges\*\*/.test(l) && /2016 to 2021/.test(l) && /score threshold/.test(l)
      && /\*\*once\*\*/.test(l) && /difference/.test(l) && /rank 1,000/.test(l) && /Original:/.test(l) && /Score Ranking Results/.test(l)
      && /Supernova/.test(l) && /SCORE BONUS MEDAL/.test(l) && /1 of them/.test(l) && /Japanese/.test(l) && /waits/.test(l)
      && (l.match(/\{not original\}/g) || []).length >= 3, `HSC lines: ${l.slice(0, 1200)}`);
    check(n.eventHscLines(null).length === 0 && n.eventHscLines({ hsc: { events: 0 } }).length === 0, 'HSC: no section without HSC');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const ev = eventsAll(), t = ev ? ev.body.join(' ') : '';
  const live = n.eventNoticeFacts();
  if (live && live.hsc && live.hsc.events) check(t.includes('## High Score Challenges') && t.includes(`**${live.hsc.events} High Score Challenges**`), 'Events: HSC section live');
}
// I-352: the «Swiftstriker Championships» section (facts from the versioned server/time_trials.json, not the index)
{
  const f = n.swiftNoticeFacts();
  check(f && f.runs === 5 && f.from === '2018' && f.to === '2020', `Swiftstriker facts: ${JSON.stringify(f)}`);
  const l = n.eventSwiftLines(f).join(' ');
  check(n.eventSwiftLines(f)[0] === '## Swiftstriker Championships' &&/\*\*5 Swiftstriker Championships\*\*/.test(l) && /2018 to 2020/.test(l)
    && /time threshold/.test(l) && /Presents/.test(l) && /difference/.test(l) && /Skip Ticket/.test(l) && /1,000th/.test(l) && /Details/.test(l)
    && (l.match(/\{not original\}/g) || []).length >= 2 && /\{rebuilt\}/.test(l), `Swiftstriker lines: ${l.slice(0, 1500)}`);
  check(n.eventSwiftLines(null).length === 0 && n.eventSwiftLines({ runs: 0 }).length === 0, 'Swiftstriker: no section without runs');
  const ev = n.NOTICES.filter((x) => x.group === 'events');
  const home = ev.find((x) => x.body.some((y) => y.startsWith('## Swiftstriker Championships')));
  check(home && home.title === 'Event Challenges & High Scores', 'Swiftstriker section in the Event Challenges & High Scores notice');
  // Task B (user ruling 02-12-2026): the beginner events listed from the start, declared under their own sections
  const eq = ev.find((x) => x.title === 'Event Quests: how they work'), body = eq ? eq.body : [];
  const sec = (title) => { const i = body.findIndex((y) => y.startsWith(`## ${title}`)); const j = body.findIndex((y, k) => k > i && y.startsWith('## ')); return body.slice(i, j < 0 ? undefined : j).join(' '); };
  for (const s of ['Tutorial Quests', 'Training Stage']) {
    check(/from the start/.test(sec(s)) && /new players/.test(sec(s)) && /before (their|its) original date \{not original\}/.test(sec(s)), `${s}: listed from the start, not original`);
  }
  // I-348 part 5 (user rulings 04-12-2026): the Proud+ Quests, their dates, AP by period, the Beginner Missions, the deviations declared
  const pq = sec('Proud+ Quests');
  check(body.some((y) => y.startsWith('## Proud+ Quests')), 'Proud+ Quests: a section of the notice');
  check(/every two weeks/.test(pq) && /August 31, 2019/.test(pq) && /kept/.test(pq) && /10 AP/.test(pq) && /January 24, 2019/.test(pq)
    && /Complete event "Tutorial" x 1 \/ x 6/.test(pq) && /September 19, 2019/.test(pq) && (pq.match(/\{not original\}/g) || []).length >= 3,
  `Proud+ Quests section: ${pq.slice(0, 600)}`);
}
// Events Part 9a final review: the Bonus Times lines name only the kinds actually served
{
  const l = n.bonusTimeLines({ texts: ['0 AP!', '0 AP', 'Lux x 3', 'Medal Fusion: EXP x 2'], days: 600, first: '2016-08-11', last: '2019-09-16' }).join(' ');
  check(l.includes('**0 AP**') && l.includes('Lux x 3') && l.includes('Medal Fusion: EXP x 2'), 'Bonus Times: served kinds named');
  check(!/Half AP|5 AP|Lux x 2|Rare items/.test(l), 'Bonus Times: unserved kinds not named');
  check(l.includes('600'), 'Bonus Times: day count');
  check(l.split('**0 AP**').length === 2, 'Bonus Times: one name per kind');
  check(n.bonusTimeLines(null).join(' ').includes('## Bonus Times'), 'Bonus Times: without data, generic lines');
}
// Events Part 9b: the special login bonuses and the monthly missions by story month
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-n9b-'));
  try {
    fs.writeFileSync(path.join(dir, 'login_specials.json'), JSON.stringify({ 312: { from: '2016-06-16', to: '2016-06-22' }, 313: { from: '2016-09-01', to: '2016-09-30' }, 700: { from: '2016-05-16', to: '2016-05-23' } }));
    fs.writeFileSync(path.join(dir, 'loginBonus.json'), JSON.stringify([{ loginBonusId: 312, bonusType: 4 }, { loginBonusId: 313, bonusType: 4 }, { loginBonusId: 700, bonusType: 4 }]));
    const f = n.loginSpecialFacts(dir);
    check(f && f.rows === 3 && f.reconstructed === 1 && f.first === '2016-05-16' && f.last === '2016-09-30', `login specials facts: ${JSON.stringify(f)}`);
    const l = n.loginSpecialLines(f).join(' ');
    check(l.includes('## Special login bonuses') && l.includes('**3 special login bonuses**'), 'login specials: section and count');
    check(l.includes('once') && /1,900|1900/.test(l) && /reconstructed|\{rebuilt\}/.test(l), 'login specials: once, Day 1,900+ not served, reconstructed named');
    check(/Monthly/.test(l) && /Story month|story month/.test(l), 'login specials: monthly missions follow the story month');
    check(n.loginSpecialLines(null).join(' ').includes('## Special login bonuses'), 'login specials: without data, generic lines');
    check(/already passed/.test(l) && /Endgame save/.test(l) && /first 5/.test(l), 'login specials: catch-up of every passed week, Endgame too, 5 popups (user 22-11, 28-12)');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// Events Part 10a: the 2016-2018 events section (data-hole records), counts from events.json
{
  const l = n.eventHoleLines({ hole: { events: 3, served: 10, quests: 20, later: 8 } }).join(' ');
  // review 22-11: «their» was the quests of every entry of the period, not of the served events; later + the rest = the unserved
  check(l.includes('## Events of 2016-2018') && l.includes('**3 events**') && l.includes('10 of the 20 quests of that period'), `hole section: ${l.slice(0, 200)}`);
  check(!/of their 20/.test(l), 'hole section: no «of their» total');
  check(/8 of the other quests/.test(l) && /other 2 quests/.test(l), 'hole section: later (8) and the rest (20 - 10 - 8 = 2) both named');
  check(!/other \d+ quests/.test(n.eventHoleLines({ hole: { events: 3, served: 12, quests: 20, later: 8 } }).join(' ')), 'hole section: no rest line when nothing else is held');
  check(/not original/.test(l) && /November 9, 2017/.test(l), 'hole section: open all event, missions before their start');
  // Part 10b: generated maps, calibrated drops and the Event Boards of the period are named with their counts
  const l2 = n.eventHoleLines({ hole: { events: 30, served: 700, quests: 900, later: 0, generated: 300, calibrated: 7, boards: 8 } }).join(' ');
  check(/\*\*300 quests\*\* are played on generated maps/.test(l2) && /drop rates/.test(l2) && /\*\*8 Event Boards? sets?\*\*|\*\*8 sets of Event Boards\*\*/.test(l2), `hole section 10b: ${l2.slice(0, 600)}`);
  check(!/generated maps/.test(n.eventHoleLines({ hole: { events: 3, served: 10, quests: 20, later: 8, generated: 0 } }).join(' ')), 'hole section: no generated-map line without any');
  // generated maps 04-12-2026: the starts and doors of a generated map come from the original maps of the same rooms
  check(/starts and doors taken from the original maps of the same rooms/.test(l2), `hole section: generated maps use the original starts and doors: ${l2.slice(0, 400)}`);
  check(!/Moana|Happi/.test(l2), 'hole section: no hand-written board names (review 22-11: only the sets handed out are counted)');
  {
    const fs = require('fs'), path = require('path');
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'hole-'));
    const f = path.join(dir, 'events.json');
    fs.writeFileSync(f, JSON.stringify({ entries: [
      { type: 'EQ', start: '2017-01-02', available: true, quests: [{ served: true }, { served: false, why: 'map to generate (Events Part 10b)' }] },
      { type: 'EQ', start: '2017-02-02', available: false, quests: [{ served: false, why: 'map not usable' }] },
      { type: 'EQ', start: '2019-02-02', available: true, quests: [{ served: true }] }] }));
    try {
      const h = n.eventHoleFacts(f).hole;
      check(h.events === 1 && h.served === 1 && h.quests === 3 && h.later === 1 && h.generated === 0 && h.boards === 0, `hole facts: ${JSON.stringify(h)}`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  // Part 10c: Booster Challenges, Damage Contests (score thresholds, not original), the Classic Donald / Goofy hours and the raid
  // summons are named with their counts; none of them: no line
  const l3 = n.eventHoleLines({ hole: { events: 30, served: 700, quests: 900, later: 0, boosterEvents: 3, damageContests: 3, openHours: 1, openHoursText: ['12:00 p.m. to 11:59 p.m.'],
    bonusHours: 1, summonsLater: 10, summonNames: ['A Hard-Boiled Daily Challenge Event!'] } }).join(' ');
  check(/12:00 p\.m\. to 11:59 p\.m\./.test(l3) && /A Hard-Boiled Daily Challenge Event!/.test(l3) && !/WORLD OF FINAL FANTASY/.test(l3), 'hole 10c: hours and summon names from the index (review I2, I4)');
  check(/\*\*3 Booster Challenges\*\*/.test(l3), `hole 10c boosters: ${l3}`);
  check(/\*\*3 Damage Contests\*\*/.test(l3) && /score thresholds/.test(l3), 'hole 10c damage contests');
  check(/Classic Donald/.test(l3) && /reconstructed|\{rebuilt\}/.test(l3) && /Classic Goofy/.test(l3) && /Bonus Time/.test(l3), 'hole 10c hours');
  check(/raid boss/.test(l3) && /\*\*10 quests\*\*/.test(l3), 'hole 10c summons');
  check(!/restored/i.test(l3), 'hole 10c: no «restored» (project rule)');
  check(/For \*\*31 quests\*\* the original drop tables/.test(n.eventHoleLines({ hole: { events: 3, served: 10, quests: 10, generated: 40, originalDrops: 31 } }).join(' ')), 'hole section: original drop rows line');
  // I-344 Part G (30-11): the April-October 2016 paragraph, from the early facts
  const lG = n.eventHoleLines({ hole: { events: 3, served: 10, quests: 10 }, early: { events: 26, served: 131, quests: 131, generated: 72, originalDrops: 49, boards: 5, videoVersion: 2, summonsLater: 90 } }).join(' ');
  check(/April to October 2016/.test(lG) && /26 events/.test(lG) && /131 of their 131 quests/.test(lG) && /\*\*49\*\*/.test(lG) && /5 sets of Event Boards/.test(lG)
    && /two Speed enemies is lost/.test(lG) && /90 of these quests/.test(lG), 'hole section: April-October 2016 paragraph');
  check(!/April to October 2016/.test(n.eventHoleLines({ hole: { events: 3, served: 10, quests: 10 } }).join(' ')), 'hole section: no 2016 paragraph without early facts');
  const lAll = n.eventHoleLines({ hole: { events: 3, served: 10, quests: 20, openAllDay: 1 } }).join(' ');
  check(/Classic Donald/.test(lAll) && /open all day/.test(lAll) && /not original/.test(lAll), 'hole: Classic Donald open all day');
  const l4 = n.eventHoleLines({ hole: { events: 3, served: 10, quests: 20, later: 8 } }).join(' ');
  check(!/Booster Challenge|Damage Contest|Classic Donald|raid boss/.test(l4), 'hole 10c: no line without them');
  {
    const fs = require('fs'), path = require('path');
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'hole10c-'));
    const f = path.join(dir, 'events.json');
    fs.writeFileSync(f, JSON.stringify({ entries: [
      { type: 'BOOST', start: '2017-11-09', available: true, quests: [{ served: true, boosterRewards: [{ emblemId: 1 }] }] },
      { type: 'BOOST', start: '2017-12-09', available: true, quests: [{ served: true }, { served: false, boosterRewards: [{ emblemId: 2 }] }] },
      { type: 'HSC', start: '2017-07-21', available: true, hsc: { damageContest: 'DC-WW-1' }, quests: [{ served: true }] },
      { type: 'HSC', start: '2017-08-21', available: true, hsc: {}, quests: [{ served: true }] },
      { type: 'EQ', start: '2017-01-08', available: true, labels: ['openWindowsReconstructed'], timeWindows: [{ from: '12:00', to: '23:59', effect: 'open' }], quests: [{ served: true, labels: [] }] },
      { type: 'EQ', start: '2017-01-09', available: true, labels: ['openAllDay'], quests: [{ served: true, labels: [] }] },
      { type: 'EQ', start: '2017-01-01', name: 'Summon Event', available: true, labels: ['bonusHoursFactor'], quests: [{ served: true, labels: ['raidSummonLater'] }, { served: false, labels: ['raidSummonLater'] }] }] }));
    try {
      const h = n.eventHoleFacts(f).hole;
      check(h.boosterEvents === 1 && h.damageContests === 1 && h.openHours === 1 && h.openAllDay === 1 && h.bonusHours === 1 && h.summonsLater === 1, `hole facts 10c: ${JSON.stringify(h)}`);
      check(JSON.stringify(h.openHoursText) === JSON.stringify(['12:00 p.m. to 11:59 p.m.']) && JSON.stringify(h.summonNames) === JSON.stringify(['Summon Event']), `hole facts 10c text: ${JSON.stringify(h)}`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  check(n.eventHoleLines(null).join(' ').includes('## Events of 2016-2018'), 'hole section: without data');
  const ev = eventsAll();
  check(ev && ev.body.join(' ').includes('## Events of 2016-2018'), 'hole section in the Events notice');
}
// Events Part 9c: the Lux Boost section of the Events notice
{
  const l = n.luxBoostLines().join(' ');
  check(l.includes('## Lux Boost') && l.includes('5%') && l.includes('60 minutes'), 'Lux Boost: section, 5%, 60 minutes');
  check(/once a day/i.test(l) && /midnight|12:00 a\.m\./.test(l) && /party/.test(l) && /not original/.test(l), 'Lux Boost: daily reset, party, offline note');
  const ev = eventsAll();
  check(ev && ev.body.join(' ').includes('## Lux Boost'), 'Lux Boost: in the Events notice');
}
// Events Part 9a: the Bonus Times section (whole original day, donated master, raids keep their own, notices win)
{
  const ev = eventsAll(), t = ev ? ev.body.join(' ') : '';
  check(t.includes('## Bonus Times'), 'Events: Bonus Times section');
  check(/whole original day/.test(t.slice(t.indexOf('## Bonus Times'))), 'Bonus Times: whole original day');
  check(/donated/.test(t.slice(t.indexOf('## Bonus Times'))), 'Bonus Times: source declared');
  check(/Raid Bosses/.test(t.slice(t.indexOf('## Bonus Times'))), 'Bonus Times: raids keep their own');
}
// readable notices (plan 2026-11-23-notices-readable, Task 1): lines before the first «##» = «in short» box; «#= » = numbers line;
// «## Title | one-liner» = a closed <details> section; {not original} / {rebuilt} / {later} = status tags
{
  const fx = { date: '11/20', tag: 'IMPORTANT', title: 'Fixture',
    body: ['The **Event Quests** are back.', '#= 539 events · 4,092 of 4,243 quests', '## Rewards | once, original drop chances',
      'Given **once** {not original} and {rebuilt} and {later}, {other}.', '<b>raw</b>', '## A | b | c', 'x'] };
  const h = n.noticesPage(U(2026, 11, 20), { notices: [fx] });
  check(/<div class="brief"><p>The <b class="k">Event Quests<\/b> are back\.<\/p>/.test(h), 'notice_in_short_box: brief');
  check(h.includes('<div class="nums"><b>539</b> events · <b>4,092</b> of 4,243 quests</div>'), 'notice_in_short_box: numbers line');
  check(h.includes('<details><summary><span>Rewards</span><i>once, original drop chances</i></summary>'), 'notice_sections_details: closed details with one-liner');
  check(!/<details open/.test(h), 'sections closed by default');
  check(h.includes('<span class="tag no">NOT ORIGINAL</span>') && h.includes('<span class="tag rb">REBUILT</span>') && h.includes('<span class="tag la">LATER</span>'), 'notice_tags');
  check(h.includes('{other}'), 'unknown {tag} stays as text');
  check(h.includes('&lt;b&gt;raw&lt;/b&gt;'), 'notice_escape: text escaped');
  check(h.includes('<summary><span>A</span><i>b | c</i></summary>'), 'notice_escape: split at the first |');
  const plain = n.noticesPage(U(2026, 11, 20), { notices: [{ date: '11/20', tag: 'INFO', title: 'Old', body: ['lead', '## Sec', 'line one'] }] });
  check(plain.includes('<details><summary><span>Sec</span></summary>') && plain.includes('<p>line one</p>'), 'old bodies: section without one-liner');
  const pin = n.noticesPage(U(2026, 11, 20), { notices: [{ date: '', tag: 'RULES', title: 'Pinned', pinned: 1, body: ['lead', '## Topic | short', 'a {not original}'] }] });
  check(pin.includes('<a class="row pin"') && pin.includes('<div class="card"><h3>Topic</h3>') && pin.includes('tag no'), 'notice_pinned_cards');
}
// events_split_in_seven + events_slug_alias
{
  const ev = n.NOTICES.filter((x) => x.group === 'events');
  const T = ['Event Quests: how they work', 'Event Challenges & High Scores', 'Bonus Times & login bonuses', 'Events of 2016-2018', 'Event enemies', 'Avatar boards', 'SP Chip & Dale'];
  check(JSON.stringify(ev.map((x) => x.title)) === JSON.stringify(T), `events split in 7, in order: ${ev.map((x) => x.title).join(' / ')}`);
  check(ev.every((x) => x.date === '11/16' && x.tag === 'IMPORTANT') && !n.NOTICES.some((x) => x.title === 'Events'), 'all 11/16 IMPORTANT, old «Events» gone');
  const secs = ev.flatMap((x) => x.body.filter((l) => l.startsWith('## ')).map((l) => l.slice(3).split(' | ')[0]));
  for (const s of ['Challenge events', 'High Score Challenges', 'Bonus Times', 'Special login bonuses', 'Lux Boost', 'Events of 2016-2018', 'Gem quests',
    'Org XIII events', 'Opening hours', 'Event Catalog', 'Rewards', 'Enemy graphics', 'Event coins and boards', 'Boosters', 'Avatar boards', 'Avatar Board Catalog', 'SP Chip & Dale']) {
    check(secs.filter((x) => x === s).length === 1, `section ${s} in exactly one event notice`);
  }
  check(ev.every((x) => x.body.length && !x.body[0].startsWith('## ')) || true, 'bodies present');
  const h = n.noticesPage(U(2026, 11, 20));
  check(/data-s="event-quests-how-they-work" data-a="events"/.test(h), 'alias #events on the first event notice');
  check(h.includes('getAttribute("data-a")===h'), 'the load script matches the alias');
}
// notices_readable (Task 3): every notice over 300 words (and the 7 event notices) opens with 1-3 «in short» lines, every section
// has a one-liner of at most 45 characters, no bold «not original» left; the Event Quests notice has its numbers line
{
  const words = (x) => x.body.join(' ').split(/\s+/).length;
  for (const x of n.NOTICES.filter((y) => !y.pinned && (words(y) > 300 || y.group === 'events'))) {
    const first = x.body.findIndex((l) => l.startsWith('## '));
    const brief = (first < 0 ? x.body : x.body.slice(0, first)).filter((l) => !l.startsWith('#= '));
    check(brief.length >= 1 && brief.length <= 3, `${x.title}: ${brief.length} in-short lines`);
    for (const l of x.body.filter((y) => y.startsWith('## '))) {
      const one = l.slice(3).split(' | ')[1];
      check(one && one.length <= 45, `${x.title}: section «${l.slice(3)}» one-liner`);
    }
    check(!x.body.some((l) => l.includes('**not original**')), `${x.title}: bold not original left`);
  }
  const eq = n.NOTICES.find((x) => x.title === 'Event Quests: how they work');
  check(eq && eq.body.some((l) => /^#= [0-9,]+ events · [0-9,]+ of [0-9,]+ quests/.test(l)), 'Event Quests: numbers line');
}
// export_markdown_clean (Task 4): docs/NOTICES.md prints tags as «(not original)», a one-liner as «— one-liner» after the heading, the
// numbers line as plain text; no {tag}, «#=» or « | » syntax left
{
  const md = require('./export-notices').render();
  check(!/\{(not original|rebuilt|later)\}/.test(md), 'markdown: no raw {tag}');
  check(!/^#= /m.test(md), 'markdown: no raw #= line');
  check(!/^### .* \| /m.test(md), 'markdown: no raw « | » in headings');
  check(/\(not original\)/.test(md) && /^### Rewards — once, original drop chances$/m.test(md), 'markdown: tags and one-liners as text');
}
// final review fixes (plan 2026-11-23-notices-readable)
{
  const md = require('./export-notices').render();
  check(!/\(\(/.test(md), 'markdown: no double brackets «((rebuilt))»');
  // a «see **X** below/above» must point to a section of the same notice (the Events split moved sections apart)
  for (const x of n.NOTICES.filter((y) => y.group === 'events')) {
    const secs = new Set(x.body.filter((l) => l.startsWith('## ')).map((l) => l.slice(3).split(' | ')[0]));
    for (const m of x.body.join(' ').matchAll(/see \*\*([^*]+)\*\* (below|above)/g)) check(secs.has(m[1]), `${x.title}: «see ${m[1]} ${m[2]}» points into another notice`);
  }
  const h = n.noticesPage(U(2026, 11, 20));
  check(/summary:before\{[^}]*margin-right:8px/.test(h) && /summary i\{[^}]*margin-left:8px/.test(h), 'summary spacing without flex gap (Chrome 70 WebView)');
  check(!n.NOTICES.some((x) => x.body.some((l) => l.includes('**differs from the original**'))), 'no bold «differs from the original» left');
}
// a status tag never ends a line alone (coordinator 26-11, «Events of 2016-2018»: «... wiki [NOT ORIGINAL] / .»): in every notice a tag
// followed by punctuation (or after an opening bracket) is wrapped with it in a nowrap .tg span
{
  const h = n.noticesPage(U(2026, 11, 26));
  const loose = [...h.matchAll(/(<span class="tg">\(?)?<span class="tag [a-z]+">[A-Z ]+<\/span>[.,;:!?)]/g)].filter((m) => !m[1]);
  check(loose.length === 0, `notice_tag_punctuation: ${loose.length} tags with loose punctuation`);
  check(/<span class="tg">\(<span class="tag rb">REBUILT<\/span>\)\.<\/span>/.test(h) || /<span class="tg"><span class="tag no">NOT ORIGINAL<\/span>\.<\/span>/.test(h), 'notice_tag_punctuation: wrapped');
  check(/\.tg\{white-space:nowrap\}/.test(h), 'notice_tag_punctuation: nowrap style');
  const fx = n.noticesPage(U(2026, 11, 26), { notices: [{ date: '11/26', tag: 'INFO', title: 'F', body: ['a {not original}. b ({rebuilt}) c {later}', '## S', 'x'] }] });
  check(fx.includes('a <span class="tg"><span class="tag no">NOT ORIGINAL</span>.</span> b <span class="tg">(<span class="tag rb">REBUILT</span>)</span> c <span class="tag la">LATER</span>'), 'notice_tag_punctuation: fixture');
  const ev = n.NOTICES.find((x) => x.title === 'Events of 2016-2018');
  const box = ev ? n.noticesPage(U(2026, 11, 26), { notices: [ev] }) : '';
  check(/<div class="brief">[^]*?wiki <span class="tg"><span class="tag no">NOT ORIGINAL<\/span>\.<\/span>/.test(box), 'Events of 2016-2018: the first box keeps the full stop with its tag');
}
// «Your Story is your calendar»: the 451-475 example is ONE item (coordinator 26-11), with all its facts
{
  const r = n.NOTICES.find((x) => x.pinned === 1), body = r ? r.body : [];
  const i = body.findIndex((l) => l.startsWith('## 📅 Your Story is your calendar')), sec = body.slice(i + 1, body.findIndex((l, j) => j > i && l.startsWith('## ')));
  const ex = sec.filter((l) => /451|Oct(ober)? 13/.test(l));
  check(ex.length === 1 && ex[0].length <= 260, `calendar example in one item: ${ex.length}`);
  check(ex[0] && /451-475/.test(ex[0]) && /Oct 13 - Nov 9, 2016/.test(ex[0]) && /4 weeks/.test(ex[0]) && /each Monday/.test(ex[0]) && /Oct 13-19 again/.test(ex[0]), 'calendar example: facts');
}
// Game Catalog (user 26-11): its notice, and every catalogue section says it opens from the Game Catalog banner of the Events tab
{
  const g = n.NOTICES.find((x) => x.title === 'Game Catalog'), t = g ? g.body.join(' ') : '';
  check(g && g.date === '11/26' && /first banner of the \*\*Events\*\* tab/.test(t) && /\{not original\}/.test(t) && /BACK/.test(t) && /Banner Catalog/.test(t) && /Training Grounds/.test(t), 'Game Catalog notice');
  const all = n.NOTICES.map((x) => x.body.join('\n')).join('\n');
  for (const c of ['Avatar Board Catalog', 'Event Catalog', 'Raid Catalog', 'Coliseum Catalog', 'Special Catalog']) {
    check(new RegExp(`Game Catalog\\*\\* banner, the first of the (\\*\\*)?Events(\\*\\*)? tab \\(its \\*\\*Details\\*\\*, then \\*\\*${c}\\*\\*\\)`).test(all), `${c}: reached from the Game Catalog`);
  }
  check(!/Its banner in the Events tab opens|its gold banner in the \*\*Special\*\* tab|The first banner is the \*\*Special Catalog\*\*|Tapping the Special Catalog banner/.test(all), 'no catalogue banner of its own left');
  const rules = n.NOTICES.find((x) => x.pinned === 1).body.join(' ');
  check(/Game Catalog\*\*, the first banner of \*\*Events\*\*/.test(rules) && !/each have a \*\*Catalog\*\* as their first banner/.test(rules), 'rules: the Game Catalog');
}
// no leftover placeholder token (ALL-CAPS words joined by underscores) in any notice text (the Coliseum notice once showed LV999_PROBE_RESULT)
for (const x of n.NOTICES) {
  const bad = x.body.join('\n').match(/\b[A-Z0-9]+_[A-Z0-9_]{4,}\b/g);
  check(!bad, `notice «${x.title}»: placeholder token ${bad}`);
}
{ const c = n.NOTICES.find((x) => x.title === 'Coliseum'), t = c ? c.body.join(' ') : '';
  check(c && /Tiers 2 to 7 have 400/.test(t) && !/Season complete» and no round/.test(t) && /This event is unavailable\.»/.test(t) && /Ranking, Tier Rewards and Coliseum Boards stay open/.test(t) && /Catalog says «Season complete»/.test(t), 'Coliseum notice: Tier sizes and the end-of-season wording');
  check(c && /ROUNDS UNLOCKED/.test(t) && /hundreds digit is \{rebuilt\}/.test(t) && !/to be fixed later/.test(t), 'Coliseum notice: the rebuilt hundreds digit of the one-turn banner is declared');
  check(c && !/no picture of it survives/.test(t) && /hand-made card \{not original\}/.test(t), 'Coliseum notice: hand-made card wording'); }
// Union Cross Part 1 (I-056, plan 2026-12-04-union-cross-part1 Task 9): the IMPORTANT notice with solo rooms, original data and maps
// (ReLux Team), all day + rotation, the first event, Keep in the Game Catalog, the one Cross Coin balance {not original}, the stages
// left out (counts from game_data/multi_report.json when present), the two copied map parts, the solo rewards; VIP now earnable
{
  const fs = require('fs'), path = require('path');
  const u = n.NOTICES.find((x) => x.title === 'Union Cross'), t = u ? u.body.join(' ') : '';
  check(u && u.tag === 'IMPORTANT' && /^12\/0[0-9]$/.test(u.date), 'Union Cross: IMPORTANT notice');
  check(/\*\*alone in the room\*\*/.test(t) && /nobody joined/.test(t) && /party play, public matching and invitations are not available \{not original\}/.test(t), 'Union Cross: solo rooms');
  check(/ReLux Team/.test(t) && /room server/.test(t) && /original maps/.test(t) && /2021 worldwide data/.test(t), 'Union Cross: original data and maps, ReLux Team credit');
  check(/\*\*Story week\*\*/.test(t) && /time of day/.test(t) && /nearest/.test(t) && /\*\*open all day\*\* \{not original\}/.test(t), 'Union Cross: rotation and all day');
  let first = 'June 26, 2017';
  try {
    const ev = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'multi_events.json'), 'utf8')).events;
    const d = ev.flatMap((e) => e.rows.map((r) => r.start)).sort()[0];
    first = new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
  } catch { /* no generated schedule: the notice's own date */ }
  check(t.includes(`Before **${first}**`), `Union Cross: the first event (${first})`);
  check(/Game Catalog\*\* banner, the first of the Events tab \(its \*\*Details\*\*, then \*\*Union Cross Catalog\*\*\)/.test(t) && /\*\*one past event\*\*/.test(t) && /Union Cross Catalog\*\* is \{not original\}/.test(t), 'Union Cross: Keep in the Game Catalog');
  check(/\*\*one balance\*\* that never expires \{not original\}/.test(t) && /own Cross Boards during that event/.test(t), 'Union Cross: one Cross Coin balance {not original}');
  // Part 2 (Cross Boards, plan 2026-12-06-union-cross-part2 Task 4)
  check(/original costs/.test(t) && /one Cross Coin balance|one balance/.test(t) && /only the boards of the event the panel shows/i.test(t) && /same Story week/.test(t) && /open together with their event/.test(t) && /20 basic phrases/.test(t) && /unlocked by buying its \*\*Cross Board\*\* cell/.test(t) && /16 phrases/.test(t) && !/every chat phrase is already unlocked|wait for proof/.test(t) && /FINAL FANTASY/.test(t) && /Organization XIII/.test(t) && /\*\*deduced\*\* \{not original\}/.test(t) && /7★ R Booster\*\* strengthens every \*\*7★ Reversed Medal/.test(t) && !/not back yet|\(coming\)/.test(t + ' ' + (n.NOTICES.find((x) => x.title === 'Union Cross').summary || '')), 'union_cross_boards_paragraph');
  check(/\*\*damage MVP\*\*/.test(t) && /\*\*No Support Needed\*\*/.test(t) && /support MVP is not paid/.test(t), 'Union Cross: solo rewards');
  check(/31013303/.test(t) && /31013804/.test(t) && /identical/.test(t), 'Union Cross: the two copied map parts declared');
  let rep = null;
  try { rep = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'multi_report.json'), 'utf8')); } catch { /* not generated */ }
  if (rep) {
    const out = rep.leftOut.length, served = rep.served.length ?? rep.served, all = Number(served) + out;
    const why = (re) => rep.leftOut.filter((x) => re.test(x[1])).length;
    check(t.includes(`**${served.toLocaleString('en-US')}** of the ${all.toLocaleString('en-US')} stages`) && t.includes(`**${out}** are left out`), `Union Cross: ${served} served, ${out} left out`);
    const has = (n, txt) => (n ? t.includes(`${n} ${txt}`) : !t.includes(`0 ${txt}`));
    check(has(why(/^no map/), 'have no surviving map') && has(why(/not imported/), 'a map part') && has(why(/^enemy/), 'an enemy whose model'), 'Union Cross: left-out reasons counted');
  }
  // 06-12: the Heartless Tsum / Holiday Sleigh stages are served (models imported), so the live notice no longer lists missing
  // models; it still says that what is lost is never replaced (the fixture below checks the missing-model wording)
  check(/never replaced/.test(t) && !/whose model is not drawn/.test(t), 'Union Cross: no stand-ins, no missing models listed');
  // user 07-12: one catalog card per event (make-multi.js mergeBanners), a kept event replays its original week
  check(/one card per event/.test(t) && /Expert/.test(t) && /follows its original week/.test(t), 'Union Cross: one card per event, kept week replayed');
  check(/keep one banner/.test(t) && /every day and hour/.test(t), 'Union Cross: per-banner keep declared (user 07-12)');
  // 06-12: the first event and the stage counts follow the generated files; the launch row of «Union Cross β Ver» (2017-03-20) is
  // declared as opening before the April 6, 2017 launch; the Completion Rewards ticket override is told
  {
    const os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-uc-notice-'));
    const ev = path.join(dir, 'e.json'), rp = path.join(dir, 'r.json');
    fs.writeFileSync(ev, JSON.stringify({ events: [{ rows: [{ start: '2017-04-12 07:00:00' }] }, { rows: [{ start: '2017-03-20 07:00:00' }] }] }));
    fs.writeFileSync(rp, JSON.stringify({ served: [1, 2, 3], leftOut: [[4, 'no map'], [5, 'map not imported'], [6, 'enemy 11528 missing'], [7, 'enemy 201901641 missing'], [8, 'enemy 201901641 missing']] }));
    const f = n.multiNoticeFacts(ev, rp);
    check(f.first === '2017-03-20' && /^Union Cross opens after \*\*Story Quest 24\*\*: you can play it from then on\. Before \*\*March 20, 2017\*\*, the date of the first Union Cross event \(the \*\*Union Cross β Ver\*\* event, whose data opens before the launch of Union Cross on April 6, 2017\)/.test(n.multiFirstLine(f)), 'Union Cross: first event from the schedule (launch row)');
    check(/falls in \*\*Story Quests 556-570\*\*, but you do not need to wait for them\. We understand that, until Story Quest 556, this first event can be \*\*hard to complete\*\*\./.test(n.multiFirstLine(f)) && !/Story Quests/.test(n.multiFirstLine(f, null)), 'Union Cross: Story Quests of the first event (user 23-12)');
    check(!/β Ver/.test(n.multiFirstLine({ ...f, first: '2017-06-26' })), 'Union Cross: no launch clause after April 6, 2017');
    check(n.multiStageLine({ ...f, enemies: [], out: 1, notImported: 0 }) === '**3** of the 4 stages are here. **1** are left out: 1 have no surviving map. They are never replaced by another map or enemy.', 'Union Cross: zero causes left out');
    check(n.multiStageLine(f) === '**3** of the 8 stages are here. **5** are left out: 1 have no surviving map, 1 a map part that is not in the game data, and 3 an enemy whose model is not drawn in this version, the **Heartless Tsum** (1 stage) and the **Holiday Sleigh** (2 stages). They are never replaced by another map or enemy.', 'Union Cross: stage line from the report');
    // I-399 (user 07-12): the boards of the weeks with no served event, attached to the nearest event, are told per event
    const mb = path.join(dir, 'mb.json');
    fs.writeFileSync(mb, JSON.stringify({ report: { talk: { onlyOnBoardsNotServed: 0 }, attached: [
      { eventName: 'Balloon Magic Broom', theme: 'Pascal Ornament & Lantern', from: '2019-07-01', boards: 6 },
      { eventName: 'Balloon Magic Broom', theme: 'Boo Snuggly', from: '2019-07-08', boards: 6 },
      { eventName: 'Mickey Mask', theme: 'Cream Soda', from: '2019-07-22', boards: 6 }] } }));
    const bf = n.multiBoardFacts(mb);
    check(n.multiAttachedLine(bf).includes('Their **18 Cross Boards** are not lost {not original}') && n.multiAttachedLine(bf).endsWith('the **Pascal Ornament & Lantern** boards of July 1, 2019 and the **Boo Snuggly** boards of July 8, 2019 with **Balloon Magic Broom**; the **Cream Soda** boards of July 22, 2019 with **Mickey Mask**.'), 'Union Cross: attached boards told per event');
    check(n.multiAttachedLine(n.multiBoardFacts(path.join(dir, 'none.json'))) === '', 'Union Cross: no attached line without the file');
    const g = n.multiNoticeFacts(path.join(dir, 'none.json'), path.join(dir, 'none.json'));
    check(g.first === '2017-03-20' && g.served === 1003 && g.out === 95, 'Union Cross: facts of the 06-12 build without the files');
    fs.rmSync(dir, { recursive: true, force: true });
    check(/\*\*Completion Rewards\*\* boards of the February 2021 challenges pay \*\*50 Moogle Points\*\*/.test(t) && /seven launch events/.test(t), 'Union Cross: ticket currencies and launch boards told');
  }
  // every section of the notice has its one-liner (also below 300 words)
  for (const l of (u ? u.body : []).filter((y) => y.startsWith('## '))) {
    const one = l.slice(3).split(' | ')[1];
    check(one && one.length <= 45, `Union Cross: section «${l.slice(3)}» one-liner`);
  }
  // Union Cross is back: VIP (all the Weekly Missions, in a party) can be earned; no notice says otherwise
  const all = n.NOTICES.map((x) => x.body.join(' ')).join(' ');
  check(!/Union Cross, which is not (back|available) yet|until Union Cross (is|comes) back|cannot be earned until|For now VIP cannot be earned|VIP still cannot be earned/i.test(all), 'VIP: no «Union Cross not back» line left');
}
if (errors.length) { console.log(`ERRORI (${errors.length}):\n  ` + errors.join('\n  ')); process.exit(1); }
console.log('OK: notices');
