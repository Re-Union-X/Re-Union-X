// Beginner's Guide (home button, I-192). User 09-12: our own guide with the topics of the original one («KHUχ Beginner's Guide!»,
// March 2019, opened by the home button since Ver. 3.3.0), and it must be nice to look at, inviting and simple for a new player:
// a welcome with the heroes' Medal art, 4 big «first steps» cards, a grid of «things to do» tiles with real banners of the game,
// each opening a short page (3-4 lines) with a fixed BACK. Pictures: game_data images already served to the other pages,
// through GET /web/beginner/img/<key>.png (IMAGES, a whitelist). Our wording; the details of each rule live in the Notices.
'use strict';
const path = require('path');
const { PHONE_MQ } = require('./phone-css');

const GAME_DATA = path.join(__dirname, 'game_data');
// key -> game_data file (only these are served)
const IMAGES = {
  sora: 'medal_img/300843-l.png', donald: 'medal_img/301148-l.png', goofy: 'medal_img/301150-l.png',
  kairi: 'medal_img/301173-l.png', mickey: 'medal_img/300746-l.png', xion: 'medal_img/301245-l.png', roxas: 'medal_img/300950-l.png', riku: 'medal_img/301165-l.png', aqua: 'medal_img/300615-l.png',
  shop: 'gacha_img/10400.png', special: 'special_img/7001.png', raid: 'raid_img/8162.png', event: 'event_img/20001.png',
  union: 'multi_img/984TNLrJX.png', coliseum: 'colosseum_img/1100.png',
  moogle: 'guide_img/moogle_shop.jpg',
};
const TILE_ART = { battle: 't5', boards: 't16' };
// one accent per tile (frame and title band), so the tiles are told apart at a glance (user 09-12)
const RAINBOW = 'linear-gradient(90deg,#e0405a,#f0a020,#f2d23a,#2fb36b,#2f86d6,#7a3fb8)';
const TILE_COLOR = { battle: '#2f9e57', shop: RAINBOW, special: '#7a3fb8', event: '#27b39a', raid: '#c0281f', union: '#4b4fb8',
  coliseum: '#2a6fc0', boards: '#d8a030', moogle: '#ef7f92' }; // the Game Catalog banners' colours; Shop = Banner Catalog gold // tiles without a banner: a tutorial picture
// the original tutorial pictures of the game (img/tutorial, 2016): t<N> -> game_data/guide_img/tutorial_<N>.jpg
// (recon/tools/make_guide_images.py NUMBERS)
const TUTORIALS = [1, 2, 5, 6, 8, 10, 11, 14, 15, 16, 18, 20, 21, 23, 24, 29, 31, 40, 42, 43, 46];
const imageFile = (key) => {
  if (Object.prototype.hasOwnProperty.call(IMAGES, key)) return path.join(GAME_DATA, IMAGES[key]);
  const m = /^t(\d+)$/.exec(key);
  return m && TUTORIALS.includes(Number(m[1])) ? path.join(GAME_DATA, 'guide_img', `tutorial_${m[1]}.jpg`) : null;
};

// first steps: big numbered cards (art = a Medal picture)
const STEPS = [
  { id: 'story', art: 'sora', title: 'Play the Story', short: 'Your adventure starts here', pics: [6, 8], lines: [
    'Tap **Quests › Story** and clear the quests in order.',
    'Every few quests you earn **Jewels**, new **Keyblades** and new features.',
    'The game relives its own history: the further you go in the Story, the **newer** the Medals, events and raids you meet, as they came out in the original game from 2016 to 2021.',
    'Each real week a new week of that history begins, with its own deals and events.'] },
  { id: 'deck', art: 'kairi', title: 'Set up your Medals', short: 'Pick the right Medals', pics: [10, 14, 42], lines: [
    '**Power** beats Speed, **Speed** beats Magic, **Magic** beats Power: use the Medals that beat your enemy.',
    'Your **Keyblade** holds 5 Medals: open **MENU › Equipment**.',
    'A Medal of the same attribute as its slot gets a **bonus**.',
    'Tap **Optimize** and the game picks the best Medals for you.'] },
  { id: 'power', art: 'riku', title: 'Power up', short: 'Make your Medals stronger', pics: [15, 29, 23, 18], lines: [
    'In **Medal List › Level Up**, fuse Medals into the one you use most.',
    'A copy of the **same Medal** makes its Special Attack stronger and gives it a **trait**.',
    '**Evolve** a Medal to its next rarity.',
    'Level up your **Keyblade** with Gems to make every slot stronger.'] },
  { id: 'jewels', art: 'aqua', title: 'Earn Jewels', short: 'And draw new Medals', pics: [31, 40], lines: [
    'Jewels come from the Story, the **missions** (the scroll under your avatar), the **Login Bonus** and your **Presents**.',
    'Spend them in the **Shop** to draw new Medals.',
    'Nothing is sold here: every Jewel is earned by playing.'] },
];

// things to do: banner tiles
const TILES = [
  { id: 'battle', img: 'battle', title: 'Battle basics', pics: [2, 5, 43], lines: ['Tap a Medal to attack the enemy you choose.', 'Swipe a Medal up for its **Special Attack**: it uses the gauges on the top left.', 'Defeat every enemy in 1 turn for a **1 Turn Triumph**.'] },
  { id: 'shop', img: 'shop', title: 'Shop', pics: [40], lines: ['Draw new Medals with Jewels or tickets.', '**Free Deals** give a free draw every day.',
    'Each ticket works **only in its own Deals**: a Draw Ticket does not pay for a Holiday Draw Tickets Deal.', '**Draw Points** come from selling Medals, from **Story Quest 895**.',
    'How to get each ticket: **Shop › Banner Catalog › Your tickets**, then tap a ticket.'] },
  { id: 'special', img: 'special', title: 'Special quests', lines: ['Daily quests for EXP, Evolve and Cost Medals, Munny and Keyblade materials.', 'A different quest every weekday.'] },
  { id: 'event', img: 'event', title: 'Events', lines: ['Limited quests with their own boards and rewards.', 'Event Coins never expire: spend them on the Event Boards.'] },
  { id: 'raid', img: 'raid', title: 'Raid Bosses', pics: [11, 20, 21], lines: ['Raid quests make **Raid Bosses** appear.', 'Defeat them for lots of **Lux** and Raid Board rewards.'] },
  { id: 'union', img: 'union', title: 'Union Cross', lines: ['The Union Cross events of the original game, with their bosses and maps.', 'Here you play them **on your own**: there are no other players on this server.', 'Earn **Cross Coins** for the Cross Boards; they count for the **Weekly Missions**.'] },
  { id: 'coliseum', img: 'coliseum', title: 'Coliseum', pics: [24], lines: ['Climb the seasons of the Coliseum with your best Medals.', 'Win Coliseum Coins and rewards.'] },
  { id: 'boards', img: 'boards', title: 'Avatar Boards', pics: [16], lines: ['Spend **Avatar Coins** (from level ups and events) on the boards.', 'Unlock avatar parts to dress your character, and more rewards.'] },
  { id: 'moogle', img: 'moogle', title: 'Moogle Shop', lines: ['Gems, Medals and traits for Jewels.', 'It opens after **story quest 881**, as in the original game.'] },
];

// good to know: short facts
const FACTS = [
  { art: 'mickey', color: '#e0405a', title: 'VIP', text: 'Complete **all the Weekly Missions** of a week: you get VIP for that week and the next one (VIP Draws and VIP offers).' },
  { art: 'roxas', color: '#2fb36b', title: 'Weekly Missions', text: 'First create a party in **Other › Party**: you are its only member, and your missions count there.' },
  { art: 'xion', color: '#8a3fc4', title: 'Notices', text: 'Every rule that differs from the original game is in the Notices: **MENU** (top right) **› Other › Notices**.' },
];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
// ?v=: a version from the picture list, so the WebView's cache (max-age) never keeps an old picture under the same name
const IMG_V = require('crypto').createHash('sha1').update(JSON.stringify([IMAGES, TUTORIALS])).digest('hex').slice(0, 8);
const img = (key) => { const k = TILE_ART[key] || key; return `/web/beginner/img/${k}.${/^t\d+$/.test(k) || /\.jpg$/.test(IMAGES[k] || '') ? 'jpg' : 'png'}?v=${IMG_V}`; };

function guidePage() {
  const pages = [...STEPS.map((s) => ({ ...s, pic: s.art, round: true })), ...TILES.map((t) => ({ ...t, pic: t.img }))];
  const steps = STEPS.map((s, i) => `<a class="step" href="#" onclick="go('${s.id}');return false"><span class="num">${i + 1}</span>`
    + `<img src="${img(s.art)}" alt=""><b>${esc(s.title)}</b><i>${esc(s.short)}</i></a>`).join('');
  const tiles = TILES.map((t) => `<a class="tile" style="--c:${TILE_COLOR[t.id] || '#3c79bd'}" href="#" onclick="go('${t.id}');return false"><img src="${img(t.img)}" alt=""><b>${esc(t.title)}</b></a>`).join('');
  const facts = FACTS.map((f) => `<div class="fact" style="--c:${f.color}"><img src="${img(f.art)}" alt=""><div><b>${esc(f.title)}</b>`
    + `<span>${rich(f.text)}</span></div></div>`).join('');
  // every page the same (user 09-12): a title band in the section's colour, the lines, then the pictures (the tutorial ones;
  // a tile without them shows its banner there); never one picture twice
  const STEP_COLOR = '#2f86d6';
  const detail = pages.map((p) => {
    const pics = (p.pics || []).length ? p.pics.map((n) => 't' + n).filter((k) => k !== TILE_ART[p.pic]) : p.round ? [] : [p.pic];
    return `<div class="page" id="p-${p.id}"><h2 class="band" style="--c:${p.round ? STEP_COLOR : TILE_COLOR[p.id] || STEP_COLOR}">${esc(p.title)}</h2>`
      + `<ul>${p.lines.map((l) => `<li>${rich(l)}</li>`).join('')}</ul>`
      + (pics.length ? `<div class="pics${pics.length === 1 ? ' one' : ''}">${pics.map((k) => `<img src="${img(k)}" alt="">`).join('')}</div>` : '')
      + '<a class="back" href="#" onclick="go();return false">BACK</a></div>';
  }).join('');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>*{box-sizing:border-box}body{margin:0;font:18px sans-serif;color:#fff;letter-spacing:.2px;'
    + 'background:radial-gradient(circle at 50% -10%,#2c6fb8 0,#123a6b 45%,#0a1f3d 100%) fixed}'
    + 'a{color:inherit;text-decoration:none}.wrap{max-width:1100px;margin:0 auto;padding:18px 20px 30px}'
    + '.hero{position:relative;display:flex;align-items:center;gap:16px;padding:18px 22px;border-radius:18px;'
    + 'background:linear-gradient(135deg,#ffcf5a 0,#ff9a3c 55%,#e9606b 100%);box-shadow:0 6px 18px rgba(0,0,0,.35);overflow:hidden}'
    + '.hero .txt{flex:1;color:#3a1600}.hero h1{margin:0 0 6px;font-size:30px;color:#123a7a;text-shadow:0 1px 0 rgba(255,255,255,.7),0 0 8px rgba(255,255,255,.45)}'
    + '.hero p{margin:0;font-size:18px;line-height:1.45;color:#4a1d02}.trio{display:flex;flex:none}'
    + '.trio img{width:118px;height:118px;margin-left:-26px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.35))}.trio img:first-child{margin-left:0}'
    + 'h3{margin:26px 4px 12px;font-size:22px;color:#ffe27a;text-shadow:0 2px 0 rgba(0,0,0,.35)}'
    + '.steps{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}'
    + '.step{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;padding:14px 10px 16px;'
    + 'border-radius:16px;background:linear-gradient(180deg,#2f86d6,#1b4f93);border:2px solid #7fc4ff;box-shadow:0 4px 10px rgba(0,0,0,.35)}'
    + '.step:active,.tile:active{transform:scale(.97)}.step img{width:96px;height:96px;margin:4px 0 6px}'
    + '.step b{font-size:19px}.step i{font-style:normal;font-size:15px;color:#cfe6ff;margin-top:4px}'
    + '.num{position:absolute;left:10px;top:10px;width:34px;height:34px;border-radius:50%;background:#ffcf5a;color:#5a2a00;'
    + 'font-weight:bold;font-size:20px;line-height:34px;box-shadow:0 2px 0 #b5481f}'
    + '.tiles{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}.tile{display:block;border-radius:14px;overflow:hidden;'
    + 'border:3px solid transparent;background:linear-gradient(#0d2a52,#0d2a52) padding-box,var(--c) border-box;box-shadow:0 4px 10px rgba(0,0,0,.35)}.tile img{display:block;width:100%;aspect-ratio:640/140;object-fit:cover}'
    + '.tile b{display:block;padding:8px 14px;font-size:19px;background:var(--c);text-shadow:0 1px 2px rgba(0,0,0,.5)}'
    + '.pics{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-top:16px}.pics img{width:100%;border-radius:12px;border:2px solid #3c79bd;box-shadow:0 4px 10px rgba(0,0,0,.35)}'
    + '.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.fact{display:flex;flex-direction:column;align-items:center;text-align:center;'
    + 'padding:14px 14px 16px;border-radius:16px;background:linear-gradient(180deg,var(--c),#0d2a52 70%);border:2px solid var(--c);'
    + 'box-shadow:0 4px 10px rgba(0,0,0,.35);line-height:1.45}.fact img{width:92px;height:92px;margin-bottom:6px;filter:drop-shadow(0 3px 5px rgba(0,0,0,.4))}'
    + '.fact div>b{display:block;font-size:20px;margin-bottom:6px;color:#fff}.fact span{font-size:16px;color:#e8f1ff}'
    + '.fact span b,li b{color:#ffcf5a;width:auto}'
    + '.page{display:none;padding:18px 22px 110px;max-width:900px;margin:0 auto}'
    + '.band{margin:0 0 6px;padding:12px 20px;border-radius:14px;font-size:26px;color:#fff;background:var(--c);'
    + 'border:2px solid rgba(255,255,255,.35);box-shadow:0 4px 10px rgba(0,0,0,.35);text-shadow:0 2px 3px rgba(0,0,0,.45)}'
    + 'ul{list-style:none;margin:0;padding:0}.pics.one{grid-template-columns:1fr}.pics.one img{max-width:640px}'
    + 'li{position:relative;margin:12px 0;padding:14px 16px 14px 52px;border-radius:12px;background:rgba(13,42,82,.85);line-height:1.5}'
    + 'li:before{content:"";position:absolute;left:18px;top:21px;width:16px;height:16px;border-radius:50%;background:#ffcf5a;box-shadow:0 0 0 4px rgba(255,207,90,.25)}'
    + '.back{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);padding:12px 60px;border-radius:30px;font-weight:bold;font-size:20px;'
    + 'background:linear-gradient(180deg,#4aa3ff,#1f5fbf);border:2px solid #bfe2ff;box-shadow:0 4px 10px rgba(0,0,0,.45)}'
    // phone (user 09-12: too big on a small screen), in <style data-phone> (phone-css.js withPhone then adds nothing): the landscape frame (~640 x 320, phone-css.js PHONE_MQ) keeps the desktop
    // grids with smaller pictures, text and spacing, like the catalogs; the one-column rule below is only for tall narrow frames
    + '</style><style data-phone>' + `@media ${PHONE_MQ}{` + 'body{font-size:13px}.wrap{padding:8px 12px 16px}.hero{padding:8px 14px;gap:10px;border-radius:12px}'
    + '.hero h1{font-size:19px;margin:0 0 3px}.hero p{font-size:12px;line-height:1.35}.trio img{width:58px;height:58px;margin-left:-14px}'
    + 'h3{margin:10px 4px 6px;font-size:15px}.steps,.tiles,.facts{gap:8px}.tiles{grid-template-columns:repeat(3,1fr)}.step{padding:6px 6px 8px;border-radius:10px}'
    + '.step img{width:46px;height:46px;margin:2px 0 3px}.step b{font-size:13px}.step i{font-size:11px;margin-top:2px}'
    + '.num{left:6px;top:6px;width:22px;height:22px;font-size:13px;line-height:22px}.tile{border-width:2px;border-radius:10px}'
    + '.tile b{padding:4px 10px;font-size:13px}.fact{padding:7px 8px 9px;border-radius:10px;line-height:1.35}.fact img{width:44px;height:44px;margin-bottom:3px}'
    + '.fact div>b{font-size:14px;margin-bottom:3px}.fact span{font-size:12px}'
    + '.page{padding:8px 14px 60px}.band{padding:6px 14px;font-size:17px;border-radius:10px}'
    + 'li{margin:6px 0;padding:7px 10px 7px 32px;font-size:13px;line-height:1.4;border-radius:8px}li:before{left:11px;top:12px;width:10px;height:10px;box-shadow:0 0 0 3px rgba(255,207,90,.25)}'
    + '.pics{gap:8px;margin:8px auto 0;max-width:520px}.pics.one img{max-width:380px}.pics img{border-radius:8px}'
    + '.back{bottom:8px;padding:6px 36px;font-size:14px}}</style><style>'
    + '@media (max-width:760px) and (min-height:481px){.steps{grid-template-columns:repeat(2,1fr)}.tiles{grid-template-columns:1fr}.trio img{width:84px;height:84px}'
    + '.hero{flex-direction:column;text-align:center}.facts{grid-template-columns:1fr}}</style></head><body>'
    + '<div class="wrap" id="home"><div class="hero"><div class="txt"><h1>Welcome, Keyblade wielder!</h1>'
    + '<p>Re-Union X brings back <b>Kingdom Hearts Union &chi;[Cross]</b>: play it offline, at your own pace. Here is all you need to start.</p></div>'
    + `<div class="trio"><img src="${img('sora')}" alt=""><img src="${img('donald')}" alt=""><img src="${img('goofy')}" alt=""></div></div>`
    + `<h3>First steps</h3><div class="steps">${steps}</div><h3>Things to do</h3><div class="tiles">${tiles}</div>`
    + `<h3>Good to know</h3><div class="facts">${facts}</div></div>${detail}`
    + '<script>var Y=0;function go(id){if(id)Y=window.scrollY;document.getElementById("home").style.display=id?"none":"";'
    + 'var ps=document.querySelectorAll(".page");for(var i=0;i<ps.length;i++)ps[i].style.display=ps[i].id==="p-"+id?"block":"none";'
    + 'window.scrollTo(0,id?0:Y)}</script>' // BACK returns to the place the player left (user 09-12)
    + '</body></html>';
}

module.exports = { guidePage, imageFile, IMAGES, TUTORIALS, STEPS, TILES };
