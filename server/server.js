'use strict';
/**
 * Server privato KHUX - fase B.
 *
 * Obiettivo di questa fase: rispondere al bootstrap e all'handshake di sessione,
 * e soprattutto REGISTRARE TUTTO. Non conosciamo la superficie REST del gioco: gli
 * endpoint principali non sono enumerabili dalle stringhe del binario. Il client,
 * quando parla con noi, ce la racconta da solo.
 *
 * Contratto ricavato dal binario (vedi PHASE-A.md):
 *   bootstrap -> { maintenance, url, nativeToken }
 *   sessione  -> { nativeSessionId, sharedSecurityKey }
 *   header successivi: X-HTTP-USER-TOKEN: <token>
 *
 * Avvio:  node server/server.js
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const stream = require('stream');
const crypto = require('crypto');
const zlib = require('zlib');
const remote = require('./resource-remote');   // pieces from GitHub (optional, KHUX_RESOURCE_REMOTE)

const codec = require('./khux-codec');
const { withPhone } = require('./phone-css');   // phone layout of the in-game pages (I-309)
const { startDns } = require('./dns');
const { makeMulti, routeMulti } = require('./multi');
const { makeScopedMulti } = require('./union-cross-composition');
const multiRewards = require('./multi-rewards'); // Union Cross clear rewards (I-056)
const multiPages = require('./multi-pages'); // Union Cross Catalog (I-056)
const { makeKeybladeEvo, routeKeybladeEvo } = require('./keyblade-evo');
const { makeGuiltBurst } = require('./guilt-burst');
const medalGuilt = require('./medal-guilt');
const medalTrait = require('./medal-trait');
const loginBonus = require('./login-bonus');
const vipBenefit = require('./vip-benefit');
const beginnerSwitch = require('./beginner-switch'); // Beginner «Proud Quest» -> «Tutorial» rows (I-348 part 5)
const infoAlbum = require('./routes-info-album');
const routesRaid = require('./routes-raid'); // raid routes (docs/notes/raid.md)
const routesEvents = require('./routes-events'); // event quest routes (docs/notes/events.md)
const darkSave = require('./dark-save'); // Save User Data: Dark Road responses (I-018)
// I-495: the scene mark of this device (dark-scene.js), next to the resource state; not .json, so it is never taken for a save
const darkScene = require('./dark-scene').darkScene({ file: path.join(process.env.KHUX_RESOURCE_STATE ? path.dirname(process.env.KHUX_RESOURCE_STATE) : path.join(__dirname, 'save'), 'dark_scene.state') });
const darkRes = require('./dark-resource'); // Dark Road data download: resources and masters (I-327)
const buffCap = require('./buff-cap'); // buff / debuff cap by Story (misc 312)
const routesHsc = require('./routes-hsc'); // High Score Challenges (Events Part 8 Task 5)
const routesSwift = require('./routes-swift'); // Swiftstriker Championships (I-352)
const routesColosseum = require('./routes-colosseum'); // PvE Coliseum (Coliseum Part 1 Task 3)
const routesPvp = require('./routes-pvp'); // Coliseum PvP (PvP Part 1 Task 3)
const pvpRules = require('./pvp-rules');
const pvpOpponents = require('./pvp-opponents'); // PvP opponent generator (Part 4)
const { eventsTabOrder } = require('./events-tab-order'); // Events tab order (user 10-11)
const eventBoardRoutes = require('./routes-event-boards'); // Event Coins and Event Boards (type 4)
const colosseumBoardRoutes = require('./routes-colosseum-boards'); // Coliseum boards (type 3, Coliseum Part 1 Task 5)
const multiBoardRoutes = require('./routes-multi-boards'); // Cross Boards (type 9, Union Cross Part 2)
const sphereCore = require('./sphere-board-core'); // node lists and costs of a board (Union Cross Catalog Cross Board progress)
const raidPages = require('./raid-pages'); // Raid Catalog web pages (Task 9)
const colosseumPages = require('./colosseum-pages'); // Coliseum Catalog web page (Coliseum Part 1 Task 6)
const makeColosseum = require('./make-colosseum'); // BONUS_TIER of the Coliseum Catalog board cards
const eventPages = require('./event-pages'); // Event Catalog web pages (Events Part 1, Task 5)
const gameCatalogPages = require('./game-catalog-pages'); // Game Catalog hub page (user 26-11)
const makeGameCatalog = require('./make-game-catalog'); // Game Catalog banner (evStage 5000)
const legalPages = require('./legal-pages');
const { routePartyRanking, respondPartyRanking } = require('./routes-party-ranking');
const partyPair = require('./party-pair-view');
const chatRoutes = require('./routes-chat'); // chat del party (I-210)
const routesXtres = require('./routes-xtres'); // x3 [ex tres] top and Classic Kingdom (I-391)
const medalSkill = require('./medal-skill');
const medalLevel = require('./medal-level'); // STR/DEF at a level, LV 120 save migration (I-476)
const gachaData = require('./gacha-data');
const moogleshopWindow = require('./moogleshop-window'); // I-164: Moogle Shop rows by story week
const proudReleases = require('./proud-releases'); // Proud Mode release schedule (I-354)
const gacha = require('./gacha');
const seasonalWallet = require('./seasonal-wallet'); // I-389: seasonal rewards served as material rows 901-903
const shopNoticePages = require('./shop-notice-pages'); // original notices of the Shop banners (Details)
const homePlaza = require('./home-plaza');
const homeBanners = require('./home-banners'); // home banner carousel, openBanners of /mypage (user 15-11)
const eventTimeWindows = require('./event-time-windows'); // time windows inside a day of an event (Events Part 10c)
const boostersMod = require('./boosters'); // Boosters the player owns (Events Part 6, boosters.js)
// File stats shared within one HTTP request (handler sets statScope, cleared when its synchronous part ends): a /stage/clear
// or /multi/clear made ~1,300 statSync calls (masterRows of initItem, keyblade, sphere*, medal...). On the companion the
// data sit on Android shared storage, where every stat is slow: several seconds per clear on phones (08-12-2026). Files
// do not change during one request; outside a request (tests, startup) every call stats again as before.
let statScope = null;
function beginStatScope() { statScope = new Map(); }
function endStatScope() { statScope = null; }
function fileStat(file) {
  if (!statScope) return fs.statSync(file);
  let st = statScope.get(file);
  if (!st) { st = fs.statSync(file); statScope.set(file, st); }
  return st;
}
const makeEmblems = require('./make-emblems');
// game_data/boosters.json (make-emblems.js): the built Boosters {byId, byName}, read again when the file changes
let boosterIndexCache = null;
function boosterIndex() {
  const f = path.join(__dirname, 'game_data', 'boosters.json');
  try {
    const m = fs.statSync(f).mtimeMs;
    if (!boosterIndexCache || boosterIndexCache.m !== m) boosterIndexCache = { m, data: JSON.parse(fs.readFileSync(f, 'utf8')) };
    return boosterIndexCache.data;
  } catch { return { byId: {}, byName: {} }; }
}
const playerBoosters = () => boostersMod.boosters({ player, index: boosterIndex(), realNow, log: (l) => console.log(l) });
// Limited and returning avatar boards (Events Part 7, avatar-boards.js): game_data/avatar_boards.json index (KHUX_AVATAR_INDEX for
// the tests), read again when the file changes
const avatarBoardsMod = require('./avatar-boards');
let avatarIndexCache = null;
// the whole file (index, report: the held boards for the Event Catalog, Task 5); {} without it
function avatarBoardDoc() {
  const f = process.env.KHUX_AVATAR_INDEX || path.join(__dirname, 'game_data', 'avatar_boards.json');
  try {
    const m = fileStat(f).mtimeMs;
    if (!avatarIndexCache || avatarIndexCache.m !== m) {
      const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
      avatarIndexCache = { m, doc, data: doc.index || {} };
    }
    return avatarIndexCache.doc;
  } catch { return NO_AVATAR_DOC; }
}
const NO_AVATAR_DOC = Object.freeze({}); // one object: eventIndex() joins again only when the file changes
function avatarBoardIndex() { return avatarBoardDoc().index || {}; }
// emblemIds of every response that carries it: the Boosters not expired (the client never drops an expired one itself)
const activeEmblemIds = () => playerBoosters().activeIds();
const campaignGifts = require('./campaign-gifts'); // conditional Present campaigns (I-234)
const gachaSeasons = require('./gacha-seasons');
const petDraw = require('./pet-draw');
const petDrawPages = require('./pet-draw-pages');
const medalBoost = require('./medal-boost');
const specialPages = require('./special-pages'); // pagine web Special (catalogo)
const medalGallery = require('./medal-gallery'); // Medal Gallery web page (I-242): BGM Medals and Full Art
const special = require('./special'); // scheda Special di Quests: periodi, lucchetti, fissaggio
// Pet / 6° slot (server/pet.js): KHUX_PET=1, default spento
const { routePet, makePet, petBaseSlotMedal, setPetBaseSlotMedal, ENABLED: PET_ENABLED } = require('./pet');

// ---------------------------------------------------------------------------
// Configurazione
// ---------------------------------------------------------------------------
const HTTP_PORT = Number(process.env.KHUX_HTTP_PORT || 80);
const HTTPS_PORT = Number(process.env.KHUX_HTTPS_PORT || 443);
// KHUX_BIND_HOST: indirizzo su cui ascoltano HTTP, HTTPS, DNS e Photon (127.0.0.1: niente porte aperte
// sulla Wi-Fi); predefinito 0.0.0.0, tutte le interfacce
const BIND_HOST = process.env.KHUX_BIND_HOST || '0.0.0.0';
const CERT_DIR = path.join(__dirname, 'certs');
const LOG_DIR = process.env.KHUX_LOG_DIR || path.join(__dirname, 'logs'); // KHUX_LOG_DIR: pacchetto di gioco (cartella logs del giocatore)
const LOG_FILE = path.join(LOG_DIR, 'requests.ndjson');
const DNS_LOG_FILE = path.join(LOG_DIR, 'dns.ndjson');

// DNS: l'IP verso cui dirottare e i domini da dirottare.
const DNS_ENABLED = process.env.KHUX_DNS !== '0';
const DNS_PORT = Number(process.env.KHUX_DNS_PORT || 53);
const DNS_UPSTREAM = process.env.KHUX_DNS_UPSTREAM || '1.1.1.1';
const HIJACK = (process.env.KHUX_HIJACK || 'sqex-bridge.jp,kingdomhearts.com,square-enix.com')
  .split(',').map((s) => s.trim()).filter(Boolean);

// La url che consegniamo al client nel bootstrap: deve essere raggiungibile DAL
// TELEFONO, quindi l'IP della macchina sulla rete locale, non localhost.
const PUBLIC_URL = process.env.KHUX_PUBLIC_URL || 'https://127.0.0.1';

// Dove mandare la richiesta di sessione. Per nome, non per IP: l'host di
// bootstrap risolve gia' su di noi ed e' coperto dal certificato.
const SESSION_BASE = process.env.KHUX_SESSION_BASE || 'https://api-s.sp.kingdomhearts.com';
// Indirizzo http dello stesso host (pagine WebView e immagini dello Shop): https: la WebView rifiuta il certificato
const WEB_BASE = SESSION_BASE.replace(/^https:/, 'http:');

// Stato di sessione. La sharedSecurityKey la scegliamo noi: e' il punto in cui
// prendiamo il controllo dell'intero canale cifrato.
const SESSION = {
  nativeSessionId: crypto.randomUUID(),
  sharedSecurityKey: codec.newSecurityKey(),
  nativeToken: crypto.randomBytes(24).toString('hex'),
};

fs.mkdirSync(LOG_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------
let seq = 0;

function logRequest(entry) {
  entry.seq = ++seq;
  entry.ts = new Date().toISOString();
  fs.appendFileSync(LOG_FILE, JSON.stringify(entry) + '\n');

  const mark = entry.handled ? '\x1b[32m[ok]\x1b[0m' : '\x1b[33m[?]\x1b[0m ';
  console.log(`${mark} #${entry.seq} ${entry.method} ${entry.url}`);
  for (const [k, v] of Object.entries(entry.headers)) {
    if (/token|auth|session|key|user-agent|content-type/i.test(k)) {
      console.log(`      ${k}: ${v}`);
    }
  }
  if (entry.bodyJson) {
    console.log('      body(json):', JSON.stringify(entry.bodyJson).slice(0, 400));
  } else if (entry.bodyDecoded) {
    console.log(`      body(decifrato, iv=${entry.ivStrategy}):`,
      JSON.stringify(entry.bodyDecoded).slice(0, 400));
  } else if (entry.bodyText) {
    console.log('      body(testo):', entry.bodyText.slice(0, 300));
  } else if (entry.bodyBase64) {
    console.log(`      body(opaco, ${entry.bodyBytes} byte):`, entry.bodyBase64.slice(0, 120));
  }
}

// ---------------------------------------------------------------------------
// Parsing del corpo: proviamo in ordine JSON, payload cifrato, testo, opaco
// ---------------------------------------------------------------------------
function parseBody(buf, headers) {
  const out = { bodyBytes: buf.length };
  if (!buf.length) return out;

  let data = buf;
  if (/gzip/i.test(headers['content-encoding'] || '')) {
    try { data = zlib.gunzipSync(buf); } catch { /* lo teniamo grezzo */ }
  }
  data = codec.maybeGunzip(data);

  if (codec.looksLikeJson(data)) {
    out.bodyJson = JSON.parse(data.toString('utf8'));
    return out;
  }

  const asText = data.toString('utf8');
  // Dopo la sessione il client manda form urlencoded con un solo campo:
  // v=<base64 di AES-256-CBC(JSON), IV a zero>.
  const form = /^v=/.test(asText) ? new URLSearchParams(asText).get('v') : null;
  const dec = codec.decode((form || asText).trim(), SESSION.sharedSecurityKey);
  if (dec.ok) {
    out.bodyDecoded = dec.json;
    out.ivStrategy = dec.strategy;
    return out;
  }
  out.decodeAttempts = dec.attempts;

  if (/^[\x20-\x7e\s]*$/.test(asText) && asText.trim()) {
    out.bodyText = asText;
  } else {
    out.bodyBase64 = data.toString('base64');
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rotte note
// ---------------------------------------------------------------------------
function route(url) {
  const p = url.split('?')[0].toLowerCase();
  if (p === '/web/passive') return 'passivepage';
  if (p === '/gacha/list') return 'gachalist';
  if (p === '/gacha/draw') return 'gachadraw';
  if (p === '/gacha/petdraw') return 'gachapetdraw';
  if (p.startsWith('/web/gacha/')) return 'gachaweb'; // catalogo, dettagli, odds, immagini dei banner
  if (p.startsWith('/web/special/')) return 'specialweb'; // immagini dei banner Special
  if (p.startsWith('/web/raid/')) return 'raidweb'; // raid banners
  if (p.startsWith('/web/colosseum/')) return 'colosseumweb'; // Coliseum Catalog page, cards, Keep / Remove (Coliseum Part 1 Task 6)
  if (p.startsWith('/web/event/')) return 'eventweb'; // Event Catalog, event details and notices, event cards
  if (p.startsWith('/web/avatar/')) return 'avatarweb'; // Avatar Board Catalog (Events Part 7 Task 5b)
  if (p === '/web/multi' || p.startsWith('/web/multi/')) return 'multiweb'; // Union Cross Catalog, its banners, Keep / Remove (I-056)
  if (p === '/web/catalog' || p.startsWith('/web/catalog/')) return 'catalogweb'; // Game Catalog hub and its banner (user 26-11)
  if (p.startsWith('/web/coin/')) return 'coinweb'; // the game's coin icons of the catalogue coin chips (user 26-11)
  if (p.startsWith('/web/medals/')) return 'medalweb'; // Medal Gallery and its pictures (I-242)
  if (p.includes('system/status')) return 'status';
  if (p.includes('system/login')) return 'login';
  if (p.includes('system/coppa')) return 'coppa';
  if (p.includes('system/resourcesize')) return 'resourcesize';
  if (p.includes('system/resourceev')) return 'resourceev';
  if (p.includes('system/resource')) return 'resource';
  if (p.startsWith('/resource/')) return 'resourcefile';
  if (p.includes('tutorial/status')) return 'tutorialstatus';
  if (p.includes('khux/login')) return 'khuxlogin';
  if (p === '/login/bonus') return 'loginbonus';
  if (p === '/user/create') return 'usercreate';
  if (p === '/user/keyblade') return 'userkeyblade';
  if (p.startsWith('/user/keyblade/update')) return 'keybladeupdate';
  if (p === '/user/deck') return 'userdeck';
  if (p === '/keyblade/subslot') return 'kbsubslot';
  if (routeKeybladeEvo(p)) return routeKeybladeEvo(p);
  if (routePet(p)) return routePet(p);
  if (p === '/user/medal') return 'usermedal';
  if (p === '/user/skill') return 'userskill';
  if (p === '/user/detail') return 'userdetail';
  if (p === '/user/medal/sell') return 'medalsell';
  if (p === '/user/medal/lock') return 'medallock';
  if (p === '/user/medal/enhance') return 'medalenhance';
  if (p === '/user/medal/shuffleskill') return 'medalshuffle';
  if (p === '/user/medal/evolve') return 'medalevolve';
  if (p === '/user/medal/remove') return 'medalremove';
  if (p === '/user/material/sell') return 'materialsell';
  if (p === '/moogleshop/buy') return 'moogleshopbuy';
  if (p === '/shop/medal/max') return 'medalmax';
  if (weeklyBoard && p === '/ranking/parade') return 'unionparade';
  if (p === '/union/change') return 'unionchange';
  if (p === '/moogleshop/list') return 'moogleshoplist';
  if (/^\/stage\/\d+$/.test(p)) return 'stagelist';
  if (p === '/stage/hard') return 'stagehard'; // Proud Mode (I-200)
  if (p === '/stage/achievements') return 'stageachievements'; // categorie di Quests (I-037)
  if (p === '/stage/start') return 'stagestart';
  if (p === '/stage/continue' || p === '/stage/retire') return 'stagecontinue';
  if (p === '/stage/clear') return 'stageclear';
  if (p === '/shop/ap/recover') return 'aprecover';
  if (p === '/stage/event') return 'stageevent';
  if (p === '/stage/pickup') return 'stagepickup';
  if (p === '/user/notice') return 'usernotice';
  if (p === '/user/option' || p === '/user/option/update') return 'useroption';
  // PvE Coliseum (actions 124-128, routes-colosseum.js)
  if (p === '/colosseum') return 'colosseum';
  if (p === '/colosseum/start') return 'colosseumstart';
  if (p === '/colosseum/clear') return 'colosseumclear';
  if (p === '/colosseum/retire') return 'colosseumretire';
  if (p === '/colosseum/reward/list') return 'colosseumrewardlist';
  if (p === '/user/point' || p === '/user/sphere/reset') return 'userpoint';
  if (p === '/user/stone') return 'userstone';
  if (p === '/user/shop') return 'usershop'; // userBenefits (VIP, I-134)
  if (p === '/user/present') return 'userpresent';
  if (p === '/user/present/receive') return 'presentreceive';
  if (p === '/user/material') return 'usermaterial';
  if (p === '/party/lux_up_time') return 'luxuptime'; // Lux Boost (Events Part 9c, lux-boost.js): GET status, PUT activation
  if (p === '/campaign') return 'campaign';
  if (p === '/shop/campaign') return 'shopcampaign'; // popup di «Unlock All» (Task 15)
  if (p === '/ranking/reward/check') return 'rankingrewardcheck';
  if (p === '/stage/highscore/reward/list') return 'hscrewardlist'; // High Score Rewards list (action 112, routes-hsc.js)
  if (routesHsc.HSC_KEYS[p]) return 'hscranking'; // High Score rankings (actions 135/136/179, routes-hsc.js)
  if (routesColosseum.RANKING_KEYS[p]) return 'colosseumranking'; // Coliseum rankings (actions 139/140/180, routes-colosseum.js)
  if (routePartyRanking(p)) return routePartyRanking(p);
  if (chatRoutes.routeChat(p)) return chatRoutes.routeChat(p);
  if (routesXtres.routeXtres(p)) return routesXtres.routeXtres(p); // x3 [ex tres] (actions 156, 218-223, 226, 235, 238, 239)
  // Coliseum PvP (azioni 194-205): respondPvp
  // /pvp/keyblade too (PvP Part 2): its userDecks use their own ids (9000000 + userKeybladeId), so they no longer replace the normal
  // decks as the 14-10 answer did (normal deck ids: every battle crashed building the HUD)
  if (p === '/pvp' || p.startsWith('/pvp/') || p.startsWith('/ranking/pvp')) return 'pvp'; // anche pvpparade
  if (p.startsWith('/multi/')) return routeMulti(p); // Union Cross: server/multi.js
  if (p.startsWith('/raid/list')) return 'raidlist';
  if (p.startsWith('/raid/reward')) return 'raidreward';
  if (p === '/raid/start') return 'raidstart';
  if (p === '/raid/clear') return 'raidclear';
  if (p === '/raid/member') return 'raidmember';
  if (p === '/user/support' || p === '/user/support/update') return 'usersupport';
  if (p === '/stage/support/list') return 'supportlist';
  if (p === '/user/avatar' || p === '/user/avatar/all' || p === '/user/avatar/parts') return 'useravatar';
  if (p === '/user/avatar/update') return 'useravatarupdate';
  if (p === '/user') return 'user';
  if (p === '/user/profile') return 'userprofile';
  if (p === '/mypage') return 'mypage';
  if (p === '/user/birthday') return 'userbirthday';
  if (p === '/user/title') return 'usertitle';
  if (p === '/user/mission/list') return 'missionlist';
  if (p === '/user/mission') return 'usermission';
  if (p === '/web/beginner') return 'beginnerpage';
  if (p.startsWith('/web/beginner/img/')) return 'beginnerimg';
  if (p.startsWith('/web/darkhelp/')) return 'darkhelp';
  if (p === '/system/information/list') return 'infolist';
  if (p.startsWith('/system/information/list/')) return 'infopopup';
  if (p === '/web/notices') return 'noticespage';
  if (p === '/web/notices/shown') return 'noticesshown';
  if (p === '/web/agreement') return 'agreementpage';
  if (p === '/web/license') return 'licensepage';
  if (p === '/web/help') return 'helppage'; // Other > Help (I-110)
  if (p === '/web/credits') return 'creditspage'; // Other > Credits (I-112)
  if (p === '/web/closed') return 'closedpage'; // x3 menu links of the original service (I-470)
  if (p.startsWith('/user/album/') && !p.startsWith('/user/album/challenge')) return 'album';
  if (p === '/user/sphere') return 'spherelist';
  if (p === '/user/sphere/update') return 'sphereupdate';
  if (p === '/user/sphere/buy') return 'spherebuy'; // purchase of a type-2 avatar board (action 73)
  if (p.startsWith('/user/sphere/check')) return 'spherecheck';
  if (p === '/user/mission/receive') return 'missionreceive';
  if (p === '/user/update') return 'userupdate';
  if (p === '/user/playstyle/update' || p === '/user/title/update') return 'userdetailupdate';
  if (p.includes('system/master')) return 'master';
  if (p.startsWith('/master/')) return 'masterfile';
  if (p.includes('session')) return 'session';
  if (p.includes('login/token')) return 'bootstrap';
  if (p.includes('bootstrap') || p.includes('startup') || p.includes('init')) return 'bootstrap';
  return null;
}

function respondStatus(res) {
  // PUT /system/status, richiesta 251 (0xfb). Il client controlla:
  //  - maintenance deve mancare (o essere null), altrimenti ramo manutenzione;
  //  - appStatus.{mode,current,server} devono essere stringhe, altrimenti errore;
  //  - server vuoto = resta sul dominio predefinito e passa al bootstrap. Pieno,
  //    e' un URL cifrato (chiave da systemStatusUpdateResult+current+mode) che
  //    sostituisce il dominio: non ci serve.
  send(res, 200, {
    appStatus: { mode: '', current: '', server: '' },
  });
}

// Ora del server (docs/superpowers/specs/2026-10-16-orologio-finto-design.md): data reale nel suo
// mese gemello (clock.js), con lo scostamento fissato a /khux/login (player.clockOffset) perche' il
// client fa scorrere da solo l'ora ricevuta al login. KHUX_SERVER_TIME (prove): data finta fissa
// all'avvio del server, come prima.
const clock = require('./clock');
const STARTED_AT = Date.now();
const REVISION = Number(process.env.KHUX_REVISION || 0); // BASE della revisione del master
const HOSTED_BURST_ZERO = require('./hosted-record').hosted && ['0', '1'].includes(process.env.KHUX_PARTY_SLOT);
// KHUX_BENCH_ENEMY_ATK=N (solo banco, run-server.ps1 -EnemyAtk N): attacco dei nemici della tabella
// enemy x N nel master servito, per provare skill come Second Chance (serve finire a terra). Il client
// prende le statistiche dei nemici dal master, non dalle risposte di battaglia. La revisione servita
// sale di 90000 + N: il client riscarica il master a ogni revisione diversa, anche piu' bassa
// (docs/notes/server.md), quindi spenta l'opzione torna da solo al master normale.
const BENCH_ENEMY_ATK = Math.max(1, Math.trunc(Number(process.env.KHUX_BENCH_ENEMY_ATK) || 1));
// KHUX_BENCH_SKILL_PROB=P (solo banco, run-server.ps1 -SkillProb P, 0-100): probabilita' di attivazione di
// tutte le skill delle medaglie fissata a P% nel master servito (invokeProb P*100, invokeProbPerLv 0), per
// misurare l'effetto (Attack Boost: stesso colpo con 0 e 100). Revisione servita +80000 + P + 1.
const BENCH_SKILL_PROB = /^\d+$/.test(process.env.KHUX_BENCH_SKILL_PROB || '') ? Math.min(100, Number(process.env.KHUX_BENCH_SKILL_PROB)) : null;
// KHUX_REAL_NOW (prove al banco): l'ora reale parte da quell'istante all'avvio del server
// (una data che non si legge ferma subito l'avvio: meglio che un orologio NaN a banco acceso)
if (process.env.KHUX_REAL_NOW && !Number.isFinite(Date.parse(process.env.KHUX_REAL_NOW))) {
  throw new Error(`KHUX_REAL_NOW non valido: «${process.env.KHUX_REAL_NOW}» (serve una data ISO, es. 2026-10-19T07:55:00Z)`);
}
const REAL_SHIFT = process.env.KHUX_REAL_NOW ? Date.parse(process.env.KHUX_REAL_NOW) - STARTED_AT : 0;
const realNow = () => Date.now() + REAL_SHIFT;
function clockOffset() {
  if (process.env.KHUX_SERVER_TIME) return Date.parse(process.env.KHUX_SERVER_TIME) - STARTED_AT;
  return Number.isFinite(player.clockOffset) ? player.clockOffset : clock.twinOffset(realNow());
}
function serverTime() {
  return serverTimeAt(realNow());
}
// L'ora del server corrispondente a un istante reale (ms), nel formato che il client si aspetta.
function serverTimeAt(realMs) {
  return clock.fakeString(realMs, clockOffset());
}
// istante reale salvato (numero) -> data finta; stringhe dei salvataggi vecchi lasciate com'erano
const outTime = (v, fallback) => (typeof v === 'number' ? serverTimeAt(v) : v || fallback);

/**
 * L'involucro "ret" di ogni risposta di gioco. Il client
 * valida i campi in quest'ordine, e al primo tipo sbagliato tratta la risposta
 * come errore: i booleani devono essere booleani, i numeri interi.
 */
function ret() {
  return {
    isMaintenance: false,
    isPhotonMaintenance: false,
    isKhuxMaintenance: false,
    isDarkMaintenance: false,
    sessionTO: false,
    isNewDayPeriod: 0,
    isRetry: false,
    versionApp: '4.3.1',
    // Revisioni di risorse e dati master dichiarate dal server. Il client le
    // confronta con le sue (0 su un'installazione vergine) per decidere cosa
    // scaricare: con tutto a 0 crede di essere aggiornato.
    // Per le risorse: l'ultima versione presente in resource_data (0 se nessuna).
    // Dopo un'installazione riuscita il client dichiara quella revisione; se il
    // server ne dichiarasse un'altra, riproporrebbe il download a ogni avvio.
    versionRes: latestResourceVersion(),
    versionResLow: latestResourceVersion(),
    // master: la revisione della sessione (fissata a /system/login), non quella del momento: se una
    // scadenza passa a gioco aperto il client, vista una versionDat diversa, torna al titolo con
    // «Game data has been updated» (banco 16-10, docs/notes/server.md#orologio)
    // + 1 from the end of the tutorial to the next login (I-443, respondTutorialStatus)
    versionDat: sessionRevision() + (player.tutorialTitle ? 1 : 0),
    commonVersionDat: sessionRevision() + (player.tutorialTitle ? 1 : 0),
    // Dark Road resources (I-327): ours when the Dark pack is on disk (!= 10, the APK's: the client then downloads it); without
    // it the old value (Save User Data, I-018, benched with it)
    darkVersionRes: darkRes.revision() > darkRes.APK_REVISION ? darkRes.revision() : REVISION,
    darkVersionDat: sessionRevision(),
    // bit 4: i banner Special chiusi (isLock 1) si vedono con il lucchetto e il pulsante rosso «Unlock All». Il client
    // lo legge una volta sola al login (banco 30-10), quindi vale per tutta la sessione; effetto collaterale: il
    // pulsante dello Shop «Buy discounted 3,000 Jewel pack!» diventa rosa e non fa nulla (spiegato nelle Notices)
    // solo a scheda sbloccata (missione 6, misc 122): prima il bit cambierebbe il pulsante dello Shop senza motivo
    functionFlags: specialIndex().entries.length && specialUnlocked() ? 4 : 0,
    serverTime: serverTime(),
    // "error" (con "viewUrl") e "isCommunicationMaintenance" sono facoltativi
  };
}

// Le stringhe della risposta a /system/login, nell'ordine in cui il client le legge:
// link a pagine web (supporto, termini, store, social...). Il
// client le pretende tutte, come stringhe; vuote bastano per proseguire.
const LOGIN_LINKS = [
  'support', 'register', 'update', 'help', 'staff', 'agreement', 'license',
  'shikin', 'tokutei', 'store', 'odds', 'petOdds', 'appUpdate', 'officialSite',
  'officialTwitter', 'movie', 'beginnersGuide', 'passiveSettingList', 'darkHelp',
  'darkOdds', 'officialTwitterCustom',
];

// x3 menu buttons to sites of the original service: with an empty link they did nothing (I-470)
const CLOSED_LINKS = ['officialSite', 'officialTwitter', 'movie'];

// "data" della risposta di login: almeno 4 stringhe
// Base64 che il client si aspetta di 8, 32, 32 e 32
// byte. Hanno l'aria di un seme e di tre chiavi da 256 bit. Il QUARTO e' la chiave
// dei record md5/size degli indici delle risorse scaricate: deve essere quella con cui
// l'indice e' stato cifrato in fase di build, quindi e' derivata allo stesso modo
// (o data in esadecimale con KHUX_RESOURCE_KEY). Gli altri tre, casuali ma
// stabili per tutta la vita del server: a cosa servano non e' ancora chiaro.
const RESOURCE_KEY = process.env.KHUX_RESOURCE_KEY
  ? Buffer.from(process.env.KHUX_RESOURCE_KEY, 'hex')
  : crypto.createHash('sha256').update('khux-resource-index').digest();
const LOGIN_DATA = [8, 32, 32].map((n) => crypto.randomBytes(n).toString('base64'))
  .concat(RESOURCE_KEY.toString('base64'));

function respondLogin(res) {
  // POST /system/login, azione 251: corpo cifrato {length, digest, ruv,
  // deviceType, systemVersion, appVersion}. length e digest descrivono
  // libcocos2dcpp.so: il server originale ci controllava l'integrita' del client.
  // La risposta deve contenere systemLogin e data; poi i link (LINK_FIELDS).
  startSession(); // revisione del master fissa fino al prossimo login
  // event quest rewards kept because they could not be given (a Spirit part with the pet off, routes-events.js): paid once now if possible
  try { if (player.created && eventRoutes().payPending()) console.log('[event] kept rewards paid at login'); } catch (e) { console.log(`[event] payPending: ${e.message}`); }
  // community-goal bonuses due on a save complete before they existed (routes-events.js payBonuses): once per event
  // Boosters recorded before Part 6 (player.pendingBoosters): granted once now with a full span (boosters.js payPending)
  try { if (player.created && playerBoosters().payPending()) console.log('[booster] pending Boosters granted at login'); } catch (e) { console.log(`[booster] payPending: ${e.message}`); }
  try { if (player.created && eventRoutes().payBonuses()) console.log('[event] community goal bonus paid at login'); } catch (e) { console.log(`[event] payBonuses: ${e.message}`); }
  // an older save that kept a BOARD entry through the shared Event Catalog keep (Task 5): moved to the Avatar Board Catalog keep (Task 5b)
  migrateAvatarKeep();
  if (player.created) savePlayer();
  const body = {
    ret: ret(),
    // Un nuovo giocatore NON scarica le risorse all'avvio: fa il
    // tutorial con la grafica gia' installata (APK + OBB). KHUX_NEWCOMER=0
    // presenta un giocatore esistente, l'unico che arriva all'azione 28.
    systemLogin: { newcomerKhux: isNewcomer(), newcomerDark: isNewcomer() },
    data: LOGIN_DATA,
  };
  for (const k of LOGIN_LINKS) body[k] = '';
  body.passiveSettingList = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/passive`; // «Passive Effects» (I-065): in https la WebView rifiuta il certificato
  // «Beginner's Guide» della home: il client apre una WebView (titolo testo 106210101)
  // sull'URL beginnersGuide; vuoto = finestra vuota. Pagina nostra, /web/beginner
  body.beginnersGuide = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/beginner`;
  // Dark Road «How to Play»: the 5.0.1 offline guide (server/dark-help.js), when its files are there
  if (require('./dark-help').available()) body.darkHelp = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/darkhelp/dr_howtoplay.html`;
  // Legal Information: User Agreement e License, WebView (server/legal-pages.js)
  body.agreement = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/agreement`;
  body.license = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/license`;
  // Other > Help and Other > Credits: WebView on the links help and staff (server/legal-pages.js)
  body.help = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/help`;
  body.staff = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/credits`;
  for (const k of CLOSED_LINKS) body[k] = `${SESSION_BASE.replace(/^https:/, 'http:')}/web/closed`;
  // Draw Odds dello Shop (pulsante su ogni piastra, link odds): il client
  // accoda il drawMedalTypeId della piastra all'url (banco 16-10: GET /web/gacha/odds9001), da qui la «/»
  body.odds = `${WEB_BASE}/web/gacha/odds/`;
  // Spirit Blind Box plates open the login link petOdds (client 4.3.1), id appended like odds (to verify)
  body.petOdds = `${WEB_BASE}/web/gacha/petodds/`;
  send(res, 200, body);
}

// Settings (Other > Settings, I-111): POST /user/option/update (azione 150) manda i sei interruttori
// {isNoticeAp, isNoticeHelp, isNoticeEvent, isNoticeLuxUp, isNoticePet, isTwitterThumbnail} e il client
// rilegge userOption dalla risposta; senza la rotta, riaprendo Settings tornavano tutti su OFF (banco 29-10).
// GET /user/option risponde con quelli salvati. Le notifiche push non esistono: si salva solo la scelta.
const USER_OPTION_KEYS = ['isNoticeAp', 'isNoticeHelp', 'isNoticeEvent', 'isNoticeLuxUp', 'isNoticePet', 'isTwitterThumbnail'];
function respondUserOption(res, body) {
  const cur = player.userOption || {};
  const next = {};
  for (const k of USER_OPTION_KEYS) {
    const v = body && body[k] !== undefined ? Number(body[k]) : cur[k];
    next[k] = v ? 1 : 0;
  }
  if (body && USER_OPTION_KEYS.some((k) => body[k] !== undefined)) {
    player.userOption = next;
    savePlayer();
  }
  send(res, 200, { ret: ret(), userOption: next });
}

function respondCoppa(res) {
  // GET /system/coppa, azione 26: un oggetto "misc" di
  // interi senza segno, con chiavi numeriche. Il significato dei codici non e'
  // ancora noto; 0 basta perche' il client li accetti.
  const misc = {};
  for (const k of ['116', '804', '900', '901', '902', '903', '904', '905', '906', '907']) {
    misc[k] = 0;
  }
  // I-322: 900-907 from the master misc (900-902 age brackets, 903/904 spend limits, 905/906 = 1910/2016 the year range of
  // the Birthdate Registration picker: with 0 the Year list was empty)
  for (const r of masterRows('misc')) {
    // 804 = longest player name (GitHub issue 4: with 0 the name window said «Max 0 char.»)
    if (r.miscId === 804 || (r.miscId >= 900 && r.miscId <= 907)) misc[String(r.miscId)] = Number(r.value) || 0;
  }
  // misc 116 non puo' essere 0: se coincide con il valore iniziale del client (0), chi rientra
  // va in crash alla fine di ogni aggiornamento dei master (osservato al banco). Con un valore
  // diverso il client prosegue verso la home.
  misc['116'] = Number(process.env.KHUX_COPPA_116 || 1);
  send(res, 200, { ret: ret(), misc });
}

let lastResourceRevision = 0; // the resource revision the game declared last (respondResourceSize)
function respondResourceSize(res, req) {
  // PUT /system/resourcesize/<data>, azione 242. Corpo: {resoMode,
  // masterRevision, resourceRevision, commonMasterRevision, evResourceIds}.
  // Il client legge solo "size", intero senza segno: i byte
  // da scaricare prima di giocare.
  // Con 0 il client salta il download e, senza dati master, va in crash dopo il
  // filmato introduttivo. KHUX_RESOURCE_SIZE serve a provocare il download per
  // scoprirne il protocollo.
  // Se il client dichiara master e risorse gia' aggiornati la dimensione e' 0. (Il «0
  // manda in crash» del 7 ottobre riguardava un client senza master, revisione 0.)
  // Il crash dopo un aggiornamento dei master per chi rientra NON dipende da
  // qui: vedi HANDOFF, «Il crash dopo l'aggiornamento dei master».
  // Con le risorse gia' all'ultima versione e solo il master vecchio si annuncia il master (somma dei file di MASTER_DIR):
  // il client mostra comunque «Tap "Download"...» a ogni cambio di revisione (anche con 0: «Approx. 0.00 KB», banco 26-10)
  // e scarica solo le 106 tabelle, mai i pacchetti; prima annunciava i 4,28 GB delle risorse.
  // Current = the SAME revision: a game holding a higher one (a save switched to one with an older master) downloads
  // the tables too, so it gets their size instead of «Approx. 0.00 KB» (bench 25-11).
  const masterCurrent = Number(req?.masterRevision) === sessionRevision();
  const resourcesCurrent = Number(req?.resourceRevision) >= latestResourceVersion();
  // resources to download: the bytes of the plan from the game's revision (mode 2 = only the appended packs);
  // KHUX_RESOURCE_SIZE overrides it (bench tests)
  const resourceBytes = () => (process.env.KHUX_RESOURCE_SIZE ? Number(process.env.KHUX_RESOURCE_SIZE)
    : resourcePlanBytes(Number(req?.resourceRevision) || 0));
  const size = masterCurrent && resourcesCurrent ? 0 : resourcesCurrent ? masterBytes() : resourceBytes();
  const state = writeResourceState(Number(req?.resourceRevision) || 0);
  lastResourceRevision = Number(req?.resourceRevision) || 0;
  if (!resourcesCurrent) resourcesPending = true;
  // phone 09-12: the client's first calls always say 0, then its real revision: exit only if the game still has not
  // declared the latest one when the timer / the GitHub check ends (a GitHub timeout closed a game that had everything)
  const stillMissing = () => lastResourceRevision < latestResourceVersion();
  send(res, 200, { ret: ret(), size });
  // the game lost its data and there is nothing to download from here: exit with code 3, so whatever started the
  // server can fetch the data again. Test 12-11: answering mode 0 crashed the game at home; staying up gave error 52
  // in a loop.
  if (state && state.dataMissing && state.have < state.latest) {
    setTimeout(() => {
      if (!stillMissing()) return;
      console.log('resources missing for the game (have ' + state.have + ', latest ' + state.latest + '): server exits');
      process.exit(3);
    }, 300);
  } else if (state && state.have < state.latest && resourcePlan(state.have).versions.some(needsGitHub)) {
    // the pieces will come from GitHub: without internet (or with a refused token) the game would loop on error 52,
    // so the same way back, with «offline» or «denied» in the state
    reachableSoon(stillMissing).then((how) => {
      if (!how || how === 'ok' || !stillMissing()) return;
      // limited (21-12-2026): GitHub's request limit, not the token: the app says when to try again
      writeResourceState(state.have, how === 'limited' ? { limited: remote.reachable.until }
        : how === 'denied' ? { denied: true } : { offline: true });
      console.log('GitHub ' + how + ' and the game needs the resources: server exits');
      setTimeout(() => process.exit(3), 300);
    });
  }
}

// KHUX_RESOURCE_STATE (optional state file): which resource revision the game declared, the latest version served and
// whether its data is on disk. Written atomically; unset = nothing.
// Returns the state written (null without the variable).
// An up-to-date game does not send resourcesize at all (test 12-11): it goes from /tutorial/status to the home. So
// reaching the home (GET /user/start, noteGameAtHome) means the game has the latest resources, unless in this server
// session it declared an old revision (resourcesPending) and the last data piece has not been served whole since.
let resourcesPending = false;

// 22-12-2026 (WayToTheDawn): one failed check closed the game of a player whose network drops for a moment. «offline» now
// needs REACH_TRIES failed checks in a row, with a pause between them; one round at a time (the game asks three times at
// each start), null = another round is already running.
const REACH_TRIES = 3;
let reachRound = false;
async function reachableSoon(needed) {
  if (reachRound) return null;
  reachRound = true;
  try {
    const pause = Number(process.env.KHUX_REACH_PAUSE_MS) || 5000;
    for (let i = 1; ; i++) {
      const how = await remote.reachable(remote.config());
      if (how !== 'offline' || i >= REACH_TRIES || !needed()) return how;
      console.log('[risorse] offline, check ' + i + '/' + REACH_TRIES + ': again in ' + pause / 1000 + ' s');
      await new Promise((ok) => setTimeout(ok, pause));
    }
  } finally {
    reachRound = false;
  }
}

function noteGameAtHome() {
  if (!resourcesPending) writeResourceState(latestResourceVersion());
}

function writeResourceState(have, extra) {
  const file = process.env.KHUX_RESOURCE_STATE;
  if (!file) return null;
  const latest = latestResourceVersion();
  // missing = a version the game must download (resourcePlan: the chain, or the part after its revision) has its pieces
  // neither on disk nor in data.txt for GitHub (resource-remote.js); a broken chain counts as missing
  const plan = resourcePlan(have);
  const dataMissing = latest > 0 && (!plan.mode
    || plan.versions.some((v) => localNames(v, 'data').length === 0 && remoteData(v).length === 0));
  const state = { have, latest, dataMissing, offline: false, denied: false, ...extra, at: Date.now() };
  try {
    fs.writeFileSync(file + '.tmp', JSON.stringify(state));
    fs.renameSync(file + '.tmp', file);
  } catch (e) { console.log('resource state not written:', e.message); }
  return state;
}
// byte dei master serviti (file .json di MASTER_DIR), per /system/resourcesize quando cambia solo il master
function masterBytes() {
  try {
    return fs.readdirSync(MASTER_DIR).filter((f) => f.endsWith('.json')).reduce((n, f) => n + fs.statSync(path.join(MASTER_DIR, f)).size, 0);
  } catch { return 0; }
}

// ---------------------------------------------------------------------------
// Dati master
//
// GET /system/master/<data> (azione 27) restituisce per ogni
// tabella {revision, url, key, md5}. Il client scarica url e lo decodifica come
// ogni risposta "application/encoded-json" o "application/octet-stream":
// URL-unescape -> base64 -> AES-256-CBC con key (i 32
// byte della stringa), IV a zero, PKCS#7 -> JSON. md5: ipotesi, MD5 esadecimale
// del corpo scaricato (come per gli altri download).
//
// Le tabelle sono i file <nome>.json di MASTER_DIR (non versionata: sono dati
// di Square Enix o ne derivano). Nessun file, nessuna tabella.
// ---------------------------------------------------------------------------
const MASTER_DIR = process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data');
// Common master tables (descriptor kind 0) that the Dark client installs from the Dark index as well
const DARK_COMMON_MASTERS = ['misc', 'shop'];

function masterKey(name) {
  // 32 caratteri stabili tra i riavvii: il client li usa come chiave AES-256.
  return crypto.createHash('sha256').update('khux-master:' + name).digest('hex').slice(0, 32);
}

// Stagioni attive (gacha-seasons): il client riscarica drawMedalType solo se la revisione cambia, quindi l'insieme delle
// stagioni attive entra nella revisione (1000 * somma di indice+1 nella tabella, al massimo 36000: sotto lo scalino di BASE)
const seasonTerm = (realMs) => 1000 * gachaSeasons.activeSeasons(realMs)
  .reduce((n, a) => n + gachaSeasons.SEASONS.findIndex((x) => x.key === a.key) + 1, 0);

// revisione del master calcolata (spec 3.3): BASE = KHUX_REVISION, piu' le scadenze passate
// Hosted players share the next base master revision so login refreshes both sides together.
const masterRevisionNow = () => clock.masterRevision(REVISION + Number(HOSTED_BURST_ZERO), realNow()) + storyTranche() + seasonTerm(realNow()) + (BENCH_ENEMY_ATK > 1 ? 90000 + BENCH_ENEMY_ATK : 0)
  + (BENCH_SKILL_PROB !== null ? 80000 + BENCH_SKILL_PROB + 1 : 0) + (player.hscListRev || 0) + (player.apFreeRev || 0) + (player.jpVoiceRev || 0);
// Revisione della sessione: fissata all'inizio di ogni login (POST /system/login, la prima risposta
// con ret() della sequenza) e usata da ret(), /system/resourcesize e dal master servito per tutta la
// sessione. Il master cambia cosi' solo al login successivo, e il contenuto servito (scadenze dei
// gruppi) e' quello dell'istante della revisione, anche se il download scavalca una scadenza.
// Senza login (salvataggi vecchi, test): la revisione del momento.
function startSession() {
  // the served evStage / evMedalList follow the listed HSC (closed unlisted rows, the I-287 phantom), but the client downloads the
  // master only when the revision changes: a login whose listed HSC set differs from the previous one raises it (never lowers it)
  if (player.created) {
    const ids = hscListedIds(realNow());
    const sig = ids ? masterRows('evStage').filter((r) => r.eventCategory === HSC_EVENT_CATEGORY && ids.has(r.eventStageId))
      .map((r) => r.eventStageId).sort((a, b) => a - b).join(',') : null;
    if (sig !== null && sig !== player.hscListSig) { player.hscListSig = sig; player.hscListRev = (player.hscListRev || 0) + 1; }
  }
  if (player.created) freeApSession();
  if (player.created) jpVoiceSession();
  delete player.tutorialTitle; // I-443: back from the title
  player.sessionRevision = masterRevisionNow();
  player.sessionRealMs = realNow();
  player.sessionPet = petUnlocked() ? 1 : 0; // I-329: the Spirit as the client builds it in the startup chain (petOn)
}
const sessionFixed = () => Number.isFinite(player.sessionRevision) && Number.isFinite(player.sessionRealMs);
const sessionRevision = () => (sessionFixed() ? player.sessionRevision : masterRevisionNow());
const sessionRealMs = () => (sessionFixed() ? player.sessionRealMs : realNow());

// Weekly A/B (make-weekly-series.js): 3001-3010 settimane pari (serie 0), 3011-3020 dispari (serie 1),
// sull'ora reale. Unica regola, usata dal master servito e da missionActive.
// I-330 (user 03-12): one more Weekly per series, «complete all the other Weekly Missions», paying Limited VIP Coins
// (rewardType 36): 3030 in series 0, 3031 in series 1 (make-weekly-series.js); conditionId 90, progress derived (MISSION_DERIVED)
const VIP_COIN_WEEKLY = new Map([[3030, 0], [3031, 1]]);
const weeklySeriesOf = (row) => (VIP_COIN_WEEKLY.has(row.id) ? VIP_COIN_WEEKLY.get(row.id) : row.id >= 3011 ? 1 : 0);
const weeklyActive = (row, realMs) => clock.weekIndex(realMs) % 2 === weeklySeriesOf(row);

// Settimana reale in cui ogni banner dello Shop esce con la rotazione (stessa scelta di /gacha/list alla data realMs)
const shopLeave = (realMs) => gacha.shopLeaveWeeks(gachaCatalog(), rotationOpts(realMs));
function rotationOpts(realMs) {
  const g = player.gacha || {};
  const storyQuest = stageNumber(lastStoryStageId()), week = clock.weekIndex(realMs);
  const w = gachaData.shopWindow(gachaCatalog(), storyQuest, week, g.rot);
  return { storyQuest, week,
    rot: g.rot, sizes: GACHA_SIZES, show: GACHA_SHOW, ...seasonCtx(realMs), seasonalAt: (ms) => seasonCtx(ms).seasonal, pinned: pinnedNow(storyQuest, w) };
}
// Tranche della storia del giocatore (indice della data in catalog.story): entra nella revisione del master, cosi'
// il client riscarica drawMedalType (conti alla rovescia dello Shop) al login dopo un cambio di tranche
function storyTranche() {
  const cat = gachaCatalog(), day = gachaData.storyDay(cat, stageNumber(lastStoryStageId()));
  return Math.max(0, [...new Set((cat.story || []).map((r) => r[2]))].sort().indexOf(day));
}

// Supernova families of the served medal rows (medal-boost.js supernovaRoots), rebuilt when medal.json changes (masterCache entry)
let supernovaCache = { key: null, map: new Map() };
function supernovaGroups() {
  const rows = masterRows('medal'), key = masterCache.get('medal') || null;
  if (!key || supernovaCache.key !== key) supernovaCache = { key, map: medalBoost.supernovaRoots(rows) };
  return supernovaCache.map;
}

// righe servite: per «mission» le scadenze delle Weekly A/B e dei gruppi Limited (prossima
// occorrenza), in ora finta con lo scostamento del mese della revisione
// I-389: the seasonal currencies (type 41 id 1-3) reach the client as our material rows 901-903 (own name and icon)
const servedMasterRows = (name, realMs) => seasonalWallet.servedRows(name, servedMasterRowsBase(name, realMs));
function hostedBurstAlias() {
  const zero = masterRows('burst').filter(row => row && row.burstId === 0);
  const blank = value => Array.isArray(value) ? value.every(blank) :
    typeof value === 'string' ? value === '' : value === 0;
  if (zero.length !== 1 || !Object.values(zero[0]).every(blank)) return null;
  const used = new Set([...masterRows('burst'), ...masterRows('medal')]
    .map(row => row && row.burstId)
    .filter(id => Number.isInteger(id) && id >= 0 && id <= 2147483647));
  let id = 1;
  while (used.has(id) && id < 2147483647) id++;
  return used.has(id) ? null : id;
}
function servedMasterRowsBase(name, realMs) {
  const rows = masterRows(name);
  // buff / debuff cap by Story (buff-cap.js, user 03-12): misc 312 = ±3 / ±7 / ±15
  if (name === 'misc') {
    const m = buffCap.servedMisc(rows, stageNumber(lastStoryStageId()));
    return FREE_AP_REFILL ? m.map((r) => (r.miscId === 112 ? { ...r, value: 0 } : r)) : m;
  }
  // optional Japanese voices (jp-voices.js, user 09-12-2026): the voiced special attacks on their JP copy
  if (name === 'burst') {
    if (!HOSTED_BURST_ZERO) return jpVoices.servedBurstRows(rows, JP_VOICES);
    const alias = hostedBurstAlias();
    if (alias === null) return jpVoices.servedBurstRows(rows, JP_VOICES);
    return jpVoices.servedBurstRows(rows.map(row => row.burstId === 0 ?
      { ...row, burstId: alias } : row), JP_VOICES);
  }
  if (name === 'skill' && BENCH_SKILL_PROB !== null) {
    return rows.map((r) => ({ ...r, invokeProb: BENCH_SKILL_PROB * 100, invokeProbPerLv: 0 }));
  }
  if (name === 'enemy' && BENCH_ENEMY_ATK > 1) {
    return rows.map((r) => ({ ...r, attack: (r.attack || []).map((v) => v * BENCH_ENEMY_ATK) }));
  }
  // medal: the Supernova forms of a 7* medal and their copies are served with groupId = the 7* root, as the original master
  // (medal-boost.js supernovaRoots); master_data keeps groupId = «copy of» for the server's own readers
  if (name === 'medal') {
    const roots = supernovaGroups();
    const grouped = rows.map((r) => (roots.has(r.medalId) ? { ...r, groupId: roots.get(r.medalId) } : r));
    // optional Japanese voices (jp-voices.js, user 10-12-2026): the Medal detail plays the medal's JP voice line
    const served = jpVoices.servedMedalRows(grouped, masterRows('burst'), JP_VOICES);
    if (!HOSTED_BURST_ZERO) return served;
    const alias = hostedBurstAlias();
    if (alias === null) return served;
    return served.map(row => !row.validBurst && row.burstId === 0 ?
      { ...row, burstId: alias } : row);
  }
  // drawMedalType: bannerUrl/detailUrl sono percorsi (server/make-banners.js); l'indirizzo http si
  // aggiunge qui (max 128 byte, strncpy del client)
  // displayTimeLeft/endDate: conto alla rovescia fino al lunedi' in cui la rotazione toglie il banner dallo Shop
  // (gacha.shopLeaveWeeks), in ora finta come le missioni; gli altri banner restano senza (displayTimeLeft 0)
  if (name === 'drawMedalType') {
    const leave = shopLeave(realMs), off = clock.twinOffset(realMs), ends = seasonCtx(realMs).seasonEnds;
    return rows.map((r) => ({ ...r, bannerUrl: String(r.bannerUrl || '').startsWith('/') ? WEB_BASE + r.bannerUrl : r.bannerUrl,
      detailUrl: String(r.detailUrl || '').startsWith('/') ? WEB_BASE + r.detailUrl : r.detailUrl,
      ...(ends.has(r.drawMedalTypeId) ? { displayTimeLeft: 1, endDate: clock.fakeString(ends.get(r.drawMedalTypeId), off) }
        : leave.has(r.drawMedalTypeId) ? { displayTimeLeft: 1, endDate: clock.fakeString(clock.weekStartOf(leave.get(r.drawMedalTypeId)), off) } : {}) }));
  }
  // evStage (banner Special, make-special.js): come per drawMedalType bannerUrl/detailUrl sono percorsi
  // drawPetType (Spirit Blind Box, pet-draw.js): same paths; the client opens detailUrl as given (a path = «file not found»)
  // multi (Union Cross, make-multi.js): bannerUrl = the event card, detailUrl = the Union Cross Catalog, both paths
  if (name === 'multi') {
    const abs = (u) => (String(u || '').startsWith('/') ? WEB_BASE + u : u);
    return rows.map((r) => ({ ...r, bannerUrl: abs(r.bannerUrl), detailUrl: abs(r.detailUrl) }));
  }
  if (name === 'evStage' || name === 'drawPetType') {
    const abs = (u) => (String(u || '').startsWith('/') ? WEB_BASE + u : u);
    // High Score Challenges (docs/notes/events.md «High Score Challenge: client behaviour», Deck): the client marks the score-bonus
    // medals (red plates of the medal view, medal lists, «High Score» sort) from the evMedalList of the FIRST evStage row of
    // eventCategory 4 whose startTime..endTime holds now, in eventStageId order; every HSC row is open 2015-2030 in the master, so
    // it always used EV-0026's list. The rows not listed now (story week, kept event) are served closed (an end in 2015), so the
    // marks follow the listed HSC; the client takes the FIRST open row, so with two or more listed the I-287 phantom row merges their lists (below). The deck total and the battle multiplier read the played
    // stage's own scoreMedalListId and do not depend on this.
    const open = name === 'evStage' ? hscListedIds(realMs) : null;
    const closed = (r) => (open && r.eventCategory === HSC_EVENT_CATEGORY && !open.has(r.eventStageId)
      ? { endTime: HSC_CLOSED_END, endDispTime: HSC_CLOSED_END, boardEndTime: HSC_CLOSED_END } : {});
    const out = rows.map((r) => ({ ...r, bannerUrl: abs(r.bannerUrl), detailUrl: abs(r.detailUrl), ...closed(r) }));
    // I-287: two or more HSC listed -> the phantom row (before every HSC row, lowest id) whose list merges theirs, for the marks of
    // every listed HSC
    const listed = open ? out.filter((r) => r.eventCategory === HSC_EVENT_CATEGORY && open.has(r.eventStageId)) : [];
    if (listed.length >= 2) {
      const at = out.findIndex((r) => r.eventCategory === HSC_EVENT_CATEGORY);
      out.splice(at, 0, { ...listed[0], eventStageId: HSC_PHANTOM.eventStageId, scoreMedalListId: HSC_PHANTOM.listId, mypageBanner: 0, detailUrl: '' });
    }
    return out;
  }
  // I-287: the merged score-bonus list of the phantom HSC row (above): every listed HSC's medals, the highest rate of a medal, display 0
  // (no deck panel: the phantom has no quest of its own)
  if (name === 'evMedalList') {
    const merged = hscPhantomList(realMs);
    return merged.length ? [...rows, ...merged] : rows;
  }
  // moogleshop: le offerte a tempo (display 1, «N days left») scadono ogni lunedi' come le Weekly, in ora finta
  // (make-moogleshop.js fissava endDate alla generazione: «2137 days left», I-021)
  // emblem (Boosters): an owned Booster shows the player's own expiry («Expires N days»), in fake time like the mission endDate
  if (name === 'emblem') {
    const off = clockOffset();
    const idx = boosterIndex().byId || {};
    return makeEmblems.servedRows(rows, playerBoosters().activeUntil(realMs), (ms) => clock.fakeUntilString(ms, off), realMs, (id) => (idx[id] || {}).spanDays); // I-129: no upper clamp
  }
  // sphere: the type-2 avatar boards count down to the end of the story week (the Shop's rotation, fake time) and show the price of
  // the window they are listed in (avatar-boards.js servedRow)
  if (name === 'sphere') {
    try {
      const ctx = avatarCtx(realMs), kept = avatarKept(), ab = avatarBoards();
      return rows.map((r) => ab.servedRow(r, ctx, kept));
    } catch (e) { console.log(`[avatar boards] served rows: ${e.message}`); return rows; }
  }
  // colosseumStage: the live season's row ends when the season does (routes-colosseum.js closeDate: «Ends in %s»), in fake time
  if (name === 'colosseumStage') {
    try {
      const c = colosseum().closeDate(realMs);
      const week = colosseum().weekCloseDate(realMs); // every other season: this week's end (routes-colosseum.js weekCloseDate)
      return rows.map((r) => {
        const d = c && r.colosseumStageId === c.colosseumStageId ? c.date : week;
        return { ...r, closeDate: d, rankingCloseDate: d };
      });
    } catch (e) { console.log(`[colosseum] served rows: ${e.message}`); return rows; }
  }
  // pvp / rankingPvp: the live PvP week runs over this game week in fake time, every other row in the past (routes-pvp.js servedRows)
  if (name === 'pvp' || name === 'rankingPvp') {
    try { return pvp().servedRows(name, rows, realMs); } catch (e) { console.log(`[pvp] served rows: ${e.message}`); return rows; }
  }
  if (name === 'moogleshop') {
    const end = clock.fakeString(clock.weekStartOf(clock.weekIndex(realMs) + 1), clock.twinOffset(realMs));
    return rows.map((r) => (r.display ? { ...r, endDate: end } : r));
  }
  if (name !== 'mission') return rows;
  const off = clock.twinOffset(realMs);
  const w = clock.weekIndex(realMs), mi = clock.monthIndex(realMs);
  const nextWeek = (i, n) => { let k = w; while (k % n !== i) k++; return clock.weekStartOf(k + 1); };
  return rows.map((r) => {
    let endMs = null;
    if (r.missionType === 3) endMs = nextWeek(weeklySeriesOf(r), 2);
    // PvP Limited missions (PvP Part 5): the game week, as their counters (missionPeriod)
    if (pvpRules.PVP_WEEKLY.has(r.id)) endMs = clock.weekStartOf(w + 1);
    const g = LIMITED_GROUP.get(r.id);
    if (r.missionType === 4 && g) {
      // monthly: the real month end (Part 9b: the slot follows the story month, it may change before the rotation would)
      endMs = g.kind === 'monthly' ? clock.monthEndOf(mi) : nextWeek(g.index, LIMITED_ROTATION.weekly.length);
    }
    if (endMs === null) return r;
    // rewardEndTime: per le missioni COMPLETE non riscosse il client conta fino a questo campo, non a
    // endDate (banco 16-10: «28920 days left», il 2099 del master). Il premio non riscosso va nei
    // Presents alla scadenza (settleClock), quindi la riscossione finisce con la missione.
    const end = clock.fakeString(endMs, off);
    return { ...r, endDate: end, rewardEndTime: end };
  });
}

// the eventStageIds of the High Score Challenge cards listed now (Events tab: story week and kept event); null on an error (all open)
const HSC_EVENT_CATEGORY = 4, HSC_CLOSED_END = '2015-01-01 00:00:01';
function hscListedIds(realMs) {
  try { return new Set(eventRoutes().events(realMs).map((c) => c.eventStageId)); } catch (e) { console.log(`[hsc] listed ids: ${e.message}`); return null; }
}
// I-287 (user 22-11, option B): the client marks the score-bonus medals (medal views, lists, «High Score» sort) from ONE open HSC row,
// the FIRST open one (bench 22-11: kept 22952 won over 22998; the 16-11 «highest» reading had a stale master); with two or more HSC listed (story week + kept event) a phantom row before every HSC row, below every evStage id,
// carries a merged list, so the marks cover every listed HSC. The real rows keep their own lists (deck panel, battle multiplier).
// eventStageId 4999: below the Game Catalog banner 5000 too (make-game-catalog.js, 26-11; it was 5999, below the Coliseum Catalog 6000)
const HSC_PHANTOM = { eventStageId: 4999, listId: 19999, firstRowId: 9999000 };
function hscListedRows(realMs) {
  const open = hscListedIds(realMs);
  return open ? masterRows('evStage').filter((r) => r.eventCategory === HSC_EVENT_CATEGORY && open.has(r.eventStageId)) : [];
}
function hscPhantomList(realMs) {
  const listed = hscListedRows(realMs);
  if (listed.length < 2) return [];
  const lists = new Set(listed.map((r) => r.scoreMedalListId).filter(Boolean));
  const best = new Map(); // medalId -> highest rate
  for (const m of masterRows('evMedalList')) {
    if (lists.has(m.listId) && !m.isDeleted && m.rate > (best.get(m.medalId) || 0)) best.set(m.medalId, m.rate);
  }
  return [...best].map(([medalId, rate], i) => ({ evMedalListId: HSC_PHANTOM.firstRowId + i, listId: HSC_PHANTOM.listId, medalId, rate, display: 0, isDeleted: 0 }));
}
// what the served sphere rows depend on beyond the file (masterBody cache key); an error gives a key that never repeats a stale body
function sphereServedKey() {
  try {
    const realMs = sessionRealMs(), f = process.env.KHUX_AVATAR_INDEX || path.join(__dirname, 'game_data', 'avatar_boards.json');
    let m = 0;
    try { m = fs.statSync(f).mtimeMs; } catch { /* no index: no avatar board */ }
    return `${avatarKept()}:${storyCtx().shopFrom}:${clock.weekIndex(realMs)}:${m}`;
  } catch (e) { return `err${Date.now()}`; }
}
const masterBodyCache = new Map(); // nome -> {key, body, md5}
function masterBody(name) {
  const file = path.join(MASTER_DIR, name + '.json');
  if (!/^[A-Za-z0-9]+$/.test(name) || !fs.existsSync(file)) return null;
  const st = fs.statSync(file);
  let key = `${sessionRevision()}:${st.mtimeMs}:${st.size}`;
  // sphere: the served type-2 rows follow the kept event (Event Catalog, a keep can change mid-session), the story week and the
  // real week of their countdown, and the avatar board index (servedMasterRows)
  if (name === 'sphere') key += `:${sphereServedKey()}`;
  // colosseumStage: the live season and its end (a keep can change mid-session)
  if (name === 'colosseumStage') { try { const c = colosseum().closeDate(sessionRealMs()); key += `:col${c ? `${c.colosseumStageId}@${c.date}` : '-'}:${colosseum().weekCloseDate(sessionRealMs())}`; } catch (e) { key += `:err${Date.now()}`; } }
  // pvp / rankingPvp: the live week (the player's Keyblades and story can change it at the next game week)
  if (name === 'pvp' || name === 'rankingPvp') { try { const w = pvp().liveWeek(sessionRealMs()); key += `:pvp${w ? w.pvp.pvpId : '-'}@${clock.weekIndex(sessionRealMs())}`; } catch (e) { key += `:err${Date.now()}`; } }
  // evStage: the HSC rows served open follow the listed cards (a keep can change mid-session)
  // evMedalList: the phantom's merged list follows the same listed cards (I-287)
  if (name === 'evStage' || name === 'evMedalList') { const ids = hscListedIds(sessionRealMs()); key += `:hsc${ids ? [...ids].sort((a, b) => a - b).join(',') : 'all'}`; }
  const hit = masterBodyCache.get(name);
  if (hit && hit.key === key) return hit.body;
  const json = Buffer.from(JSON.stringify(servedMasterRows(name, sessionRealMs())), 'utf8');
  const c = crypto.createCipheriv('aes-256-cbc', Buffer.from(masterKey(name), 'utf8'), Buffer.alloc(16));
  const body = Buffer.from(Buffer.concat([c.update(json), c.final()]).toString('base64'), 'utf8');
  masterBodyCache.set(name, { key, body, md5: crypto.createHash('md5').update(body).digest('hex') });
  return body;
}

// Lo schema (recon/out/master_types_ww431.json, ricavato dai lettori di riga)
// dice tipo e limiti di ogni campo. Il client vuole un ARRAY di righe; in ogni
// riga TUTTI i campi, del tipo esatto: un campo assente o sbagliato fa fallire
// la riga, e con lei l'intera tabella (errore 3). Le chiavi in piu' sono ignorate.
const MASTER_SCHEMA_FILE = path.join(__dirname, '..', 'recon', 'out', 'master_types_ww431.json');
const MASTER_SCHEMA = fs.existsSync(MASTER_SCHEMA_FILE)
  ? JSON.parse(fs.readFileSync(MASTER_SCHEMA_FILE, 'utf8')) : {};
// Per le prove sul banco: servire anche le tabelle che lo schema rifiuta.
const MASTER_SERVE_INVALID = process.env.KHUX_MASTER_SERVE_INVALID === '1';

function checkMasterValue(v, type) {
  // type: int | int64 | string(N) | string | <elemento>[N]
  const arr = /^(.*)\[(\d+)\]$/.exec(type);
  if (arr) {
    if (!Array.isArray(v)) return 'non e\' un array';
    if (v.length > Number(arr[2])) return `piu' di ${arr[2]} elementi`;
    for (const e of v) {
      const err = checkMasterValue(e, arr[1]);
      if (err) return 'elemento: ' + err;
    }
    return null;
  }
  if (type === 'int') {
    return Number.isInteger(v) && v >= -2147483648 && v <= 2147483647 ? null : 'non e\' un int32';
  }
  if (type === 'int64') return Number.isInteger(v) ? null : 'non e\' un intero';
  // string(N): il client copia con strncpy, quindi oltre N byte tronca senza errore
  if (/^string(?:\(\d+\))?$/.test(type)) return typeof v === 'string' ? null : 'non e\' una stringa';
  return `tipo sconosciuto ${type}`;
}

function checkMasterTable(name, rows) {
  const schema = MASTER_SCHEMA[name];
  if (!schema) return [`tabella sconosciuta: ${name}`];
  if (!Array.isArray(rows)) return ['la radice deve essere un array di righe'];
  const errors = [];
  rows.forEach((row, i) => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      errors.push(`riga ${i}: non e' un oggetto`);
      return;
    }
    for (const [field, type] of schema) {
      if (!(field in row)) errors.push(`riga ${i}: manca ${field}`);
      else {
        const err = checkMasterValue(row[field], type);
        if (err) errors.push(`riga ${i}: ${field} ${err} (${type})`);
      }
    }
  });
  return errors;
}

const masterValidCache = new Map(); // nome -> {mtimeMs, size, ok}
function masterTables() {
  if (!fs.existsSync(MASTER_DIR)) return [];
  const names = fs.readdirSync(MASTER_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  return names.filter((name) => {
    const file = path.join(MASTER_DIR, name + '.json');
    const st = fileStat(file);
    const hit = masterValidCache.get(name);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.ok;
    let errors;
    try {
      errors = checkMasterTable(name, JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch (e) {
      errors = ['JSON non valido: ' + e.message];
    }
    if (errors.length) {
      console.warn(`[master] ${name}: ${errors.length} errori, es. ${errors.slice(0, 3).join('; ')}`
        + (MASTER_SERVE_INVALID ? ' — la servo lo stesso' : ' — non la servo'));
    }
    const ok = errors.length === 0 || MASTER_SERVE_INVALID;
    masterValidCache.set(name, { mtimeMs: st.mtimeMs, size: st.size, ok });
    return ok;
  });
}

function respondMaster(res) {
  const body = { ret: ret() };
  const tables = masterTables();
  const rev = sessionRevision();
  body.master = { revision: rev, commonRevision: rev, count: tables.length };
  // Revisione per tabella: il client riscarica comunque TUTTE le tabelle quando cambia quella
  // globale (prova del 16-10: 106 su 106 con la sola mission a 116 e le altre a 115)
  // the Dark tables of this index are the Dark index's (dark-resource.js sharedEntries): ours are empty, and a KHUX download after
  // the Dark one left the Dark home reading empty tables (SIGSEGV on the phone, 12-12)
  const shared = darkRes.sharedEntries(tables, rev, SESSION_BASE);
  for (const name of tables) {
    if (shared[name]) { body[name] = shared[name]; continue; }
    masterBody(name);
    body[name] = {
      revision: rev,
      url: `${SESSION_BASE}/master/${name}`,
      key: masterKey(name),
      md5: masterBodyCache.get(name).md5,
    };
  }
  send(res, 200, body);
}

function respondMasterFile(req, res) {
  const name = req.url.split('?')[0].split('/').pop();
  const body = masterBody(name);
  if (!body) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length });
  res.end(body);
}

// ---------------------------------------------------------------------------
// Risorse
//
// GET /system/resource (azione 28, corpo della richiesta
// {revision, resoMode}; risposta):
//   { resource: { mode, minVersion, versions: [ {data: [file], index: [file]} ] } }
// mode 0 = niente da scaricare, 1 o 2 = scarica. La versione i-esima vale
// minVersion + i. file = {url, md5, size}: stringhe non vuote e size > 0.
//
// Il client accetta un file scaricato solo se il
// corpo e' lungo `size`, il suo MD5 esadecimale e' `md5` e il Content-Type
// contiene "application/octet-stream". Lo salva nella cartella scrivibile con un
// nome derivato dall'url; la cache rifa' lo stesso controllo.
//
// Il client chiede l'azione 28 solo se le revisioni delle risorse differiscono,
// il giocatore NON e' nuovo e il tutorial risulta finito (stato del tutorial,
// campo isFinished).
//
// I pacchetti sono i file di RESOURCE_DIR/<versione>/{data,index}/ (cartella non
// versionata: conterra' risorse di Square Enix).
// ---------------------------------------------------------------------------
const RESOURCE_DIR = process.env.KHUX_RESOURCE_DIR || path.join(__dirname, 'resource_data');

// I pacchetti possono pesare gigabyte (gli OBB): l'MD5 si calcola una volta, a
// blocchi, e si tiene in cache finche' dimensione e data del file non cambiano.
// The cache is also kept on disk (LOG_DIR/resource-md5.json, same key path|size|mtime): without it every server
// start re-read the whole latest version (4.9 GB on the HDD, ~75 s at 60-110 MB/s), the server listened only after
// that and the emulator, whose disk is on the same HDD, sat at 60-85% iowait: system_server stalled (am force-stop
// 47 s, ANRs), login 90-234 s after the launch (bench 05-11, docs/notes/server.md «Startup MD5 cache»).
const MD5_CACHE_FILE = path.join(LOG_DIR, 'resource-md5.json');
const md5Cache = new Map((() => {
  try { return Object.entries(JSON.parse(fs.readFileSync(MD5_CACHE_FILE, 'utf8'))); } catch { return []; }
})());

function saveMd5Cache() {
  // only the entries of files that still exist with the same size and date
  const keep = {};
  for (const [k, v] of md5Cache) {
    const [file, size, mtime] = k.split('|');
    try { const st = fs.statSync(file); if (String(st.size) === size && String(st.mtimeMs) === mtime) keep[k] = v; } catch { /* gone */ }
  }
  try { fs.writeFileSync(MD5_CACHE_FILE, JSON.stringify(keep)); } catch (e) { console.log('md5 cache not saved:', e.message); }
}

function fileMd5(file) {
  const st = fs.statSync(file);
  const k = `${file}|${st.size}|${st.mtimeMs}`;
  if (!md5Cache.has(k)) {
    const h = crypto.createHash('md5');
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(16 * 1024 * 1024);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
    fs.closeSync(fd);
    md5Cache.set(k, h.digest('hex'));
    saveMd5Cache();
  }
  return md5Cache.get(k);
}

// data pieces of a version on the local disk
function localNames(version, kind) {
  try { return fs.readdirSync(path.join(RESOURCE_DIR, String(version), kind)).sort(); } catch { return []; }
}

// with the pieces from GitHub (KHUX_RESOURCE_REMOTE) the list is always data.txt; each piece is served from the local disk
// when it is there whole (an older pkg, a deletion cut halfway), otherwise from the release
function remoteData(version) {
  return remote.config() ? remote.remoteEntries(RESOURCE_DIR, version) : [];
}

/** the piece on the local disk, whole (size of data.txt), or null */
function localPiece(version, e) {
  const f = path.join(RESOURCE_DIR, String(version), 'data', e.name);
  try { return fs.statSync(f).size === e.size ? f : null; } catch { return null; }
}

/** some pieces of the version must come from GitHub */
function needsGitHub(version) {
  return remoteData(version).some((e) => !localPiece(version, e));
}

function resourceFiles(version, kind) {
  if (kind === 'data' && remoteData(version).length) {
    return remoteData(version).map((e) => ({
      url: `${SESSION_BASE}/resource/${version}/data/${encodeURIComponent(e.name)}`, md5: e.md5, size: e.size,
    })).filter((f) => f.size > 0);
  }
  const dir = path.join(RESOURCE_DIR, String(version), kind);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).sort().map((name) => {
    const file = path.join(dir, name);
    return {
      url: `${SESSION_BASE}/resource/${version}/${kind}/${encodeURIComponent(name)}`,
      md5: fileMd5(file),
      size: fs.statSync(file).size,
    };
  }).filter((f) => f.size > 0);
}

function resourceVersions() {
  return fs.existsSync(RESOURCE_DIR)
    ? fs.readdirSync(RESOURCE_DIR).filter((v) => /^\d+$/.test(v)).map(Number).sort((a, b) => a - b)
    : [];
}

function latestResourceVersion() {
  const v = resourceVersions();
  return v.length ? v[v.length - 1] : 0;
}

// Incremental versions (mode 2, docs/notes/server.md#resource-mode2): RESOURCE_DIR/<N>/base.txt names the version N
// builds on; <N>/data holds only the pieces appended after it, <N>/index the full index of N (offsets in the whole
// concatenated stream). The chain of N is [full version, ..., N], oldest first, consecutive; null when a base is missing
// or is not N-1
// (nothing to serve: a stream that does not match the index would give «Save error»).
function resourceChain(version) {
  const chain = [version];
  for (let v = version; ;) {
    let base;
    try { base = fs.readFileSync(path.join(RESOURCE_DIR, String(v), 'base.txt'), 'utf8').trim(); } catch { return chain; }
    // the base must be the version right before: the game saves minVersion + count - 1 as its revision, so a gap would
    // leave it below the latest and it would download the whole chain again at every start
    if (!/^\d+$/.test(base) || Number(base) !== v - 1 || !fs.existsSync(path.join(RESOURCE_DIR, base))) {
      console.log(`[risorse] versione ${v}: base «${base}» assente o non la versione prima (${v - 1}), catena di ${version} rotta`);
      return null;
    }
    v = Number(base);
    chain.unshift(v);
  }
}

// What the game must download from its revision: mode 2 (only the versions after it) when the revision is in the chain of
// the latest version, otherwise mode 1 with the whole chain (the game concatenates the data of every listed version).
// The game keeps only the index of the last listed version: every entry carries that one (same file, never a second
// download of an index nobody reads). {mode: 0} when there is nothing to serve.
function resourcePlan(have) {
  const latest = latestResourceVersion();
  const chain = latest ? resourceChain(latest) : null;
  if (!chain) return { mode: 0, minVersion: 0, versions: [] };
  const at = chain.indexOf(Number(have));
  const versions = at >= 0 && at < chain.length - 1 ? chain.slice(at + 1) : chain;
  return { mode: versions === chain ? 1 : 2, minVersion: versions[0], versions };
}

function respondResource(res, req) {
  const plan = resourcePlan(Number(req?.revision) || 0);
  const index = plan.mode ? resourceFiles(plan.versions[plan.versions.length - 1], 'index') : [];
  // Mode 1 lists the whole chain (one full version when there is no base.txt): with two FULL versions listed the game
  // concatenated both (4.6 GB, size different from the index, «Save error»), so only the chain of the latest is listed.
  const body = { ret: ret(), resource: { mode: plan.mode, minVersion: plan.minVersion,
    versions: plan.versions.map((v) => ({ data: resourceFiles(v, 'data'), index })) } };
  if (plan.mode) console.log(`[risorse] revisione ${Number(req?.revision) || 0}: mode ${plan.mode}, versioni ${plan.versions.join(', ')}`);
  send(res, 200, body);
}

/** bytes the game downloads from revision have: the data of the plan + the index */
function resourcePlanBytes(have) {
  const plan = resourcePlan(have);
  if (!plan.mode) return 0;
  const sum = (files) => files.reduce((n, f) => n + f.size, 0);
  return plan.versions.reduce((n, v) => n + sum(resourceFiles(v, 'data')), 0)
    + sum(resourceFiles(plan.versions[plan.versions.length - 1], 'index'));
}

function respondResourceEv(res) {
  // GET /system/resourceEv (azione 29): array "resourceEv" di
  // {resourceId (uint), versions}. Nessuna risorsa evento.
  send(res, 200, { ret: ret(), resourceEv: [] });
}

function respondResourceFile(req, res) {
  const parts = req.url.split('?')[0].split('/').slice(2).map(decodeURIComponent);
  const [version, kind, name] = parts;
  if (parts.length !== 3 || !/^\d+$/.test(version) || !['data', 'index'].includes(kind)
      || name.includes('/') || name.includes('\\') || name.startsWith('.')) {
    res.writeHead(404);
    return res.end();
  }
  let file = path.join(RESOURCE_DIR, version, kind, name);
  // the last data piece of the latest version served whole: the game has the download (noteGameAtHome)
  let last = false;
  const list = kind === 'data' ? remoteData(version) : [];
  if (list.length) {                                            // data.txt: from disk if whole, else from GitHub
    const entry = list.find((e) => e.name === name);
    if (!entry) { res.writeHead(404); return res.end(); }
    last = Number(version) === latestResourceVersion() && list[list.length - 1] === entry;
    const here = localPiece(version, entry);
    if (!here) return remote.serveRemote(remote.config(), entry, res, (ok) => { if (ok && last) resourcesPending = false; });
    file = here;
  } else if (kind === 'data' && Number(version) === latestResourceVersion()) {
    const names = localNames(version, 'data');
    last = names.length > 0 && names[names.length - 1] === name;
  }
  if (!fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(file).size });
  // pipeline e non pipe (I-136): un errore di lettura dopo i controlli (file tolto, illeggibile) chiude la risposta
  // invece di arrivare come eccezione asincrona non gestita e far cadere il server; chiude il file se il client se ne va
  stream.pipeline(fs.createReadStream(file), res, (err) => {
    if (err && err.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.log(`[risorse] ${version}/${kind}/${name}: ${err.message}`);
    if (!err && last) resourcesPending = false;
  });
}

// Tutorial finito dalla fase 995 (dopo il Prologue). Con isFinished 0 il client resta
// nella guida per principianti e il menu a tendina accetta solo i passi guidati (MENU si
// apre, le voci non rispondono). isFinished 1 fa creare alla home il pet e gli NPC
// (lwf/pet/motion/*, lwf/character/npc/<id>/wait): assenti dalle risorse, li fornisce
// come LWF vuoti il pacchetto generato (risorse versione 9).
const TUTORIAL_LAST_PHASE = Number(process.env.KHUX_TUTORIAL_LAST_PHASE || 995);
// popupFlag: un bit per finestra di spiegazione gia' vista (PUT manda il bit della
// finestra appena chiusa, es. 2^28, 2^34, 2^35). A tutorial finito tutte risultano viste
// (2^53 - 1, il massimo esatto in JSON): altrimenti a ogni rientro il client le mostra
// tutte in fila, compresa quella di Dark Road, che va in crash
// (popup del party di Dark Road). KHUX_POPUP_FLAG la cambia.
const POPUP_ALL_SEEN = Number(process.env.KHUX_POPUP_FLAG || Number.MAX_SAFE_INTEGER);
// Spirit tutorial pages (user 29-11): tutorial_52 (Spirit slot unlocked), 53 (Spirit dialog), 54 (Spirit Home entry),
// 63 (Spirit Training) are gated by bit (tutorialMisc row - 1): rows 24, 25, 26, 27, 34 -> bits 23-26 and 33. When
// enabled, after the tutorial these five bits follow the player's own popupFlag (set by the PUT when a page is closed),
// so each page shows once, also for saves already past Quest 14. On since 29-11 (the user approved the rebuilt English
// pictures; the WW resources have none of them). Test: server/test-spirit-tutorial.js
const SPIRIT_TUTORIAL_ENABLED = true; // user approved the rebuilt pictures 29-11-2026
let spiritTutorialEnabled = SPIRIT_TUTORIAL_ENABLED;
const SPIRIT_POPUP_BITS = [23, 24, 25, 26, 33].reduce((m, b) => m | (1n << BigInt(b)), 0n);

function finishedPopupFlag() {
  if (!spiritTutorialEnabled) return POPUP_ALL_SEEN;
  return Number((BigInt(POPUP_ALL_SEEN) & ~SPIRIT_POPUP_BITS) | (BigInt(player.popupFlag || 0) & SPIRIT_POPUP_BITS));
}

function respondTutorialStatus(res, req) {
  // GET/PUT /tutorial/status (azioni 69/70), campi alla radice:
  // phase (uint), popupFlag (uint64), isFinished (uint), acquireTutorialJewel
  // (bool). isFinished decide, con newcomer, se scaricare le risorse all'avvio.
  // PUT porta la fase raggiunta (50 prima del Prologue, 995 dopo): si salva e GET la
  // restituisce, cosi' chi rientra riprende da li'.
  if (Number.isInteger(req?.phase) && req.phase !== player.tutorialPhase) {
    player.tutorialPhase = req.phase;
    savePlayer();
  }
  // I-443: the session that creates the player never asks /pvp/keyblade (every later login does), so it has no PvP Keyblade
  // list and the first Evolve (cost check of every deck) reads it and closes the game. From here to the next login ret()
  // declares a newer master: closing «Bon Voyage!» the client goes back to the title by itself and loads everything. It also
  // leaves the screen where MENU and the speech bubble ignored the taps (I-364) and opens the login bonus of the first day.
  if (req?.phase === 1000 && req.isFinished === 1) {
    player.tutorialTitle = true;
    savePlayer();
  }
  if (Number.isInteger(req?.popupFlag) && req.popupFlag > 0) {
    player.popupFlag = Number(BigInt(player.popupFlag || 0) | BigInt(req.popupFlag));
    savePlayer();
  }
  const finished = process.env.KHUX_TUTORIAL_FINISHED === '1' || player.tutorialPhase >= TUTORIAL_LAST_PHASE;
  send(res, 200, {
    ret: ret(),
    phase: player.tutorialPhase,
    popupFlag: finished ? finishedPopupFlag() : player.popupFlag || 0,
    isFinished: finished ? 1 : 0,
    acquireTutorialJewel: false,
  });
}

function respondKhuxLogin(res) {
  // POST /khux/login (azione 252), solo per un giocatore esistente: dopo
  // /system/coppa. Risposta: gameLogin.acquirableLoginBonus (bool).
  // nuovo login: il client riprende l'ora da qui, il gemello del mese corrente vale fino al prossimo
  player.clockOffset = clock.twinOffset(realNow());
  savePlayer();
  send(res, 200, { ret: ret(), gameLogin: { acquirableLoginBonus: loginBonusAcquirable() } });
}

// Login bonus (I-176, login-bonus.js): true se il giorno (cambio alle 08:00 UTC, come le missioni) non e' ancora stato
// riscosso; allora il client chiama POST /login/bonus e apre la scena del login bonus. Solo a tutorial finito:
// i layout del login bonus arrivano con le risorse, che un giocatore nuovo scarica dopo il tutorial (un layout mancante
// = crash in GUIReader). KHUX_LOGIN_BONUS=0 lo spegne.
const LOGIN_BONUS_ON = process.env.KHUX_LOGIN_BONUS !== '0';
function loginBonusAcquirable() {
  if (!LOGIN_BONUS_ON || !(player.tutorialPhase >= TUTORIAL_LAST_PHASE) || !masterRows('loginBonus').length) return false;
  return loginBonus.acquirable(player.loginBonus, clock.dayIndex(realNow()));
}

// Special logins (Events Part 9b, make-login-specials.js): {"<loginBonusId>": {from, to, perDay}} original Pacific days,
// server only; the story day is the original day of the Shop week on today's Pacific weekday (as the Bonus Times, 9a).
// KHUX_LOGIN_SPECIAL_FORCE (relogin.ps1 -LoginSpecials 312,333): bench ids paid whatever the day, once each.
const BENCH_LOGIN_SPECIAL_FORCE = String(process.env.KHUX_LOGIN_SPECIAL_FORCE || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
let loginSpecialsCache = null;
function readLoginSpecials() {
  const file = path.join(MASTER_DIR, 'login_specials.json');
  try {
    const st = fileStat(file);
    if (!loginSpecialsCache || loginSpecialsCache.mtimeMs !== st.mtimeMs || loginSpecialsCache.size !== st.size) loginSpecialsCache = { mtimeMs: st.mtimeMs, size: st.size, windows: JSON.parse(fs.readFileSync(file, 'utf8')) };
    return loginSpecialsCache.windows;
  } catch { return {}; }
}
function loginSpecialStoryDay() {
  try { const c = storyCtx(); return (c && c.shopFrom && require('./calendar-util').weekDateAt({ shopFrom: c.shopFrom, shopTo: c.shopTo }, realNow())) || null; } catch { return null; }
}

// Lux Boost (Events Part 9c, lux-boost.js): GET /party/lux_up_time (action 105) = status, PUT = activation (bench 22-11:
// the confirmation's OK sends PUT with no parameters); both answer luxUp. Offline the party is only the player.
const luxBoost = require('./lux-boost');
function respondLuxUpTime(res, method) {
  const now = realNow();
  if (method === 'PUT') {
    const r = luxBoost.activate(player.luxBoost, now, player.party);
    if (r.ok) { player.luxBoost = r.state; savePlayer(); console.log(`[lux boost] on until ${new Date(now + luxBoost.DURATION_MS).toISOString()}`); }
  }
  send(res, 200, { ret: ret(), luxUp: luxBoost.status(player.luxBoost, now, player.party) });
}
// Lux factor of /stage/clear: the Bonus Time of the story day (9a) times the Lux Boost (9c), at the moment of the clear
function clearLuxFactor(stageId, ms = realNow()) {
  return campaigns().effects(stageId).lux * luxBoost.factor(player.luxBoost, ms);
}

function respondLoginBonus(res) {
  // POST /login/bonus (azione 65, corpo isTrackingEnabled/advertisingId ignorato). Risposta:
  // loginBonus {continue {loginBonusId, dayCount}, total {loginBonusId, dayCount}, specials [id]}, tutti obbligatori.
  // I premi vanno nei Presents (la risposta non porta inventario).
  // Part 9b: the special logins of the story day (login_specials.json windows), each paid once (player.loginBonus.specials)
  const { state, rewards, response } = loginBonus.claim(player.loginBonus, clock.dayIndex(realNow()), masterRows('loginBonus'),
    { storyDay: loginSpecialStoryDay(), windows: readLoginSpecials(), force: BENCH_LOGIN_SPECIAL_FORCE });
  player.loginBonus = state;
  for (const r of rewards) addPresent(r.type, r.id, r.num, r.comment);
  if (rewards.length) console.log(`[login bonus] giorno ${state.total}: ${rewards.map((r) => `${r.type}/${r.id} x${r.num}`).join(', ')} nei Presents${response.specials.length ? `; specials ${response.specials.join(',')}` : ''}`);
  savePlayer();
  send(res, 200, { ret: ret(), loginBonus: response });
}

// ---------------------------------------------------------------------------
// Risposte generate dagli schemi (recon/out/api_responses_ww431.json): per le
// rotte che non gestiamo a mano, la risposta minima che il parser accetta. Ogni
// campo dello schema e' obbligatorio; gli array restano vuoti.
// ---------------------------------------------------------------------------
const API_SCHEMA_FILE = path.join(__dirname, '..', 'recon', 'out', 'api_responses_ww431.json');
// Gli schemi candidati di a private analysis tool (batch_schema) valgono solo dove manca una voce
// verificata.
const API_SCHEMA_AUTO_FILE = path.join(__dirname, '..', 'recon', 'out', 'api_responses_auto_ww431.json');
const API_SCHEMA = Object.assign(
  fs.existsSync(API_SCHEMA_AUTO_FILE) ? JSON.parse(fs.readFileSync(API_SCHEMA_AUTO_FILE, 'utf8')) : {},
  fs.existsSync(API_SCHEMA_FILE) ? JSON.parse(fs.readFileSync(API_SCHEMA_FILE, 'utf8')) : {});

function defaultFor(type) {
  switch (type) {
    case 'object': return {};
    case 'array': return [];
    case 'string': return '';
    case 'datetime': return serverTime();
    case 'bool': return false;
    default: return 0; // int, uint, int64, uint64
  }
}

function schemaResponse(apiPath) {
  const entry = API_SCHEMA[apiPath];
  if (!entry || !entry.fields) return null;
  const body = { ret: ret() };
  // i genitori prima dei figli: l'ordine alfabetico dei percorsi lo garantisce
  for (const p of Object.keys(entry.fields).sort()) {
    if (p.includes('[]')) continue;
    const keys = p.split('.');
    let o = body;
    for (const k of keys.slice(0, -1)) o = (o[k] ??= {});
    if (!(keys[keys.length - 1] in o)) {
      o[keys[keys.length - 1]] = entry.values && p in entry.values ? entry.values[p] : defaultFor(entry.fields[p]);
    }
  }
  // the owned Boosters in every schema-answered response that carries the list (advertisement, mission receive ...)
  if ('emblemIds' in body) body.emblemIds = activeEmblemIds();
  return body;
}

// GET /user (azione 1). Campi obbligatori: userData.user, userData.userPoint,
// userData.userDetail, userData.stageResumption, userData.medalResumption e
// userPopUp.isPopBenefitStone.
// Tipi da uno strumento di analisi privato (response_schema). I valori sono nostri segnaposto: un
// giocatore di livello 1, senza progressi.
const PLAYER_NAME = process.env.KHUX_PLAYER_NAME || 'Player';

// Il giocatore creato con POST /user/create. Si salva su disco (KHUX_SAVE, di default
// server/save/player.json, fuori dal repository) a ogni modifica e si ricarica
// all'avvio: chi ha gia' fatto il tutorial, rientrando, va dritto alla home con i suoi
// dati. Un solo giocatore per server; per ricominciare da capo si cancella il file.
const SAVE_FILE = process.env.KHUX_SAVE || path.join(__dirname, 'save', 'player.json');
const player = {
  name: PLAYER_NAME, gender: 0, unionId: 0, birthday: null, avatar: null, clearMissions: {}, lux: 0,
  created: false, // true dopo POST /user/create: non e' piu' un nuovo giocatore
  tutorialPhase: 0, // ultima fase di PUT /tutorial/status (50 prima del Prologue, 995 dopo)
};
{
  // I-486: a damaged file is repaired or replaced by its backup, never silently by a new player (save-file.js)
  const { data, from } = require('./save-file').readSave(SAVE_FILE);
  if (data) {
    Object.assign(player, data);
    console.log(`[save] giocatore caricato da ${SAVE_FILE}: ${player.name}, fase ${player.tutorialPhase}, ${player.lux} Lux`);
  } else console.log(`[save] nessun salvataggio in ${SAVE_FILE}: nuovo giocatore`);
  if (from !== 'file' && from !== 'none') console.warn(`[save] DAMAGED save file (${from}), kept as ${SAVE_FILE}.damaged`);
}
// Salvataggi di prima degli Avatar Coin: si accreditano una volta quelli degli obiettivi
// gia' compiuti
if (player.created && player.spherePoint === undefined) {
  player.spherePoint = 0;
  for (const [sid, done] of Object.entries(player.clearMissions || {})) {
    const st = masterRows('stage').find((r) => r.stageId === Number(sid));
    for (const n of done) if (st?.submissionRewardType?.[n - 1] === 14) player.spherePoint += st.submissionItemNum[n - 1];
  }
  console.log(`[save] Avatar Coin degli obiettivi gia' compiuti: ${player.spherePoint}`);
}

// Migrazione all'orologio finto (spec 3.7): orari salvati in ms reali. Le stringhe finte vecchie
// (ora che ripartiva dal 15/5/2021) non hanno un istante reale: getDatetime spostati in blocco con la
// piu' recente = adesso (l'ordine resta), regali +29 giorni, Beginner da adesso, training pronto,
// contatori dei periodi azzerati (cambiano scala).
function migrateClock() {
  if (!player.clockVersion) migrateClockV1();
  if (player.clockVersion === 1) migrateClockV2();
}
function migrateClockV1() {
  const now = realNow();
  const holders = [
    ...(player.medals || []), ...(player.keyblades || []), ...Object.values(player.sphere || {}),
    ...Object.values(player.medalSkills || {}), ...Object.values(player.medalTraits || {}).flat(),
  ].filter((o) => o && typeof o.getDatetime === 'string');
  const ms = (s) => Date.parse(s.replace(' ', 'T') + 'Z');
  const max = Math.max(0, ...holders.map((o) => ms(o.getDatetime)).filter(Number.isFinite));
  for (const o of holders) { const v = ms(o.getDatetime); o.getDatetime = Number.isFinite(v) ? now - (max - v) : now; }
  if (player.pet?.parts) for (const k of Object.keys(player.pet.parts)) player.pet.parts[k] = now;
  for (const p of player.presents || []) { p.limitDatetime = now + 29 * 86400000; p.created = now; }
  if (player.beginnerSince) player.beginnerSince = now;
  if (player.party && typeof player.party.createDate === 'string') player.party.createDate = now;
  player.missions = {};
  delete player.weeklyLux;
  delete player.clockSettled;
  if (player.pet?.training) { player.pet.training.readyAt = 0; player.pet.training.month = clock.monthIndex(now); }
  player.clockVersion = 1;
  savePlayer();
}
// clockVersion 2: alcuni orari erano gia' numeri prima della v1, ma in ms dell'ORA FINTA vecchia
// (maggio 2021, es. 1621144800000): la v1 (solo stringhe) li ha lasciati e risultavano del 2016.
// Ogni numero prima del 2022 e' ora finta vecchia: spostati in blocco come la v1 (il piu' recente =
// adesso, l'ordine resta), regali +29 giorni, Beginner da adesso. I numeri gia' reali non cambiano.
const OLD_FAKE_BEFORE = Date.UTC(2022, 0, 1);
function migrateClockV2() {
  const now = realNow();
  const old = (v) => typeof v === 'number' && v < OLD_FAKE_BEFORE;
  // [oggetto, campo] con un istante salvato
  const slots = [
    ...(player.medals || []), ...(player.keyblades || []), ...Object.values(player.sphere || {}),
    ...Object.values(player.medalSkills || {}), ...Object.values(player.medalTraits || {}).flat(),
  ].filter((o) => o && old(o.getDatetime)).map((o) => [o, 'getDatetime']);
  if (player.pet?.parts) for (const k of Object.keys(player.pet.parts)) if (old(player.pet.parts[k])) slots.push([player.pet.parts, k]);
  if (player.party && old(player.party.createDate)) slots.push([player.party, 'createDate']);
  const max = Math.max(0, ...slots.map(([o, k]) => o[k]));
  for (const [o, k] of slots) o[k] = now - (max - o[k]);
  for (const p of player.presents || []) {
    if (old(p.limitDatetime)) p.limitDatetime = now + 29 * 86400000;
    if (old(p.created)) p.created = now;
  }
  if (old(player.beginnerSince)) player.beginnerSince = now;
  player.clockVersion = 2;
  savePlayer();
}
if (player.created) migrateClock(); else player.clockVersion = 2; // nuovo giocatore: gia' in ms reali

// Unione valida (1-5) per chi ha gia' creato il giocatore (Review Focus 2 del piano 526-979, 21-10): la Q555 «Master
// of the Union» ha branchType 1 e il client vi carica mappoi_stg(18300 + unionId - 1) (Ursus 1 ... Leopardus 5); un
// salvataggio vecchio o un /user/create senza il campo ha unionId 0/assente e il client cercherebbe la 18299, che non
// esiste. Si corregge al caricamento (prima di qualunque /user: il client legge userDetail.unionId al login), alla
// creazione e a ogni userDetail. DEFAULT_UNION = 1 (Ursus): nessuna scelta da ricordare, la si cambia dal Profilo (/union).
const DEFAULT_UNION = 1;
function ensureUnion() {
  const id = Number(player.unionId);
  if (!player.created || (id >= 1 && id <= 5)) return player.unionId;
  console.log(`[save] unionId ${player.unionId} non valido: Unione ${DEFAULT_UNION} (la Q555 carica 18300 + unionId - 1)`);
  player.unionId = DEFAULT_UNION;
  savePlayer();
  return player.unionId;
}
ensureUnion();

var raidSaving;
function savePlayer() {
  if (raidSaving) return;
  fs.mkdirSync(path.dirname(SAVE_FILE), { recursive: true });
  fs.writeFileSync(SAVE_FILE + '.tmp', JSON.stringify(player, null, 1));
  fs.renameSync(SAVE_FILE + '.tmp', SAVE_FILE);
  questSupport?.publish();
  weeklyBoard?.publish();
}

// L'avatar del giocatore (updateAvatarData di /user/create): userAvatar (elementi di
// userAvatars) ed elementi di userAvatarParts. Al rientro la home costruisce l'avatar
// da qui: senza, crash.
const AVATAR_COORDINATE = 1;

function userAvatarData() {
  const a = player.avatar || {};
  return {
    myCoordinateNo: player.avatarCoordinate || AVATAR_COORDINATE, gender: a.gender ?? player.gender,
    hairPartsId: a.hairPartsId || 0, hairColorPartsId: a.hairColorPartsId || 0,
    facePartsId: a.facePartsId || 0, bodyPartsId: a.bodyPartsId || 0, skinPartsId: a.skinPartsId || 0,
    accessoriesPartsIds: a.accessoriesPartsIds || [],
  };
}

// Tutti gli abiti salvati (fino a 6, «Create and save up to six different patterns!»): l'indossato e quelli di
// player.avatarPatterns (myCoordinateNo -> parti), per /user/avatar/all e /user/avatar/update
const AVATAR_FIELDS = ['gender', 'hairPartsId', 'hairColorPartsId', 'facePartsId', 'bodyPartsId', 'skinPartsId', 'accessoriesPartsIds'];
// Always the 6 slots (I-262, 15-11): the orange OUTFIT button steps to the next slot by index, and with fewer entries the client
// aborted (std::out_of_range: vector, bench 15-11, no request sent). A slot never saved shows the worn outfit, as the Spirit's
// outfits do (pet.js coordinatesList).
const AVATAR_SLOTS = 6;
function userAvatarsData() {
  const worn = userAvatarData();
  const saved = player.avatarPatterns || {};
  const out = [];
  for (let no = 1; no <= AVATAR_SLOTS; no++) {
    const a = no === worn.myCoordinateNo ? null : saved[no];
    out.push(a ? { ...worn, ...a, myCoordinateNo: no, accessoriesPartsIds: a.accessoriesPartsIds || [] } : { ...worn, myCoordinateNo: no });
  }
  return out;
}

// POST /user/avatar/update (azione 43, Outfits > Save): corpo {updateAvatarData: [{myCoordinateNo, gender, defaultFlag,
// ...PartsId, accessoriesPartsIds}]}; defaultFlag 1 = l'abito da indossare. Risposta: userAvatars + userData (schema
// automatico). Senza gestore il client mostrava «200 ERROR :43» (tester del pacchetto, 25-10).
function respondAvatarUpdate(res, body) {
  for (const u of body?.updateAvatarData || []) {
    const no = Number(u.myCoordinateNo) || AVATAR_COORDINATE;
    const parts = Object.fromEntries(AVATAR_FIELDS.filter((k) => u[k] !== undefined).map((k) => [k, u[k]]));
    (player.avatarPatterns = player.avatarPatterns || {})[no] = parts;
    if (Number(u.defaultFlag) === 1 || no === (player.avatarCoordinate || AVATAR_COORDINATE)) {
      player.avatar = { ...(player.avatar || {}), ...parts };
      if (Number(u.defaultFlag) === 1) player.avatarCoordinate = no;
      player.gender = player.avatar.gender ?? player.gender;   // userData.user.gender follows the worn outfit (I-504)
    }
    console.log(`  [avatar] abito ${no}${Number(u.defaultFlag) === 1 ? ' (indossato)' : ''}: corpo ${parts.bodyPartsId}, accessori ${JSON.stringify(parts.accessoriesPartsIds)}`);
  }
  savePlayer();
  send(res, 200, { ret: ret(), userAvatars: userAvatarsData(), userData: { userPoint: userPointData(serverTime()), userDetail: userDetailData() } });
}

// The default avatar parts every player owns, both genders (I-263, 15-11): khuxwiki «Avatar Parts», «Obtained: Default» = the
// clothes Sporty Blue/Yellow, Cool Black/Red (M), Action Pink/Black, Cosmic Sky/Amber (F) with their gloves, the hairstyles Short,
// Faux Hawk, Layered (M), Asymmetrical, Layered Bob, Chignon Bun (F); faces (type 4: all 18 per gender, those with status 0 too, as the character creation offers them; I-471),
// skin colors (type 5) and hair colors (type 6) were all free choices (khuxwiki changelog: «New facial expressions and skin colors
// have been added» for everyone).
const AVATAR_DEFAULT_IDS = [1, 2, 7, 8, 11, 12, 13, 14, 109001, 109002, 109007, 109008, 109011, 109012, 109013, 109014,
  40001, 40002, 40003, 41002, 41003, 41005];
function avatarDefaultIds() {
  const rows = masterRows('avatarParts');
  const have = new Set(rows.map((r) => r.avatarPartsId));
  return [...AVATAR_DEFAULT_IDS.filter((id) => have.has(id)),
    ...rows.filter((r) => r.partsType === 4 || r.partsType === 5 || r.partsType === 6).map((r) => r.avatarPartsId)];
}

// the moment a part is earned (real ms), once: userAvatarPartsData sends it as getDatetime
function markPartTime(id) {
  player.avatarPartAt = player.avatarPartAt || {};
  if (!Number.isFinite(player.avatarPartAt[id])) player.avatarPartAt[id] = realNow();
}

// Parti possedute: quelle indossate (tipo dalla tabella avatarParts).
function userAvatarPartsData() {
  const a = userAvatarData();
  // indossate e guadagnate (premi degli Avatar Boards, player.avatarParts), più quelle di default
  const ids = [a.hairPartsId, a.hairColorPartsId, a.facePartsId, a.bodyPartsId, a.skinPartsId, ...a.accessoriesPartsIds,
    ...Object.values(player.avatarPatterns || {}).flatMap((p) => [p.hairPartsId, p.hairColorPartsId, p.facePartsId, p.bodyPartsId, p.skinPartsId, ...(p.accessoriesPartsIds || [])]),
    ...(player.avatarParts || []), ...avatarDefaultIds()].filter(Boolean);
  const rows = masterRows('avatarParts');
  // the time each part was earned or first listed (real ms, player.avatarPartAt): stable from one response to the next
  const at = player.avatarPartAt = player.avatarPartAt || {};
  const now = realNow();
  return [...new Set(ids)].map((id, i) => {
    if (!Number.isFinite(at[id])) at[id] = now;
    return {
      userAvatarPartsId: i + 1, // uint64
      partsType: rows.find((r) => r.avatarPartsId === id)?.partsType ?? 0,
      avatarPartsId: id,
      getDatetime: serverTimeAt(at[id]),
    };
  });
}

// Nuovo giocatore (tutorial dall'inizio) finche' non ha fatto /user/create.
// KHUX_NEWCOMER=0/1 lo forza, per le prove.
function isNewcomer() {
  if (process.env.KHUX_NEWCOMER === '0') return false;
  if (process.env.KHUX_NEWCOMER === '1') return true;
  return !player.created;
}

// Missioni dello stage completate finora (id 1-3, al massimo 3).
function stageClearMissions(stageId) {
  return player.clearMissions[stageId] || [];
}

function respondUserCreate(res, req) {
  // POST /user/create (azione 253), alla fine del tutorial iniziale (nome, data di
  // nascita, editor avatar, scelta della Union). Corpo: birthday, name, unionId,
  // updateAvatarData {gender, hairPartsId, hairColorPartsId, facePartsId,
  // bodyPartsId, skinPartsId, accessoriesPartsIds}. Risposta: systemLogin.newcomerKhux
  // (bool, il flag «nuovo giocatore») e gameLogin.acquirableLoginBonus (bool): entrambi
  // obbligatori.
  if (req) {
    player.name = req.name ?? player.name;
    player.unionId = Number(req.unionId ?? player.unionId) || 0;
    player.birthday = req.birthday ?? player.birthday;
    player.avatar = req.updateAvatarData ?? player.avatar;
    player.gender = player.avatar?.gender ?? player.gender;
  }
  player.created = true;
  ensureUnion(); // unionId assente o fuori 1-5 -> 1 (Q555)
  // primo ingresso: lo scostamento dell'ora finta si fissa qui come a /khux/login
  player.clockOffset = clock.twinOffset(realNow());
  grantMissingKeyblades(); // I-087: keyblade senza premio nel master
  savePlayer();
  send(res, 200, {
    ret: ret(),
    systemLogin: { newcomerKhux: false, newcomerDark: false },
    gameLogin: { acquirableLoginBonus: false },
  });
}

function deckStats() {
  const medals = masterRows('medal');
  let attack = 0;
  let defense = 0;
  const byId = new Map(userMedalList().map((m) => [m.userMedalId, m]));
  for (const id of deckMedalIds()) {
    const m = byId.get(id);
    const row = m && medals.find((r) => r.medalId === m.medalId);
    if (row) { const s = medalLevel.statsAt(row, m.level); attack += s.attack; defense += s.defense; }
  }
  return { attack, defense };
}

// Forzieri degli stage. Il client, aprendo un forziere,
// cerca in userTreasures l'elemento con lo stesso uniqueTreasureId e
// legge la riga di `reward` indicata dalla mappa (stage/mappoi_stg<id>_NN.bin
// dell'addnl); dei suoi premi tiene quelli il cui tipo compare, nella stessa
// posizione, in dropItemTypeIds. Tipi: 4 monete, 8 CP (Attack Prize,
// barra degli speciali), 9 HP. Prologue (1010): forziere arancione id 18, reward 81
// (record 948,1778,81,14,18 della sezione dei forzieri di mappoi_stg01010_01.bin:
// x, y, reward, tipo, id).
// Forzieri e nemici di ogni stage: server/game_data/stage_poi.json, generato dalle
// mappe con recon/tools/stage_poi.py (non versionato: dati di gioco). Le righe di
// reward le scrive make-game-tables.js: posizione 0 il premio del nemico (tipo 5),
// posizione 1 quello del forziere quando la riga serve a entrambi (es. la 1).
const ENEMY_DROP_TYPE = Number(process.env.KHUX_ENEMY_DROP_TYPE || 5);
let STAGE_POI = {};
try {
  STAGE_POI = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'stage_poi.json'), 'utf8'));
} catch {
  console.warn('[poi] server/game_data/stage_poi.json assente: forzieri e drop solo nel Prologue');
  STAGE_POI = { 1010: { chests: [{ uid: 18, reward: 81 }], enemies: [{ uid: 17 }] } };
}

function rewardRowById(rewardId) {
  return masterRows('reward').find((r) => r.rewardId === rewardId);
}
// I-516: the rare squads of the story quests (Eggs, Pretenders) that «can appear» (story_random_squads.json, make_story_random_squads.py),
// removed by stageRandomEnemies like those of the events; Proud Mode plays the same maps (poiStageId), so it has them too
for (const [id, uids] of Object.entries(require('./story_random_squads.json'))) if (STAGE_POI[id] && !STAGE_POI[id].random) STAGE_POI[id].random = uids;

// dropItemTypeIds di un nemico: per ogni premio della riga il suo tipo se e' un materiale (5) o una medaglia (3, quest
// Special), 0 altrove, senza gli 0 in coda (le righe della storia, tutte di tipo 5, danno [5] come prima).
// /stage/clear da' solo queste posizioni (banco 30-10: prima dava ogni tipo 5 della riga anche dove il client aveva 0)
// 32: Cross Coins of the Union Cross maps (original rows 800003-800030; no other map cites a type-32 row; bench 06-12)
const ENEMY_DROP_TYPES = [ENEMY_DROP_TYPE, 3, 15, 32]; // 15: Event Coins of an event quest (Events Part 3 Task 5; no other row has 15)
// I-440: four original rows (900007, 900030, 900050, 900067) hold a Medal no table we have knows (80073 ...): the client showed it as
// a blank «No. 0» Medal and closed on Sell or use. Such a position is no prize; the others of the row keep their place
const missingMedal = (type, id) => type === 3 && !masterDerived('medal', 'ids', (rows) => new Set(rows.map((r) => r.medalId))).has(id);
function enemyDropTypes(rewardId) {
  const row = rewardRowById(rewardId);
  if (!row) return [];
  const types = row.type.slice(0, 4).map((t, i) => (ENEMY_DROP_TYPES.includes(t) && !missingMedal(t, row.id?.[i]) ? t : 0));
  while (types.length && !types[types.length - 1]) types.pop();
  return types;
}

// Odds of a reward row: one independent chance per position, in ten-thousandths (10000 = always). Our story/Special rows
// are all 10000; the ORIGINAL rows served by events are not (62202, Dark-Winged Warrior 1/12: Moogle 15%, three Moogles 5%;
// the original table has sums up to 20,833, so the positions are rolled one by one, not as one share). Rolled at
// /stage/start, so the client shows exactly what /stage/clear pays (bench 07-11: all four were paid, x4 with Steal).
const ODDS_ALWAYS = 10000;
// bench only (run-server.ps1 -DropLuck): every position wins, to see the rare prizes (gold bags) without farming
const BENCH_DROP_LUCK = process.env.KHUX_BENCH_DROP_LUCK === '1';
// Bench switch (Part 9a Task 1): campaign ids listed as active whatever the day, to see which side applies each evCampaign
// type (docs/notes/campaigns.md). Comma-separated ids; unset = none.
const BENCH_CAMPAIGN_FORCE = String(process.env.KHUX_CAMPAIGN_FORCE || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
if (BENCH_CAMPAIGN_FORCE.length) console.log(`[campaigns] bench KHUX_CAMPAIGN_FORCE: ${BENCH_CAMPAIGN_FORCE.join(',')}`);
// Bonus Times of the story day (Events Part 9a, campaigns.js): the ids of GET /campaign and /stage/start (raid AP 0 ids of
// routes-raid.js, the day's rows of campaign_days.json, the bench ids) and the AP charged at /stage/start
let campaignRoutesCache = null, campaignDaysCache = null;
function readCampaignDays() {
  const file = path.join(MASTER_DIR, 'campaign_days.json');
  if (!fs.existsSync(file)) return {};
  const st = fs.statSync(file);
  if (!campaignDaysCache || campaignDaysCache.mtimeMs !== st.mtimeMs || campaignDaysCache.size !== st.size) campaignDaysCache = { mtimeMs: st.mtimeMs, size: st.size, days: JSON.parse(fs.readFileSync(file, 'utf8')) };
  return campaignDaysCache.days;
}
function campaigns() {
  return campaignRoutesCache ??= require('./campaigns').campaignRoutes({
    masterRows, readDays: readCampaignDays, realNow, log: (m) => console.log(m), benchIds: () => BENCH_CAMPAIGN_FORCE,
    storyWeek: () => { const c = storyCtx(); return { shopFrom: c.shopFrom, shopTo: c.shopTo }; },
    raidIds: (ms) => raid().campaignIds(ms), raidStageAp: (id, ms) => raid().stageAp(id, ms),
    useAp: (id) => Number(stageRowOf(id)?.useAp) || 0,
  });
}
const servedCampaignIds = () => campaigns().ids();
function rollDropTypes(rewardId, types, rng = Math.random) {
  if (BENCH_DROP_LUCK) rng = () => 0;
  // «Rare items drop rate up!» of the story day on the quest being played (campaigns.js, type 1): odds x power / 10000
  // Events Part 10c: the Bonus Time hours of the event of the quest (entry.timeWindows dropBoost, event-time-windows.js) on top
  let evFactor = 1;
  try { evFactor = eventTimeWindows.dropFactor((eventRoutes().entryOfStage(player.currentStageId) || {}).timeWindows, realNow()); } catch (e) { console.log(`[events] bonus hours ${player.currentStageId}: ${e.message}`); }
  const boost = campaigns().effects(player.currentStageId).drop * evFactor;
  const odds = (rewardRowById(rewardId)?.odds || []).map((o) => (boost > 1 && o < ODDS_ALWAYS ? Math.min(ODDS_ALWAYS - 1, Math.trunc(o * boost)) : o));
  const out = types.map((t, i) => (t && (odds[i] ?? ODDS_ALWAYS) >= ODDS_ALWAYS ? t : t && rng() * ODDS_ALWAYS < odds[i] ? t : 0));
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
}

// dropItemTypeIds di un forziere: per ogni premio della riga il suo tipo, 0 dove il
// premio e' del nemico (materiale: nel forziere resta vuoto)
function chestDropTypes(rewardId) {
  const row = rewardRowById(rewardId);
  if (!row) return [];
  return row.type.slice(0, 4).map((t, i) => (t === ENEMY_DROP_TYPE || missingMedal(t, row.id?.[i]) ? 0 : t));
}

// Mappa (POI) dello stage giocato: una riga Proud (stageKind 4, I-200) usa quella della storia (stageBinId, come il
// client che carica mappoi_stg<stageBinId>); le varianti della Q555 Proud (1018300 + unionId - 1) -> 18300 + unionId - 1
function poiStageId(stageId) {
  const id = Number(stageId);
  const row = stageRowOf(id);
  if (row && row.stageKind === PROUD_KIND && row.stageBinId) return row.stageBinId + (id - row.stageId);
  // a Japan-only raid quest (I-232, make-raid.js) plays on the map file of a worldwide raid quest: stageBinId, as the client
  if (row && id >= 980000 && id <= 989999 && row.stageBinId >= 980000 && row.stageBinId <= 989999 && row.stageBinId !== id) return row.stageBinId;
  // an event quest (make-events.js) plays on the map of its record: stageBinId = the map key, as the client loads mappoi_stg<stageBinId>
  if (row && row.stageBinId && eventRoutes().isEventStage(id)) return row.stageBinId;
  // a Special quest on its original map (I-348 Adamantite Ore Challenge, make-special.js donorStages): stageBinId = the JP map key
  if (special.originalMapKey(row)) return row.stageBinId;
  return id;
}
const poiOf = (stageId) => STAGE_POI[poiStageId(stageId)];

// positions rolled with the row's odds like the enemy drops (I-283: the original prize boxes hold medals with odds)
function stageTreasures(stageId, rng = Math.random) {
  return (poiOf(stageId)?.chests || [])
    .map((c) => ({ uniqueTreasureId: c.uid, dropItemTypeIds: rollDropTypes(c.reward, chestDropTypes(c.reward), rng) }))
    .filter((t) => t.dropItemTypeIds.some(Boolean));
}

// /stage/start: the chest contents rolled for this play, kept for /stage/clear (player.chestDrops), which pays their medals
// Chance spawns (plan 2026-11-23-chance-spawns-materials): userRandomEnemies [{uniqueSymbolEnemyId}] names the squads the client
// REMOVES from the map for this play (WW 4.3.1 FUN_007a1690 / FUN_00e60610: squad int [5] = uid; the client lowers STG [8]/[9]
// itself). The POI «random» list (gen_story_maps.py for generated maps, random_squads.json for original ones) holds the squads a
// source says «can appear»: each is removed with probability 1/2 (our rate, the original one is unknown); the target never.
// Rare Enemy Perk (owner 16-12-2026): the official notice «アバターパーツのラック値について» (sqex-bridge information 20192,
// 11-08-2016): effect = original effect x (100% + the luck values of the worn parts of that kind, which add up). Avatar parts
// luxCategory 3 = rare enemy luck, luxAddRate = the value x 100 (+2 = 200). Our chance spawns are the rare enemies: the original
// base chance is unknown (ours 1/2, randomRate), the perk multiplies it as in the original. Percent points, e.g. +2 +4 +4 = 10.
const RARE_LUCK_CATEGORY = 3;
function rareEnemyLuck() {
  const a = userAvatarData();
  const worn = new Set([a.hairPartsId, a.hairColorPartsId, a.facePartsId, a.bodyPartsId, a.skinPartsId, ...(a.accessoriesPartsIds || [])]
    .filter(Boolean));
  return masterRows('avatarParts').filter((r) => worn.has(r.avatarPartsId) && r.luxCategory === RARE_LUCK_CATEGORY)
    .reduce((sum, r) => sum + (Number(r.luxAddRate) || 0), 0) / 100;
}

function stageRandomEnemies(stageId, rng = Math.random, luck = rareEnemyLuck()) {
  const poi = poiOf(stageId);
  if (!poi || !Array.isArray(poi.random)) return [];
  // randomRate (optional, per stage) = the chance to APPEAR (user 23-11: the Countdown Fireworks 0.9, whose «x15» objectives need
  // almost every squad); default 1/2; times (100% + Rare Enemy Perk of the worn avatar parts), at most 1
  const rate = Math.min(1, (Number.isFinite(poi.randomRate) ? poi.randomRate : 0.5) * (1 + (luck || 0) / 100));
  return poi.random.filter((uid) => uid !== poi.target && rng() < 1 - rate).map((uid) => ({ uniqueSymbolEnemyId: uid }));
}

function startTreasures(req, rng = Math.random) {
  const stageId = Number(req?.stageId ?? START_STAGE_ID);
  const list = stageTreasures(stageId, rng);
  player.chestDrops = { stageId, types: Object.fromEntries(list.map((x) => [x.uniqueTreasureId, x.dropItemTypeIds])) };
  return list;
}

// Drop dei nemici: userEnemyDropItems[] (uniqueEnemyId, dropItemTypeIds
// int[] <= 4, stealType), come per i forzieri. uniqueEnemyId = ultimo numero del
// record del nemico nella mappa (x, y, enemyId, 1, 1, 1, 1, id). Il contenuto e' la
// riga di reward del nemico (make-game-tables.js; 1 se l'uid non ha record), tipi per posizione
// (enemyDropTypes). Sul banco: con tipo 5 (materiale) il
// nemico lascia un sacchetto argento, contato dall'HUD in alto; in CONGRATULATIONS i
// sacchetti si aprono e rivelano l'oggetto. Non tutti gli uid dei nemici compaiono
// come record nella mappa (es. 1 nel Prologue): si mandano tutti quelli da 1 al
// massimo, tolti i forzieri (stesso spazio di id).
// I-446: a Special entry with bonus drops (make-special.js bonusDrops) shares its reward rows among its quests: the second position is
// only for the quests marked bonusDrop, the others (bonusDrop false) drop the first alone
let noBonusStages = null;
function noBonusDrop(stageId) {
  if (!noBonusStages) noBonusStages = new Set(specialIndex().entries.flatMap((e) => (e.stages || []).filter((s) => s.bonusDrop === false).map((s) => s.stageId)));
  return noBonusStages.has(stageId);
}
function stageEnemyDrops(stageId, rng = Math.random) {
  const poi = poiOf(stageId);
  if (!poi) return [];
  const chests = new Set(poi.chests.map((c) => c.uid));
  const max = Math.max(0, ...poi.enemies.map((e) => e.uid));
  const ids = [];
  for (let id = 1; id <= max; id++) if (!chests.has(id)) ids.push(id);
  const rows = new Map(poi.enemies.map((e) => [e.uid, e.reward]));
  // allenamento (970000): nessun drop, anche se i record della mappa restano sulla riga 1 (revisione finale Special)
  const training = poiStageId(stageId) === TRAINING_STAGE_ID;
  const plain = noBonusDrop(stageId);
  return ids.map((id) => {
    const rewardId = rows.get(id) ?? 1, types = enemyDropTypes(rewardId);
    return { uniqueEnemyId: id, dropItemTypeIds: training ? [] : rollDropTypes(rewardId, plain && rewardId !== 1 ? types.slice(0, 1) : types, rng), stealType: 0 };
  });
}

// Trick Steal del pet (I-137): il client manda isSteal a /stage/start se un trick aperto ha invokeType 1;
// il server sceglie il drop rubato (stealType != 0: banner e recovery_skill alla morte del nemico)
// e a /stage/clear ne da' la quantita' x skillValue3, la stessa che il client mostra nei risultati (max
// sv3 dei trick con invokeType 1). Lista della community: 50% di attivazione quando un nemico lascia un drop, una volta per battaglia: un tiro
// del 50% per nemico con drop, in ordine casuale (I-502), il primo che riesce.
const STEAL_CHANCE = 0.5;
function stealMultiplier() {
  if (!petOn()) return 0;
  const open = new Set(pet().petSubslotData().openSkillIds);
  return Math.max(0, ...masterRows('petSkill').filter((r) => open.has(r.skillId) && r.invokeType === 1).map((r) => r.skillValue3 || 0));
}
// I-502: the enemies are tried in random order: from the first uid on, half of the Steals of a quest hit always the same enemy
function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
function applySteal(stageId, drops, rng = Math.random, mult = stealMultiplier()) {
  player.steal = null;
  if (mult < 2) return drops;
  const rows = new Map((poiOf(stageId)?.enemies || []).map((e) => [e.uid, e.reward]));
  // solo i nemici con un record nella mappa: gli altri uid (mandati per sicurezza, es. 1) non compaiono mai (banco 20-10)
  const withDrop = drops.filter((d) => rows.has(d.uniqueEnemyId) && (d.dropItemTypeIds || []).some(Boolean));
  // solo banco: KHUX_BENCH_STEAL_UID forza il nemico rubato (prova del crash di I-137)
  const forced = Number(process.env.KHUX_BENCH_STEAL_UID || 0);
  const hit = forced ? withDrop.find((d) => d.uniqueEnemyId === forced) : shuffled(withDrop, rng).find(() => rng() < STEAL_CHANCE);
  if (!hit) return drops;
  player.steal = { stageId, uid: hit.uniqueEnemyId, mult };
  console.log(`[pet] Steal: drop del nemico ${hit.uniqueEnemyId} x${mult}`);
  return drops.map((d) => (d === hit ? { ...d, stealType: 1 } : d));
}

// /stage/start: the drops rolled for this play, kept for /stage/clear (player.enemyDrops), then the pet Steal
function startEnemyDrops(req, roomDrops) {
  const stageId = Number(req?.stageId ?? START_STAGE_ID);
  const drops = roomDrops ?? stageEnemyDrops(stageId);
  player.enemyDrops = { stageId, types: Object.fromEntries(drops.map((d) => [d.uniqueEnemyId, d.dropItemTypeIds])) };
  if (req?.isSteal) return applySteal(stageId, drops);
  player.steal = null;
  return drops;
}

// userData.userPoint, in GET /user e in POST /stage/start.
// Il livello del giocatore e' il rango Lux: la barra dei risultati
// usa userDetail.luxRank come livello e userPoint.lux come valore,
// contro le soglie cumulative needExp della tabella player (righe lv e lv+1). Con
// luxRank 0 la soglia del livello 1 e' 0: «LEVEL UP!» e barra piena a ogni stage.
function sphereBonus() {
  return player.sphereBonus || { hp: 0, ap: 0, cost: 0 };
}

function luxRankFor(lux) {
  // fino al livello massimo (misc 100): la tabella ha una riga in piu' (make-lux-levels.js)
  const max = miscValue(100, 999);
  const rows = masterRows('player').filter((r) => r.lv >= 1 && r.lv <= max && r.needExp <= lux);
  return Math.max(1, ...rows.map((r) => r.lv));
}

// AP. Il client (AP mostrato e secondi al pieno) ricalcola
// da solo la ricarica: se ap < maxAp e lastApDatetime e' passato, AP = ap + (secondi
// trascorsi) / (misc 101 x 60), fino a maxAp; con ap >= maxAp mostra ap e non ricarica
// (l'AP oltre il massimo viene dal level up o dal recupero con jewel). Il server tiene
// ap e l'istante reale da cui conta la ricarica (player.ap, player.apTime) e fa lo
// stesso conto. maxAp = misc 301 (16) + i nodi AP degli Avatar Boards (I-478).
// Optional free AP refill (tester request, user 04-12; off by default = the original 100 Jewels): KHUX_FREE_AP_REFILL=1 makes
// POST /shop/ap/recover free and serves misc 112 (the price the AP popup shows) as 0. Declared in the Notices.
const FREE_AP_REFILL = process.env.KHUX_FREE_AP_REFILL === '1';
const apRefillCost = () => (FREE_AP_REFILL ? 0 : miscValue(112, 100));
// the served misc changes with the option: each session whose option differs from the last one raises player.apFreeRev, which
// enters the master revision (never lowered: the client keeps the highest revision it has seen)
function freeApSession(on = FREE_AP_REFILL) {
  const sig = on ? 1 : 0;
  if (sig !== (player.apFreeSig ?? 0)) { player.apFreeSig = sig; player.apFreeRev = (player.apFreeRev || 0) + 1; }
}
// Optional Japanese voices in special attacks (user 09-12-2026, off by default = the worldwide game, which had none):
// KHUX_JP_VOICES=1 serves the voiced burst rows on their JP copy (jp-voices.js). The served burst table changes with the
// option: like the free AP refill, each session whose option differs from the last raises player.jpVoiceRev (master revision)
const jpVoices = require('./jp-voices');
const JP_VOICES = process.env.KHUX_JP_VOICES === '1';
function jpVoiceSession(on = JP_VOICES) {
  const sig = on ? jpVoices.SIGNATURE : 0;   // the list's signature: a new list with the option on = a new revision too
  if (sig !== (player.jpVoiceSig ?? 0)) { player.jpVoiceSig = sig; player.jpVoiceRev = (player.jpVoiceRev || 0) + 1; }
}
function miscValue(id, def) {
  return masterRows('misc').find((r) => r.miscId === id)?.value ?? def;
}

function apRecoverMs() {
  return (miscValue(101, 3) || 3) * 60 * 1000; // misc 101 = 3: 1 AP ogni 3 minuti
}

// HP del giocatore: colonna hp della tabella player al rango Lux + i nodi HP degli Avatar Boards
const playerHp = () => levelHp(luxRankFor(player.lux)) + sphereBonus().hp;

// I-478: the level only unlocks Avatar Boards, it raises neither AP nor cost: base misc 301 / 302 + the boards' nodes (198 AP and
// 223 cost with every board, as in the original videos). The ap / cost columns of the player table are not used.
const maxAp = () => miscValue(301, 16) + sphereBonus().ap;
const maxDeckCost = () => miscValue(302, 38) + sphereBonus().cost;

// AP attuale e istante (ms reali) da cui conta il prossimo punto
function apState(nowMs = realNow()) {
  const max = maxAp();
  if (typeof player.ap !== 'number') return { ap: max, time: nowMs };
  let ap = player.ap, time = Number(player.apTime) || nowMs;
  if (ap < max && time <= nowMs) {
    const n = Math.floor((nowMs - time) / apRecoverMs());
    if (ap + n >= max) { ap = max; time = nowMs; } else { ap += n; time += n * apRecoverMs(); }
  } else if (ap >= max) time = nowMs;
  return { ap, time };
}

// Cambia l'AP di delta (negativo = spesa). Se prima era pieno la ricarica parte da
// adesso, altrimenti conserva il punto parziale gia' maturato.
function changeAp(delta, nowMs = realNow()) {
  const st = apState(nowMs);
  player.ap = Math.max(0, st.ap + delta);
  player.apTime = st.ap >= maxAp() ? nowMs : st.time;
  return player.ap;
}

// Posti medaglia (userDetail.maxMedal). Base: KHUX_MAX_MEDAL o 300 (segnaposto), sempre sopra le
// medaglie possedute; player.medalMaxExtra = posti comprati con Increase Storage (I-100).
const MEDAL_MAX_LIMIT = 3000;        // «(Max: 3000 slots)» del popup
const MEDAL_MAX_STEP = 5, MEDAL_MAX_COST = 100;   // «Spend 100 Jewels ... by 5 slots?»
function maxMedal() {
  const base = Math.max(Number(process.env.KHUX_MAX_MEDAL || 300), (player.medals || []).length + 50);
  return Math.min(MEDAL_MAX_LIMIT, base + (player.medalMaxExtra || 0));
}

// GET /shop/campaign (azione 167): ultima richiesta della catena di «Unlock All» / pulsanti d'acquisto
// (GET /payment/info, /user/shop, /shop/campaign; tmp/unlock_spike/FINDINGS.md, opzione A). Con l'header
// x-sqex-hole-retry "0" (o assente) risponde HTTP 400 con ret.error: il client lo mostra come popup. Alla ritentata
// (header diverso da "0") risponde 200 come prima. Anti-ciclo: mai due 400 in 10 s di tempo reale.
// Lo stato HTTP si cambia con KHUX_CAMPAIGN_ERROR_STATUS (default 400; 503 al banco) senza toccare il codice.
const CAMPAIGN_ERROR_TEXT = 'Jewels cannot be bought on this server.\nLocked Special quests open on their weekday,\n'
  + 'or every day with the Weekly Missions VIP.\nSee Notices for details.';
let campaignErrorAt = -Infinity;
function respondShopCampaign(res, headers, statusOverride) {
  const retry = String((headers || {})['x-sqex-hole-retry'] === undefined ? '0' : headers['x-sqex-hole-retry']).trim();
  const now = realNow();
  if (retry === '0' && now - campaignErrorAt >= 10000) {
    campaignErrorAt = now;
    const code = statusOverride || Number(process.env.KHUX_CAMPAIGN_ERROR_STATUS) || 400;
    return send(res, code, { ret: { ...ret(), error: CAMPAIGN_ERROR_TEXT }, cpType: 0, cpTitle: '' });
  }
  return send(res, 200, { ret: ret(), cpType: 0, cpTitle: '' });
}

// POST /shop/medal/max (azione 71, Shop > Increase Storage), corpo {count} = scatti del cursore
// del popup PopupNormal_MedalPossessed1. Risposta: solo userData.userDetail
// (obbligatorio: senza, «200 ERROR :71»); i jewel il client li rilegge con
// GET /user/stone. Ogni scatto: +5 posti, -100 jewel.
function respondMedalMax(res, body) {
  const now = serverTime();
  const room = Math.floor((MEDAL_MAX_LIMIT - maxMedal()) / MEDAL_MAX_STEP);
  const n = Math.min(Math.max(1, Number(body?.count) || 1), room);
  const cost = n * MEDAL_MAX_COST;
  if (n > 0 && (player.freeStone || 0) >= cost) {
    player.freeStone -= cost;
    player.medalMaxExtra = (player.medalMaxExtra || 0) + n * MEDAL_MAX_STEP;
    savePlayer();
    console.log(`  [increase storage] +${n * MEDAL_MAX_STEP} posti (${maxMedal()}), -${cost} jewel`);
  } else console.log(`  [increase storage] rifiutato: count ${body?.count}, jewel ${player.freeStone || 0}, posti ${maxMedal()}`);
  send(res, 200, { ret: ret(), userData: { userPoint: userPointData(now), userDetail: userDetailData() } });
}

// Shop > Draw (docs/notes/shop.md; spec 2026-10-16-shop-banner-design.md 9). Catalogo dei banner
// originali scritto da recon/tools/make_banner_catalog.py (server/game_data/gacha_catalog.json); senza
// catalogo la lista ha solo la piastra Banner Catalog. KHUX_GACHA_SHOW: rowId separati da virgola
// mostrati nella lista anche se bloccati o fuori periodo (prove al banco). KHUX_GACHA_SIZES: numeri di
// medaglie con l'animazione del risultato nelle risorse (lwf/raisedraw/demo/raidgacha_result_display_NN,
// recon/tools/import_jp_raisedraw.py).
const GACHA_FILE = process.env.KHUX_GACHA_BANNERS || path.join(__dirname, 'game_data', 'gacha_catalog.json');
const GACHA_IMG = process.env.KHUX_GACHA_IMG || path.join(__dirname, 'game_data', 'gacha_img');
// Immagini con il bollino «KEPT IN SHOP» del banner fissato (bannerUrl .../<id>-kept<stile>.png, stile = gacha.KEPT_STYLE): generate una volta da
// recon/tools/kept_banner_badge.py (Pillow) e tenute accanto alle altre immagini generate, fuori dal repo
const GACHA_IMG_KEPT = process.env.KHUX_GACHA_IMG_KEPT || path.join(__dirname, 'game_data', 'gacha_img_kept');
// Icone originali delle valute del Catalog (recon/tools/shop_icons.py): solo le chiavi della lista, mai un percorso libero
const SHOP_ICONS = process.env.KHUX_SHOP_ICONS || path.join(__dirname, 'game_data', 'shop_icons');
// Scheda Special: indice delle quest (server/make-special.js) e immagini dei banner (recon/tools/make_special_banners.py),
// dati di gioco fuori dal repo
const SPECIAL_FILE = process.env.KHUX_SPECIAL_INDEX || path.join(__dirname, 'game_data', 'special.json');
const SPECIAL_IMG = process.env.KHUX_SPECIAL_IMG || path.join(__dirname, 'game_data', 'special_img');
// icone del catalogo Special (recon/tools/special_icons.py: originali del client o disegnate): solo le chiavi della lista
const SPECIAL_ICONS = process.env.KHUX_SPECIAL_ICONS || path.join(__dirname, 'game_data', 'special_icons');
let specialMemo = null;
const RAID_INDEX = process.env.KHUX_RAID_INDEX || path.join(__dirname, 'game_data', 'raids.json');
const RAID_MODELS = process.env.KHUX_RAID_MODELS || path.join(__dirname, 'game_data', 'raid_models.json');
const RAID_IMG = process.env.KHUX_RAID_IMG || path.join(__dirname, 'game_data', 'raid_img');
// Union Cross Catalog banners (/web/multi/img/v<N>/<eventKey>.png): game_data/multi_img/<eventKey>.png, 0.png the plate; none: 404
const MULTI_IMG = process.env.KHUX_MULTI_IMG || path.join(__dirname, 'game_data', 'multi_img');
// Coliseum Catalog cards (make_special_banners.py --section colosseum): catalog.png (the banner) and <colosseumStageId>.png (git-ignored)
const COLOSSEUM_IMG = process.env.KHUX_COLOSSEUM_IMG || path.join(__dirname, 'game_data', 'colosseum_img');
// Game Catalog banner (make_special_banners.py --section game): <GAME_CATALOG_EV>.png (git-ignored)
const CATALOG_IMG = process.env.KHUX_CATALOG_IMG || path.join(__dirname, 'game_data', 'catalog_img');
// original notices of the raids (make-raid-notices.js, git-ignored SQUARE ENIX text), read at request time (a new file is seen
// without a restart); absent or broken: null, the notice pages say «not available»
const RAID_NOTICES = process.env.KHUX_RAID_NOTICES || path.join(__dirname, 'game_data', 'raid_notices.json');
let raidNoticesMemo = { mtime: -1, doc: null };
function raidNotices() {
  try {
    const mtime = fs.statSync(RAID_NOTICES).mtimeMs;
    if (mtime !== raidNoticesMemo.mtime) raidNoticesMemo = { mtime, doc: JSON.parse(fs.readFileSync(RAID_NOTICES, 'utf8')) };
    return raidNoticesMemo.doc;
  } catch { raidNoticesMemo = { mtime: -1, doc: null }; return null; }
}
// original notices of the Shop banners (make-shop-notices.js, git-ignored SQUARE ENIX text), read at request time like the raid
// ones; absent or broken: null, the Details pages show no «Original notice» part
const SHOP_NOTICES = process.env.KHUX_SHOP_NOTICES || path.join(__dirname, 'game_data', 'shop_notices.json');
let shopNoticesMemo = { mtime: -1, doc: null };
function shopNotices() {
  try {
    const mtime = fs.statSync(SHOP_NOTICES).mtimeMs;
    if (mtime !== shopNoticesMemo.mtime) shopNoticesMemo = { mtime, doc: JSON.parse(fs.readFileSync(SHOP_NOTICES, 'utf8')) };
    return shopNoticesMemo.doc;
  } catch { shopNoticesMemo = { mtime: -1, doc: null }; return null; }
}
let raidMemo = null;
// Event quests (make-events.js, not versioned): the entries listed in the Events tab after the raids (routes-events.js)
const EVENT_INDEX = process.env.KHUX_EVENT_INDEX || path.join(__dirname, 'game_data', 'events.json');
let eventMemo = null;
// original notices of the events (make-event-notices.js, git-ignored SQUARE ENIX text), read at request time as the raid ones
// (a new file is seen without a restart); absent or broken: null, the notice pages say «not available». Cards: game_data/event_img.
const EVENT_NOTICES = process.env.KHUX_EVENT_NOTICES || path.join(__dirname, 'game_data', 'event_notices.json');
const EVENT_IMG = process.env.KHUX_EVENT_IMG || path.join(__dirname, 'game_data', 'event_img');
let eventNoticesMemo = { mtime: -1, doc: null };
function eventNotices() {
  try {
    const mtime = fs.statSync(EVENT_NOTICES).mtimeMs;
    if (mtime !== eventNoticesMemo.mtime) eventNoticesMemo = { mtime, doc: JSON.parse(fs.readFileSync(EVENT_NOTICES, 'utf8')) };
    return eventNoticesMemo.doc;
  } catch { eventNoticesMemo = { mtime: -1, doc: null }; return null; }
}
const KEPT_BADGE_PY = path.join(__dirname, '..', 'recon', 'tools', 'kept_banner_badge.py');
const keptFailed = new Set();
// File del banner con il bollino (generato se manca o se l'originale e' piu' recente); se non riesce, quello normale
// name: file name without .png in GACHA_IMG (medal banner id, or pet<id> for the Spirit Blind Box plates)
function keptImageFile(id, name = String(id)) {
  const src = path.join(GACHA_IMG, `${name}.png`), dst = path.join(GACHA_IMG_KEPT, `${name}-kept${gacha.KEPT_STYLE}.png`);
  if (!fs.existsSync(src)) return src;
  try {
    if (fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) return dst;
    if (keptFailed.has(id)) return src;
    fs.mkdirSync(GACHA_IMG_KEPT, { recursive: true });
    const tmp = `${dst}.${process.pid}.tmp`;
    require('child_process').execFileSync(process.env.KHUX_PYTHON || 'python', ['-I', KEPT_BADGE_PY, src, tmp], { timeout: 20000, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    fs.renameSync(tmp, dst);
    return dst;
  } catch (e) {
    keptFailed.add(id);
    try { fs.rmSync(`${dst}.${process.pid}.tmp`, { force: true }); } catch { /* niente da togliere */ }
    const nl = String.fromCharCode(10), err = String(e.stderr || '').trim().split(nl).pop() || e.message.split(nl)[0]; // ultima riga di Python (es. ModuleNotFoundError: PIL)
    console.log(`  [gacha] immagine -kept ${id}: ${err}; servo quella normale`);
    return src;
  }
}
const GACHA_SHOW = new Set((process.env.KHUX_GACHA_SHOW || '').split(',').map((s) => s.trim()).filter(Boolean));
const GACHA_SIZES = new Set((process.env.KHUX_GACHA_SIZES || '1,3,10').split(',').map(Number));
const GACHA_WIDEST_DAY = '2021-06-29'; // ultimo giorno del gioco: il pool piu' largo di un banner permanente
let gachaCatalogMemo = null;
let gachaSearchMemo = null; // indice dei nomi per la ricerca del Catalog: { day, entries: [{ banner, names }] }
const gachaPoolCache = new Map(); // `${drawMedalTypeId}@${asOf}` -> expandPool
// Un banner estraibile (non catalogOnly, non evolve) con uno slot senza medaglie alla sua stella o sotto
// anche alla data piu' larga (rollDraw lancerebbe) passa a catalogOnly 'NO_MEDALS': fuori dalla lista e
// non estraibile, ma resta nel catalogo WebView con il suo stato (oggi B0370 e B0418 «Blue Fairy Deal»:
// le Blue Fairy arriveranno col PvP). Le medaglie impilabili non entrano nei pool (validPack, Task 3),
// tranne i banner evolve: l'estrazione restituisce l'id della cella (respondGachaDraw).
function sanitizeBanners(catalog) {
  const banners = catalog.banners.map((b) => {
    if (b.catalogOnly || b.pool?.mode === 'evolve') return b;
    let pool = {};
    try { pool = gachaData.expandPool(b, catalog, gachaData.asOf(b, GACHA_WIDEST_DAY)).pool; } catch (e) {
      console.log(`  [gacha] ${b.rowId} ${b.name}: ricetta del pool guasta (${e.message})`); // scartato qui sotto
    }
    const has = (r) => (pool[r] || pool[String(r)] || []).length > 0;
    const bad = gachaData.slotRarities(b).find((rare) => ![1, 2, 3, 4, 5, 6, 7].filter((r) => r <= rare).some(has));
    if (bad === undefined) return b;
    console.log(`  [gacha] ${b.rowId} ${b.name}: banner tolto dallo Shop, nessuna medaglia a ${bad}★ o sotto`);
    return { ...b, catalogOnly: 'NO_MEDALS' };
  });
  return { ...catalog, banners };
}
const gachaCatalog = () => (gachaCatalogMemo ??= sanitizeBanners(gacha.withTicketDraws(gachaData.loadCatalog(GACHA_FILE))));
// righe boosted del master medal (medal-boost.boostedIndex: 'normale:str:def' -> medalId), per enhance.boosted
let gachaBoostMemo = null;
const gachaBoostedIndex = () => (gachaBoostMemo ??= medalBoost.boostedIndex(masterRows('medal')));
function reloadGachaBanners() { gachaCatalogMemo = null; gachaBoostMemo = null; gachaPoolCache.clear(); gachaSearchMemo = null; }

// Punto della storia del giocatore: ultima quest superata (1-979, STORY_LAST) e data della sua tranche.
// storyDay = primo giorno della settimana dello Shop (rotazione I-165): data dei pool dei PERMANENT e della regola
// 13-bis; shopFrom/shopTo = la settimana mostrata. player.gacha.rot ricorda in che settimana reale si e' entrati nella
// tranche della storia, cosi' la rotazione parte dalla sua prima settimana.
// Le stagioni dello Shop si decidono all'ora reale del login (sessionRealMs, come il conto alla rovescia del master servito):
// una stagione compare al primo login dentro la finestra e sparisce al primo login dopo la fine.
// Stagionali attive alla data reale (spec Shop sp3 4.2): banner dell'edizione piu' recente sbloccata di ogni stagione,
// nell'ordine della tabella, e la fine della finestra (ms) di ciascuno per il conto alla rovescia. Senza effetti collaterali.
function seasonCtx(realMs) {
  const storyQuest = stageNumber(lastStoryStageId());
  const seasons = gachaSeasons.seasonBanners(gachaCatalog().banners, realMs, (b) => b.unlockQuest <= storyQuest && gacha.drawable(b, GACHA_SIZES));
  const seasonEnds = new Map();
  for (const s of seasons) for (const b of s.banners) if (!seasonEnds.has(b.drawMedalTypeId)) seasonEnds.set(b.drawMedalTypeId, s.end);
  return { seasonal: seasons.flatMap((s) => s.banners), seasonEnds };
}
// Banner fissato del giocatore (spec Shop sp3 6.2) se e' ancora fissabile; w = finestra dello Shop (w.day = inizio del periodo)
const pinnedNow = (storyQuest, w) => gacha.pinnedBanner(gachaCatalog().banners, player, { storyQuest, sizes: GACHA_SIZES, show: GACHA_SHOW, periodStart: w.day });
function storyCtx() {
  const storyQuest = stageNumber(lastStoryStageId());
  const week = clock.weekIndex(realNow());
  const g = (player.gacha ||= {});
  const w = gachaData.shopWindow(gachaCatalog(), storyQuest, week, g.rot);
  if (!g.rot || g.rot.day !== w.day) { g.rot = { day: w.day, week }; savePlayer(); }
  const pinned = pinnedNow(storyQuest, w);
  return { storyQuest, storyDay: w.from, shopFrom: w.from, shopTo: w.to, shopWeek: w, ...seasonCtx(sessionRealMs()), pinned,
    periodStart: w.day, pinnedRowId: pinned?.rowId, pinnedName: pinned?.name };
}
// Pool del banner alla data di riferimento (i PERMANENT seguono la storia); undefined per i banner
// senza composizione (INCOMPLETE): detailPage li mostra senza probabilita'.
function expandFor(b, ctx = storyCtx()) {
  if (b.catalogOnly === 'INCOMPLETE' || !(b.rarityMix || []).length) return undefined;
  const asOf = gachaData.asOf(b, ctx.storyDay), key = `${b.drawMedalTypeId}@${asOf}`;
  if (!gachaPoolCache.has(key)) gachaPoolCache.set(key, gachaData.expandPool(b, gachaCatalog(), asOf));
  return gachaPoolCache.get(key);
}
// Indice dei nomi per la ricerca per medaglia del Catalog (sp3 7.1): per ogni banner i nomi delle medaglie del pool espanso
// alla data della storia piu' quelli scritti nel catalogo (vetrina, lista, riserve, pity). Si calcola una volta per storyDay
// (cambia quando la tranche o la settimana dello Shop cambia) e resta in memoria; expandFor che lancia: niente pool, restano
// i nomi delle garanzie.
function gachaSearchEntries(ctx) {
  if (gachaSearchMemo?.day === ctx.storyDay) return gachaSearchMemo.entries;
  const medalNames = new Map(masterRows('medal').map((m) => [m.medalId, m.name]));
  const entries = gachaCatalog().banners.map((banner) => {
    const g = banner.guarantee || {};
    const names = new Set([...(banner.pool?.featured || []), ...(g.list || []), ...(g.pityNames || []), ...(g.slots || []).flatMap((s) => s.names || [])]);
    let ex;
    try { ex = expandFor(banner, ctx); } catch (e) { console.log(`  [gacha] ${banner.rowId} ${banner.name}: pool non espandibile per la ricerca (${e.message})`); }
    const ids = [...Object.values(ex?.pool || {}).flat(), ...(ex?.weighted || []).map(([id]) => id)];
    for (const id of ids) { const n = medalNames.get(id); if (n) names.add(n); }
    return { banner, names: [...names] };
  });
  gachaSearchMemo = { day: ctx.storyDay, entries };
  return entries;
}
// Banner della lista attuale (stessa scelta di /gacha/list)
const gachaShopList = (ctx = storyCtx()) => gacha.shopBanners(gachaCatalog().banners, { ...ctx, sizes: GACHA_SIZES, show: GACHA_SHOW });

// Piastre con la striscia della garanzia (gacha.warrantFields): il pool alla data del giocatore da' i bersagli della pity.
// drawMedalTypeId dell'ultima /gacha/list inviata (in memoria, per processo): e' cio' che il client ha a schermo
let gachaLastListed = new Set();
const gachaListWarned = new Set(); // banner il cui pool non si espande per /gacha/list (log una volta)
function respondGachaList(res) {
  const migrate = !player.drawTickets, listed = player.gacha?.listedCurrency, ctx = storyCtx();
  // expandFor che lancia: niente pool, warrantMedalIds dal catalogo (gacha.warrantFields), una riga di log per banner
  const exFor = (b) => {
    try { return expandFor(b, ctx); } catch (e) {
      if (!gachaListWarned.has(b.drawMedalTypeId)) {
        gachaListWarned.add(b.drawMedalTypeId);
        console.log(`  [gacha] ${b.rowId} ${b.name}: pool per la striscia della pity non espandibile (${e.message})`);
      }
      return undefined;
    }
  };
  // validComment della riga drawMedalType servita (gacha.guardWarrant: con 0 warrantMedalIds non e' mai vuota)
  const comments = new Map(masterRows('drawMedalType').map((r) => [r.drawMedalTypeId, r.validComment]));
  const medalRows = masterRows('medal');
  const safeMedalId = medalRows.find((r) => r.type === 1 && !r.groupId)?.medalId;
  // I-153: nomi della tabella medal servita (un id per nome nella striscia, lunghezza oltre il limite del client)
  const nameOf = new Map(medalRows.map((r) => [r.medalId, r.name]));
  const data = gacha.gachaListData(gachaCatalog().banners, player, { realMs: realNow(), webBase: WEB_BASE, sizes: GACHA_SIZES, show: GACHA_SHOW,
    ...ctx, exFor, catalog: gachaCatalog(), validCommentOf: (b) => comments.get(b.drawMedalTypeId), safeMedalId, nameOf,
    tutorial: gacha.tutorialOpen(player, ctx.storyQuest) });
  if (migrate || player.gacha.listedCurrency !== listed) savePlayer();
  gachaLastListed = new Set(data.gachaList.map((x) => x.drawMedalTypeId));
  data.petGachaList = petPlates(ctx);
  send(res, 200, { ret: ret(), ...data });
}

// POST /gacha/draw (azione 76): risposta con userData.userPoint, userMedals, userSkills,
// userMaterials, gachaBonus, firstGetUserMedalIds, userMedalIds, effectNumbers (tutti
// obbligatori) e guiltBurstFirst/MaxUserMedalIds. Un rifiuto
// risponde solo {ret}: «200 ERROR :76» e il client torna allo Shop. Si estrae solo dai
// banner della lista attuale, dell'ultima /gacha/list inviata o di KHUX_GACHA_SHOW: una richiesta forgiata non arriva ai
// banner fuori periodo. L'ultima lista conta perche' il client non ricarica /gacha/list quando il Catalog si chiude: pin,
// unpin o cambio di settimana a Shop aperto lasciano a schermo piastre che la lista attuale non ha piu'.
// Potenziamenti del catalogo v3 (sotto-progetto 2b, rollDraw extras): boosted = la riga boosted del master al
// posto della normale (cella propria, validPack 0); preset = pallini (fino a maxEnhanceCount della burst, gia'
// corretto da burstDotFixes in make-game-tables) e guilt al massimo del Tier (guilt 'max': pallini sempre pieni,
// ricerca §3); maxSkill = una delle abilita' presenti in skill.json (a caso), al livello massimo; pityGift = la
// medaglia di supporto nel Present Box quando scatta la pity. Nova: guiltBurstFirst/MaxUserMedalIds (popup acceso,
// KHUX_GUILT_BURST_POPUP=0 lo spegne, guilt-burst.js).
function respondGachaDraw(res, body) {
  player.medals = player.medals || []; // salvataggio nuovo: l'elenco nasce alla prima medaglia
  const now = serverTime(), realMs = realNow(), ctx = storyCtx();
  // the tutorial draw (I-266): its own banner, outside the catalogue, while the tutorial window is open
  const tutorialDraw = Number(body?.drawMedalTypeId) === gacha.TUTORIAL_BANNER.drawMedalTypeId && gacha.tutorialOpen(player, ctx.storyQuest);
  const banner = tutorialDraw ? gacha.TUTORIAL_BANNER : gachaData.bannerById(gachaCatalog().banners, body?.drawMedalTypeId);
  // I-334 (bench 27-11, the original draw popup): a draw may take the storage up to maxMedal + MEDAL_OVER; quests are blocked by the
  // client while over capacity. Room counted as the client counts (medalCells).
  const freeSlots = maxMedal() + MEDAL_OVER - medalCells();
  let why = gacha.checkDraw(banner, player, body, { ...ctx, realMs, freeSlots, sizes: GACHA_SIZES, show: GACHA_SHOW, vip: vipActive(realMs) });
  if (!why && !GACHA_SHOW.has(banner.rowId) && !gachaShopList(ctx).includes(banner) && !gachaLastListed.has(banner.drawMedalTypeId)) why = `${banner.rowId} non e' nella lista dello Shop`;
  if (why) {
    console.log(`  [gacha] estrazione rifiutata: ${why} (corpo ${JSON.stringify(body)})`);
    return send(res, 200, { ret: ret() });
  }
  const snap = inventorySnapshot(now);
  const owned = new Set(albumMedalList().map((m) => m.medalId)); // I-535: «NEW» = never had (the Album), not «not in the storage»
  let draw;
  const boosted = gachaBoostedIndex();
  const boostedOf = (id, str, def) => boosted.get(`${id}:${str}:${def}`);
  try { draw = tutorialDraw ? { medalIds: [banner.medalId] } : gachaData.rollDraw(banner, expandFor(banner, ctx), Math.random, gacha.drawState(player, banner), { boostedOf }); } catch (e) {
    console.log(`  [gacha] estrazione impossibile, niente addebitato: ${e.message}`);
    return send(res, 200, { ret: ret() });
  }
  // consegna e addebito insieme: un errore a meta' riporta il giocatore com'era (copia JSON, la stessa
  // forma del salvataggio), cosi' non resta addebitato con meta' delle medaglie; l'addebito va per ultimo
  const undo = JSON.stringify(player);
  const userMedalIds = [], first = [];
  // draw result overlay per medal (gacha.drawEffect: 2 rainbow ring, 1 starburst); the banner's top rarity (no rarity mix,
  // as the tutorial draw: 7, no starburst by rarity)
  const effects = [], topRare = Math.max(0, ...(banner.rarityMix || []).map(([r]) => r)) || 7;
  let price, shownGift = null;
  try {
    const medalRows = new Map(masterRows('medal').map((m) => [m.medalId, m]));
    const packed = new Set([...medalRows.values()].filter((m) => m.validPack).map((m) => m.medalId));
    const skills = skillRowsById();
    const skillByName = new Map([...skills.values()].map((r) => [medalBoost.norm(r.name), r]));
    let bursts = null; // masterRows('burst') solo se serve (7 MB)
    const drawAt = gachaData.asOf(banner, ctx.storyDay); // data dell'estrazione per la regola 13-bis
    draw.medalIds.forEach((medalId, i) => {
      grantItem(3, medalId, 1);
      const newId = player.medals[player.medals.length - 1].userMedalId;
      // il client cerca ogni id in userMedals: per le impilabili la cella ha l'id della prima copia
      const cell = packed.has(medalId) ? stackedMedalList().find((c) => c.copies.includes(newId)) : null;
      const id = cell ? cell.userMedalId : newId;
      userMedalIds.push(id);
      if (!owned.has(medalId)) { first.push(id); owned.add(medalId); }
      // abilita' estratte (SKILL_TABLES): stesso formato dell'Overwrite, livello 1
      const sk = gachaData.rollSkill(banner.skill, i, skills, Math.random);
      if (sk && !packed.has(medalId)) {
        player.nextUserSkillId = (player.nextUserSkillId || 0) + 1;
        (player.medalSkills ||= {})[newId] = { userSkillId: player.nextUserSkillId, skillId: sk, level: 1, exp: 0, getDatetime: realNow() };
      }
      const x = draw.extras?.[i], row = medalRows.get(medalId);
      // Tier della riga; una boosted senza Tier prende quello della normale (groupId)
      const tier = row ? row.guiltValue || medalRows.get(row.groupId)?.guiltValue || 0 : 0;
      // decisione 13-bis, regola originale (gacha-data.MAX_GUILT_FROM: notice 48236, Tier 9 dal 2019-01-01; notice
      // 56838, Tier 10 dal 2019-09-01): una 7★ di quel Tier estratta da un banner con data (asOf, la stessa delle
      // medaglie del pool) da quel giorno, boosted comprese, arriva con pallini e guilt al massimo. Prima, e per le
      // altre, solo col preset.
      const rule = !!row && gachaData.maxGuiltRule(row.rare, tier, drawAt);
      effects[userMedalIds.length - 1] = gacha.drawEffect({ rare: row?.rare || 0, boosted: !!x?.boostedFrom, topRare,
        guiltMax: !!row && !packed.has(medalId) && (rule || x?.preset?.guilt === 'max') && medalGuilt.guiltRange(masterRows('guiltProb'), tier).max > 0 });
      if ((x?.preset || rule) && row && !packed.has(medalId)) {
        bursts ??= new Map(masterRows('burst').map((b) => [b.burstId, b]));
        const maxDots = row.validBurst ? bursts.get(row.burstId)?.maxEnhanceCount || 0 : 0;
        // preset e regola insieme: il massimo dei due
        const max = rule || x?.preset?.guilt === 'max';
        const dots = max || x?.preset?.dots === 'max' ? maxDots : Math.max(0, Math.min(Number(x?.preset?.dots) || 0, maxDots));
        const guilt = max ? medalGuilt.guiltRange(masterRows('guiltProb'), tier).max : 0;
        setMedalState(newId, { burstUpperNumber: dots, ...(guilt ? { guiltFactor: guilt } : {}) });
      }
      // maxSkill: una delle abilita' presenti in skill.json (a caso), al livello massimo; nessuna presente: niente
      const skillExpRows = medalSkillTables().expRows;
      const have = (x?.skills || []).map((n) => skillByName.get(medalBoost.norm(n))).filter(Boolean);
      if (have.length && !packed.has(medalId)) {
        const s = have[Math.min(have.length - 1, Math.floor(Math.random() * have.length))];
        player.nextUserSkillId = (player.nextUserSkillId || 0) + 1;
        (player.medalSkills ||= {})[newId] = { userSkillId: player.nextUserSkillId, skillId: s.skillId, level: s.maxLv || 1,
          exp: skillExpRows.get(s.expType) ? medalSkill.expToReach(skillExpRows.get(s.expType), s.maxLv || 1) : 0, getDatetime: realNow() };
      }
    });
    // Gifts of the draw: the items of the banner (Magic Mirror, Gems...) and the support Medal of a guarantee that has just
    // paid (guarantee.pityGift). I-537: as in the original the first one goes straight to the player and the window after the
    // draw shows it; without room for a gift Medal, and for any other gift, the Present Box (spec 9.2)
    const pityGift = banner.guarantee?.pityGift;
    const gifts = (banner.bonus || []).map((g) => [g, 'Bonus: ']);
    if (draw.pityFired && Array.isArray(pityGift)) gifts.push([pityGift, 'Guaranteed bonus: ']);
    const windowGift = gacha.giftOf(banner);
    for (const [[type, itemId, n, skillId], label] of gifts) {
      const num = n || 1, isMedal = type === 3;
      if (!shownGift && windowGift && windowGift.type === type && windowGift.id === itemId
        && (isMedal ? !missingMedal(type, itemId) && medalCells() + num <= maxMedal() + MEDAL_OVER : type === 5)) {
        grantItem(type, itemId, num, { skillId });
        let ids = [];
        if (isMedal) {
          const fresh = player.medals.slice(-num).map((m) => m.userMedalId);
          // a stack is one cell for the client, with the id of its first copy
          ids = packed.has(itemId) ? [...new Set(stackedMedalList().filter((c) => c.copies.some((x) => fresh.includes(x))).map((c) => c.userMedalId))] : fresh;
        }
        shownGift = { type, num, userMedalIds: ids };
        continue;
      }
      const sk = skillId && skillRowsById().get(skillId)?.name;
      addPresent(type, itemId, num, label + banner.name + (sk ? ` (${sk})` : ''), skillId);
    }
    // I-330: the Limited VIP Coins of the original deal, per draw, straight into the balance (userPoint.limitedVipPoint)
    const vipCoins = gacha.vipCoinsOf(banner);
    if (vipCoins) player.limitedVipPoint = (player.limitedVipPoint || 0) + vipCoins;
    missionCount('draw', 1); // Beginner «Draw Medal»: una per richiesta riuscita, non per medaglia
    price = gacha.payDraw(banner, player, realMs, draw.featured);
    // slot 3 dello Spirit Training: 5 Deal da 10 medaglie in Jewel (pet.js noteDraw)
    if (petOn()) pet().noteDraw({ payType: banner.payType, lotCount: banner.lotCount, freeDaily: gacha.isFreeDaily(banner) });
  } catch (e) {
    for (const k of Object.keys(player)) delete player[k];
    Object.assign(player, JSON.parse(undo));
    console.log(`  [gacha] ${banner.rowId}: consegna fallita, niente addebitato ne' consegnato: ${e.message}`);
    return send(res, 200, { ret: ret() });
  }
  savePlayer();
  const boostedLog = (draw.extras || []).filter((x) => x.boostedFrom).length;
  console.log(`  [gacha] ${banner.rowId} ${banner.name}: -${price} ${gacha.walletName(banner)}, medaglie ${draw.medalIds.join(',')}`
    + `${boostedLog ? `, boosted ${boostedLog}` : ''}${draw.pityFired ? ', pity' : ''}`);
  // userPointData (livello del Nova: refresh mette in attesa le copie appena arrivate) prima di inventoryBlocks,
  // che porta guiltBurstFirst/MaxUserMedalIds (guiltBurst().lists())
  send(res, 200, { ret: ret(), userData: { userPoint: userPointData(now) }, ...inventoryBlocks(now, snap), ...gacha.drawResultFields(userMedalIds, first, effects, shownGift) });
}

// Spirit Blind Box (pet draws, pet-draw.js, server/pet_draws.json; 03-11). On only with the Spirit (KHUX_PET) and
// KHUX_PET_DRAW=1: a draw loads lwf/petdraw/* (import_jp_raisedraw.py), which a client without the resources of 03-11
// lacks (crash). Deals of the Shop week of the Story plus the kept past one (player.gacha.pinnedPet, Banner Catalog).
const PET_DRAW = PET_ENABLED && process.env.KHUX_PET_DRAW === '1';
let petDrawMemo = null;
function petDraws() {
  const rows = masterRows('petParts');
  if (petDrawMemo?.rows === rows) return petDrawMemo;
  const story = gachaCatalog().story || [];
  const banners = petDraw.loadDraws(rows).map((b) => ({ ...b, unlockQuest: petDraw.unlockQuest(story, b.start) }));
  petDrawMemo = { rows, banners, elsewhere: petDraw.elsewhereIds(masterRows, banners) };
  return petDrawMemo;
}
const ownedPartIds = () => new Set(pet().ownedParts().map((x) => x.petPartsId));
function petListed(ctx = storyCtx()) {
  if (!PET_DRAW || !petOn()) return [];
  return petDraw.listed(petDraws().banners, { shopFrom: ctx.shopFrom, shopTo: ctx.shopTo, storyQuest: ctx.storyQuest, periodStart: ctx.periodStart, keptRowId: player.gacha?.pinnedPet });
}
function petPageCtx(fromCatalog) {
  const d = petDraws(), story = storyCtx();
  return { banners: d.banners, rows: d.rows, elsewhere: d.elsewhere, owned: PET_DRAW ? ownedPartIds() : new Set(), fromCatalog,
    // in the Shop by its dates (the kept one is shown as «Kept»)
    listedIds: new Set(petListed(story).filter((b) => b.start <= story.shopTo && b.end >= story.shopFrom).map((b) => b.drawPetTypeId)),
    keptRowId: player.gacha?.pinnedPet, keepableOf: (b) => petDraw.keepable(b, { periodStart: story.periodStart, storyQuest: story.storyQuest }) };
}
function petPlates(ctx) {
  const d = petDraws(), owned = PET_DRAW ? ownedPartIds() : new Set();
  // kept = the Catalog's kept deal shown outside its dates (inside them it is a normal plate of the week)
  const keptOf = (b) => b.rowId === player.gacha?.pinnedPet && !(b.start <= ctx.shopTo && b.end >= ctx.shopFrom);
  return petListed(ctx).map((b, i) => petDraw.plate(b, WEB_BASE, petDraw.PET_SORT_FIRST + i, owned, d.rows, d.elsewhere, keptOf(b), gacha.KEPT_STYLE));
}
// POST /gacha/petdraw (action 176), body {drawPetTypeId} only: one part not owned, price in Jewels (free first, as the
// medal draws: the client checks free + paid). Refusal = {ret} only («200 ERROR :176», the client goes back to the Shop).
function respondPetDraw(res, body) {
  const now = serverTime(), realMs = realNow();
  const b = petListed().find((x) => x.drawPetTypeId === Number(body?.drawPetTypeId));
  const refuse = (why) => { console.log(`  [petdraw] refused: ${why} (body ${JSON.stringify(body)})`); return send(res, 200, { ret: ret() }); };
  if (!PET_DRAW) return refuse('pet draws off (KHUX_PET_DRAW=1 and KHUX_PET=1)');
  if (!b) return refuse(`deal ${body?.drawPetTypeId} not in the Shop`);
  if ((player.freeStone || 0) < b.price) return refuse(`Jewels ${player.freeStone || 0} < ${b.price}`);
  const d = petDraws();
  const got = petDraw.drawPart(b, ownedPartIds(), d.rows, d.elsewhere);
  if (!got) return refuse(`${b.rowId}: sold out`);
  if (!pet().grantPart(got.petPartsId)) return refuse(`part ${got.petPartsId} not granted`);
  player.freeStone -= b.price;
  savePlayer();
  const row = d.rows.find((r) => r.petPartsId === got.petPartsId);
  console.log(`  [petdraw] ${b.rowId}: -${b.price} Jewels, part ${got.petPartsId} ${row.name}${got.extended ? ' (extension)' : ''}, ${got.left} left`);
  const own = pet().ownedParts().find((x) => x.petPartsId === got.petPartsId);
  send(res, 200, { ret: ret(), ...petDraw.drawResponse(got.petPartsId, row.partsType, own?.getDatetime || outTime(realMs),
    { userPoint: userPointData(now), userDetail: userDetailData() }) });
}

// Pagine WebView dello Shop (Details della piastra Catalog e di ogni banner, Draw Odds) e immagini
// 640x140 dei banner (bannerUrl, scaricate dal client via http). Nomi delle medaglie dal master
// (gli id evolve, es. 301495, non sono in catalog.medals); skill solo se presenti in skill.json.
function respondGachaWeb(res, url) {
  const p = url.split('?')[0];
  const html = (s, code = 200) => { const b = Buffer.from(withPhone(s), 'utf8'); res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); res.end(b); };
  const img = /^\/web\/gacha\/img\/(\d+)(?:-kept(\d+)|-v(\d+))?\.png$/i.exec(p);
  if (img) {
    if (img[2] && Number(img[2]) !== gacha.KEPT_STYLE) return html('not found', 404); // stile vecchio o sconosciuto
    // -v<N>: versione della grafica, solo per la piastra Catalog (bannerUrl di gacha.catalogRow), file 9001.png
    // e per la piastra del tutorial (gacha.TUTORIAL_BANNER.imgStyle, file 10.png): il client tiene in cache ogni URL
    const vOk = (Number(img[1]) === gachaData.CATALOG_ID && Number(img[3]) === gacha.CATALOG_PLATE_STYLE)
      || (Number(img[1]) === gacha.TUTORIAL_BANNER.drawMedalTypeId && Number(img[3]) === gacha.TUTORIAL_BANNER.imgStyle);
    if (img[3] && !vOk) return html('not found', 404);
    const file = img[2] ? keptImageFile(Number(img[1])) : path.join(GACHA_IMG, `${Number(img[1])}.png`);
    if (!fs.existsSync(file)) return html('not found', 404);
    const b = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
    return res.end(b);
  }
  // Spirit Blind Box (03-11): plate image (game_data/gacha_img/pet<id>.png), Details, Draw Odds
  const pimg = /^\/web\/gacha\/petimg\/(\d+)(?:-kept(\d+))?\.png$/i.exec(p);
  if (pimg) {
    if (pimg[2] && Number(pimg[2]) !== gacha.KEPT_STYLE) return html('not found', 404); // old or unknown badge style
    const file = pimg[2] ? keptImageFile(Number(pimg[1]), `pet${Number(pimg[1])}`) : path.join(GACHA_IMG, `pet${Number(pimg[1])}.png`);
    if (!fs.existsSync(file)) return html('not found', 404);
    const b = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
    return res.end(b);
  }
  const pdet = /^\/web\/gacha\/petdetail\/(\d+)$/i.exec(p), podds = /^\/web\/gacha\/petodds\/?(\d*)$/i.exec(p);
  if (pdet || podds) {
    const pctx = petPageCtx(/[?&]from=catalog/.test(url));
    const one = pctx.banners.find((x) => x.drawPetTypeId === Number((pdet || podds)[1]));
    if (pdet) return one ? html(petDrawPages.detailPage(one, pctx)) : html('not found', 404);
    return html(petDrawPages.oddsPage(one ? [one] : petListed(), pctx));
  }
  const icon = /^\/web\/gacha\/icon\/([a-z]+)\.png$/.exec(p);
  if (icon) {
    const file = gacha.PAY_ICON_KEYS.includes(icon[1]) && path.join(SHOP_ICONS, `${icon[1]}.png`);
    if (!file || !fs.existsSync(file)) return html('not found', 404);
    const b = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length, 'Cache-Control': 'public, max-age=3600' });
    return res.end(b);
  }
  // /web/gacha/search?q=<testo>: ids dei banner del Catalog con una medaglia che contiene il testo (vuoto = tutti)
  if (/^\/web\/gacha\/search$/i.test(p)) {
    const q = new URLSearchParams(url.split('?')[1] || '').get('q') || '';
    const b = Buffer.from(JSON.stringify({ ids: [...gacha.medalSearch(gachaSearchEntries(storyCtx()), q)] }), 'utf8');
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': b.length });
    return res.end(b);
  }
  const banners = gachaCatalog().banners, story = storyCtx(), shop = gachaShopList(story);
  const ctx = { ...story, sizes: GACHA_SIZES, show: GACHA_SHOW, shown: new Set(shop.map((b) => b.drawMedalTypeId)) };
  // I-536: the day each banner of the period comes to the Shop, for the state in the list and the Details
  if (/^\/web\/gacha\/(catalog$|detail\/)/i.test(p)) { ctx.realMs = realNow(); ctx.returnWeeks = gacha.shopReturnWeeks(gachaCatalog(), rotationOpts(ctx.realMs)); }
  if (/^\/web\/gacha\/catalog$/i.test(p)) {
    const cat = gacha.catalogPage(banners, { ...ctx, spirit: PET_DRAW });
    if (!PET_DRAW) return html(cat);
    const pctx = petPageCtx(true);
    return html(cat.replace('<div class="dim" id="dim">', `${petDrawPages.catalogSection(pctx.banners, pctx)}<div class="dim" id="dim">`));
  }
  const medalNames = new Map(masterRows('medal').map((m) => [m.medalId, m.name]));
  // /web/gacha/odds/<drawMedalTypeId> (id accodato dal client): le probabilita' di quel banner;
  // senza id o con la piastra Catalog (9001) quelle dei banner della lista
  const odds = /^\/web\/gacha\/odds\/?(\d*)$/i.exec(p);
  if (odds) {
    const one = gachaData.bannerById(banners, odds[1]);
    const list = one ? [one] : shop;
    return html(gacha.oddsPage(list.map((banner) => ({ banner, ex: expandFor(banner, story), medalNames }))));
  }
  // /web/gacha/notice/<drawMedalTypeId>[?n=<noticeId>][&from=catalog]: the banner's original notice (shop-notice-pages.js)
  const fromCatalog = /[?&]from=catalog\b/.test(url);
  const nt = /^\/web\/gacha\/notice\/(\d+)$/i.exec(p);
  if (nt) {
    const nb = gachaData.bannerById(banners, nt[1]);
    return html(shopNoticePages.noticePage(nb, shopNotices(), new URLSearchParams(url.split('?')[1] || '').get('n'), { fromCatalog }));
  }
  const det = /^\/web\/gacha\/detail\/(\d+)$/i.exec(p);
  const banner = det && gachaData.bannerById(banners, det[1]);
  if (!banner) return html('<!doctype html><meta charset="utf-8"><body style="background:#043654;color:#fff;font:18px sans-serif">Banner not found.</body>', 404);
  const skillNames = new Set(masterRows('skill').map((r) => r.name));
  const medalAttr = new Map(masterRows('medal').map((m) => [m.medalId, m.attribute]));
  const noticeSection = shopNoticePages.detailSection(banner, shopNotices(), { fromCatalog });
  return html(gacha.detailPage(banner, expandFor(banner, story), medalNames, { ...ctx, skillNames, medalAttr, fromCatalog, noticeSection }));
}

// POST /web/gacha/pin/<drawMedalTypeId> e /web/gacha/unpin (spec Shop sp3 6.3), dai pulsanti dei Details dal Catalog.
// Fissa solo i banner fissabili (gacha.pinnable); risposta JSON {ok, why?}.
function respondGachaPost(res, url) {
  const p = url.split('?')[0];
  const json = (code, o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length }); res.end(b); };
  if (/^\/web\/gacha\/unpin$/i.test(p)) {
    if (player.gacha) delete player.gacha.pinned;
    savePlayer();
    return json(200, { ok: true });
  }
  // Spirit Blind Box: one kept past deal, apart from the medal banner (player.gacha.pinnedPet)
  if (/^\/web\/gacha\/unpinpet$/i.test(p)) {
    if (player.gacha) delete player.gacha.pinnedPet;
    savePlayer();
    return json(200, { ok: true });
  }
  const pp = /^\/web\/gacha\/pinpet\/(\d+)$/i.exec(p);
  if (pp) {
    const b = PET_DRAW && petDraws().banners.find((x) => x.drawPetTypeId === Number(pp[1]));
    const story = storyCtx();
    if (!b || !petDraw.keepable(b, { periodStart: story.periodStart, storyQuest: story.storyQuest })) return json(409, { ok: false, why: 'this deal cannot be kept in the Shop' });
    (player.gacha ||= {}).pinnedPet = b.rowId;
    savePlayer();
    return json(200, { ok: true });
  }
  const m = /^\/web\/gacha\/pin\/(\d+)$/i.exec(p);
  if (!m) return json(404, { ok: false, why: 'unknown route' });
  const banner = gachaData.bannerById(gachaCatalog().banners, m[1]);
  if (!banner) return json(404, { ok: false, why: 'unknown banner' });
  const story = storyCtx();
  if (!gacha.pinnable(banner, { storyQuest: story.storyQuest, sizes: GACHA_SIZES, show: GACHA_SHOW, periodStart: story.periodStart })) {
    return json(409, { ok: false, why: 'this banner cannot be kept in the Shop' });
  }
  (player.gacha ||= {}).pinned = banner.rowId;
  savePlayer();
  return json(200, { ok: true });
}

function respondUnionParade(res) {
  const week = clock.weekIndex(realNow()) - 1;
  return send(res, 200, { ret: ret(), unionParade: {
    rankingUnionResult: weeklyBoard.parade(week), rankingUnionTopRanker: [],
  } });
}

// POST /union/change (azione 74, Other > Transfer Unions > OK > scelta della Union > OK), corpo
// {unionId} 1-5. Stessa risposta della 71: solo userData.userDetail, i jewel il client li
// rilegge. «It will cost 100 Jewels». Hosted weekly earnings remain with their original Union.
const UNION_CHANGE_COST = 100;
function respondUnionChange(res, body) {
  const now = serverTime();
  const id = Number(body?.unionId);
  if (Number.isInteger(id) && id >= 1 && id <= 5 && id !== player.unionId && (player.freeStone || 0) >= UNION_CHANGE_COST) {
    console.log(`  [union] ${player.unionId} -> ${id}, -${UNION_CHANGE_COST} jewel`);
    if (weeklyBoard) {
      weeklyLux();
      player.weeklyLux.lux = 0;
    }
    player.unionId = id;
    player.freeStone -= UNION_CHANGE_COST;
    savePlayer();
  } else console.log(`  [union] rifiutato: unionId ${body?.unionId}, attuale ${player.unionId}, jewel ${player.freeStone || 0}`);
  send(res, 200, { ret: ret(), userData: { userPoint: userPointData(now), userDetail: userDetailData() } });
}

// Elemento giocatore (supportUsers di /stage/support/list, partyLeader e partyUserList del
// party): il giocatore stesso con una medaglia (userMedal, userSkills[], userAvatar).
// La medaglia condivisa (Share, player.supportUserMedalId) come userMedal; se manca, la prima dell'elenco
function sharedMedalData(now) {
  const list = userMedalsData(now);
  return list.find((u) => u.userMedalId === player.supportUserMedalId) || list[0];
}

function selfPlayerElement(now, medal, partyId = 0) {
  const ownPartyId = partyId || partyPair.localPartyId(player);
  return {
    supportUserId: partyPair.localUserId(), level: luxRankFor(player.lux), unionId: player.unionId, userName: player.name,
    ...playerTitleIds(), addKizunaPoint: 0,
    keybladeId: favoriteKeyblade().keybladeId, partyId: ownPartyId,
    isParty: ownPartyId ? 1 : 0, isGuilt: isGuiltUnlocked(), isLinkThumbnail: 0, // isGuilt 0: il client nasconde l'icona del tier (I-218)
    userMedal: medal, userSkills: userSkillsData(now).filter((s) => s.userMedalId === medal.userMedalId),
    userAvatar: userAvatarData(),
    lastActionDatetime: now, earnLuxRank: 0,
  };
}

// I-235: the client keeps ONE payType 8 balance (limitedDrawTicket2) from the last userPoint it received and the Shop
// plate reads it before /gacha/list (which carries no userPoint) can change it. So every userPoint carries the balance
// of the currency the Shop lists NOW (same choice as /gacha/list), not the one of the previous Shop opening.
function listedCurrencyNow() {
  try {
    const cur = gacha.listedCurrency(gachaShopList(storyCtx()));
    if (player.gacha) player.gacha.listedCurrency = cur;
    return cur;
  } catch (e) {
    return player.gacha?.listedCurrency || 'draw';
  }
}

function userPointData(now) {
  const ap = apState();
  return {
    money: player.money || 0, // munny
    lux: player.lux, totalLux: player.lux, // lux e totalLux: uint64
    spherePoint: player.spherePoint || 0, // Avatar Coin
    kizunaPoint: 0, raidPoint: 0,
    // In battaglia il client mostra maxHp e colora l'HP in rapporto a hp/baseHp
    // (provato con 111/222/333): per un giocatore integro coincidono, dalla riga della tabella
    // player al rango Lux (3000 al livello 1, 3530 dal 200; I-032: prima sempre il livello 1).
    // attack/defense: somma di STR e DEF (livello 1) delle medaglie del deck. A 0 il
    // giocatore non ha difesa: nel Prologue moriva in un turno, e nel tutorial non si
    // poteva morire.
    ...deckStats(),
    // + i bonus dei nodi degli Avatar Boards (player.sphereBonus)
    baseHp: playerHp(), hp: playerHp(), ap: ap.ap,
    maxHp: playerHp(), maxAp: maxAp(),
    lastApDatetime: serverTimeAt(ap.time), // da qui il client conta la ricarica
    // stageSpherePoint (Event Coins, routes-event-boards.js): the balance of the focus board set. Every key stays: a missing one
    // (colosseumSpherePoint, bench 08-11) makes the client show «200 ERROR :1» (test-event-board-routes.js userpoint_keys)
    // colosseumSpherePoint: the Coliseum Coins of the live season (routes-colosseum.js)
    stageSpherePoint: eventCoinPoint(), raidSpherePoint: player.raidSpherePoint || 0, colosseumSpherePoint: colosseumCoinPoint(),
    // da qui in poi uint
    specialPoint: 0, stageSkipTicket: player.stageSkipTicket || 0, superSkipTicket: player.superSkipTicket || 0, vipPoint: 0,
    // livello del Burst (pulsante rosso in battaglia, una volta per missione; il client non
    // lo crea a 0): +1 alla prima guilt di ogni medaglia, +5 alla prima guilt massima
    guiltBurstLv: guiltBurst().level(), multiPoint: player.multiPoint || 0, // Cross Coins (Union Cross, I-056)
    missionPoint: 0, limitedVipPoint: player.limitedVipPoint || 0, // Limited VIP Coins (I-330)
    // Bronze / Silver / Gold Tickets (prize types 37/38/39, grantItem; spent by the Ticket Draw, PvP Part 6)
    drawTicket1: player.drawTicket1 || 0, drawTicket2: player.drawTicket2 || 0, drawTicket3: player.drawTicket3 || 0,
    // biglietti dei banner a tempo (Shop, payType 7/8/9 -> limitedDrawTicket1-3); payType 8:
    // la valuta stagionale elencata nello Shop (player.drawTickets, server/gacha.js ticketsOf; spec 9.7).
    // premi 40 Platinum Ticket e 41 Draw Ticket (anche Holiday Draw Ticket, Moogle Point, Spooky
    // Cookie: stessa valuta rinominata dall'evento); reference/missions/limited_rewards_map.md
    limitedDrawTicket1: player.limitedDrawTicket1 || 0, limitedDrawTicket2: gacha.ticketsOf(player)[gacha.walletKey(listedCurrencyNow())] || 0,
    // Draw Points (payType 9, Draw Points Deal; 4.3.1 client: the payType 9 plate reads limitedDrawTicket3 with icon 42)
    limitedDrawTicket3: player.drawPoints || 0,
  };
}

// Skip del popup di avvio (I-203, docs/notes/mappe_storia.md#proud-start-popup-check): stageSkip 1 = Skip Ticket
// (pulsante «Skip», solo con i 3 obiettivi gia' compiuti: lo controlla il client), 2 = Skip Ticket+ («Force Skip»,
// anche con obiettivi mancanti). Il client salta la battaglia e manda subito /stage/clear con i premi calcolati da
// lui (score 0, nessun obiettivo nuovo); qui si scala solo il biglietto. AP spesi come per una partita normale.
const SKIP_TICKETS = { 1: 'stageSkipTicket', 2: 'superSkipTicket' };
function spendSkipTicket(stageSkip) {
  const kind = Number(stageSkip) || 0;
  if (!kind) return;
  const field = SKIP_TICKETS[kind];
  if (!field) { console.log(`[skip] stage ${player.currentStageId}: stageSkip ${kind} sconosciuto, nessun biglietto scalato`); return; }
  const have = player[field] || 0;
  if (have <= 0) { console.log(`[skip] stage ${player.currentStageId}: ${field} a 0, skip senza biglietto`); return; }
  player[field] = have - 1;
  console.log(`[skip] stage ${player.currentStageId}: ${field} ${have} -> ${player[field]}`);
}

// the objectives already done that /stage/start names: the client shows them checked and leaves them out of /stage/clear. For a quest
// of several event runs only those of the run being played (I-491: with those of every run a rerun paid no objective)
function startMissions(stageId) {
  try {
    const run = eventRoutes().isEventStage(Number(stageId)) ? eventRoutes().startMissions(stageId) : null;
    if (run) return run;
  } catch (e) { console.log(`[event] startMissions ${stageId}: ${e.message}`); }
  return stageClearMissions(storyKeyOf(stageId));
}

function respondStageStart(res, req) {
  // POST /stage/start (azione 113). Corpo: stageId, supportUserId, userKeybladeId
  // (+ stageSkip, eventId, isSteal). Risposta, tutto obbligatorio: userData.userPoint,
  // userRandomEnemies[], userEnemyDropItems[], userTreasures[], startStageData, campaigns[],
  // luxMagnifications e supportUsers. Elementi: nemico (uniqueEnemyId, dropItemTypeIds
  // int[] <= 4, stealType), tesoro, startStageData (stageId, supportUserId uint64,
  // userKeybladeId uint64, clearMissionIds int[] <= 3, stageSkip, eventId,
  // highScore uint64).
  const now = serverTime();
  const selected = questSupport?.select(req?.supportUserId, req?.stageId ?? START_STAGE_ID,
    () => selfPlayerElement(now, sharedMedalData(now)));
  // /stage/clear non riporta lo stage: vale quello avviato qui
  // (la variante della Q555 cosi' com'e': i suoi drop; riga e punteggio dalla 18300, stageRowOf)
  player.currentStageId = Number(req?.stageId ?? START_STAGE_ID);
  player.stageInProgress = true; // /stage/clear lo spegne (ripiego della Q978 in respondStageClear)
  player.currentUserKeybladeId = Number(req?.userKeybladeId) || USER_KEYBLADE_ID; // gauge: setKeybladeBurst
  // an event quest moves the Event Coins focus to its board set (routes-event-boards.js); an error never fails the start
  if (eventRoutes().isEventStage(player.currentStageId)) {
    try { eventBoards().onStageStart(eventRoutes().entryOfStage(player.currentStageId)); } catch (e) { console.log(`[event boards] onStageStart ${player.currentStageId}: ${e.message}`); }
  }
  // costo in AP: campo useAp della tabella stage (Quest 130 = 10). Il client controlla
  // prima l'AP (popup PopupNormal_AP_Recovery se non basta); /stage/retire non rimborsa
  // Q978 (onlyDrama, solo filmato): useAp 0, nessun POI -> nessun drop ne' forziere; il client salta la mappa
  // (StageSkipActionMap) e manda subito /stage/clear (task-1-report D-B)
  // a raid quest's AP depends on the hour (routes-raid.js), the master row holds only the weekday value
  // and an event quest's AP the Bonus Time of the story day (campaigns.js; the raid rule first)
  const useAp = campaigns().stageAp(player.currentStageId);
  if (useAp) {
    const before = apState().ap;
    if (before < useAp) console.log(`[ap] stage ${player.currentStageId}: costo ${useAp} AP, disponibili ${before}`);
    console.log(`[ap] stage ${player.currentStageId}: -${useAp} AP -> ${changeAp(-useAp)}/${maxAp()}`);
  }
  spendSkipTicket(req?.stageSkip);
  player.currentStageSkip = Number(req?.stageSkip) || 0; // /stage/clear: uno skip non tocca il Lux Record
  savePlayer();
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now) },
    startStageData: {
      stageId: req?.stageId ?? START_STAGE_ID,
      supportUserId: selected ? selected[0]?.supportUserId || 0 : req?.supportUserId ?? 0,
      userKeybladeId: req?.userKeybladeId ?? USER_KEYBLADE_ID,
      clearMissionIds: startMissions(req?.stageId ?? START_STAGE_ID),
      stageSkip: req?.stageSkip ?? 0,
      eventId: req?.eventId ?? 0,
      highScore: hscStartScore(player.currentStageId), // the HSC best (routes-hsc.js), 0 for any other quest
    },
    userRandomEnemies: stageRandomEnemies(player.currentStageId),
    userEnemyDropItems: startEnemyDrops(req),
    userTreasures: startTreasures(req),
    campaigns: servedCampaignIds(), // raid AP 0 campaign in the bonus hours (routes-raid.js), bench ids
    luxMagnifications: { campaign: 0, party: 0 },
    // Never replace an expired party loan with the borrower's own medal.
    supportUsers: selected ?? (req?.supportUserId ? [selfPlayerElement(now, sharedMedalData(now))] : []),
    // deck senza gli slot vuoti per la battaglia (vedi sentKeybladeDeck); da verificare che il
    // client li rilegga dalla risposta 113 (I-075)
    userDecks: userDecksData(true),
  });
}

// Messaggio del Profilo di chi non ne ha scritto uno (ISSUES I-071). Il fumetto bianco
// sopra l'avatar della home e' MyPage_MpBaloon.json (nodi «avatarFukidashi_%d»): ogni tanto
// (circa 10% delle azioni casuali dell'avatar) il client vi scrive
// Txt_Comment_Label con userData.user.comment (fino a 256
// byte), senza controllare che sia vuoto: con comment "" il fumetto compare vuoto. Negli
// originali li' c'era il messaggio del Profilo (reference\profile: «For hearth and
// home!»; reference\home: «R.I.P. $5 VIP deal..»). Il campo Message accetta 20 caratteri;
// il testo d'esempio del layout originale e' «はじめまして！初心者なのでお手柔らかに！».
const DEFAULT_COMMENT = process.env.KHUX_DEFAULT_COMMENT ?? 'Nice to meet you!';

// userData.user: GET /user, /user/profile, POST /user/update
function userObject(now) {
  return {
    userId: partyPair.localUserId(), // uint64
    nativeUserId: 1, // uint64
    platformId: 0,
    userName: player.name, // max 32 byte
    gender: player.gender,
    // max 256 byte: messaggio del Profilo e fumetto della home; vuoto = DEFAULT_COMMENT
    comment: player.comment || DEFAULT_COMMENT,
    deviceType: 2,
    continueLoginCount: 1,
    isFleeze: 0,
    fleezedDatetime: now,
    isAdult: 1,
    nativeTagName: '', // max 14 byte; letto solo da GET /user (modo 1)
    // I-018: «Save User Data» rebuilds this record from the stored GET /user and copies mbaasObjectId as a string with no check
    // (null read at 0xed4234 when absent); the normal parsers ignore it
    mbaasObjectId: '',
  };
}

function respondUser(res) {
  const now = serverTime();
  const userData = {
    user: userObject(now),
    userPoint: userPointData(now),
    userDetail: userDetailData(),
    stageResumption: stageResumptionData(),
    // trait in sospeso della fusione (I-084 A): con status 1 il client apre «There are traits that have not been set.»
    medalResumption: medalResumptionData(),
  };
  send(res, 200, { ret: ret(), userData, userPopUp: { isPopBenefitStone: 0 } });
}

// GET /mypage (azione 59), tutto
// obbligatorio e in quest'ordine: adminMypageTexts[] (type int, priority int,
// text stringa), openBanners[] (type, id, limitDate), userPresentCount int,
// isChangeCoordinate int, rankingRewards (7 int), backgroundId uint (riga di
// mypageBackground, senza riga crash; 150911 = sfondo predefinito),
// isNewAlbumChallenge uint, isMissionReward bool. Prima la dava lo schema generico
// (schemaResponse): stessi campi e valori, ora con una rotta propria.
// adminMypageTexts sono i testi dell'amministrazione: forse la striscia scorrevole sotto la
// barra in alto (negli originali «Tap the face icon to customize your avatar. Tap the
// screen to view party members' progress.», testo che non sta in text/ui), ma chi li legge
// non e' ancora trovato, ne' il significato di type/priority: solo con KHUX_MYPAGE_TICKER=1.
const MYPAGE_TICKER = "Tap the face icon to customize your avatar. Tap the screen to view party members' progress.";
// Seasonal plaza (I-233, server/home-plaza.js): by the server real time (-RealNow moves it) and the story year for the
// anniversary; without its mypageBackground row in the served master (older revision) the client would crash: 150911.
function homePlazaId() {
  let id = homePlaza.NORMAL;
  try { id = homePlaza.plazaId(realNow(), storyCtx().storyDay); } catch (e) { return homePlaza.NORMAL; }
  const served = masterRows('mypageBackground').some((r) => r.backgroundId === id) ? id : homePlaza.NORMAL;
  console.log(`  [mypage] backgroundId ${served}${served !== id ? ` (no master row for ${id})` : ''}`);
  return served;
}
// openBanners (server/home-banners.js, user 15-11): the current Shop deals (the Tutorial draw first while open, then the Shop
// list order; limitDate = the Shop plate countdown of the served drawMedalType row, else the end of the week, when the rotation
// changes), the Events tab cards and the open Special quests (their endTime). Never empty, never more than 7; a failure sends the
// evergreen plate only (an empty list hides the area and leaves two grey arrows).
function homeBannersNow(realMs = realNow()) {
  const weekEnd = serverTimeAt(clock.weekEnd(realMs));
  const evStageRows = servedMasterRows('evStage', realMs);
  try {
    const ctx = storyCtx();
    const drawRows = servedMasterRows('drawMedalType', realMs);
    const end = new Map(drawRows.filter((r) => r.displayTimeLeft && r.endDate).map((r) => [r.drawMedalTypeId, r.endDate]));
    const shopIds = [...(gacha.tutorialOpen(player, ctx.storyQuest) ? [gacha.TUTORIAL_BANNER] : []), ...gachaShopList(ctx)].map((b) => b.drawMedalTypeId);
    const list = homeBanners.homeBanners({
      shop: shopIds.map((id) => ({ drawMedalTypeId: id, limitDate: end.get(id) || weekEnd })),
      events: eventsTabNow(realMs),
      // the Avatar Board Catalog banner is not a home plate (as the Special Catalog banner)
      special: specialEventsNow(realMs).filter((e) => e.eventStageId !== avatarCatalogBannerId()), specialCatalogId: specialIndex().catalog?.evStageId,
      evStageRows, drawMedalTypeRows: drawRows, fallbackDate: weekEnd,
    });
    console.log(`  [mypage] openBanners ${list.map((b) => `${b.type}:${b.id}`).join(' ')}`);
    return list;
  } catch (e) {
    console.log(`  [mypage] openBanners: ${e.message}; evergreen plate only`);
    return homeBanners.homeBanners({ evStageRows, fallbackDate: weekEnd });
  }
}
function respondMyPage(res) {
  checkCampaignGifts(); // before the badge count
  const body = schemaResponse('/mypage') || { ret: ret() };
  Object.assign(body, {
    adminMypageTexts: process.env.KHUX_MYPAGE_TICKER === '1'
      ? [{ type: Number(process.env.KHUX_MYPAGE_TICKER_TYPE || 1), priority: 1, text: MYPAGE_TICKER }] : [],
    openBanners: homeBannersNow(), // home banner carousel (user 15-11)
    userPresentCount: livePresents().length, // badge «!» del pulsante Presents
    isChangeCoordinate: 0,
    backgroundId: homePlazaId(), // seasonal plaza by the real date (I-233)
    isNewAlbumChallenge: 0,
    isMissionReward: false,
  });
  // High Score «Score Ranking Results» (routes-hsc.js): rankingHighScore stays 0, as rankingPvp below. With 1 the home sends
  // /ranking/reward/check {type 5} and shows the popup, and its OK crashes the client (SIGSEGV null pointer, bench 13-12, with the
  // event listed or not): the same home-without-context crash as PvP. The HSC Rankings screen sends {type 5} by itself on entry,
  // so the waiting result shows there.
  // PvP end-of-week result (PvP Part 5): rankingPvp stays 0. With 1 the home sends /ranking/reward/check {type 6} and shows
  // Ranking_Result_PvP; its OK goes back to the PvP top scene (FUN_00d666d4 -> FUN_00b41ee4), which reads the PvP context
  // (session +0x930) that only exists after the PvP scene was opened: null at the home -> SIGSEGV (bench 01-12). The PvP top
  // scene sends {type 6} by itself on entry, so the result shows there (routes-pvp.js rewardCheck).
  body.rankingRewards = { ...(body.rankingRewards || {}), rankingHighScore: 0, rankingPvp: 0 };
  send(res, 200, body);
}

// GET /user/profile (azione 5, apertura del Profilo; corpo userId e
// platformType). Tutto obbligatorio: userData.user/userDetail/
// userPoint (come GET /user) e
// userData.lastActionDatetime; userMedals, userSkills,
// userAvatar; userKeyblade (oggetto), userRecord
// (55 contatori uint64), userRanking, party,
// linkPlatformId, isLinkThumbnail, userColosseumRanking, petBaseSlotMedal,
// userPvpRanking, followerNum, isFollow. Solo il profilo del giocatore.
const USER_RECORD_KEYS = ['login', 'continueLogin', 'getMoney', 'getSpherePoint', 'useMoney', 'sellMedal',
  'sellMedalCount', 'sellMaterial', 'sellMaterialCount', 'getKizunaPoint', 'useKizunaPoint', 'zukanMedal',
  'yamiSpeedZukan', 'yamiPowerZukan', 'yamiMagicZukan', 'hikariSpeedZukan', 'hikariPowerZukan',
  'hikariMagicZukan', 'getMedal', 'medalEnhanceSuccess', 'medalEnhanceBigSuccess', 'medalEnhanceGreatSuccess',
  'medalEvolveSuccess', 'keybladeEnhance', 'useMaterial', 'kizunaDraw', 'raiseDraw', 'getStar1Medal',
  'getStar2Medal', 'getStar3Medal', 'getStar4Medal', 'getStar5Medal', 'getStar6Medal', 'getStar7Medal',
  'stageClear', 'challengeClear', 'dropEnemy', 'dropMimic', 'dropRareEnemy', 'bossBattleJoinMe',
  'bossBattleJoinOther', 'dropBoss', 'getLux', 'getLuxMax', 'dropParts', 'maxDamageOneTurn', 'openTreasure',
  'getMaterial', 'openAllSphere', 'openGrid', 'unionPersonalRankingHighest', 'unionPartyRankingHighest',
  'totalPersonalRankingHighest', 'colosseumRankingHighest', 'pvpRankingRankHighest', 'pvpRankingClassHighest'];

// POST /user/update (azione 38, Name/Message del Profilo): {name, comment}; il
// client rilegge userData.user
function respondUserUpdate(res, body) {
  if (typeof body?.name === 'string' && body.name) player.name = body.name;
  if (typeof body?.comment === 'string') player.comment = body.comment;
  savePlayer();
  send(res, 200, { ret: ret(), userData: { user: userObject(serverTime()) } });
}

// POST /user/playstyle/update (azione 40) e /user/title/update (azione 41): il client rilegge
// userData.userDetail. I campi del corpo che userDetail conosce si salvano
// nel giocatore (playTimezones, playFrequently, titleLeftId/RightId/PlateId).
const USER_DETAIL_EDITABLE = ['playTimezones', 'playFrequently', 'titleLeftId', 'titleRightId', 'titlePlateId'];
function respondUserDetailUpdate(res, apiPath, body) {
  for (const k of USER_DETAIL_EDITABLE) if (body && k in body) player[k] = body[k];
  console.log(`[profilo] ${apiPath}: ${JSON.stringify(body)}`);
  savePlayer();
  send(res, 200, { ret: ret(), userData: { userDetail: userDetailData() } });
}

function respondUserProfile(res) {
  const now = serverTime();
  const userRecord = Object.fromEntries(USER_RECORD_KEYS.map((k) => [k, 0]));
  userRecord.login = 1;
  userRecord.getLux = player.lux || 0;
  send(res, 200, {
    ret: ret(),
    userData: {
      user: userObject(now),
      userPoint: userPointData(now),
      userDetail: userDetailData(),
      lastActionDatetime: now,
    },
    userMedals: userMedalsData(now),
    userSkills: userSkillsData(now),
    userAvatar: userAvatarData(),
    userKeyblade: userKeybladeData(favoriteKeyblade()), // il preferito
    userRecord,
    userRanking: weeklyBoard?.view('profile', clock.weekIndex(realNow())) ?? { lux: 0, rank: 0 },
    party: partyPair.view()?.party || {
      partyId: 0, unionId: player.unionId || 0, rank: 0, name: '', playStyle: 0, agreeType: 0, message: '',
      memberCount: 0, leaderUserId: 0, adminUserIds: [], leaderAppointDate: now, newcomerDate: now, chatId: 0,
      chatEndpointUrl: '',
    },
    linkPlatformId: '',
    isLinkThumbnail: 0,
    userColosseumRanking: (weeklyBoard && colosseum().profile()) || {
      colosseumStageId: 0, colosseumStatus: 0, rank: 0,
      userColosseum: { userRank: 0, userStageCount: 0, userStageTotalCount: 0 },
    },
    // 6° slot del keyblade preferito (server/pet.js; 0 con KHUX_PET spento)
    petBaseSlotMedal: !petOn() ? 0 : petBaseSlotMedal(player, deckIdOf(favoriteKeybladeId(), activeDeck(favoriteKeybladeId())),
      new Set(userMedalList().map((m) => m.userMedalId))),
    userPvpRanking: { rank: 0, class: 0, point: 0 },
    followerNum: 0,
    isFollow: 0,
  });
}

// Inventario del giocatore per tipo di oggetto, come lo usano le tabelle master
// (clearGetItemType, submissionRewardType, reward.type): 2 jewel (userStone.freeStone),
// 4 munny (userPoint.money), 5 materiale (userMaterials, id della tabella material),
// 14 Avatar Coin (userPoint.spherePoint: gli Avatar Boards sono le «sphere» del client,
// /user/sphere/buy sblocca i nodi, masu; CONGRATULATIONS: «Avatar Coin x6»),
// 3 medaglia (id della tabella medal: es. 90041 = Dewey ★ in The Dark Forest Pt. 2,
// riconosciuta confrontando la tabella stage con khuxwiki; una userMedal per copia).
// Gli altri tipi non sono ancora ricavati: si annotano nel log.
// The first-clear items of a stage row; a medal carries its skill (clearGetAssignSkillId / Lv: quest 120 «Killing Time Pt. 6»,
// 3★ Scrooge with Attack Boost I LV 10; bench 04-12, the medal came without it)
function grantClearItems(stage) {
  stage.clearGetItemType.forEach((t, i) => grantItem(t, stage.clearGetItemId[i], stage.clearGetItemNum[i],
    { skillId: stage.clearGetAssignSkillId?.[i] || 0, skillLv: stage.clearGetAssignSkillLv?.[i] || 0 }));
}
// ctx.skillId (+ ctx.skillLv): the new medals (type 3) get that skill (giveSkill)
function grantItem(type, id, num, ctx = {}) {
  num = Number(num) || 0;
  if (!type || !num) return;
  if (type === 3 && id && missingMedal(type, id)) { console.log(`  [inventario] medaglia ${id} assente dalla tabella medal: non data (I-440)`); return; }
  if (type === 3 && id) {
    player.medals = player.medals || [];
    // A new medal is never dated before one the player already has: the bench's fake clock (-RealNow differs in every session)
    // dated medals of an earlier session later than these, and the Medal List sorted by newest put the old ones on top.
    // With the real clock (monotonic) this is just realNow().
    // I-384: strictly after the latest one, by a whole second (the client gets the date to the second): equal to it, the new
    // medals tied with every medal of that later session (a phone date moved ahead, a bench -RealNow) and «Newest» mixed them in
    let got = realNow(), latest = -Infinity;
    for (const m of player.medals) if (typeof m.getDatetime === 'number' && m.getDatetime > latest) latest = m.getDatetime;
    if (latest + 1000 > got) got = latest + 1000;
    for (let k = 0; k < num; k++) {
      // mai riusare un id (vendite e Level Up tolgono medaglie; medalState resta per id)
      const used = [100, ...player.medals.map((m) => m.userMedalId), ...Object.keys(player.medalState || {}).map(Number)];
      const userMedalId = Math.max(...used) + 1;
      player.medals.push({ userMedalId, medalId: id, level: 1, getDatetime: got });
    }
    if (ctx.skillId) giveSkill(player.medals.slice(-num), ctx.skillId, ctx.skillLv);
  } else if (type === 2) player.freeStone = (player.freeStone || 0) + num;
  else if (type === 4) player.money = (player.money || 0) + num;
  else if (type === 14) player.spherePoint = (player.spherePoint || 0) + num;
  else if (type === 36) player.limitedVipPoint = (player.limitedVipPoint || 0) + num; // Limited VIP Coins (I-330: client reward type 36, IncentiveIcon_36)
  else if (type === 16) player.raidSpherePoint = (player.raidSpherePoint || 0) + num; // Raid Coin: userPoint.raidSpherePoint
  // Event Coin: into the balance of a board set (ctx.coinSet: the event quest's, routes-event-boards.js); without one logged, not
  // paid, never as Raid Coins (raids pay 16 since Events Part 3 Task 4)
  else if (type === 15) eventBoards().addCoins(ctx.coinSet || null, num); // false (and a log line) without a set
  else if (type === 26) player.stageSkipTicket = (player.stageSkipTicket || 0) + num; // Skip Ticket (testo 102600058)
  else if (type === 28) player.superSkipTicket = (player.superSkipTicket || 0) + num; // Skip Ticket+ (102600065, «Force Skip»)
  else if (type === 17) colosseum().addCoins(num); // Coliseum Coins: the live season (routes-colosseum.js); none live: logged, not paid
  // 11 Lux (testo 100200001)
  else if (type === 11) { // the level-ups of a Lux item pay their Avatar Coins too (I-325)
    const rankBefore = luxRankFor(player.lux || 0);
    player.lux = (player.lux || 0) + num;
    payLevelUpCoins(rankBefore);
  }
  else if (type === 5 && seasonalWallet.ticketIdOf(id)) gacha.addTickets(player, seasonalWallet.ticketIdOf(id), num); // I-389: never a material
  else if (type === 5 && id) {
    player.materials = player.materials || {};
    player.materials[id] = (player.materials[id] || 0) + num;
  } else if (type === 13 && id) grantKeyblade(id); // keyblade (tabella keyblade)
  // 40 Platinum Ticket, 41 Draw Ticket (tipi 37-42: Bronze, Silver, Gold,
  // Platinum, Draw, Premium Ticket); si spendono nei banner dello Shop (rotte /gacha/*)
  else if (type === 40) player.limitedDrawTicket1 = (player.limitedDrawTicket1 || 0) + num;
  // 37/38/39 Bronze / Silver / Gold Ticket (payType 4/5/6 = userPoint.drawTicket1-3, docs/notes/shop.md#gold-ticket): the 2018 PvP
  // point prizes, kept for the Ticket Draw of PvP Part 6 (PvP Part 3 final review I1: they were logged and lost)
  else if (type >= 37 && type <= 39) { const k = `drawTicket${type - 36}`; player[k] = (player[k] || 0) + num; }
  // 41: Draw Ticket; id 1/2/3 = Holiday Draw Ticket, Spooky Cookie, Moogle Point (gacha.ticketCurrency, ours)
  else if (type === 41) gacha.addTickets(player, id, num); // the three seasonal ones share one wallet (I-389)
  // 42: Draw Points (4.4.0 texts «Premium Ticket»; the client draws icon 42 for payType 9 = limitedDrawTicket3), e.g. the
  // 2021 Draw Points campaigns in the Present Box
  else if (type === 42) player.drawPoints = (player.drawPoints || 0) + num;
  // 7 titolo (userTitles), 20 parte dell'avatar (accessorio, userAvatarParts)
  else if (type === 7 && id) { player.titles = [...new Set([...(player.titles || []), id])]; }
  // I-477: 19 and 23 are avatar parts too, as on the boards (grantSphereReward): the Coliseum ranking prizes of 2016-17 use 19
  else if ((type === 19 || type === 20 || type === 23) && id) { player.avatarParts = [...new Set([...(player.avatarParts || []), id])]; markPartTime(id); }
  // 33 parte dello Spirit (itemId = petPartsId; immagine img/petParts/pi%d). Recorded in player.pet also with the pet system off
  // (a Coliseum / avatar board cell, Coliseum Part 3): never lost, shown once the pet is on
  else if (type === 32) player.multiPoint = (player.multiPoint || 0) + num; // Cross Coins (Union Cross): one balance, userPoint.multiPoint, never expiring
  else if (type === 33 && id) { if (!pet().grantPart(id)) console.log(`  [inventario] parte dello Spirit ${id} gia' posseduta o assente`); }
  else console.log(`  [inventario] tipo ${type} (id ${id}, x${num}) non gestito`);
}

// userMaterials[]: userMaterialId uint64, materialId, number. A material spent to 0 stays in the list with number 0: the client
// applies the list entry by entry, so a left-out entry kept its old count (Strengthen allowed, refused by the server: I-284/I-285);
// number 0 is what Sell (action 50) and Level Up already send for a material gone
function userMaterialsData() {
  return Object.entries(player.materials || {}).filter(([, n]) => n >= 0)
    .map(([id, n]) => ({ userMaterialId: Number(id), materialId: Number(id), number: n }));
}

// Missione di storia (id 1-STORY_LAST = 979, piano 526-979 del 21-10; prima 525) piu' avanzata gia' superata. Il suo
// numero (stageNumber) va in lastStageId dei membri del party: la bolla della home in Quest Progress mostra il valore com'e' («Quest 5020» con lo stageId,
// «Quest 0» con 0; banco 16-10).
const STORY_LAST = 979;
function lastStoryStageId() {
  // story rows sorted by id, highest first: the first one cleared is the answer
  const story = masterDerived('stage', 'storyDesc', (rows) => rows.filter((r) => r.id >= 1 && r.id <= STORY_LAST).sort((a, b) => b.id - a.id));
  const scores = player.stageScores || {};
  const best = story.find((r) => r.stageId in scores);
  return best ? best.stageId : 0;
}

function stageNumber(stageId) {
  if (!stageId) return 0;
  return stageRowOf(stageId)?.id ?? 0;
}

// Riga master dello stage che il client gioca. La Q555 (riga 18300, branchType 1, make-story-oltre.js) il client la
// carica come 18300 + unionId - 1 (5 varianti 18300-18304, una per Unione: Task 3 ne ha messo le uid sotto ognuna):
// se /stage/start riporta la variante, valgono la riga 18300 (AP, premi, obiettivi) e il suo stageId per
// stageScores/clearMissions, cosi' l'elenco passa alla 556. Forzieri e drop (STAGE_POI) restano dell'id ricevuto.
const BRANCH_VARIANTS = 5;
function stageRowOf(stageId) {
  const id = Number(stageId);
  const rows = masterRows('stage');
  return rows.find((r) => r.stageId === id)
    || rows.find((r) => r.branchType === 1 && id > r.stageId && id < r.stageId + BRANCH_VARIANTS);
}
const storyKeyOf = (stageId) => stageRowOf(stageId)?.stageId ?? Number(stageId);

// Titolo del giocatore (tabella title: due parole + targa, il cui label sceglie
// img/userTitle/title_%04d). Di default (nessuna scelta salvata) i titoli di categoria 1 («Default Title»):
// «Budding Newbie» sulla targa di Budding. «No title» su A e B manda 0/0/0 (/user/title/update, banco 22-11): lo 0 scelto
// resta (I-264, tester 12-11: con «None» su entrambi la home mostrava ancora «Budding Newbie»)
function playerTitleIds() {
  return { titleLeftId: player.titleLeftId ?? 1001, titleRightId: player.titleRightId ?? 1002,
    titlePlateId: player.titlePlateId ?? 1001 };
}

// userData.userDetail, in GET /user e POST /stage/clear.
function userDetailData() {
  const lv = luxRankFor(player.lux);
  return {
    level: lv, exp: 0, luxRank: lv, luxGetRatio: 0,
    // maxDeckCost: con 0 «Begin» apre il popup di costo superato (PopupNormal_Cost_Over,
    // assente dalle risorse): crash. misc 302 + Avatar Boards (I-478).
    ...playerTitleIds(),
    maxDeckCost: maxDeckCost(),
    playTimezones: player.playTimezones || [], // int[], al massimo 6 (Play Style del Profilo)
    playFrequently: player.playFrequently || 0,
    partyId: partyPair.localPartyId(player), // uint64
    // maxMedal: medaglie possedibili. Con 0 (e 3 medaglie) «Begin» apre il popup di
    // limite superato (PopupNormal_MedalOver.json, assente dalle risorse): crash.
    // 300 e' un segnaposto, il valore iniziale vero non e' noto; sempre sopra le medaglie
    // possedute (prova con tutte le medaglie: server/grant-all-medals.js)
    unionId: ensureUnion(),
    maxMedal: maxMedal(), mvpCount: 0,
    equipCoordinateNo: player.avatar ? (player.avatarCoordinate || AVATAR_COORDINATE) : 0, // coordinato indossato (userAvatars)
    // numero della missione (campo id della tabella stage: Prologue = 1), non lo stageId
    // (1010): la schermata Quests lo confronta con misc 106 (130) per
    // sbloccare il quarto pulsante, e da sbloccato cerca un testo che non c'e' (crash).
    lastClearStageId: stageNumber(player.lastClearStageId),
    // isGuilt: con 0 niente pulsante del Burst, ne'
    // sblocco/rilancio della guilt e Magic Mirror nel Level Up: Power Bangle,
    // Quest 34 (isGuiltUnlocked). Il pulsante resta nascosto finche' guiltBurstLv e' 0.
    // isPet: 1 = pet sbloccato (6° slot, catena /pet/profile all'avvio): server/pet.js. The Story state, not petOn: right
    // after the Quest 14 clear the client asks /pet/profile by itself (I-329, user 29-11)
    isGuilt: isGuiltUnlocked(), isPet: petUnlocked() ? 1 : 0, pvpClass: 0, pvpMvpCount: 0, // uint
  };
}

// userData.stageResumption: 0 = niente da riprendere. colosseumStageId: the live Coliseum season (routes-colosseum.js), 0 without one
function stageResumptionData() {
  let colosseumStageId = 0;
  try { colosseumStageId = colosseum().liveSeason()?.id || 0; } catch (e) { console.log(`[colosseum] stageResumption: ${e.message}`); }
  return { resumptionStatus: 0, stageId: 0, raidId: 0, colosseumStageId };
}

// prezzo del Continue in jewel: misc 113 (100), letto dal popup PopupNormal_Continue
const CONTINUE_STONE = 100;

function respondStageContinue(res, path, body) {
  // POST /stage/continue (azione 115, dopo il KO) e /stage/retire (114): il client
  // rilegge userKeyblades; retire anche userData.stageResumption.
  // Il Continue costa CONTINUE_STONE jewel (provato l'11 ottobre: prima restavano invariati);
  // il client li rilegge con GET /user/stone subito dopo.
  // (non l'allenamento: quest senza premi ne' costi, revisione finale Special)
  if (String(path).toLowerCase() === '/stage/continue' && player.currentStageId !== TRAINING_STAGE_ID) {
    // I-164: below the price the client refuses by itself («You don't have enough Jewels», bench 09-12); a request sent anyway
    // gets a plain ret (no new life, nothing charged), as the Moogle Shop refusals
    if ((player.freeStone || 0) < CONTINUE_STONE) {
      console.log(`  [continue] rifiutato: ${player.freeStone || 0} jewel < ${CONTINUE_STONE}`);
      return send(res, 200, { ret: ret() });
    }
    player.freeStone = Math.max(0, (player.freeStone || 0) - CONTINUE_STONE);
    savePlayer();
  }
  if (String(path).toLowerCase() === '/stage/retire') { player.stageInProgress = false; savePlayer(); }
  // Give Up: the client always sends {burst: 0}. The popup's «the special attack gauge will reset» means back to the gauge
  // the keyblade had before the quest (everything earned here is lost), not 0 (user 03-11): the body's burst is ignored.
  if (String(path).toLowerCase() === '/stage/retire') console.log(`[gauge] /stage/retire burst = ${body?.burst}: ignored, the keyblade keeps its gauge`);
  send(res, 200, { ret: ret(), userKeyblades: userKeybladesData(), userData: { stageResumption: stageResumptionData() } });
}

// POST /shop/ap/recover (azione 72, corpo vuoto): recupero
// dell'AP con jewel dal popup PopupNormal_AP_Recovery (il testo
// mostra il prezzo: misc 112 = 100). Il client rilegge userData.userPoint
// e userKeyblades; i jewel li rilegge con GET /user/stone. Si aggiunge un
// pieno (maxAp) all'AP attuale, come il level up.
function respondApRecover(res) {
  const cost = apRefillCost();
  if ((player.freeStone || 0) >= cost) {
    player.freeStone -= cost;
    const st = apState();
    player.ap = st.ap + maxAp();
    player.apTime = realNow();
    // «Fills special attack gauges of all Keyblades.» (testo del popup; dopo: «AP and special
    // attack gauges are fully restored!»): gauge di ogni keyblade al massimo (riga, trait del deck, passive)
    for (const k of ownedKeyblades()) {
      const full = kbEvo().fullGauge(k);
      if (k.userKeybladeId === USER_KEYBLADE_ID) player.keybladeBurst = full;
      else {
        const kk = player.keyblades.find((x) => x.userKeybladeId === k.userKeybladeId);
        if (kk) kk.burst = full;
      }
    }
    console.log(`[ap] recupero: -${cost} jewel, AP ${st.ap} -> ${player.ap}/${maxAp()}, gauge dei keyblade al massimo`);
    savePlayer();
  } else console.log(`[ap] recupero: jewel insufficienti (${player.freeStone || 0} < ${cost})`);
  send(res, 200, { ret: ret(), userData: { userPoint: userPointData(serverTime()) }, userKeyblades: userKeybladesData() });
}

// EXP di skill dopo la missione (I-146): `gained` = getPoint.exp del client, uguale per ogni medaglia dei 5
// slot del deck del keyblade della missione e per quella nello slot dello Spirit (I-534: after /stage/clear the client compares
// the skill levels of the 5 deckMedals, then of petBaseSlotMedal; not the support Medal). Solo le skill salvate in
// player.medalSkills: le calcolate (Scrooge) sono gia' al massimo. Ritorna gli userSkillId saliti di livello.
function grantDeckSkillExp(gained) {
  const ups = [];
  if (!Number.isFinite(gained) || gained <= 0) return ups;
  const rows = skillRowsById();
  const expRows = new Map(masterRows('skillExp').map((r) => [r.expId, r.value]));
  const kb = player.currentUserKeybladeId || USER_KEYBLADE_ID, deck = keybladeDeckIds(kb).slice(0, 5);
  const spirit = petOn() ? petBaseSlotMedal(player, deckIdOf(kb, activeDeck(kb)), new Set(userMedalList().map((m) => m.userMedalId))) : 0;
  for (const id of new Set(spirit ? [...deck, spirit] : deck)) {
    const s = player.medalSkills?.[id];
    const row = s && rows.get(s.skillId);
    const expRow = row && expRows.get(row.expType);
    if (!expRow) continue;
    const r = medalSkill.addSkillExp(s, row, expRow, gained);
    if (r.level > s.level) ups.push(s.userSkillId);
    s.level = r.level;
    s.exp = r.exp;
  }
  return ups;
}

// I-445: the Special quests made to level up skills («Skill EXP», «Skill EXP and EXP & Evolve & Munny Medals») gave a large skill
// EXP through their target; those enemy rows are lost and our eggs give 1 each. Rebuilt value: the one original scale left, the
// old «Skill EXP» quest of the master (Pretender 200 x 3 + target 1,200).
const SKILL_QUEST_EXP = 1800;
let skillQuestStages = null;
function skillExpOf(stageId, exp) {
  if (!skillQuestStages) skillQuestStages = new Set(specialIndex().entries.flatMap((e) => (e.stages || []).filter((s) => /^Skill EXP/.test(s.quest || '')).map((s) => s.stageId)));
  return skillQuestStages.has(stageId) ? Math.max(SKILL_QUEST_EXP, Number(exp) || 0) : Number(exp);
}

// Lux of a battle (userPoint.lux/totalLux e luxRank nella risposta: dopo lo stage).
// level up: si aggiunge un pieno di AP (il nuovo maxAp) a quello che c'era, anche
// oltre il massimo (il client lo ammette: non ricarica sopra maxAp)
function addBattleLux(lux) {
  const rankBefore = luxRankFor(player.lux);
  const apBefore = apState().ap; // con la soglia del livello di prima
  player.lux += lux;
  if (luxRankFor(player.lux) > rankBefore) {
    player.ap = apBefore + maxAp();
    player.apTime = realNow();
    console.log(`[ap] level up ${rankBefore} -> ${luxRankFor(player.lux)}: AP ${apBefore} -> ${player.ap}/${maxAp()}`);
    payLevelUpCoins(rankBefore);
  }
}

// I-325: Avatar Coins of the levels in (before, after]: luxMedal of the master `player` rows (lv 2: 5 ... lv 301+: 55), the
// amount the level-up popup shows
function luxLevelUpCoins(before, after) {
  return masterRows('player').reduce((t, r) => t + (r.lv > before && r.lv <= after ? Number(r.luxMedal) || 0 : 0), 0);
}
// pays them to userPoint.spherePoint after player.lux grew from the level rankBefore
function payLevelUpCoins(rankBefore) {
  const rank = luxRankFor(player.lux), coins = luxLevelUpCoins(rankBefore, rank);
  if (coins) {
    player.spherePoint = (player.spherePoint || 0) + coins;
    console.log(`[lux] level up ${rankBefore} -> ${rank}: +${coins} Avatar Coin`);
  }
}

function respondStageClear(res, req, fromRoom = false) {
  // POST /stage/clear (azione 116). Risposta: userData.userPoint,
  // userData.userDetail, il risultato (stageRewardUserMedalIds[]
  // {rewardkind, userMedalId uint64, display}, poi per uno stage normale
  // highScoreReward[] (clearTimeMissionIds[] / pvpPointReward[] in altri modi),
  // firstClearFlag, stageOpenNum, clearMissionIds[], userPvpRanking {rank, class,
  // point}, status, userMaterials[], getLux uint64),
  // userData.stageResumption e guiltBurstFirstUserMedalIds[],
  // guiltBurstMaxUserMedalIds[].
  const now = serverTime();
  // I-383: only the inventory entries this clear touched (a full save sent 935 KB of userMedals at every clear)
  const snap = inventorySnapshot(now);
  // il corpo non porta stageId (solo l'esito): lo stage e' quello di /stage/start
  // playedId = l'id giocato (POI, Steal); stageId = quello della riga master (la 18300 per le varianti della Q555)
  let playedId = Number(req?.stageId ?? player.currentStageId ?? START_STAGE_ID);
  // Ripiego per la Q978 (onlyDrama, fix round 1 del Task 6): se il client ne mandasse /stage/clear senza /stage/start
  // (salto della missione, non provato al banco), currentStageId sarebbe ancora la missione prima, gia'
  // finita. Nessuno stage in corso + currentStageId gia' finito + prossima missione di storia onlyDrama -> quella.
  const pending = player.stageInProgress;
  let next;
  if (req?.stageId === undefined && !pending && playedId in (player.stageScores || {})) {
    // la 978 Proud (1039158, onlyDrama) segue la Proud 977 allo stesso modo
    next = stageRowOf(playedId)?.stageKind === PROUD_KIND ? nextProudRow() : nextStoryRow();
  }
  if (!fromRoom && require('./hosted-record').hosted) {
    // Only a matching start can pay Lux. A story-only skip has no battle.
    const started = pending && playedId === player.currentStageId;
    const storySkip = next?.onlyDrama && !Number(req?.getPoint?.lux);
    if (!started && !storySkip) return send(res, 200, { ret: ret(), ...stageClearInventory(now, { snap }) });
  }
  player.stageInProgress = false;
  if (next?.onlyDrama) {
    console.log(`[stage] /stage/clear senza /stage/start: ${next.stageId} (missione ${next.id}, solo filmato) al posto di ${playedId}`);
    playedId = next.stageId;
    player.currentStageId = playedId;
  }
  const stage = stageRowOf(playedId);
  const stageId = stage ? stage.stageId : playedId;
  player.stageScores = player.stageScores || {};
  const first = !(stageId in player.stageScores); // mai completato prima
  // l'ultimo stage completato avanza solo (rigiocare il Prologue non lo riporta indietro)
  // solo la storia (stageKind 1): non le Proud (id 1 000 000 + numero, la schermata Quests confronta lastClearStageId con
  // misc 106) ne' le quest Special (stageKind 2, id 970000+: banco 30-10, una Special lo portava a 970001)
  if (stage?.stageKind === 1 && stageNumber(stageId) >= stageNumber(player.lastClearStageId)) player.lastClearStageId = stageId;
  // munny e materiali raccolti (sacchetti dei nemici, forzieri) come li riporta il client
  // Allenamento (970000, Special): solo punteggio, obiettivi e i loro premi (Munny x100 ciascuno, la prima volta:
  // utente 31-10, make-special.js); niente gauge, munny della partita, materiali, drop, Lux, contatori ne' EXP di skill
  const training = playedId === TRAINING_STAGE_ID;
  if (!training) player.money = (player.money || 0) + (Number(req?.getPoint?.money) || 0);
  // gauge degli attacchi speciali: resta salvata nel keyblade (userKeyblades[].burst), non
  // riparte da 0 a ogni missione. Campo `burst` del corpo (banco: "burst":24000; prima si
  // prendeva il primo campo con burst nel nome, guiltBurstMaximumDamage = 0, e la gauge si azzerava)
  if (!training && typeof req?.burst === 'number') {
    setKeybladeBurst(req.burst);
    console.log(`[gauge] /stage/clear burst = ${req.burst}: salvata nel keyblade`);
  }
  for (const m of training ? [] : req?.getMaterials || []) grantItem(5, m.materialId, m.number);
  // sacchetti dei nemici: il client riporta solo gli uid (getEnemyDropItems), il
  // contenuto e' la riga di reward del nemico nella mappa (1 se l'uid non ha record),
  // come in CONGRATULATIONS (es. Spring Water x12 in Combat 102); solo le posizioni mandate a /stage/start
  // (enemyDropTypes: materiali e medaglie delle quest Special)
  const enemyRows = new Map((poiOf(playedId)?.enemies || []).map((e) => [e.uid, e.reward]));
  const steal = player.steal?.stageId === playedId ? player.steal : null;
  // the positions rolled at /stage/start (rollDropTypes); a play started before this server ran pays the row unrolled
  const rolled = player.enemyDrops?.stageId === playedId ? player.enemyDrops.types : null;
  // Event Coins of a drop go into the board set of the event quest (routes-events.js boardSetOf; null for any other stage)
  const coinSet = eventRoutes().isEventStage(stage ? stage.stageId : playedId) ? eventRoutes().boardSetOf(stage ? stage.stageId : playedId) : null;
  for (const uid of training ? [] : req?.getEnemyDropItems || []) {
    const row = rewardRowById(enemyRows.get(uid) ?? 1);
    const k = steal && steal.uid === uid ? steal.mult : 1; // drop rubato dal pet (Steal): x skillValue3
    const types = rolled ? rolled[uid] || [] : row ? enemyDropTypes(row.rewardId) : [];
    if (row) types.forEach((t, i) => { if (t) grantItem(t, row.id[i], row.num[i] * k, { coinSet }); });
  }
  // prize boxes (I-283): the medals of the chests the client opened (getTreasures uids), as rolled at /stage/start; Munny, CP and
  // HP of a chest are the client's (getPoint.money, the gauge, the HP bar), a material stays empty in a chest
  const chestRows = new Map((poiOf(playedId)?.chests || []).map((c) => [c.uid, c.reward]));
  const chestRolled = player.chestDrops?.stageId === playedId ? player.chestDrops.types : null;
  for (const uid of training || !chestRolled ? [] : req?.getTreasures || []) {
    const row = rewardRowById(chestRows.get(uid));
    // medals, and the Cross Coins of a Union Cross chest (type 32, one balance: bench 06-12, «Cross Coin x3» shown and not paid)
    if (row) (chestRolled[uid] || []).forEach((ty, i) => { if (ty === 3 || ty === 32) grantItem(ty, row.id[i], row.num[i]); });
  }
  player.steal = null;
  player.enemyDrops = null;
  player.chestDrops = null;
  // titoli che questa partita assegna: solo questi vanno in userTitles, il client mostra un popup per ognuno (I-220)
  const titlesBefore = new Set(player.titles || []);
  // premio del primo completamento («Quest Complete!»: es. Combat 101, 300 jewel)
  // an event quest (routes-events.js) pays its first-clear items and objectives itself, once per quest, without Event Coins
  const eventStage = eventRoutes().isEventStage(stageId);
  if (first && !training && !eventStage && stage?.validClearGetItem) grantClearItems(stage);
  if (first && !training && stage?.validClearGetTitle && stage.clearGetTitle) grantItem(7, stage.clearGetTitle, 1);
  // clearMissionIds: le missioni compiute in questa partita, come le riporta il corpo
  // della richiesta; il client le spunta nella schermata RESULTS. Vuoto = nessuna spunta.
  // Le missioni sui Lux (submissionRequire 29, «Collect %d or more Lux») il client non
  // le riporta: le valuta il server sui Lux della partita (getPoint.lux), che
  // restituisce in getLux (la barra Lux di RESULTS).
  // a Lux Bonus Time of the story day on this quest multiplies it (campaigns.js, type 10: the client only shows the balloon)
  const lux = training ? 0 : Math.trunc((Number(req?.getPoint?.lux) || 0) * clearLuxFactor(player.currentStageId));
  addBattleLux(lux);
  console.log(`[stage] ${stageId} lux: client getPoint ${JSON.stringify(req?.getPoint || {})} x${clearLuxFactor(player.currentStageId)} -> getLux ${lux}`);
  if (!training) {
    missionCount('quest', 1);
    // Beginner «Proud Quest» / «Tutorial» rows (I-348 part 5): a clear of a quest of those events
    if (eventStage) {
      missionCount('event', 1); // 42 Beginner «Complete event quest x 10»
      let counter = null;
      try { counter = beginnerSwitch.counterOf((eventRoutes().entryOfStage(stageId) || {}).censusId); } catch (e) { console.log(`[missions] event of ${stageId}: ${e.message}`); }
      if (counter) missionCount(counter, 1);
    }
    if (isSpecialStage(stageId)) {
      let sc = null;
      try { sc = specialMissionCounter(stageId); } catch (e) { console.log(`[missions] special of ${stageId}: ${e.message}`); }
      if (sc) missionCount(sc, 1); // 36 / 37 Beginner special-quest missions (I-401)
    }
    missionCount('lux', lux);
    missionCount('enemy', Number(req?.enemyDeadNumber) || 0); // Limited «Defeat 100 enemies»
    weeklyLux(lux);
  }
  const cleared = Array.isArray(req?.clearMissionIds) ? [...req.clearMissionIds] : [];
  // objective counters of the client (the request log cuts the body at 400 characters): «<require>_<index>» -> value
  if (req?.conditions) console.log(`[stage] ${stageId} clear: missions ${JSON.stringify(cleared)} conditions ${JSON.stringify(req.conditions)}`);
  (stage?.submissionRequire || []).forEach((kind, i) => {
    if (kind === 29 && lux >= (stage.submissionNum?.[i] ?? Infinity) && !cleared.includes(i + 1)) cleared.push(i + 1);
  });
  cleared.sort((a, b) => a - b).splice(3);
  // «Must clear all together» (combinedSubmissionFlag 1, Proud 801+, I-200): il client riporta ogni obiettivo da solo
  // (/stage/clear non usa il flag, ricerca del 22-10): valgono solo se nella stessa partita ci sono tutti
  const all = Array.from({ length: Math.min(3, stage?.validSubmission || 0) }, (_, i) => i + 1);
  if (stage?.combinedSubmissionFlag && all.length && !all.every((n) => cleared.includes(n))) {
    if (cleared.length) console.log(`[stage] ${stageId}: obiettivi ${cleared} senza gli altri (tutti insieme): non contano`);
    cleared.length = 0;
  }
  // Daily Cid: l'azzeramento della settimana nuova PRIMA di scrivere gli obiettivi di questa partita (altrimenti li cancellerebbe)
  if (isSpecialStage(stageId)) specialResetCheck(realNow());
  // premio di ogni obiettivo compiuto per la prima volta («Objective Complete!»)
  const before = stageClearMissions(stageId);
  // an event error must never turn a quest clear into «200 ERROR :116» (as raid().onStageClear below)
  if (eventStage) { try { eventRoutes().onStageClear(stageId, cleared); } catch (e) { console.log(`[event] onStageClear ${stageId}: ${e.message}`); } }
  else for (const n of cleared.filter((n) => !before.includes(n))) grantObjectiveReward(stage, n);
  player.clearMissions[stageId] = [...new Set([...before, ...cleared])].sort((a, b) => a - b).slice(0, 3);
  if (isSpecialStage(stageId)) specialResetCheck(realNow()); // Daily Cid: segna la settimana in cui il giro e' completo
  // stage completato, con il record di Lux (Lux Record nell'elenco delle missioni); uno skip (Skip Ticket o
  // Skip Ticket+, I-203) segna la missione come superata ma non alza il record (decisione dell'utente, 23-10)
  const skipped = !!player.currentStageSkip;
  player.currentStageSkip = 0;
  player.stageScores[stageId] = skipped ? (player.stageScores[stageId] || 0) : Math.max(player.stageScores[stageId] || 0, lux);
  // High Score Challenge (routes-hsc.js): the run's score (getPoint.score) into player.hsc, never into the Lux record above; bracket
  // and point milestones into the Presents; an HSC error must never turn a quest clear into «200 ERROR :116»
  let highScoreReward = [];
  if (eventStage) {
    try { highScoreReward = hsc().onClear(stageId, skipped ? 0 : req?.getPoint?.score); } catch (e) { console.log(`[hsc] onClear ${stageId}: ${e.message}`); }
    // Swiftstriker Championship (I-352, routes-swift.js): the clear time conditions["37_0"] into player.swift, its time thresholds into
    // the Presents; a skipped clear never counts
    try { swift().onClear(stageId, req?.conditions, skipped); } catch (e) { console.log(`[swift] onClear ${stageId}: ${e.message}`); }
  }
  // Eggcognito points: spawn of the raid boss. A raid error must never turn a quest clear into «200 ERROR :116»
  try { raid().onStageClear(playedId, req?.getPoint); } catch (e) { console.log(`[raid] onStageClear ${playedId}: ${e.message}`); }
  // EXP di skill del combattimento (getPoint.exp) a ogni medaglia del deck con una skill salvata
  const skillUps = training ? [] : grantDeckSkillExp(skillExpOf(stageId, req?.getPoint?.exp));
  if (skillUps.length) console.log(`[skill] salite di livello: userSkillId ${skillUps.join(', ')}`);
  savePlayer();
  const clearTimeMissionIds = Array.isArray(req?.paidTimeMissionIds) ? req.paidTimeMissionIds : []; // set by respondMultiClear
  send(res, 200, { ret: ret(), ...stageClearInventory(now, { cleared, first, highScoreReward, lux, titlesBefore, snap, clearTimeMissionIds }) });
}

// POST /multi/clear (163, I-056): the client parses the answer as a /stage/clear (StageClear class). The stage is the room's (picked at
// /multi/create), the body's drops, chests, Lux and objectives go through respondStageClear (its chestDrops guard keys on the
// multiStageId, the stage the room rolled its treasures for). On top, the clear rewards of the multiStage (multi-rewards.js:
// completion mission, damage MVP by rank, «No Support Needed», the time missions of the room the client reports): Cross Coins into
// player.multiPoint, other prizes with their skill. Paid once per room: a second clear of the same room (a resent request) answers
// the same shape and pays nothing. Origin of the flow: the ReLux Team's multiclear route (stageId from player.multiRoom).
function respondMultiClear(res, body = {}) {
  const room = player.multiRoom;
  const { damageRank, forRank } = require('./paired-rewards');
  const rank = room && !room.cleared && damageRank(room, body, partyPair.localUserId());
  if (!rank) {
    console.log(`[multi] clear: ${room?.cleared ? `room ${room.roomId} already paid` : 'no open room'}, nothing paid`);
    const now = serverTime();
    return send(res, 200, { ret: ret(), ...stageClearInventory(now, { snap: inventorySnapshot(now) }) });
  }
  room.cleared = true; // before paying: an error below never lets a resent clear pay twice
  body.stageId = room.multiStageId;
  const st = masterRows('multiStage').find((r) => r.multiStageId === room.multiStageId);
  const allowed = new Set(room.timeMissionIds || []);
  const done = new Set(multiRewards.reportedTimeMissionIds(body).filter((id) => allowed.has(id)));
  const tmRows = masterRows('multiTimemission').filter((r) => done.has(r.timemissionId));
  const r = multiRewards.clearRewards(forRank(st, rank), tmRows, body);
  for (const it of r.items) grantItem(it.type, it.id, it.num, { skillId: it.skillId || 0, skillLv: it.skillLv || 0 });
  grantItem(multiRewards.CROSS_COIN, 0, r.coins);
  missionCount('union', 1); // 12 (Weekly, party) and 44 (Beginner «Complete Union Cross quest x 10»)
  body.paidTimeMissionIds = tmRows.map((x) => x.timemissionId);
  console.log(`[multi] clear room ${room.roomId}: stage ${room.multiStageId}${st ? '' : ' (no multiStage row)'}, Cross Coin +${r.coins} `
    + `(total ${player.multiPoint || 0}), items ${JSON.stringify(r.items)}, time missions ${JSON.stringify(body.paidTimeMissionIds)}`);
  return respondStageClear(res, body, true);
}

// The /stage/clear answer without ret, in the client's key order (all mandatory, «200 ERROR :116» without one). Shared with
// /pvp/clear (action 194, routes-pvp.js), which overwrites userPvpRanking / status / getLux in place.
function stageClearInventory(now, { cleared = [], first = false, highScoreReward = [], lux = 0, titlesBefore = new Set(player.titles || []), snap = null, clearTimeMissionIds = [] } = {}) {
  const inv = inventoryDelta(now, snap); // userMaterials / userMedals / userSkills: whole lists without snap
  return {
    userData: { userPoint: userPointData(now), userDetail: userDetailData(), stageResumption: stageResumptionData() },
    stageRewardUserMedalIds: [],
    highScoreReward, clearTimeMissionIds, pvpPointReward: [], // clearTimeMissionIds: the Union Cross time missions paid
    firstClearFlag: first ? 1 : 0,
    stageOpenNum: 1,
    clearMissionIds: cleared,
    userPvpRanking: { rank: 0, class: 0, point: 0 },
    status: 0,
    userMaterials: inv.userMaterials,
    getLux: lux, // uint64
    // stage normale: anche pet.userPetParts[] ed
    // (emblemIds[]), entrambi obbligatori (senza: «200 ERROR :116»)
    pet: { userPetParts: PET_ENABLED ? pet().ownedParts() : [] },
    emblemIds: activeEmblemIds(),
    // poi, tutti obbligatori e in quest'ordine, l'inventario aggiornato:
    // userMaterials, userMedals, userSkills, userTitles, userKeyblades,
    // userDecks, userAvatarParts, subslot, infine getLux
    userMedals: inv.userMedals,
    userSkills: inv.userSkills,
    // solo i titoli nuovi di questa partita: la lista intera aprirebbe un popup per ogni titolo posseduto
    userTitles: userTitlesData().filter((t) => !titlesBefore.has(t.titleId) && (player.titles || []).includes(t.titleId)),
    userKeyblades: userKeybladesData(),
    userDecks: userDecksData(),
    // the full owned list (an objective can pay a part, e.g. EV-1473 «Terra Doll»): the client merges by userAvatarPartsId, the
    // position in this list, so a new part shifts the ids after it (test-stage-clear-avatar.js, 28-11)
    userAvatarParts: userAvatarPartsData(),
    subslotMaxNum: kbEvo().subslotMaxNum(),
    userKeybladeSubslots: userKeybladeSubslotsData(),
    ...guiltBurst().lists(), // guiltBurstFirst/MaxUserMedalIds
  };
}

// ---------------------------------------------------------------------------
// Inventario iniziale e storia: il minimo per la prima battaglia del tutorial.
// Gli id rimandano alle tabelle master della 5.0.1 offline (keyblade 1000 =
// Starlight, stage 1010 = Prologue). La tabella medal non c'e': deck senza medaglie.
// ---------------------------------------------------------------------------
const START_STAGE_ID = Number(process.env.KHUX_START_STAGE || 1010);
const USER_KEYBLADE_ID = 1;
const USER_DECK_ID = 1;
const USER_KEYBLADE_SUBSLOT_ID = 1;

// Righe di un master in cache, rilette solo se il file cambia (mtime/dimensione). Prima ogni
// chiamata rileggeva e decodificava il file: medal.json (migliaia di righe) veniva riletto
// decine di volte per una sola vendita di medaglie. Si restituisce una copia dell'array
// (un sort/push del chiamante non tocca la cache); le righe sono condivise: solo lettura.
const masterCache = new Map();
function masterRows(name) {
  const file = path.join(MASTER_DIR, name + '.json');
  try {
    const st = fileStat(file);
    const c = masterCache.get(name);
    if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) return c.rows.slice();
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    masterCache.set(name, { mtimeMs: st.mtimeMs, size: st.size, rows });
    return rows.slice();
  } catch {
    return [];
  }
}
// derived data of a master (a Map by id, ...), rebuilt only when masterRows reloads the file (08-12-2026: multiDecksUnlocked rebuilt a
// Map of every Keyblade row, lastStoryStageId walked every stage row, dozens of times per /stage/clear). fn gets the cached rows and
// must not change them.
function masterDerived(name, key, fn) {
  masterRows(name);   // reloads the cache when the file changed
  const c = masterCache.get(name);
  if (!c) return fn([]);
  c.derived = c.derived || new Map();
  if (!c.derived.has(key)) c.derived.set(key, fn(c.rows));
  return c.derived.get(key);
}

// Salvataggi di prima di I-220: i titoli di fine quest (clearGetTitle) non venivano assegnati: una volta, senza popup,
// quelli delle quest gia' completate. Qui e non al caricamento del salvataggio: prima di masterCache masterRows da' []
if (player.created && !player.clearTitlesGranted) {
  const stages = masterRows('stage');
  if (stages.length) {
    player.clearTitlesGranted = 1;
    const owned = new Set(player.titles || []);
    const add = stages.filter((r) => r.validClearGetTitle && r.clearGetTitle && r.stageId in (player.stageScores || {}) && !owned.has(r.clearGetTitle));
    if (add.length) {
      player.titles = [...(player.titles || []), ...new Set(add.map((r) => r.clearGetTitle))];
      console.log(`[save] titoli di fine quest gia' guadagnati: ${add.length}`);
    }
  }
}

// I-325: saves of before the level-up Avatar Coins get those of the levels already reached once, in the Presents (user
// 27-11). Here and not at load time: before masterCache masterRows gives []. A new player only gets the flag.
if (!player.levelCoinsPaid && masterRows('player').length) {
  player.levelCoinsPaid = 1;
  const coins = player.created ? luxLevelUpCoins(1, luxRankFor(player.lux || 0)) : 0;
  if (coins) {
    addPresent(14, 0, coins, 'Avatar Coins for your past level-ups');
    console.log(`[save] Avatar Coin dei level up gia' raggiunti (lv ${luxRankFor(player.lux || 0)}): ${coins}, nei regali`);
  }
}

// ---------------------------------------------------------------------------
// Avatar Boards (le «sphere» del client; master sphere/sphereArray/sphereMasu in server/tables,
// protocollo in stage_gen/boards/SERVER.md). player.sphere[sphereBoardId] = {id, unlock[],
// getDatetime}: le bacheche si aprono col livello (openParam <= rango Lux); unlock = numeri
// dei nodi 1..23 (indice negli array di sphereMasu, valore della cella in spCol0..4).
// ---------------------------------------------------------------------------
function sphereNodes(board) {
  const arr = masterRows('sphereArray').find((r) => r.arryId === board.arryId);
  const nodes = new Set();
  for (const k of ['spCol0', 'spCol1', 'spCol2', 'spCol3', 'spCol4']) {
    for (const v of arr?.[k] || []) if (v >= 1 && v <= 23) nodes.add(v);
  }
  return [...nodes].sort((a, b) => a - b);
}

// Only type 1 boards open with the level: Raid Boards (type 5) are handed out by the raid they belong to.
function sphereBoards() {
  player.sphere = player.sphere || {};
  const level = luxRankFor(player.lux), ab = avatarBoards();
  for (const b of masterRows('sphere')) {
    // the limited and level avatar boards (avatar-boards.js) and their KEPT twins (Task 6c) are listed by their own rules
    if (b.type !== 1 || b.price || b.openParam > level || player.sphere[b.sphereBoardId] || ab.isAvatarBoard(b.sphereBoardId)) continue;
    player.sphere[b.sphereBoardId] = { id: nextUserSphereId(), unlock: [], getDatetime: realNow() };
  }
  return player.sphere;
}
// userSphereBoardId: one sequence for the standard, Raid (type 5), Event (type 4), Coliseum (type 3, per season) and Cross boards
// (type 9) (an avatar board's state also holds the userSphereBoardId of its KEPT twin, twinId: Task 6c)
const nextUserSphereId = () => Math.max(0, ...[...Object.values(player.sphere || {}), ...Object.values(player.raidSphere || {}),
  ...Object.values(player.eventSphere || {}), ...Object.values(player.avatarSphere || {}), ...Object.values(player.multiSphere || {}),
  ...Object.values(player.colosseumSphere || {}).flatMap((box) => Object.values(box))].map((s) => Math.max(s.id, s.twinId || 0))) + 1;

// Raid Boards (type 5, master rows of make-raid.js / raid-boards.js; client path docs/notes/bacheche.md «Raid Boards»).
// player.raidSphere[sphereBoardId] = {id, unlock[], getDatetime}, made when the board is first handed out and kept for good,
// so its progress survives a week change and comes back with the raid (Catalog). Handed out: the boards of the current raids
// and of the kept one (raid().boardIds()). player.raidSphereSent = the ids the client holds as far as the server knows:
// GET /user/sphere replaces it, a check adds the new ones and removes the closed ones.
function raidSphereBoards() {
  const ids = raid().boardIds();
  const served = new Set(masterRows('sphere').filter((b) => b.type === 5).map((b) => b.sphereBoardId));
  const active = ids.active.filter((id) => served.has(id));
  player.raidSphere = player.raidSphere || {};
  for (const id of active) if (!player.raidSphere[id]) player.raidSphere[id] = { id: nextUserSphereId(), unlock: [], getDatetime: realNow() };
  return { active, all: new Set([...ids.all, ...Object.keys(player.raidSphere).map(Number)]) };
}
// an avatar board's KEPT twin answers with the original's progress under its own userSphereBoardId (avatar-boards.js sphereOf)
const sphereState = (sphereBoardId) => sphereBoards()[sphereBoardId] || (player.raidSphere || {})[sphereBoardId] || (player.eventSphere || {})[sphereBoardId]
  || colosseumBoards().stateOf(sphereBoardId) || (player.multiSphere || {})[sphereBoardId] || avatarBoards().sphereOf(player, sphereBoardId);

function userSphereData(sphereBoardId) {
  const s = sphereState(sphereBoardId);
  const board = masterRows('sphere').find((r) => r.sphereBoardId === Number(sphereBoardId));
  const done = board && sphereNodes(board).every((n) => s.unlock.includes(n));
  // isBuy 0 only on a type-2 avatar board not bought (price plate, «Offer ends in», the tap opens the purchase popup)
  return { userSphereBoardId: s.id, sphereBoardId: Number(sphereBoardId), isBuy: avatarBoards().isBuy(player, sphereBoardId), status: done ? 3 : 1,
    unlockMasuIds: s.unlock.slice(0, 23), getDatetime: outTime(s.getDatetime, serverTime()) };
}

// GET /user/sphere (and the lists of 190): the standard boards plus the Raid and Event Boards handed out now. GET replaces the
// client's list, so the closed Raid/Event Boards drop out of it there and raidSphereSent / eventSphereSent are replaced
// (setSent true); 190 merges ('merge').
function userSphereAll({ setSent = false } = {}) {
  const raidIds = raidSphereBoards().active;
  if (setSent) player.raidSphereSent = [...new Set([...(setSent === 'merge' ? player.raidSphereSent || [] : []), ...raidIds])];
  let eventIds = [];
  try { eventIds = eventBoards().list({ setSent }); } catch (e) { console.log(`[event boards] list: ${e.message}`); }
  // the avatar boards listed now: on sale (type 2, only ever sent by this list), bought, handed out, level (avatar-boards.js)
  let avatarIds = [];
  try { avatarIds = avatarBoards().list(player, avatarCtx(), avatarKept(), { setSent }); } catch (e) { console.log(`[avatar boards] list: ${e.message}`); }
  // the Coliseum boards of the live season (routes-colosseum-boards.js)
  let colosseumIds = [];
  try { colosseumIds = colosseumBoards().list({ setSent }); } catch (e) { console.log(`[colosseum boards] list: ${e.message}`); }
  // the Cross Boards of the coin of the Union Cross panel's event (routes-multi-boards.js)
  let crossIds = [];
  try { crossIds = multiBoards().list({ setSent }); } catch (e) { console.log(`[cross boards] list: ${e.message}`); }
  return { userSphereDatas: [...Object.keys(sphereBoards()).map(Number), ...raidIds, ...eventIds, ...avatarIds, ...colosseumIds, ...crossIds].map(userSphereData),
    notChargedSphereBoardIds: [] };
}

// POST /user/sphere/check (azioni 60/61): ogni voce di userSphereDatas e' per il client una
// bacheca appena sbloccata, da cui la home, i
// risultati e l'elenco delle bacheche aprono il popup BattleResult_LB_ver120,
// una volta per voce. Si mandano solo le bacheche non ancora annunciate (player.sphereNotified);
// l'array vuoto svuota l'elenco, la chiave mancante lo lascerebbe com'e'. L'elenco completo
// arriva da GET /user/sphere. Salvataggi di prima: le bacheche gia' possedute contano come annunciate.
// Raid Boards: the client reads closeEventSphereBoardIds only when checkTypes has 3, and then removes those ids from its list;
// otherwise userSphere is merged. A check without 3 adds the Raid Boards handed out since the last GET (a new week, a kept
// raid); one with 3 closes those no longer handed out. Their progress stays in player.raidSphere.
// Event Boards (type 4, routes-event-boards.js check): the same, for the boards of the focus board set; a check without 3 adds
// them only when its boardTypes has 4 (the Event Boards button sends [3]/[1], then [1,2]/[4,7]), each once per hand-out.
function respondSphereCheck(res, req) {
  const owned = Object.keys(sphereBoards());
  if (!player.sphereNotified) player.sphereNotified = owned.map(Number);
  const fresh = owned.filter((id) => !player.sphereNotified.includes(Number(id)));
  player.sphereNotified.push(...fresh.map(Number));
  const { active, all } = raidSphereBoards();
  const sent = new Set(player.raidSphereSent || []);
  const closing = (req?.checkTypes || []).map(Number).includes(3);
  let close = [], add = [];
  if (closing) {
    close = [...all].filter((id) => !active.includes(id)).sort((a, b) => a - b);
    player.raidSphereSent = [...sent].filter((id) => active.includes(id));
  } else {
    add = active.filter((id) => !sent.has(id));
    player.raidSphereSent = [...sent, ...add];
  }
  // an Event Boards error must never break the check (the home and every board list send one)
  let ev = { add: [], close: [] };
  try { ev = eventBoards().check(req || {}); } catch (e) { console.log(`[event boards] check: ${e.message}`); }
  if (ev.add.length || ev.close.length) console.log(`[event boards] check ${JSON.stringify(req)}: +${ev.add.join(',') || '-'} closed ${ev.close.join(',') || '-'}`);
  // avatar boards: a board on sale is never in this answer (every entry pops «Unlocked an Avatar Board!»)
  let av = { add: [], close: [] };
  try { av = avatarBoards().check(player, req || {}, avatarCtx(), avatarKept()); } catch (e) { console.log(`[avatar boards] check: ${e.message}`); }
  // Coliseum boards (type 3): the live season's, as the Event Boards (routes-colosseum-boards.js check)
  let co = { add: [], close: [] };
  try { co = colosseumBoards().check(req || {}); } catch (e) { console.log(`[colosseum boards] check: ${e.message}`); }
  if (co.add.length || co.close.length) console.log(`[colosseum boards] check ${JSON.stringify(req)}: +${co.add.join(',') || '-'} closed ${co.close.join(',') || '-'}`);
  // Cross Boards (type 9): the shown coin's, as the Event Boards (routes-multi-boards.js check)
  let cr = { add: [], close: [] };
  try { cr = multiBoards().check(req || {}); } catch (e) { console.log(`[cross boards] check: ${e.message}`); }
  if (cr.add.length || cr.close.length) console.log(`[cross boards] check ${JSON.stringify(req)}: +${cr.add.join(',') || '-'} closed ${cr.close.join(',') || '-'}`);
  savePlayer();
  const userSphere = { userSphereDatas: [...fresh.map(userSphereData), ...add.map(userSphereData), ...ev.add.map(userSphereData), ...av.add.map(userSphereData),
    ...co.add.map(userSphereData), ...cr.add.map(userSphereData)], notChargedSphereBoardIds: [] };
  send(res, 200, { ret: ret(), userSphere, closeEventSphereBoardIds: [...close, ...ev.close, ...av.close, ...co.close, ...cr.close] });
}

// premio di un nodo (rewardSelect di sphereMasu): 12 HP, 21 AP, 22 costo del deck (bonus sommati
// in userPointData/userDetailData), 3 medaglia, 19/20/23 parti dell'avatar; Raid Boards also 5 material, 7 title,
// 33 Spirit part, 41 Draw Ticket (the item types of grantItem); Cross Boards also 31 chat phrase (recorded only: every phrase is
// already in /multi/talk, spec decision 6) and 40 Draw Ticket (limitedDrawTicket1). boardId: the board handing the cell out (Cross
// Boards share masu rows, whose own sphereBoardId names only the first board); absent = masu.sphereBoardId as before
function grantSphereReward(masu, i, boardId) {
  const sel = masu.rewardSelect[i], id = masu.rewardId[i], val = masu.rewardValue[i] || 1;
  const bonus = player.sphereBonus = player.sphereBonus || { hp: 0, ap: 0, cost: 0 };
  if (sel === 12) bonus.hp += val;
  else if (sel === 21) bonus.ap += val;
  else if (sel === 22) bonus.cost += val;
  else if (sel === 3) {
    // a skill medal (avatar boards: the 6★ Scrooge with rewardExpand 3, rewardExpandId = the skill) comes with its skill
    const before = (player.medals || []).length, skill = avatarBoardsMod.cellSkill(masu, i);
    grantItem(3, id, val);
    if (skill) giveSkill((player.medals || []).slice(before), skill);
  } else if (sel === 19 || sel === 20 || sel === 23) { player.avatarParts = [...new Set([...(player.avatarParts || []), id])]; markPartTime(id); }
  else if (sel === 2) grantItem(2, 0, val);
  else if (sel === 5 || sel === 7 || sel === 33 || sel === 41) grantItem(sel, id, val);
  // a Booster cell (Event or Raid Board, Events Part 6): once per board cell, ever (boosters.js)
  else if (sel === 34) playerBoosters().grant(id, { board: boardId === undefined ? masu.sphereBoardId : Number(boardId), cell: i });
  else if (sel === 40) grantItem(40, id, val);
  // a chat phrase (Cross Boards, user 06-12 «like the original»): unlocked once, then offered by /multi/talk (multi.js)
  else if (sel === 31) {
    const added = require('./multi').unlockTalk(player, masterRows, id);
    console.log(`  [sphere] chat phrase ${id} ${added ? 'unlocked' : 'already unlocked'}`);
  } else console.log(`  [sphere] premio rewardSelect ${sel} (id ${id}) non gestito`);
}

// POST /user/sphere/update (azione 44): {sphereBoardId, releaseMasuId} o {releaseMasuId 0, allOpen 1}.
// Si scalano gli Avatar Coin, si danno i premi e, a bacheca completa, il titolo 2000+N.
// Raid Boards (type 5): only while handed out, paid in Raid Coins (raidSpherePoint, the field the client shows for type 5);
// the completion reward is the one at index 22 of sphereMasu. A node already open is refused and pays nothing.
function respondSphereUpdate(res, req) {
  const now = serverTime();
  const snap = inventorySnapshot(now); // solo le voci toccate dai premi (vedi inventoryBlocks)
  const boardId = Number(req?.sphereBoardId);
  const board = masterRows('sphere').find((r) => r.sphereBoardId === boardId);
  const isRaid = board?.type === 5;
  // limited and level avatar boards (avatar-boards.js): listed now, a type-2 one bought; paid in Avatar Coins, completion index 22
  if (board && avatarBoards().isAvatarBoard(boardId)) {
    const r = avatarBoards().update(player, boardId, req?.releaseMasuId, !!req?.allOpen, avatarCtx(), avatarKept());
    console.log(r.ok ? `[sphere] avatar board ${boardId}: nodes ${r.nodes.join(',')} (-${r.cost} Avatar Coin)` : `[sphere] unlock refused: avatar board ${boardId} (${r.why})`);
    const as = avatarBoards().sphereOf(player, boardId);
    savePlayer();
    return send(res, 200, {
      ret: ret(),
      userData: { userPoint: userPointData(now), userDetail: userDetailData() },
      userSphere: { userSphereDatas: as ? [userSphereData(boardId)] : [], notChargedSphereBoardIds: [] },
      ...inventoryBlocks(now, snap),
    });
  }
  // Event Boards (type 4): routes-event-boards.js update (focus set, chain, window, the set's Event Coins, each reward once)
  if (board?.type === 4) {
    const r = eventBoards().update(boardId, req?.releaseMasuId, !!req?.allOpen);
    console.log(r.ok ? `[sphere] bacheca evento ${boardId}: nodi ${r.nodes.join(',')} (-${r.cost} Event Coin, set ${r.setKey})`
      : `[sphere] sblocco rifiutato: bacheca evento ${boardId} (${r.why})`);
    const es = (player.eventSphere || {})[boardId];
    savePlayer();
    return send(res, 200, {
      ret: ret(),
      userData: { userPoint: userPointData(now), userDetail: userDetailData() },
      userSphere: { userSphereDatas: es ? [userSphereData(boardId)] : [], notChargedSphereBoardIds: [] },
      ...inventoryBlocks(now, snap),
    });
  }
  // Coliseum boards (type 3): routes-colosseum-boards.js update (the live season's boards, its Coliseum Coins, each reward once)
  if (board?.type === 3) {
    const r = colosseumBoards().update(boardId, req?.releaseMasuId, !!req?.allOpen);
    console.log(r.ok ? `[sphere] Coliseum board ${boardId}: nodes ${r.nodes.join(',')} (-${r.cost} Coliseum Coins, season ${r.season})`
      : `[sphere] unlock refused: Coliseum board ${boardId} (${r.why})`);
    const cs = colosseumBoards().stateOf(boardId);
    savePlayer();
    return send(res, 200, {
      ret: ret(),
      userData: { userPoint: userPointData(now), userDetail: userDetailData() },
      userSphere: { userSphereDatas: cs ? [userSphereData(boardId)] : [], notChargedSphereBoardIds: [] },
      ...inventoryBlocks(now, snap),
    });
  }
  // Cross Boards (type 9): routes-multi-boards.js update (the shown coin's boards, the one Cross Coin balance, each reward once);
  // userPoint.multiPoint carries the new balance
  if (board?.type === 9) {
    let r;
    try { r = multiBoards().update(boardId, req?.releaseMasuId, !!req?.allOpen); } catch (e) { r = { ok: false, why: e.message }; }
    console.log(r.ok ? `[sphere] Cross Board ${boardId}: nodes ${r.nodes.join(',')} (-${r.spent} Cross Coins${r.completed ? ', complete' : ''})`
      : `[sphere] unlock refused: Cross Board ${boardId} (${r.why})`);
    const xs = (player.multiSphere || {})[boardId];
    savePlayer();
    return send(res, 200, {
      ret: ret(),
      userData: { userPoint: userPointData(now), userDetail: userDetailData() },
      userSphere: { userSphereDatas: xs ? [userSphereData(boardId)] : [], notChargedSphereBoardIds: [] },
      ...inventoryBlocks(now, snap),
    });
  }
  const s = !board ? undefined : isRaid ? (raidSphereBoards().active.includes(boardId) ? player.raidSphere[boardId] : undefined)
    : board.type === 1 ? sphereBoards()[boardId] : undefined;
  const coin = isRaid ? 'raidSpherePoint' : 'spherePoint';
  if (board && s) {
    const masu = masterRows('sphereMasu').find((r) => r.masuId === board.masuId);
    const nodes = sphereNodes(board);
    const todo = req?.allOpen ? nodes.filter((n) => !s.unlock.includes(n))
      : [Number(req?.releaseMasuId)].filter((n) => nodes.includes(n) && !s.unlock.includes(n));
    const cost = todo.reduce((t, n) => t + (masu?.spherePoint[n - 1] || 0), 0);
    if (masu && todo.length && cost <= (player[coin] || 0)) {
      player[coin] -= cost;
      for (const n of todo) { s.unlock.push(n); grantSphereReward(masu, n - 1); }
      if (nodes.every((n) => s.unlock.includes(n))) {
        if (isRaid) grantSphereReward(masu, 22);
        else {
          const title = 2000 + (boardId - 2100000);
          if (masterRows('title').some((t) => t.titleId === title)) player.titles = [...new Set([...(player.titles || []), title])];
        }
      }
      console.log(`[sphere] bacheca ${boardId}: nodi ${todo.join(',')} (-${cost} ${isRaid ? 'Raid Coin' : 'Avatar Coin'})`);
    } else console.log(`[sphere] sblocco rifiutato: bacheca ${boardId}, nodi ${todo.join(',') || '-'}, costo ${cost}`);
  } else if (board) console.log(`[sphere] sblocco rifiutato: bacheca ${boardId} non consegnata`);
  savePlayer();
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now), userDetail: userDetailData() },
    userSphere: { userSphereDatas: s ? [userSphereData(boardId)] : [], notChargedSphereBoardIds: [] },
    ...inventoryBlocks(now, snap),
  });
}

// POST /user/sphere/buy (action 73), body {sphereBoardId} from the purchase popup SphereBoard_Account_ver120: a type-2 avatar board
// listed now, for the Jewels of its window (avatar-boards.js buy). Answer: userSphere = ONE UserSphereData object, not the list
// (docs/notes/bacheche.md); the client merges it (isBuy 1: the board opens). A refusal is {ret} only, as the Shop's: the client
// shows «200 ERROR :73» and charges nothing
function respondSphereBuy(res, req) {
  const id = Number(req?.sphereBoardId);
  let r;
  try { r = avatarBoards().buy(player, id, avatarCtx(), avatarKept()); } catch (e) { r = { ok: false, why: e.message }; }
  if (!r.ok) {
    console.log(`[sphere] purchase refused: board ${id} (${r.why}${r.why === 'jewels' ? `: ${player.freeStone || 0} < ${r.price}` : ''})`);
    return send(res, 200, { ret: ret() });
  }
  savePlayer();
  console.log(`[sphere] avatar board ${id} bought: -${r.price} Jewels (${player.freeStone} left)`);
  send(res, 200, { ret: ret(), userSphere: userSphereData(id) });
}

// Liste dell'inventario delle risposte 44/49/190.
// Ogni chiave e' OBBLIGATORIA: chiave assente o non array = errore
// della risposta. Ma l'array vuoto e' valido e il client NON sostituisce le
// liste: userMaterials/userMedals/userSkills passano voce per voce per un upsert per id (non nel
// Level Up, azione 55: li' userSkills sono le skill da togliere, vedi respondMedalEnhance;
// materiali con number 0 = tolti), e il client
// ricopia tutto l'elenco a ogni voce: con ~2000 medaglie il costo e' quadratico,
// ~6,5 s di attesa dopo ogni sblocco di nodo (banco 14 ottobre, come I-083 per il Level Up).
// Con snap (inventorySnapshot preso prima dei premi) si mandano solo le voci nuove o cambiate;
// se una voce e' sparita (l'upsert non sa togliere medaglie/skill) si rimanda la lista intera.
// KHUX_FULL_INVENTORY=1 torna alle liste complete. Le altre liste restano complete (piccole;
// keyblade/deck/parti/titoli non verificati, sub-slot e Burst li sostituiscono).
const INVENTORY_DELTA = { userMaterials: 'userMaterialId', userMedals: 'userMedalId', userSkills: 'userSkillId' };
const FULL_INVENTORY = process.env.KHUX_FULL_INVENTORY === '1';

function inventoryDeltaLists(now) {
  return { userMaterials: userMaterialsData(), userMedals: userMedalsData(now), userSkills: userSkillsData(now) };
}

function inventorySnapshot(now) {
  if (FULL_INVENTORY) return null;
  const lists = inventoryDeltaLists(now), snap = {};
  for (const [k, id] of Object.entries(INVENTORY_DELTA)) snap[k] = new Map(lists[k].map((e) => [e[id], JSON.stringify(e)]));
  return snap;
}

// userMaterials / userMedals / userSkills: with snap only the entries new or changed since it (a list where an entry vanished is
// sent whole, the client's upsert cannot remove)
function inventoryDelta(now, snap = null) {
  const lists = inventoryDeltaLists(now);
  if (snap) {
    for (const [k, id] of Object.entries(INVENTORY_DELTA)) {
      const cur = new Set(lists[k].map((e) => e[id]));
      if ([...snap[k].keys()].some((x) => !cur.has(x))) continue; // voce sparita: lista intera
      lists[k] = lists[k].filter((e) => snap[k].get(e[id]) !== JSON.stringify(e));
    }
  }
  return lists;
}

function inventoryBlocks(now, snap = null) {
  const lists = inventoryDelta(now, snap);
  return {
    ...lists, // userMaterials, userMedals, userSkills
    userKeyblades: userKeybladesData(),
    userDecks: userDecksData(),
    userAvatarParts: userAvatarPartsData(),
    userTitles: userTitlesData(),
    pet: { userPetParts: PET_ENABLED ? pet().ownedParts() : [] },
    emblemIds: activeEmblemIds(),
    subslotMaxNum: kbEvo().subslotMaxNum(),
    userKeybladeSubslots: userKeybladeSubslotsData(),
    ...guiltBurst().lists(), // guiltBurstFirst/MaxUserMedalIds
  };
}

// userTitles[] {userTitleId uint64, titleId}: categoria 1 («Default Title») e titoli guadagnati
function userTitlesData() {
  const ids = [...new Set([...masterRows('title').filter((r) => r.category === 1).map((r) => r.titleId),
    ...(player.titles || [])])];
  return ids.map((titleId, i) => ({ userTitleId: i + 1, titleId }));
}

// ---------------------------------------------------------------------------
// Missioni (master `mission`, server/tables/mission.json; formato in stage_gen/missions/NOTE.md
// e docs/notes/home_profilo.md#missioni). La scheda la decide SOLO il client, dal campo
// missionType della riga del master:
// 1 Beginner, 2 Daily, 3 Weekly (party), 4 Limited; il server manda tutte le righe attive
// in un unico missions[]. Il periodo: giornaliere da startDate + k giorni (l'ora di
// startDate e' anche quella del conto alla rovescia del client),
// settimanali da startDate + k settimane, Beginner e Limited senza azzeramento (valgono
// fino a beginnerLimitTime / endDate). conditionId: 1 quest completate, 3/6 Raid Boss,
// 4/9 Lux, 12 Union Cross, 28 PVP (6, 9 e 12 sono del party: senza party si contano quelli
// del giocatore). 44 (Beginner «Complete Union Cross quest x 10») and 12: one per paid /multi/clear (respondMultiClear).
// ---------------------------------------------------------------------------
// 35 (Beginner «Draw Medal x N»): un'unita' per ogni POST /gacha/draw riuscita, di qualunque taglia (respondGachaDraw).
// 38 / 45 (Beginner «Proud Quest» / «Tutorial», I-348 part 5): one per clear of a quest of those events (beginner-switch.js)
// 42 (Beginner 1032 «Complete event quest x 10», tester report 07-12: it never moved): one per clear of an event quest (respondStageClear)
// 36 / 37 (Beginner 1011 «Complete special quest for EXP Medals of all attributes x 5», 1012 «... materials for all Keyblades x 5»,
// I-401 audit 07-12): one per clear of a Special quest of the family SQ01 «EXP Medals: Power / Magic / Speed» / SQ07 «Keyblade
// Materials: ...» (SPECIAL_MISSION_FAMILY), as 38 counts a clear of any Proud Quest; 43 (1033 «Complete Coliseum round x 10»): one
// per round paid by /colosseum/clear (routes-colosseum.js onRoundsCleared)
const MISSION_COUNTER = { 1: 'quest', 3: 'raid', 6: 'raid', 4: 'lux', 9: 'lux', 12: 'union', 44: 'union', 28: 'pvp', 50: 'enemy', 35: 'draw', 36: 'expSpecial', 37: 'kbSpecial', 42: 'event', 43: 'colosseum', ...beginnerSwitch.MISSION_COUNTERS };
// Limited (missionType 4, make-limited-missions.js): una campagna mensile dei Lux e una breve
// settimanale a rotazione, dall'ORA REALE (quella del server riparte dal 15-5-2021 a ogni avvio:
// la rotazione resterebbe ferma). Il periodo di una riga = numero del mese/della settimana reale,
// cosi' una campagna che ritorna riparte da zero. Settimana da lunedi' 08:00 UTC.
const LIMITED_ROTATION = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'limited_rotation.json'), 'utf8')); } catch { return { monthly: [], weekly: [] }; }
})();
const LIMITED_GROUP = new Map();
LIMITED_ROTATION.monthly.forEach((ids, i) => ids.forEach((id) => LIMITED_GROUP.set(id, { kind: 'monthly', index: i })));
LIMITED_ROTATION.weekly.forEach((ids, i) => ids.forEach((id) => LIMITED_GROUP.set(id, { kind: 'weekly', index: i })));
function limitedPeriod(kind, realMs = realNow()) {
  return kind === 'monthly' ? clock.monthIndex(realMs) : clock.weekIndex(realMs);
}
// Events Part 9b: the monthly slot of the story month when it has an original «[Monthly]» campaign (monthlyMonths,
// 2018-04..2021-02), else the real-month rotation. Counters stay on the real month (missionPeriod).
function monthlySlot(storyDayIso, realMonthIndex, months) {
  const i = storyDayIso ? (months || []).indexOf(String(storyDayIso).slice(0, 7)) : -1;
  return i >= 0 ? i : realMonthIndex % months.length;
}
let limitedStoryDayForced; // tests only: undefined = the player's story day
// the Story month = the month of the first day of the Shop week (final review I1: stable for the whole week, as the notice says)
let limitedStoryMemo = { minute: null, month: null };
function limitedStoryMonth(realMs = realNow()) {
  if (limitedStoryDayForced !== undefined) return limitedStoryDayForced && String(limitedStoryDayForced).slice(0, 7);
  const minute = Math.floor(realMs / 60000);
  if (limitedStoryMemo.minute !== minute) {
    let month = null;
    try { const c = storyCtx(); month = c && c.shopFrom ? String(c.shopFrom).slice(0, 7) : null; } catch { month = null; }
    limitedStoryMemo = { minute, month };
  }
  return limitedStoryMemo.month;
}
function limitedActive(id, realMs = realNow()) {
  const g = LIMITED_GROUP.get(id);
  if (!g) return false;
  const n = LIMITED_ROTATION[g.kind].length;
  const slot = g.kind === 'monthly' && LIMITED_ROTATION.monthlyMonths
    ? monthlySlot(limitedStoryMonth(realMs), clock.monthIndex(realMs), LIMITED_ROTATION.monthlyMonths)
    : limitedPeriod(g.kind, realMs) % n;
  return slot === g.index && limitedUnlocked(g);
}
// Campagne settimanali che regalano una medaglia (weeklyMedalFrom, make-limited-missions.js): solo dalla tranche
// della storia con quella data, come i banner dello Shop (decisione dell'utente 19-10: W04 regala SN++ - FF7R
// Aerith 7★, aprile 2020); prima la settimana resta senza campagna breve (la mensile dei Lux c'e' sempre).
// I premi Platinum/Draw Ticket (rewardType 40/41) delle righe di un gruppo compaiono solo dopo lo sblocco di un banner
// che li spende (gacha.ticketUnlockQuest, sp3 5); soglie calcolate una volta per catalogo, valgono anche per le mensili.
let limitedTicketMemo = null;
function limitedGroupQuest(g) {
  const cat = gachaCatalog();
  if (limitedTicketMemo?.cat !== cat) limitedTicketMemo = { cat, byGroup: new Map() };
  const key = `${g.kind}${g.index}`;
  if (!limitedTicketMemo.byGroup.has(key)) {
    const ids = new Set(LIMITED_ROTATION[g.kind][g.index]);
    const types = new Set(masterRows('mission').filter((r) => ids.has(r.id) && (r.rewardType === 40 || r.rewardType === 41)).map((r) => r.rewardType));
    limitedTicketMemo.byGroup.set(key, Math.max(0, ...[...types].map((t) => gacha.ticketUnlockQuest(cat.banners, t, GACHA_SIZES))));
  }
  return limitedTicketMemo.byGroup.get(key);
}
// Draw Points from selling (respondMedalSell): from the first quest where a Draw Points Deal (payType 9) is drawable in the
// Shop (gacha.ticketUnlockQuest 42; 895 with the real catalogue, tranche of the 2020-01-08 Draw Points campaign); before,
// the original game had no Draw Points (user decision 03-11: features follow the Story date)
let drawPointsMemo = null;
function drawPointsUnlocked() {
  const cat = gachaCatalog();
  if (drawPointsMemo?.cat !== cat) drawPointsMemo = { cat, quest: gacha.ticketUnlockQuest(cat.banners, 42, GACHA_SIZES) };
  return (storyQuestForced ?? stageNumber(lastStoryStageId())) >= drawPointsMemo.quest;
}
let storyQuestForced = null; // solo per i test: un giocatore finto oltre le soglie dei biglietti senza giocare la storia
function limitedUnlocked(g) {
  const storyQuest = storyQuestForced ?? stageNumber(lastStoryStageId());
  const from = g.kind === 'weekly' ? (LIMITED_ROTATION.weeklyMedalFrom || [])[g.index] : null;
  return (!from || gachaData.storyDay(gachaCatalog(), storyQuest) >= from) && storyQuest >= limitedGroupQuest(g);
}
// Condizioni delle Beginner (make-beginner-missions.js) calcolate dallo stato del giocatore a ogni elenco,
// non da un contatore: 30 storia superata fino alla quest targetId, 31 STR del keyblade preferito,
// 32 livello +N della serie di keyblade targetId (category), 33 Lux totali, 34 medaglie con lo Special
// Attack Bonus al massimo del tier, 39 livello del Nova (= Guilt Burst, userPoint.guiltBurstLv: +1 alla prima guilt di
// ogni medaglia, +5 alla prima guilt massima), 40 rango dello Spirit (rango della Gear di pet.js, 17 gradini da petRank).
// 41 Proud Mode: Proud superate fino alla 3 (I-200).
// Counters (MISSION_COUNTER, I-401 audit 07-12): 35 Draw Medal ('draw'), 36 / 37 Special quest clears of SQ01 / SQ07, 38 / 45
// Proud+ / Tutorial event clears (beginner-switch.js), 42 event quest clears, 43 Coliseum rounds paid, 12 / 44 Union Cross clears,
// 3 / 6 Raid Boss ('raid', +1 per boss defeated, routes-raid.js onDefeat), 28 PvP (routes-pvp.js), 1 any quest clear, 4 / 9 Lux.
const MISSION_DERIVED = {
  // I-330: the other Weekly Missions of the week done (reached or received); the client has no prerequisite field
  90: () => {
    const realMs = realNow();
    return masterRows('mission').filter((r) => r.missionType === 3 && !VIP_COIN_WEEKLY.has(r.id) && missionActive(r, realMs)).filter((r) => {
      const s = player.missions?.[r.id];
      return s && s.period === missionPeriod(r, realMs) && (s.received || missionProgress(r, s) >= (r.targetNum?.[0] || 1));
    }).length;
  },
  // la storia piu' avanzata dagli stage superati (1-979), non lastClearStageId: i Tour (id 91xx) lo portano oltre la storia
  30: (r) => (stageNumber(lastStoryStageId()) >= (r.targetId?.[0] || 0) ? 1 : 0),
  31: () => keybladeDeckStats(favoriteKeybladeId()).attack || 0,
  32: (r) => {
    const rows = masterRows('keyblade');
    const lv = ownedKeyblades().map((k) => rows.find((x) => x.keybladeId === k.keybladeId))
      .filter((x) => x && x.category === r.targetId?.[0]).map((x) => x.lv || 0);
    return lv.length ? Math.max(...lv) : 0;
  },
  33: () => player.lux || 0,
  34: () => {
    const medals = new Map(masterRows('medal').map((m) => [m.medalId, m]));
    const prob = masterRows('guiltProb');
    return userMedalList().filter((u) => {
      const tier = medals.get(u.medalId)?.guiltValue || 0;
      const max = tier ? medalGuilt.guiltRange(prob, tier).max : 0;
      return max > 0 && (u.guiltFactor || 0) >= max;
    }).length;
  },
  39: () => guiltBurst().level(),
  // 41 «Complete up to story quest 3 in Proud Mode» (targetId 0 nella riga: la quest 3 della frase): Proud superate (I-200)
  41: (r) => (lastProudNumber() >= (r.targetId?.[0] || 3) ? 1 : 0),
  40: () => petSubslotNow().rank || 0,
  // 37 Beginner 1012 «Complete special quest for materials for all Keyblades x 5»: the kbSpecial count, full once no
  // Keyblade Materials quest exists any more (Special period 3+, user 11-12; Notice «Beginner Missions»)
  37: (r, s) => (kbSpecialGone() ? (r.targetNum?.[0] || 1) : s?.count || 0),
};
const missionProgress = (row, s) => (MISSION_DERIVED[row.conditionId] ? MISSION_DERIVED[row.conditionId](row, s) : s.count);
// Durata della scheda Beginner dal primo elenco (ipotesi: il valore originale non e' noto)
const BEGINNER_DAYS = Number(process.env.KHUX_BEGINNER_DAYS || 30);

const masterDateMs = (d) => Date.parse(String(d).replace(' ', 'T') + 'Z');

// indici di periodo sull'ORA REALE (clock.js): giorno e settimana da 08:00 UTC, mese dal giorno 1 08:00
function missionPeriod(row, realMs) {
  if (pvpRules.PVP_WEEKLY.has(row.id)) return clock.weekIndex(realMs); // PvP Limited missions: the game week (PvP Part 5)
  if (row.missionType === 4 && LIMITED_GROUP.has(row.id)) {
    return LIMITED_GROUP.get(row.id).kind === 'monthly' ? clock.monthIndex(realMs) : clock.weekIndex(realMs);
  }
  if (row.missionType === 2) return clock.dayIndex(realMs);
  if (row.missionType === 3) return clock.weekIndex(realMs);
  return 0;
}

// Righe che il client puo' mostrare: scheda 1-4 (le altre le ignora), gia' iniziate, non
// scadute; le Beginner solo fino a beginnerLimitTime.
// Le date del master sono finte: si confrontano con l'ora finta.
function missionActive(row, realMs) {
  if (!(row.missionType >= 1 && row.missionType <= 4)) return false;
  const fakeMs = clock.fake(realMs, clockOffset());
  if (fakeMs < masterDateMs(row.startDate) || fakeMs >= masterDateMs(row.endDate)) return false;
  if (row.missionType === 1) {
    beginnerLimitTime(); // fissa beginnerSince al primo elenco
    // I-348 part 5: the «Proud Quest» rows before the Story day 2019-09-19, the «Tutorial» rows from it (beginner-switch.js)
    if (!beginnerSwitch.shownOn(row.id, beginnerStoryDay(realMs))) return false;
    return realMs < player.beginnerSince + BEGINNER_DAYS * 86400000;
  }
  // PvP missions (PvP Part 5 Task 5): the ones of the live PvP week's original period (pvp-rules pvpMissionIds)
  if (pvpRules.PVP_MISSIONS.has(row.id)) return pvpRules.pvpMissionIds(pvpWeekStart()).has(row.id);
  if (row.missionType === 4 && LIMITED_GROUP.size) return limitedActive(row.id, realMs) && !limitedGone(row, realMs);
  if (row.missionType === 3) return weeklyActive(row, realMs);
  return true;
}

// the Story day of the Beginner rows (I-348 part 5): the first day of the Shop week (storyCtx().shopFrom, as the Limited
// missions), looked up once a real minute; null before any Shop week. Tests force it (forceBeginnerStoryDay)
let beginnerStoryDayForced, beginnerStoryMemo = { minute: null, day: null };
function beginnerStoryDay(realMs = realNow()) {
  if (beginnerStoryDayForced !== undefined) return beginnerStoryDayForced;
  const minute = Math.floor(realMs / 60000);
  if (beginnerStoryMemo.minute !== minute) {
    let day = null;
    try { const c = player.created ? storyCtx() : null; day = c && c.shopFrom ? String(c.shopFrom) : null; } catch { day = null; }
    beginnerStoryMemo = { minute, day };
  }
  return beginnerStoryMemo.day;
}

// beginnerLimitTime di /user/mission/list e /receive: null senza righe Beginner (il client lo
// usa solo per l'etichetta del tempo delle missionType 1); altrimenti la scadenza della
// scheda, BEGINNER_DAYS dal primo elenco (player.beginnerSince)
function beginnerLimitTime() {
  if (!masterRows('mission').some((r) => r.missionType === 1)) return null;
  if (!player.beginnerSince) player.beginnerSince = realNow();
  return serverTimeAt(player.beginnerSince + BEGINNER_DAYS * 86400000);
}

// contatori del periodo corrente di ogni missione: player.missions[id] = {period, count, received}
function missionState(row, realMs) {
  player.missions = player.missions || {};
  const period = missionPeriod(row, realMs);
  let s = player.missions[row.id];
  if (s && s.period !== period && s.received && limitedUnique(row)) markLimitedOnce(row.id);
  if (!s || s.period !== period) {
    // Limited missions keep their partial progress (owner 21-12, declared in the Notices): a Limited mission not completed
    // in its period starts the next one (or its return in the rotation) from the count it had. A completed one goes to the
    // Presents at the period's end (settleClock) and starts again from 0, as the original.
    const target = row.targetNum?.[0] || 1;
    const carry = row.missionType === 4 && s && !s.received && (s.count || 0) > 0 && (s.count || 0) < target ? s.count : 0;
    s = player.missions[row.id] = { period, count: carry, received: false };
    // a Beginner «Tutorial» row starts as the «Proud Quest» row it replaces ended (notice 25826: «flagged as completed»)
    const c = beginnerSwitch.carried(row.id, player.missions, (id) => masterRows('mission').find((r) => r.id === id)?.targetNum?.[0] || 1);
    if (c && c.reached) Object.assign(s, { count: row.targetNum?.[0] || 1, received: c.received });
  }
  return s;
}

// Limited con premio unico (medaglia 3, titolo 7, parte dell'avatar 20, parte dello Spirit 33): si riscuotono una
// volta sola (decisione dell'utente 19-10, I-168). Quando la campagna ritorna nella rotazione la missione non si
// mostra se e' gia' stata riscossa (player.limitedOnce, anche finita nei Presents a fine periodo) o se il titolo o
// la parte sono gia' posseduti per altra via (niente premi fantasma); nel periodo della riscossione resta visibile.
const UNIQUE_REWARD_TYPES = new Set([3, 7, 20, 33]);
// the weekly PvP Limited missions repeat every week (their Blue Fairy medal too: N51102), never claim-once
const limitedUnique = (row) => row.missionType === 4 && UNIQUE_REWARD_TYPES.has(row.rewardType) && !pvpRules.PVP_WEEKLY.has(row.id);
// original start of the live PvP week (null: none); tests force it
// (looked up once a minute: missionActive runs it for every PvP row of every list and missionCount; final review)
let pvpWeekStartForced, pvpWeekMemo = { minute: null, start: null }, pvpWeekLookupCount = 0;
function pvpWeekStart() {
  if (pvpWeekStartForced !== undefined) return pvpWeekStartForced;
  const minute = Math.floor(realNow() / 60000);
  if (pvpWeekMemo.minute === minute) return pvpWeekMemo.start;
  pvpWeekLookupCount++;
  let start = null;
  try { const w = player.created ? pvp().liveWeek() : null; start = w ? w.pvp.startTime : null; } catch (e) { console.log(`[pvp] missions week: ${e.message}`); }
  pvpWeekMemo = { minute, start };
  return start;
}
function markLimitedOnce(id) { (player.limitedOnce ||= {})[id] = 1; }
function limitedGone(row, realMs) {
  if (!limitedUnique(row)) return false;
  const s = player.missions?.[row.id];
  if (s && s.received && s.period === missionPeriod(row, realMs)) return false;
  if (player.limitedOnce?.[row.id] || (s && s.received)) return true;
  if (row.rewardType === 33) return !!player.pet?.parts?.[row.itemId];
  if (row.rewardType === 7) return (player.titles || []).includes(row.itemId);
  if (row.rewardType === 20) return (player.avatarParts || []).includes(row.itemId);
  return false;
}

// Lux della settimana (bolla della home «Weekly Lux» dei membri del party, userRanking.lux): stessa settimana
// delle missioni settimanali (missionType 3), player.weeklyLux = {period, lux}. weeklyLux(n) aggiunge, weeklyLux() legge.
function weeklyLux(n = 0) {
  const period = clock.weekIndex(realNow());
  if (!player.weeklyLux || player.weeklyLux.period !== period) {
    if (weeklyBoard && player.weeklyLux?.period === period - 1) player.previousWeeklyLux = player.weeklyLux;
    player.weeklyLux = { period, lux: 0 };
  }
  player.weeklyLux.lux += n;
  if (weeklyBoard && Number.isSafeInteger(n) && n > 0) {
    require('./party-lux').credit(player, period, n);
    const unions = player.weeklyLux.unions ||= {};
    unions[player.unionId] = (unions[player.unionId] || 0) + n;
  }
  return player.weeklyLux.lux;
}

function missionCount(counter, n) {
  if (!n) return;
  const nowMs = realNow();
  for (const row of masterRows('mission')) {
    if (weeklyParty(row) && !inParty()) continue; // I-365: Weekly party missions count only inside a party
    if (MISSION_COUNTER[row.conditionId] === counter && missionActive(row, nowMs)) missionState(row, nowMs).count += n;
  }
  vipRefresh(nowMs);
  monthlyRefresh(nowMs);
}

// VIP benefit (I-134, vip-benefit.js): settimana guadagnata quando tutte le missioni settimanali attive sono
// completate; si registra subito (player.vip.earnedWeek), prima che il cambio di settimana azzeri i contatori.
// KHUX_VIP=1 lo forza attivo e KHUX_VIP=0 spento (prove sul banco del lucchetto e delle tavole VIP).
function vipRefresh(realMs = realNow()) {
  // the Limited VIP Coin Weekly (I-330) is not one of the missions it counts
  const rows = masterRows('mission').filter((r) => r.missionType === 3 && !VIP_COIN_WEEKLY.has(r.id) && missionActive(r, realMs));
  // progress as the mission list shows it (computed conditions too, like monthlyRefresh; today every weekly row is a raw count)
  const cur = (r) => { const s = player.missions?.[r.id]; return s && s.period === missionPeriod(r, realMs) ? { ...s, count: missionProgress(r, s) } : null; };
  if (vipBenefit.weekEarned(rows, cur)) player.vip = vipBenefit.markEarned(player.vip, clock.weekIndex(realMs));
}
function vipActive(realMs = realNow()) {
  if (process.env.KHUX_VIP === '1') return true;
  if (process.env.KHUX_VIP === '0') return false;
  vipRefresh(realMs);
  return vipBenefit.isActive(player.vip, clock.weekIndex(realMs));
}
function vipBenefits(realMs = realNow()) {
  const end = (w) => serverTimeAt(clock.weekStartOf(w));
  if (process.env.KHUX_VIP === '1') return [{ benefitId: vipBenefit.VIP_BENEFIT_ID, endDatetime: end(clock.weekIndex(realMs) + 1) }];
  return vipActive(realMs) ? vipBenefit.userBenefits(player.vip, clock.weekIndex(realMs), end) : [];
}
// fine del VIP in ms reali (0 se spento): slot 2 dello Spirit Training (pet.js TRAIN_SLOT_RULES)
function vipUntil(realMs = realNow()) {
  if (process.env.KHUX_VIP === '1') return clock.weekStartOf(clock.weekIndex(realMs) + 1);
  return vipActive(realMs) ? clock.weekStartOf(vipBenefit.activeUntilWeek(player.vip)) : 0;
}
// Limited mensili (campagna dei Lux del mese, missionType 4 del gruppo 'monthly') tutte completate o riscosse nel mese
// M: slot 4 dello Spirit Training per il resto di M e per tutto M+1, come il VIP con le settimane (decisione
// dell'utente 02-11, al posto del Jewel Box E). Si registra subito (player.monthlyEarned = clock.monthIndex), da
// missionCount come vipRefresh, prima che il cambio di mese azzeri i contatori. Senza righe attive (campagna gia'
// riscossa in un giro precedente) il mese non conta.
function monthlyRefresh(realMs = realNow()) {
  const rows = masterRows('mission').filter((r) => r.missionType === 4 && LIMITED_GROUP.get(r.id)?.kind === 'monthly' && missionActive(r, realMs));
  const cur = (r) => { const s = player.missions?.[r.id]; return s && s.period === missionPeriod(r, realMs) ? { ...s, count: missionProgress(r, s) } : null; };
  const month = clock.monthIndex(realMs);
  if (vipBenefit.weekEarned(rows, cur) && !(player.monthlyEarned >= month)) player.monthlyEarned = month;
}
// fine dello slot 4 in ms reali (0 = chiuso): fine del mese dopo quello guadagnato
function monthlyUntil(realMs = realNow()) {
  monthlyRefresh(realMs);
  const m = player.monthlyEarned, now = clock.monthIndex(realMs);
  return Number.isInteger(m) && now >= m && now <= m + 1 ? clock.monthEndOf(m + 1) : 0;
}

// deps of routes-party-ranking.js; onPartyChange (create/leave) restarts the Weekly party total (I-365)
function partyDeps() {
  return { send, ret, serverTime, serverTimeAt, clock, realNow, outTime, player, chatUrl: chatRoutes.CHAT_URL({ publicUrl: PUBLIC_URL }), userObject, userDetailData, userAvatarData, savePlayer, addPresent,
    selfElement: (now, partyId) => selfPlayerElement(now, sharedMedalData(now), partyId),
    keyblade: () => userKeybladeData(favoriteKeyblade()), lastStoryQuest: () => stageNumber(lastStoryStageId()), weeklyLux: () => weeklyLux(),
    weeklyBoard, onPartyChange: weeklyPartyReset,
    colosseumRanks: weeklyBoard && (() => {
      const season = colosseum().liveSeason();
      const rows = season ? weeklyBoard.colosseum(season.id, 'members').rows : [];
      return new Map(rows.map(r => [r.row.userData.user.userId, r.rank]));
    }) };
}

// I-365, Weekly missions (missionType 3) are PARTY missions as in the original WW (progress = party total; players
// without a party cannot collect them; each account collects each row once per week). The party is always a solo party
// here (user ruling 01-12): the party total is the player's own progress counted from when they create/join the party in
// that week. Without a party the rows are still sent (status 0, numUpper 0: the tab exists under the client's «Join a
// party» mask), nothing counts and /user/mission/receive skips them. The received flags stay per account per week, so
// leaving and re-creating the party cannot pay a row twice. The Weekly VIP (vipRefresh) still needs all 10 rows.
const inParty = () => Boolean(player.party);
const weeklyParty = (row) => row.missionType === 3;
// party create/join/leave: the week's party counters restart from zero (received flags kept)
function weeklyPartyReset() {
  for (const row of masterRows('mission')) {
    const s = weeklyParty(row) && player.missions?.[row.id];
    if (s) s.count = 0;
  }
}

// missions[] di /user/mission/list e /user/mission/receive: solo id del master (altrimenti il
// client va in crash), status 0 in corso, 1 da riscuotere, 2 riscossa
function missionsData() {
  const nowMs = realNow();
  return masterRows('mission').filter((r) => missionActive(r, nowMs)).map((r) => {
    const s = missionState(r, nowMs);
    const goal = r.targetNum?.[0] || 1;
    if (weeklyParty(r) && !inParty()) return { id: r.id, status: 0, numUpper: 0, numLower: goal }; // I-365: under the mask
    const count = missionProgress(r, s);
    const done = count >= goal;
    return { id: r.id, status: s.received ? 2 : done ? 1 : 0, numUpper: Math.min(count, goal), numLower: goal };
  });
}

// POST /user/mission/receive (azione 190): {receiveMissionIds}; premio rewardType/itemId/itemNum,
// poi la lista aggiornata e l'inventario completo, come /stage/clear
function respondMissionReceive(res, req) {
  const now = serverTime();
  const snap = inventorySnapshot(now); // solo le voci toccate dai premi (vedi inventoryBlocks)
  const nowMs = realNow();
  const rows = new Map(masterRows('mission').map((r) => [r.id, r]));
  for (const id of req?.receiveMissionIds || []) {
    const r = rows.get(id);
    if (!r || !missionActive(r, nowMs)) continue;
    if (weeklyParty(r) && !inParty()) continue; // I-365: party missions, no party no reward (Receive All too)
    const s = missionState(r, nowMs);
    if (s.received || missionProgress(r, s) < (r.targetNum?.[0] || 1)) continue;
    s.received = true;
    if (limitedUnique(r)) markLimitedOnce(r.id);
    grantItem(r.rewardType, r.itemId, r.itemNum);
  }
  savePlayer();
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now), userDetail: userDetailData() },
    missions: missionsData(), beginnerLimitTime: beginnerLimitTime(),
    userSphere: userSphereAll({ setSent: 'merge' }),
    ...inventoryBlocks(now, snap),
  });
}

// Chiusura dei periodi (spec 3.6): a ogni richiesta, se il giorno/settimana/mese reale e' avanzato
// dall'ultima chiusura, i premi delle missioni completate e non riscosse del periodo finito vanno nei
// Presents, una volta (s.received). Prima volta: si registra solo l'istante, nessuna consegna.
const SETTLE_COMMENT = { 2: 'Daily Mission reward', 3: 'Weekly Mission reward', 4: 'Limited Mission reward' };
function settleClock(realMs = realNow()) {
  const cur = { day: clock.dayIndex(realMs), week: clock.weekIndex(realMs), month: clock.monthIndex(realMs) };
  const st = player.clockSettled;
  if (st && st.day === cur.day && st.week === cur.week && st.month === cur.month) return;
  if (st) {
    for (const row of masterRows('mission')) {
      const s = (player.missions || {})[row.id];
      if (!s || s.received || !SETTLE_COMMENT[row.missionType] || s.period === missionPeriod(row, realMs)) continue;
      if (weeklyParty(row) && !inParty()) continue; // I-365: no party, no Weekly reward at the week's end either
      if (s.count >= (row.targetNum?.[0] || 1) || (MISSION_DERIVED[row.conditionId] && missionProgress(row, s) >= (row.targetNum?.[0] || 1))) {
        s.received = true;
        if (limitedUnique(row)) markLimitedOnce(row.id);
        addPresent(row.rewardType, row.itemId, row.itemNum, SETTLE_COMMENT[row.missionType]);
        console.log(`[missioni] ${row.id} non riscossa a fine periodo: premio nei Presents`);
      }
    }
  }
  player.clockSettled = cur;
  savePlayer();
}

// GET /user/mission (azione 187, all'ingresso della home): il client legge solo
// "id" (day/isFinish solo per l'azione 183 /user/mission/update). Non e' la finestra
// Missioni: id e' la riga di un'altra tabella master (stage e intervallo); id 0 =
// nessuna, il client prosegue.
function respondUserMission(res) {
  send(res, 200, { ret: ret(), id: 0, day: 0, isFinish: false });
}

// Pagina della WebView «Beginner's Guide» (login.beginnersGuide, I-192, user 09-12): our guide (beginner-guide.js) with the
// structure of the original one (an index of parts), drawn by the Notices page engine (same style, BACK, tags)
function respondBeginnerPage(res) {
  const buf = Buffer.from(withPhone(require('./beginner-guide').guidePage()), 'utf8');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length });
  res.end(buf);
}
// GET /web/beginner/img/<key>.png: the guide's pictures (beginner-guide.js IMAGES whitelist, game_data files); else 404
function respondBeginnerImg(res, url) {
  const m = /^\/web\/beginner\/img\/([a-z0-9]+)\.(png|jpg)$/.exec(String(url).split('?')[0]);
  const file = m && require('./beginner-guide').imageFile(m[1]);
  if (!file || !fs.existsSync(file) || path.extname(file).slice(1) !== m[2]) { res.writeHead(404); return res.end(); }
  const buf = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': m[2] === 'jpg' ? 'image/jpeg' : 'image/png', 'Content-Length': buf.length, 'Cache-Control': 'max-age=86400' });
  res.end(buf);
}

// ---------------------------------------------------------------------------
// Presents (docs/notes/home_profilo.md#presents). player.presents[] = {userPresentId,
// resourceType, resourceId, number, limitDatetime, comment, created[, test]}; resourceType
// come reward.type di grantItem (1/2 jewel, 3 medaglia, 4 munny, 5 materiale, 11 Lux,
// 13 keyblade, 14 Avatar Coin).
// GET /user/present (azione 20, nessun parametro; tutto
// obbligatorio): userPresent {userPresentDatas[], presentCount,
// presentCountMax, stonePresentCount, stonePresentCountMax} (int). Elemento:
// userPresentId uint64, resourceType/resourceId/number int, limitDatetime stringa data,
// comment stringa, created stringa data. La scena elenca tutte le righe e scrive presentCount/Max
// accanto a «Other» (testo 106250104) e stonePresentCount/Max accanto a «Jewels» (106250103).
// ---------------------------------------------------------------------------
const PRESENT_MAX = 500; // 200 nell'originale; 500 su richiesta dell'utente (23-11), testo 103500013 in make_layouts.py

// KHUX_TEST_PRESENTS=1: se nella scatola non resta nessun regalo di prova se ne aggiungono
// alcuni di tipi diversi (per provare le righe e la riscossione sul banco)
// Una sola volta per avvio del server: se ricomparivano subito dopo Collect All, il client
// (che rilegge la scatola dopo la riscossione) scriveva «There are items that cannot be
// collected.» (banco 14-10)
let testPresentsSeeded = false;
function seedTestPresents() {
  if (process.env.KHUX_TEST_PRESENTS !== '1' || testPresentsSeeded) return;
  testPresentsSeeded = true;
  player.presents = player.presents || [];
  if (player.presents.some((p) => p.test)) return;
  const now = realNow();
  const limit = now + 29 * 86400000;
  const medalId = masterRows('medal').some((m) => m.medalId === 90041) ? 90041 : masterRows('medal')[0]?.medalId;
  const materialId = masterRows('material')[0]?.materialId;
  const rows = [
    [2, 0, 300, 'Daily Login Bonus Reward'],
    [11, 0, 1000, 'Test: Lux'],
    [4, 0, 5000, 'Test: Munny'],
    [14, 0, 6, 'Test: Avatar Coin'],
    ...(medalId ? [[3, medalId, 1, 'Test: Medal']] : []),
    ...(materialId ? [[5, materialId, 3, 'Test: Material']] : []),
  ];
  // id progressivi mai riusati (player.presentLastId)
  let id = Math.max(player.presentLastId || 0, ...player.presents.map((p) => p.userPresentId));
  for (const [resourceType, resourceId, number, comment] of rows) {
    player.presents.push({ userPresentId: ++id, resourceType, resourceId, number, limitDatetime: limit, comment, created: now, test: true });
  }
  player.presentLastId = id;
  console.log(`[presents] ${rows.length} regali di prova aggiunti (KHUX_TEST_PRESENTS=1)`);
  savePlayer();
}

// un regalo nella scatola (id progressivi mai riusati); limitDatetime storico (30 giorni), non piu' usato per toglierlo
// skillId: medaglia con quella skill al livello massimo (Scrooge dei Skills to Thrill, catalogo bonus[3])
let noticesServedAt = 0;

// dots: Medal pre-strengthened to that many Special Attack dots (campaign rewards, I-234), set when collected
// skillLv: the level of that skill (High Score rewards, routes-hsc.js); without it the maximum
function addPresent(resourceType, resourceId, number, comment, skillId, dots, skillLv) {
  player.presents = player.presents || [];
  const id = Math.max(player.presentLastId || 0, ...player.presents.map((p) => p.userPresentId)) + 1;
  player.presents.push({ userPresentId: id, resourceType, resourceId, number,
    limitDatetime: realNow() + 30 * 86400000, comment, created: realNow(), ...(skillId ? { skillId } : {}), ...(skillId && skillLv ? { skillLv } : {}), ...(dots ? { dots } : {}) });
  player.presentLastId = id;
}

// Conditional Present campaigns (I-234, campaign-gifts.js, campaign_gifts.json): campaigns open when the
// Story Shop week reaches their start and stay open; each reward unit is sent once (player.campaignGifts). Checked
// when the Home screen and the Present Box load, so a Medal drawn, levelled or traited shows up there.
let campaignMemo = null;
function campaignList() {
  const medals = masterRows('medal');
  if (campaignMemo?.medals === medals) return campaignMemo.list;
  let list = [];
  try {
    const banners = gachaCatalog().banners;
    const r = campaignGifts.compile(campaignGifts.load(), { medals, materials: masterRows('material'), titles: masterRows('title'), stages: masterRows('stage'),
      skills: [...skillRowsById().values()], drawIdOf: (rowId) => banners.find((b) => b.rowId === rowId)?.drawMedalTypeId,
      tickets: gacha.TICKET_CURRENCIES });
    for (const e of r.errors) console.log(`  [campaign] ${e}`);
    list = r.campaigns;
  } catch (e) { console.log(`  [campaign] campaign_gifts.json not read: ${e.message}`); }
  campaignMemo = { medals, list };
  return list;
}
function checkCampaignGifts() {
  const list = campaignList();
  if (!list.length) return 0;
  const given = (player.campaignGifts ||= {}), before = JSON.stringify(given);
  const open = campaignGifts.openCampaigns(list, storyCtx().shopTo, given);
  const special = new Set(masterRows('shuffleskill').filter((r) => r.type === 2).map((r) => r.shuffleSkillId));
  const state = {
    medals: userMedalList().map((m) => ({ userMedalId: m.userMedalId, medalId: m.medalId, guiltFactor: m.guiltFactor || 0,
      traits: (player.medalTraits?.[m.userMedalId] || []).filter((t) => !special.has(t.shuffleSkillId)).length })),
    drawCount: (id) => player.gacha?.count?.[id] || 0,
    storyQuest: stageNumber(lastStoryStageId()),
    lux: player.lux, luxLevel: luxRankFor(player.lux), medalSlots: maxMedal(), // LUX level / Medal storage campaigns (51531, 69125)
    cleared: new Set(Object.keys(player.stageScores || {}).map(Number)), // quest campaigns (17717)
  };
  let n = 0;
  for (const { campaign, rows } of campaignGifts.due(open, state, given)) {
    for (const r of rows) { addPresent(r.type, r.id, r.num, 'Campaign: ' + campaign.name, r.skillId, r.dots); n++; }
    console.log(`  [campaign] ${campaign.id}: ${rows.length} present(s) sent`);
  }
  if (n || JSON.stringify(given) !== before) savePlayer(); // presents, open flags and units
  return n;
}

// Regali: non scadono mai (utente 23-11; nell'originale 30 giorni). limitDatetime resta nel salvataggio (migrazioni)
// ma non toglie piu' nulla; al client va una scadenza lontana (PRESENT_SHOWN_DAYS da oggi, prima del 2038 dell'ora finta).
const PRESENT_SHOWN_DAYS = 3650;
function livePresents() {
  seedTestPresents();
  return player.presents || [];
}

const isStonePresent = (p) => p.resourceType === 1 || p.resourceType === 2;

function userPresentData() {
  const list = livePresents();
  const stones = list.filter(isStonePresent).length;
  // ora finta di adesso + PRESENT_SHOWN_DAYS (fakeString blocca a giugno 2021: qui si somma dopo)
  const shownLimit = new Date(clock.fake(realNow(), clockOffset()) + PRESENT_SHOWN_DAYS * 86400000).toISOString().slice(0, 19).replace('T', ' ');
  return {
    // i piu' recenti in alto
    // a seasonal currency (type 41 id 1-3) shows as its material row 901-903 (I-389); receiving still pays the stored type
    userPresentDatas: list.slice().reverse().map((p) => {
      const [resourceType, resourceId] = seasonalWallet.servedReward(p.resourceType, p.resourceId || 0);
      return { userPresentId: p.userPresentId, resourceType, resourceId,
        number: p.number, limitDatetime: shownLimit, comment: p.comment || '', created: outTime(p.created) };
    }),
    presentCount: list.length - stones, presentCountMax: PRESENT_MAX,
    stonePresentCount: stones, stonePresentCountMax: PRESENT_MAX,
  };
}

function respondUserPresent(res) {
  checkCampaignGifts();
  send(res, 200, { ret: ret(), userPresent: userPresentData() });
}

// POST /user/present/receive (azione 49): {receivePresentIds: [uint64]}, sia
// Collect sia Collect All. Tutto obbligatorio: userData
// (userPoint), userMaterials, userMedals, userSkills, userKeyblades, userDecks,
// userAvatarParts, userTitles, pet, emblemIds, sub-slot, liste del Burst (come 190), poi
// lastUserPresentIds [uint64]: i regali RIMASTI nella scatola; il client segna come riscossi
// quelli della sua lista che non ci sono.
// userStone non lo legge (la 1.0.1 si'): lo si manda lo stesso per i jewel.
function respondPresentReceive(res, body) {
  const now = serverTime();
  const snap = inventorySnapshot(now); // solo le voci toccate dai regali (vedi inventoryBlocks)
  const want = new Set((body?.receivePresentIds || []).map(Number));
  const keep = [];
  for (const p of livePresents()) {
    if (!want.has(p.userPresentId)) { keep.push(p); continue; }
    const before = (player.medals || []).length;
    grantItem(p.resourceType === 1 ? 2 : p.resourceType, p.resourceId, p.number);
    if (p.skillId && p.resourceType === 3) giveSkill(player.medals.slice(before), p.skillId, p.skillLv);
    if (p.dots && p.resourceType === 3) presetDots(player.medals.slice(before), p.dots);
    console.log(`[presents] riscosso ${p.userPresentId}: tipo ${p.resourceType} id ${p.resourceId} x${p.number}`);
  }
  player.presents = keep;
  savePlayer();
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now) },
    ...inventoryBlocks(now, snap),
    lastUserPresentIds: keep.map((p) => p.userPresentId),
    userStone: { freeStone: player.freeStone || 0, payStone: 0 },
  });
}

// Special Attack dots of Medals just received (campaign rewards «pre-strengthened to N dots», I-234), up to the burst max
function presetDots(medals, dots) {
  const rows = new Map(masterRows('medal').map((r) => [r.medalId, r]));
  let bursts = null;
  for (const m of medals) {
    const row = rows.get(m.medalId);
    if (!row?.validBurst || row.validPack) continue;
    bursts ??= new Map(masterRows('burst').map((b) => [b.burstId, b]));
    const max = bursts.get(row.burstId)?.maxEnhanceCount || 0;
    setMedalState(m.userMedalId, { burstUpperNumber: Math.min(Number(dots) || 0, max) });
  }
}

// Premio dell'obiettivo n (1-3) di una riga stage: l'oggetto (grantItem) e, per una medaglia con submissionSkillId (VIP! Skill,
// round 18: Scrooge 6★ con la skill assegnata, make-special.js skillPart), la skill a submissionSkillLv (0: maxLv) sulle
// copie appena date, come i regali con skill dello Shop (giveSkill). Spazio medaglie: come ogni altro premio (grantItem).
function grantObjectiveReward(stage, n) {
  const type = stage?.submissionRewardType?.[n - 1];
  const before = (player.medals || []).length;
  grantItem(type, stage?.submissionItemId?.[n - 1], stage?.submissionItemNum?.[n - 1]);
  const skillId = stage?.submissionSkillId?.[n - 1];
  if (type === 3 && skillId) giveSkill((player.medals || []).slice(before), skillId, stage?.submissionSkillLv?.[n - 1]);
}

// Skill al livello massimo sulle medaglie appena ricevute (regalo con skillId: Scrooge «with the X Skill» dei
// Skills to Thrill, catalogo bonus [3, Scrooge, 1, skillId]; le Scrooge originali la portano al massimo)
// level: livello voluto (obiettivi con submissionSkillLv), limitato a 1..maxLv; senza, maxLv
function giveSkill(medals, skillId, level) {
  const t = medalSkillTables();
  const row = t.byId.get(skillId);
  if (!row) { console.log(`  [skill] regalo con skill ${skillId} assente da skill.json`); return; }
  const expRow = t.expRows.get(row.expType);
  const maxLv = row.maxLv || 1, lv = Number(level) > 0 ? Math.min(maxLv, Math.trunc(Number(level))) : maxLv;
  player.medalSkills = player.medalSkills || {};
  for (const m of medals) {
    player.nextUserSkillId = (player.nextUserSkillId || 0) + 1;
    player.medalSkills[m.userMedalId] = { userSkillId: player.nextUserSkillId, skillId, level: lv,
      exp: expRow ? medalSkill.expToReach(expRow, lv) : 0, getDatetime: realNow() };
  }
}

// Inventario iniziale da initItem: categoria 3 = medaglie del deck (equipType 3,
// equipNo = slot, param = livello), categoria 13 = keyblade iniziale. Le medaglie
// hanno userMedalId 1, 2, 3 nell'ordine degli slot.
function startingInventory() {
  const rows = masterRows('initItem');
  const medals = rows.filter((r) => r.category === 3).sort((a, b) => a.equipNo - b.equipNo)
    .map((r, i) => ({ userMedalId: i + 1, medalId: r.itemId, level: r.param || 1 }));
  const kb = rows.find((r) => r.category === 13);
  return { medals, keybladeId: kb ? kb.itemId : 1000 };
}

// HP del livello 1 dalla tabella player (generata da make-game-tables.js).
function levelHp(lv = 1) {
  const row = masterRows('player').find((r) => r.lv === lv);
  return row ? row.hp : 0;
}

// userMedals[], elemento (userSkills al massimo 2,
// userShuffleSkills).
// Le medaglie iniziali del deck (userMedalId 1-3) e quelle ricevute come premio
// (player.medals, userMedalId da 101). player.medalState[userMedalId] = {medalId, level,
// exp, removed} sovrascrive entrambe (Level Up, Evolve, materiali consumati).
// Album (bug report 21-12): the original Album is a collection, a Medal once owned stays in it after it is sold or used.
// Level Up / Evolve materials stay in player.medals with medalState removed; sold Medals leave player.medals, so the
// sale writes them first into player.albumSeen {medalId: best guiltFactor} (Medals sold before this fix are lost).
function albumMedalList() {
  const st = player.medalState || {};
  const all = [...startingInventory().medals, ...(player.medals || [])].map((m) => ({ ...m, ...(st[m.userMedalId] || {}) }));
  // GitHub issue 7 (22-12): Evolve writes the new medalId in medalState, the Medal as first obtained stays in player.medals:
  // every rank on the evolveId path from that one to the present one was owned
  const rows = new Map(masterRows('medal').map((r) => [r.medalId, r]));
  for (const m of [...startingInventory().medals, ...(player.medals || [])]) all.push(...lowerRanks(m, st[m.userMedalId]?.medalId, rows));
  for (const [id, f] of Object.entries(player.albumSeen || {})) all.push({ medalId: Number(id), guiltFactor: f });
  return all;
}

// The ranks an evolved Medal had before the present one (medalId now), from the one first obtained
function lowerRanks(m, now, rows) {
  if (!now || now === m.medalId) return [];
  const path = [];
  let id = m.medalId;
  while (id && id !== now && !path.includes(id)) { path.push(id); id = rows.get(id)?.validEvolve ? rows.get(id).evolveId : 0; }
  return id === now ? path.map((x) => ({ medalId: x, guiltFactor: x === m.medalId ? m.guiltFactor || 0 : 0 })) : [];
}

function noteAlbumSeen(m) {
  const seen = (player.albumSeen ||= {});
  const f = m.guiltFactor || 0;
  if (!(m.medalId in seen) || f > seen[m.medalId]) seen[m.medalId] = f;
}

function userMedalList() {
  const st = player.medalState || {};
  return [...startingInventory().medals, ...(player.medals || [])]
    .filter((m) => !st[m.userMedalId]?.removed)
    .map((m) => ({ ...m, ...(st[m.userMedalId] || {}) }));
}

// Medaglie impilabili (validPack, le medaglie di supporto): il salvataggio tiene le copie
// separate, il client le vede come una cella sola con number = copie (badge rosso), con
// userMedalId della prima copia (fino a 99 per cella, come negli screenshot originali).
// Le copie col lucchetto fanno una cella a parte: il lucchetto e' della cella (userMedalId della prima
// copia), e una copia bloccata in testa rendeva grigio tutto il mucchio negli Evolve (banco 19-10).
// Medal cells as the client counts them against maxMedal: the starting deck medals (userMedalId 1-3, startingInventory) are not counted
// (bench 27-11: the client showed 2995 where the server counted 2998)
const MEDAL_OVER = 50; // «You can exceed your Medal storage capacity by 50 Medals» (draw popup of the original client)
function medalCells() {
  const start = new Set(startingInventory().medals.map((m) => m.userMedalId));
  return stackedMedalList().filter((c) => !start.has(c.userMedalId)).length;
}
function stackedMedalList() {
  const pack = new Set(masterRows('medal').filter((r) => r.validPack).map((r) => r.medalId));
  const out = [], stacks = new Map();
  for (const m of userMedalList()) {
    const key = `${m.medalId}${player.medalLocks?.[m.userMedalId] ? 'L' : ''}`;
    const s = pack.has(m.medalId) && stacks.get(key);
    if (s && s.number < 99) { s.number++; s.copies.push(m.userMedalId); continue; }
    const e = { ...m, number: 1, copies: [m.userMedalId] };
    if (pack.has(m.medalId)) stacks.set(key, e);
    out.push(e);
  }
  return out;
}

// I-305: the cell ids of these medals now, taken before an action that spends or moves copies, and after it the ones gone. With
// more than 99 copies a medal has several cells: spending copies of the first one refills it from the next, so the next cell's
// head id changes too. The client drops only the ids it is told about and upserts userMedals by id: an old head left out stays
// on its screen with its old count next to the new cell (tester 23-11: 67, 64, 63 ... cells of one material after each Evolve)
function cellIdsOf(medalIds) {
  const ids = new Set(medalIds);
  return stackedMedalList().filter((c) => ids.has(c.medalId)).map((c) => c.userMedalId);
}
function goneCellIds(beforeIds, extra = []) {
  const now = new Set(stackedMedalList().map((c) => c.userMedalId));
  return [...new Set([...beforeIds, ...extra])].filter((id) => !now.has(id));
}

// Le copie da consumare per (userMedalId della cella, numero): vendita e Level Up.
function stackCopies(userMedalId, number) {
  const cell = stackedMedalList().find((m) => m.userMedalId === Number(userMedalId));
  return cell ? cell.copies.slice(0, Math.max(1, Number(number) || 1)) : [Number(userMedalId)];
}

function userMedalElement(m, now) {
  return {
    userMedalId: m.userMedalId, // uint64
    medalId: m.medalId,
    number: m.number || 1, // uint
    level: m.level || 1, exp: m.exp || 0, // exp cumulativo
    // Level Up con medaglie speciali (server/medal-guilt.js), salvati in medalState: STR/DEF di
    // Chip/Dale, pallini dell'attacco speciale, riduzione del costo di Cid
    attackUpperNumber: m.attackUpperNumber || 0, defenseUpperNumber: m.defenseUpperNumber || 0,
    burstUpperNumber: m.burstUpperNumber || 0,
    lock: player.medalLocks?.[m.userMedalId] ? 1 : 0,
    // upperCost (int con segno): variazione del costo, NEGATIVA per Cid. Il client la nega
    // e la sottrae al costo (costo del deck, ordinamento, Optimize, anteprima
    // ed effetto 6 del risultato). medalState.upperCost = riduzione (positiva).
    upperCost: -(m.upperCost || 0),
    guiltFactor: m.guiltFactor || 0, // guiltFactor: uint, centesimi di % (10000 = +100%)
    // skill (I-088, server/medal-skill.js): solo l'id, l'oggetto va nella lista userSkills
    userSkills: [medalSkillOf(m)].filter(Boolean).map((s) => s.userSkillId),
    userShuffleSkills: medalTraits(m.userMedalId),
    getDatetime: outTime(m.getDatetime, now),
  };
}

// Trait di una medaglia (Moogle Shop): player.medalTraits[userMedalId] = [{userShuffleSkillId,
// shuffleSkillId, type, getDatetime}]. Elemento: userShuffleSkillId
// (uint64), shuffleSkillId, userMedalId (uint64), getDatetime, type (al massimo 6 per medaglia).
// Skill di una medaglia (server/medal-skill.js): player.medalSkills[userMedalId] = {userSkillId,
// skillId, level, exp, getDatetime} dopo un Overwrite riuscito; senza voce, le Scrooge hanno la
// loro skill calcolata. Tabelle lette una volta per richiesta (userMedalsData chiama medalSkillOf
// per ~2000 medaglie: masterRows a ogni chiamata costava troppo).
let medalSkillMemo = null;
function medalSkillTables() {
  if (!medalSkillMemo) {
    const skills = masterRows('skill');
    medalSkillMemo = { skills, byId: new Map(skills.map((r) => [r.skillId, r])),
      expRows: new Map(masterRows('skillExp').map((r) => [r.expId, r.value])),
      medals: new Map(masterRows('medal').map((r) => [r.medalId, r])) };
    setImmediate(() => { medalSkillMemo = null; });
  }
  return medalSkillMemo;
}
function skillRowsById() {
  return medalSkillTables().byId;
}

function medalSkillOf(m) {
  const t = medalSkillTables();
  const saved = player.medalSkills?.[m.userMedalId];
  if (saved !== undefined) return saved && t.byId.has(saved.skillId) ? saved : null;
  return medalSkill.scroogeSkill(t.medals.get(m.medalId), m.userMedalId, t.skills, t.expRows);
}

// Migrazione alla tabella skill completa e alla curva skillExp vera (I-146, skillVersion 1): le Scrooge
// possedute senza voce salvano la skill di prima (scroogeSkillV1, sulle 12 skill di allora: la regola sulla
// tabella completa ne darebbe un'altra), getDatetime della medaglia; ogni skill salvata tiene il livello
// mostrato, l'EXP diventa la soglia vera di quel livello (la curva inventata dava altri numeri). Le Scrooge
// nuove restano calcolate (medalSkillOf). Medaglie senza skill: nessuna voce.
function migrateSkills() {
  if (player.skillVersion) return;
  const t = medalSkillTables();
  const expRows = t.expRows;
  // guardia: un master vecchio o ridotto (curva inventata, poche skill, righe medaglia mancanti) darebbe una
  // migrazione sbagliata e skillVersion 1 la renderebbe definitiva: si rimanda, il salvataggio non cambia
  const miss = [];
  if (expRows.get(4)?.[0] !== 30) miss.push('skillExp senza la riga expId 4 vera');
  if (t.skills.length < 25) miss.push(`skill ${t.skills.length} < 25`);
  const noRow = userMedalList().filter((m) => !t.medals.has(m.medalId) && player.medalSkills?.[m.userMedalId] === undefined).length;
  if (noRow) miss.push(`${noRow} medaglie possedute senza riga nel master`);
  if (miss.length) {
    console.log(`[skill] migrazione rimandata: master vecchio o ridotto (${miss.join('; ')}); rigenera con node server/make-skill-table.js`);
    return;
  }
  player.medalSkills = player.medalSkills || {};
  for (const m of userMedalList()) {
    if (player.medalSkills[m.userMedalId] !== undefined) continue;
    const s = medalSkill.scroogeSkillV1(t.medals.get(m.medalId), m.userMedalId, t.skills, expRows);
    if (s) player.medalSkills[m.userMedalId] = { ...s, getDatetime: m.getDatetime };
  }
  for (const s of Object.values(player.medalSkills)) {
    const row = s && t.byId.get(s.skillId);
    const expRow = row && expRows.get(row.expType);
    if (!expRow) continue;
    s.exp = medalSkill.expToReach(expRow, Math.min(s.level || 1, row.maxLv || 1));
  }
  player.skillVersion = 1;
  savePlayer();
}

// I-515: the Moogle Shop sold its Scrooges with the skill at LV 1 (20% Overwrite Skill chance instead of 100%); a Scrooge never
// levels its skill, so the ones a save still holds go up to the maximum level
function raiseScroogeSkills() {
  const t = medalSkillTables();
  let n = 0;
  for (const m of userMedalList()) {
    const s = player.medalSkills?.[m.userMedalId], row = s && t.byId.get(s.skillId);
    if (!row || !medalSkill.isSkillMedal(t.medals.get(m.medalId)) || !((s.level || 1) < row.maxLv)) continue;
    s.level = row.maxLv;
    if (t.expRows.get(row.expType)) s.exp = medalSkill.expToReach(t.expRows.get(row.expType), row.maxLv);
    n++;
  }
  if (n) savePlayer();
  return n;
}

// Organizzazione XIII (medalMapVersion 1): il master ha tolto i 13 doppioni 6★ «X A» 3004xx/3006xx (erano
// le stesse medaglie degli id SE) e le 23 Tier 8 potenziate 20xxxxx/21xxxxx dei deal 2018 (ora la 6★ [+]
// potenziata). Fonte: D:\Progetto_Restauro_KH_UX\tmp\sp2b\g4\medal_mapping_audit.md. Le 7★ «X A» restano.
const ORGXIII_MEDAL_MAP = new Map([
  // doppione 6★ «X A» -> id SE
  [300443, 31176], [300483, 31196], [300486, 31206], [300638, 31226], [300446, 32186], [300449, 32196],
  [300489, 32216], [300641, 32236], [300452, 33176], [300455, 33186], [300492, 33206], [300495, 33216], [300644, 33236],
  // Tier 8 potenziata -> 6★ [+] potenziata (2000000 + id [+]): 20xxxxx = 2000000 + id SE (tutti e 13), 21xxxxx =
  // 2100000 + id SE (10: Xemnas, Axel e Roxas non hanno la copia nel master)
  ...[[31176, 301491], [31196, 301601], [31206, 301531], [31226, 301680, 1], [32186, 301634], [32196, 301658],
    [32216, 301745], [32236, 301563, 1], [33176, 301446], [33186, 301511], [33206, 301595], [33216, 301616], [33236, 301782, 1]]
    .flatMap(([se, plus, solo20]) => [[2000000 + se, 2000000 + plus], ...(solo20 ? [] : [[2100000 + se, 2000000 + plus]])]),
]);

// Sostituisce medalId nei campi del salvataggio che lo tengono: medals[], medalState[] (Evolve) e i regali
// in sospeso di tipo medaglia (resourceType 3). Il resto (userMedalId, medalSkills, medalLocks, medalTraits,
// deck, supporto, guilt) e' per userMedalId e non cambia; gacha, pet e subslot non tengono medalId.
// Versione 2: il record del livello Nova (guiltBurst.first/max, per medalId, non cala mai) tiene i vecchi id;
// l'id nuovo prende il posto del vecchio solo se non c'e' gia', cosi' la stessa medaglia non da' un secondo
// aumento (+5 e popup «NOVA LEVEL UP!» senza motivo) e il livello non scende.
function migrateMedalMap() {
  if (player.medalMapVersion >= 2) return;
  let n = 0;
  const fix = (o, k) => { const to = o && ORGXIII_MEDAL_MAP.get(o[k]); if (to) { o[k] = to; n++; } };
  if (!player.medalMapVersion) {
    for (const m of player.medals || []) fix(m, 'medalId');
    for (const st of Object.values(player.medalState || {})) fix(st, 'medalId');
    for (const p of player.presents || []) if (p.resourceType === 3) fix(p, 'resourceId');
  }
  for (const list of [player.guiltBurst?.first, player.guiltBurst?.max]) {
    if (!Array.isArray(list)) continue;
    list.forEach((id, i) => { const to = ORGXIII_MEDAL_MAP.get(id); if (to && !list.includes(to)) { list[i] = to; n++; } });
  }
  player.medalMapVersion = 2;
  if (n) console.log(`[save] Organizzazione XIII: ${n} id spostati sugli originali (medalMapVersion 2)`);
  savePlayer();
}

// Renumbered medals (medalMapVersion 3, I-225, medal-renumber.js): the ids ending in 2/4 whose cut-in row id-1 was
// another medal take medal_renumber.json's id (old + 10001; copies digit x 10^6 + normal). Same fields as version 1
// (medals[], medalState[], medal presents) plus the Nova record (as version 2: the new id replaces the old one only
// if it is not there yet). userMedalId, deck, locks, skills, traits and guilt are per userMedalId and stay.
function migrateCutinRenumber() {
  if (player.medalMapVersion >= 3) return;
  const { newId } = require('./medal-renumber');
  let n = 0;
  const fix = (o, k) => { const to = o && newId(o[k]); if (o && to !== o[k]) { o[k] = to; n++; } };
  for (const m of player.medals || []) fix(m, 'medalId');
  for (const st of Object.values(player.medalState || {})) fix(st, 'medalId');
  for (const p of player.presents || []) if (p.resourceType === 3) fix(p, 'resourceId');
  for (const list of [player.guiltBurst?.first, player.guiltBurst?.max]) {
    if (!Array.isArray(list)) continue;
    list.forEach((id, i) => { const to = newId(id); if (to !== id && !list.includes(to)) { list[i] = to; n++; } });
  }
  player.medalMapVersion = 3;
  if (n) console.log(`[save] renumbered medals (cut-in, I-225): ${n} ids moved (medalMapVersion 3)`);
  savePlayer();
}

// I-407 (tester 08-12, «Here Comes Santa Sora»): the original 2016 drop rows of rebuilt maps paid the 2016 medal ids until master
// revision 465; the copies they left in a save are «unloading» placeholder medals. Each id takes our medal (the same «Name N★» the
// events build resolves, make-events.js itemResolver), only while the old id is not a medal of our master
// the avatar the tutorial's editor sends when nothing is changed (bench saves made through it)
const BASE_AVATAR = Object.freeze({ gender: 1, hairPartsId: 40001, hairColorPartsId: 50001, facePartsId: 20001, bodyPartsId: 1, skinPartsId: 30001, accessoriesPartsIds: Object.freeze([109001]) });
const LEGACY_DROP_MEDALS = new Map([[23115, 300751], [23116, 310753], [22135, 310703], [21315, 300721]]);
function migrateLegacyDropMedals() {
  if (player.legacyDropMedals >= 1) return;
  const ids = new Set(masterRows('medal').map((r) => r.medalId));
  let n = 0;
  const to = (id) => (LEGACY_DROP_MEDALS.has(id) && !ids.has(id) && ids.has(LEGACY_DROP_MEDALS.get(id)) ? LEGACY_DROP_MEDALS.get(id) : null);
  const fix = (o, k) => { const t = o && to(o[k]); if (t) { o[k] = t; n++; } };
  for (const m of player.medals || []) fix(m, 'medalId');
  for (const st of Object.values(player.medalState || {})) fix(st, 'medalId');
  for (const p of player.presents || []) if (p.resourceType === 3) fix(p, 'resourceId');
  player.legacyDropMedals = 1;
  if (n) console.log(`[save] I-407: ${n} medals of the 2016 drop rows moved to our ids`);
  savePlayer();
}

// I-440: the blank Medals already in a save (see missingMedal). Only these four ids, and only while the master has no such Medal
const MISSING_DROP_MEDALS = new Set([80073, 80303, 80503, 80673]);
function removeMissingDropMedals() {
  const gone = new Set((player.medals || []).filter((m) => MISSING_DROP_MEDALS.has(m.medalId) && missingMedal(3, m.medalId)).map((m) => m.userMedalId));
  if (!gone.size) return;
  player.medals = player.medals.filter((m) => !gone.has(m.userMedalId));
  for (const id of gone) for (const k of ['medalState', 'medalLocks', 'medalSkills', 'medalTraits']) if (player[k]) delete player[k][id];
  const clean = (deck) => (Array.isArray(deck) ? deck.map((id) => (gone.has(id) ? 0 : id)) : deck);
  if (player.deck) player.deck = clean(player.deck);
  for (const k of Object.keys(player.keybladeDecks || {})) player.keybladeDecks[k] = clean(player.keybladeDecks[k]);
  for (const set of Object.values(player.keybladeDeckSets || {})) for (const n of Object.keys(set)) set[n] = clean(set[n]);
  console.log(`[save] I-440: ${gone.size} blank medals removed`);
  savePlayer();
}

// I-477: the avatar parts of the Coliseum ranking (type 19) were lost when collected from the Presents. Each one of a bracket already
// paid that the player neither owns nor has waiting goes back to the Presents, once per save
function returnLostPartPrizes() {
  if (player.colosseumPartsBack) return;
  const have = new Set([...(player.avatarParts || []), ...(player.presents || []).filter((p) => p.resourceType === 19).map((p) => p.resourceId)]);
  let n = 0;
  for (const { item, text } of colosseum().paidPartPrizes()) {
    if (have.has(item.id)) continue;
    have.add(item.id);
    addPresent(item.type, item.id, 1, text);
    n++;
  }
  player.colosseumPartsBack = 1;
  if (n) console.log(`[save] I-477: ${n} Coliseum avatar parts back in the Presents`);
  savePlayer();
}

// elemento di userSkills
function userSkillElement(m, s, now) {
  return { userSkillId: s.userSkillId, skillId: s.skillId, level: s.level, exp: s.exp || 0,
    userMedalId: m.userMedalId, getDatetime: outTime(s.getDatetime || m.getDatetime, now) };
}

// lista userSkills: tutte le skill delle medaglie possedute, perche' il client
// cerca ogni id di userMedal.userSkills in questa tabella (un id mancante = crash)
function userSkillsData(now = serverTime(), medals = userMedalList()) {
  const out = [];
  for (const m of medals) {
    const s = medalSkillOf(m);
    if (s) out.push(userSkillElement(m, s, now));
  }
  return out;
}

// trait in sospeso (slot pieni) nel formato del client: la coda player.traitPending, il primo (medal-trait.resumption)
// Senza argomento la coda, ripulita dalle medaglie che non ci sono piu' (vendute, fuse, evolute: il login aprirebbe la
// finestra su una medaglia inesistente, revisione finale 19-10).
function medalResumptionData(queue) {
  if (!queue && (player.traitPending || []).length) {
    const owned = new Set(userMedalList().map((m) => m.userMedalId));
    const kept = player.traitPending.filter((x) => owned.has(x.userMedalId));
    if (kept.length !== player.traitPending.length) { player.traitPending = kept; savePlayer(); }
  }
  const r = medalTrait.resumption(queue || player.traitPending);
  return { ...r, userShuffleSkills: r.userShuffleSkills.map((t) => ({ ...t, getDatetime: outTime(t.getDatetime, serverTime()) })) };
}
const specialTraitIds = () => new Set(masterRows('shuffleskill').filter((r) => r.type === 2).map((r) => r.shuffleSkillId));

// POST /user/medal/shuffleskill (azione 57): scelta per un trait in sospeso (slot pieni).
// Replace {userMedalId, userShuffleSkillId: trait da togliere, enableUserShuffleSkillId: il pending}; Skip
// {userMedalId, userShuffleSkillId: il pending, enableUserShuffleSkillId: 0}.
// Risposta: userMedal e medalResumption alla radice, obbligatori; nessuna animazione.
function respondMedalShuffleSkill(res, body) {
  const medalId = Number(body?.userMedalId), removeId = Number(body?.userShuffleSkillId), enableId = Number(body?.enableUserShuffleSkillId) || 0;
  const queue = player.traitPending || [];
  const at = queue.findIndex((x) => x.userMedalId === medalId && x.userShuffleSkillId === (enableId || removeId));
  const medal = userMedalList().find((m) => m.userMedalId === medalId);
  if (at >= 0 && medal) {
    const { userMedalId, ...pending } = queue[at];
    const list = player.medalTraits?.[medalId] || [];
    if (!enableId) {
      queue.splice(at, 1);
      console.log(`  [trait] ${medalId}: trait ${pending.shuffleSkillId} scartato (Skip)`);
    } else if (list.some((x) => x.userShuffleSkillId === removeId)) {
      (player.medalTraits ||= {})[medalId] = medalTrait.resolvePending(list, { ...pending, type: 0 }, removeId);
      queue.splice(at, 1);
      console.log(`  [trait] ${medalId}: trait ${pending.shuffleSkillId} al posto di ${removeId}`);
    }
    player.traitPending = queue;
    savePlayer();
  } else console.log(`  [trait] scelta senza trait in sospeso: ${JSON.stringify(body)}`);
  const now = serverTime();
  // userMedal obbligatorio: senza la medaglia (venduta) la base della scelta o la prima posseduta
  const shown = medal || userMedalList()[0];
  send(res, 200, { ret: ret(), ...(shown ? { userMedal: userMedalElement(shown, now) } : {}), medalResumption: medalResumptionData() });
}

function medalTraits(userMedalId) {
  return (player.medalTraits?.[userMedalId] || []).map((t) => ({ ...t, userMedalId, getDatetime: outTime(t.getDatetime, serverTime()) }));
}

function userMedalsData(now) {
  return stackedMedalList().map((m) => userMedalElement(m, now));
}

// Level Up ed Evolve: solo le medaglie toccate (il client le fonde nel suo elenco). Con tutte le
// ~2000 il client restava fermo 6 s prima dell'animazione (banco dl5, I-083). Le pile dei
// materiali si rimandano per medalId: consumata la copia in cima, la pila ha un altro userMedalId.
// I-406: the medal the Evolve result shows. A stackable evolved copy (validPack: Chip, Dale, Fantasia Mickey B...) joins the stack of
// that medal the player already owns; the base cell then disappears (attachmentMedalIds) and the result must name the cell that holds
// it, with its count, or the client shows an empty «No. 0» medal (tester report 08-12-2026)
function evolvedCellElement(baseId, evolvedMedalId, now) {
  const cell = stackedMedalList().find((m) => m.medalId === evolvedMedalId && (m.copies || [m.userMedalId]).includes(baseId));
  const base = userMedalList().find((m) => m.userMedalId === baseId);
  return userMedalElement(cell || { ...base, medalId: evolvedMedalId, level: 1, exp: 0 }, now);
}

// baseMedalIds (Evolve): the stack the evolved medal joined, and the one the base left, whose first cell has another id now (I-487:
// evolving one Fantasia Mickey A of a stack made the others vanish from the client until the next one was earned)
function touchedMedalsData(baseId, comps, now, baseMedalIds = []) {
  const ids = new Set([...comps.map((m) => m.medalId), ...baseMedalIds]);
  return stackedMedalList().filter((m) => m.userMedalId === baseId || ids.has(m.medalId))
    .map((m) => userMedalElement(m, now));
}

// Curva dell'EXP delle medaglie, come la calcola il client: per expType t la riga
// medalMisc 105+t = [N, A, P]; l'EXP cumulativo per superare il livello L e'
// A * (L / (N-1)) ^ (P/10000), in float. Tipo 1: L1 8, L2 37, L3 88 (banco: LV1 + 70 EXP
// = LV3, «LV Up in 18»).
function medalMiscValue(id) {
  return masterRows('medalMisc').find((r) => r.medalMiscId === id)?.value || [0, 0, 0];
}

function medalExpToPass(row, lv) {
  const [n, a, p] = medalMiscValue(105 + (row.expType >= 1 && row.expType <= 6 ? row.expType : 1));
  const f = Math.fround;
  return Math.trunc(f(a * f(Math.pow(f(lv / f(n - 1)), f(p / 10000)))));
}

function medalLevelFor(row, lv, exp) {
  while (lv < row.maxLv && medalExpToPass(row, lv) <= exp) lv++;
  return lv;
}

// EXP dato da un materiale: materialExp + B*((lv-1)/(N-1))^(P/10000) con
// [N, B, P] = medalMisc 112; x1,5 (113) se ha lo stesso attributo della base, x1,5 (114)
// se condividono una fonte (source).
function materialExpFor(baseRow, matRow, matLevel) {
  const f = Math.fround;
  const [n, b, p] = medalMiscValue(112);
  let e = Math.trunc(f(matRow.materialExp + f(b * f(Math.pow(f((matLevel - 1) / f(n - 1)), f(p / 10000))))));
  if (baseRow.attribute === matRow.attribute) e = Math.trunc(f(e * (medalMiscValue(113)[0] / 10000)));
  const src = (r) => (r.source || []).slice(0, r.validSource || 0);
  if (src(baseRow).some((s) => src(matRow).includes(s))) e = Math.trunc(f(e * (medalMiscValue(114)[0] / 10000)));
  return e;
}

function setMedalState(id, patch) {
  player.medalState = player.medalState || {};
  player.medalState[id] = { ...(player.medalState[id] || {}), ...patch };
}

// POST /user/medal/enhance (azione 55, Level Up), corpo visto sul banco:
// {"baseUserMedalId":1,"componentUserMedalIds":[105],"isOverwriteSkill":0,"numbers":[],
// "isGreatSuccess":1}. Risposta: userSkills, userData.userPoint, userMedals,
// poi before/afterEnhanceUserMedal (come gli elementi di userMedals),
// enhanceEffect, overwriteSkills, successOverwrite, guiltBurstFirstLv/MaxLv e pet
// (facoltativo), infine medalResumption. Costo come nel client: medalMisc 115 (80) x livello x materiali.
// Great Success: x1,5 (medalMisc 118, ipotesi: il client manda gia' l'esito).
function respondMedalEnhance(res, body) {
  const rows = new Map(masterRows('medal').map((r) => [r.medalId, r]));
  const list = new Map(userMedalList().map((m) => [m.userMedalId, m]));
  const base = list.get(Number(body?.baseUserMedalId));
  // celle impilate: numbers[i] copie della cella componentUserMedalIds[i] (vuoto = 1)
  const cells = (body?.componentUserMedalIds || []).map(Number);
  // trascinando piu' volte la stessa cella il client la ripete ([440,440,440] senza numbers,
  // banco gu_35): ogni ripetizione prende le copie successive, non di nuovo la prima
  const taken = new Map();
  const comps = cells.flatMap((id, i) => {
    const n = Math.max(1, Number(body?.numbers?.[i]) || 1);
    const from = taken.get(id) || 0;
    taken.set(id, from + n);
    return stackCopies(id, from + n).slice(from);
  }).map((id) => list.get(id)).filter(Boolean);
  const now = serverTime();
  if (!base || !rows.get(base.medalId)) {
    console.log('  [level up] medaglia base assente:', body?.baseUserMedalId);
    return send(res, 200, { ret: ret() });
  }
  const row = rows.get(base.medalId);
  const before = userMedalElement(base, now);
  const cellsBefore = cellIdsOf([base.medalId, ...comps.map((m) => m.medalId)]); // I-305
  let gain = comps.reduce((s, m) => s + (rows.get(m.medalId) ? materialExpFor(row, rows.get(m.medalId), m.level || 1) : 0), 0);
  if (Number(body.isGreatSuccess)) gain = Math.trunc(gain * medalMiscValue(118)[0] / 10000);
  // Medal Fusion Bonus Times of the story day (campaigns.js, types 11 / 14 / 17): the numbers the client shows on the screen
  const fusionBonus = campaigns().effects(0);
  gain = Math.trunc(gain * fusionBonus.fusionExp);
  // con la base gia' al livello massimo (copie per pallini/guilt) x medalMisc 123 (2500: 2.000
  // invece di 8.000 a LV 100, banco gu_21)
  let cost = medalMiscValue(115)[0] * (base.level || 1) * comps.length;
  if ((base.level || 1) >= row.maxLv) cost = Math.trunc(cost * medalMiscValue(123)[0] / 10000);
  cost = Math.trunc(cost * fusionBonus.fusionMunny);
  const exp = (base.exp || 0) + gain;
  const level = medalLevelFor(row, base.level || 1, exp);
  // medaglie speciali e copie (server/medal-guilt.js, docs/notes/guilt.md): pallini, sblocco e
  // rilancio della guilt, Magic Mirror, Chip/Dale (STR/DEF), Cid (costo), con i limiti della base
  const burstRow = row.validBurst ? masterRows('burst').find((b) => b.burstId === row.burstId) : null;
  const { state, events } = medalGuilt.applyEnhance(row, base,
    comps.map((m) => ({ row: rows.get(m.medalId), burstUpperNumber: m.burstUpperNumber || 0 })).filter((c) => c.row),
    { burstRow, guiltProb: masterRows('guiltProb'), isGuilt: isGuiltUnlocked(), groups: supernovaGroups(), spAtk: fusionBonus.spAtk });
  // Overwrite Skill (I-088, server/medal-skill.js): con isOverwriteSkill la skill del materiale piu'
  // a sinistra passa alla base con la probabilita' del client (20% al livello 1, 100% al massimo);
  // altrimenti le skill dei materiali si perdono con i materiali
  let overwrite = null, overwriteOk = false;
  if (Number(body.isOverwriteSkill)) {
    overwrite = medalSkill.overwriteChance(comps.map((m) => ({ skill: medalSkillOf(m) })), skillRowsById(),
      medalMiscValue(121)[0], medalMiscValue(122)[0]);
    if (overwrite) {
      overwriteOk = Math.random() < overwrite.chance;
      if (overwriteOk) {
        // la base con una skill tiene il suo userSkillId (overwriteSkills ne fa l'upsert)
        const own = medalSkillOf(base)?.userSkillId;
        if (!own) player.nextUserSkillId = (player.nextUserSkillId || 0) + 1;
        player.medalSkills = player.medalSkills || {};
        const { skillId, level: lv, exp: sexp } = overwrite.skill;
        player.medalSkills[base.userMedalId] = { userSkillId: own || player.nextUserSkillId, skillId, level: lv, exp: sexp || 0, getDatetime: realNow() };
      }
    }
  }
  // azione 55: userSkills = id da CANCELLARE dalla tabella skill del client, poi
  // upsert di overwriteSkills. Solo le skill dei materiali consumati (mai quella della base, che tiene il
  // suo id): con la lista intera il client svuotava la tabella e l'ordinamento «Skill» della Medal List
  // crashava al tocco sul risultato (banco 18-10)
  const lostSkills = comps.map((m) => [m, medalSkillOf(m)])
    .filter(([, s]) => s && s.userSkillId !== medalSkillOf(base)?.userSkillId)
    .map(([m, s]) => userSkillElement(m, s, now));
  // Trait dalla fusione (I-084 parte A, server/medal-trait.js): una copia della stessa medaglia = un trait della ruota
  // (uno solo per fusione); slot pieni -> in sospeso (player.traitPending, medalResumption status 1)
  let newTrait = null, pendingTrait = null;
  if (medalTrait.gainsTrait(row, comps.map((m) => rows.get(m.medalId)))) {
    player.nextShuffleSkillId = (player.nextShuffleSkillId || 1000) + 1;
    const trait = { userShuffleSkillId: player.nextShuffleSkillId, shuffleSkillId: medalTrait.rollTrait(), type: 0, getDatetime: realNow() };
    const special = specialTraitIds();
    const got = medalTrait.addTrait(player.medalTraits?.[base.userMedalId], row.shuffleskillSlot, (id) => special.has(id), trait);
    if (got.pending) {
      pendingTrait = { ...trait, type: 1, userMedalId: base.userMedalId };
      (player.traitPending ||= []).push(pendingTrait);
    } else {
      (player.medalTraits ||= {})[base.userMedalId] = got.list;
      newTrait = trait;
    }
  }
  setMedalState(base.userMedalId, { level, exp, ...state });
  for (const m of comps) {
    setMedalState(m.userMedalId, { removed: true });
    if (player.medalTraits?.[m.userMedalId]) delete player.medalTraits[m.userMedalId]; // i trait del materiale si perdono
  }
  player.money = Math.max(0, (player.money || 0) - cost);
  savePlayer();
  if (overwrite) console.log(`  [level up] Overwrite Skill ${overwrite.skill.skillId} LV ${overwrite.skill.level}: ` +
    `${Math.round(overwrite.chance * 100)}% -> ${overwriteOk ? 'riuscito' : 'fallito'}`);
  console.log(`  [level up] ${base.userMedalId} (${row.name}) +${gain} EXP: LV ${base.level || 1} -> ${level}, ` +
    `materiali ${comps.map((m) => m.userMedalId).join(',')}, -${cost} munny; ` +
    `pallini ${base.burstUpperNumber || 0}->${state.burstUpperNumber}, guilt ${base.guiltFactor || 0}->${state.guiltFactor}` +
    (events.rolls.length ? ` (tiri ${events.rolls.join(',')})` : '') +
    `, STR +${state.attackUpperNumber}, DEF +${state.defenseUpperNumber}, costo -${state.upperCost}` +
    (newTrait ? `, trait ${newTrait.shuffleSkillId}` : pendingTrait ? `, trait ${pendingTrait.shuffleSkillId} in sospeso (slot pieni)` : ''));
  // livelli del Burst dati da questa fusione (prima guilt / guilt massima): solo con il popup
  // GuiltBonus_BurstLvup (acceso per default, KHUX_GUILT_BURST_POPUP=0 lo spegne), come guilt-burst.js
  const burstGain = guiltBurst().gained();
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now) },
    userSkills: lostSkills,
    userMedals: touchedMedalsData(base.userMedalId, comps, now),
    beforeEnhanceUserMedal: before,
    afterEnhanceUserMedal: userMedalElement({ ...base, level, exp, ...state }, now),
    enhanceEffect: Number(body.isGreatSuccess) ? 1 : 0,
    // overwriteSkills = elementi userSkill, successOverwrite
    // (il risultato mostra il nome della skill nuova della base)
    overwriteSkills: overwriteOk ? userSkillsData(now, [base]) : [],
    successOverwrite: overwriteOk ? 1 : 0,
    guiltBurstFirstLv: burstGain.first, guiltBurstMaxLv: burstGain.max,
    // medalResumption, obbligatorio: senza, «200 ERROR :55»; status 1 solo col trait in sospeso di QUESTA fusione (scelta
    // del trait da sostituire, azione 57): un pending di un'altra medaglia aprirebbe la sua finestra nel risultato di
    // questa (revisione finale 19-10); la coda intera va al login (userData) e al training (244)
    medalResumption: pendingTrait ? medalResumptionData([pendingTrait]) : { userShuffleSkills: [], resumptionStatus: 0 },
    // pet.petSubslot: senza, l'azione 55 va in errore se isPet
    // e' acceso; il client lo usa solo se il pet esiste
    pet: { petSubslot: petSubslotNow() },
    // dopo pet (uint64): le medaglie consumate, che il
    // client toglie dall'elenco; senza, «200 ERROR :55»
    // solo le celle sparite: una pila con copie rimaste resta (arriva in userMedals)
    // I-305: also the old heads of the later cells of these medals
    componentUserMedalIds: goneCellIds(cellsBefore, cells),
  });
}

// POST /user/medal/evolve (azione 56), corpo visto sul banco:
// {"baseUserMedalId":1,"attachmentMedalIds":[116]}. La medaglia diventa evolveId della
// tabella medal, torna al livello 1; materiali consumati, costo evolveMoney. Risposta:
// userData.userPoint, userMedals, before/afterEvolveUserMedal
// come gli elementi di userMedals), pet, poi attachmentMedalIds (uint64).
function respondMedalEvolve(res, body) {
  const rows = new Map(masterRows('medal').map((r) => [r.medalId, r]));
  const list = new Map(userMedalList().map((m) => [m.userMedalId, m]));
  const base = list.get(Number(body?.baseUserMedalId));
  const cells = (body?.attachmentMedalIds || []).map(Number);
  // celle impilate: una copia per ogni volta che la cella compare nell'elenco. La base non e' mai un materiale:
  // Blue Fairy LV n -> n+1 e Chip/Dale evolvono con copie della propria pila (la cella e' la base stessa, I-205)
  const used = new Map();
  const stacks = stackedMedalList();
  const comps = cells.map((id) => {
    const k = (used.get(id) || 0) + 1;
    used.set(id, k);
    const cell = stacks.find((m) => m.userMedalId === id);
    const pool = (cell ? cell.copies : [id]).filter((x) => x !== base?.userMedalId);
    return list.get(pool[k - 1]);
  }).filter(Boolean);
  const now = serverTime();
  const row = base && rows.get(base.medalId);
  if (!row || !row.validEvolve || !rows.get(row.evolveId)) {
    console.log('  [evolve] non evolvibile:', body?.baseUserMedalId, row?.name);
    return send(res, 200, { ret: ret() });
  }
  const before = userMedalElement(base, now);
  const cellsBefore = cellIdsOf([base.medalId, row.evolveId, ...comps.map((m) => m.medalId)]); // I-305
  setMedalState(base.userMedalId, { medalId: row.evolveId, level: 1, exp: 0 });
  for (const m of comps) setMedalState(m.userMedalId, { removed: true });
  // la guilt resta (guilt.md) e l'evoluta e' un medalId nuovo: il Nova sale (+1/+5) in silenzio, letto da
  // userPoint. La risposta 56 non usa guiltBurstFirst/MaxUserMedalIds: le copie in attesa si scartano qui,
  // altrimenti la risposta dopo con le liste (stage clear, draw, Moogle Shop) mostrava «NOVA LEVEL UP!»
  // fuori contesto, e il Level Up dopo le sommava al suo popup (final review 2b, I1)
  guiltBurst().lists();
  player.money = Math.max(0, (player.money || 0) - (row.evolveMoney || 0));
  savePlayer();
  console.log(`  [evolve] ${base.userMedalId} ${row.name} ${row.medalId} -> ${row.evolveId}, ` +
    `materiali ${comps.map((m) => m.userMedalId).join(',')}, -${row.evolveMoney} munny`);
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now) },
    userMedals: touchedMedalsData(base.userMedalId, comps, now, [base.medalId, row.evolveId]),
    beforeEvolveUserMedal: before,
    afterEvolveUserMedal: evolvedCellElement(base.userMedalId, row.evolveId, now),
    pet: { petSubslot: petSubslotNow() }, // come l'azione 55 (usato solo se il pet c'e')
    // solo le celle sparite (una pila con copie rimaste resta)
    // e la base, se l'evoluta e' entrata in una pila esistente (validPack, es. Fantasia Mickey B):
    // senza, il client teneva due celle separate fino al login successivo; I-305: also the old heads of the later cells
    attachmentMedalIds: goneCellIds(cellsBefore, [...cells, base.userMedalId]),
  });
}

// POST /user/material/sell (azione 50) {userMaterialId, number}: dalla Sell Materials del
// Moogle Shop (EquipSellScene). Accredita il campo sell della tabella material per copia.
// Risposta: userData.userPoint, poi l'oggetto
// userMaterial: userMaterialId, materialId, number = copie rimaste.
function respondMaterialSell(res, body) {
  const id = Number(body?.userMaterialId);
  player.materials = player.materials || {};
  const have = player.materials[id] || 0;
  const row = masterRows('material').find((r) => r.materialId === id);
  // I-412: a material with sell 0 (or no row) cannot be sold, as the original («---»: Electrum Ore, Dark Matter, the Trophies,
  // Mythril Shard, Orichalcum); selling them for 0 Munny could make a Keyblade's maximum unreachable
  const n = row?.sell > 0 ? Math.max(0, Math.min(Number(body?.number) || 0, have)) : 0;
  const gain = n * (row?.sell || 0);
  player.materials[id] = have - n;
  player.money = (player.money || 0) + gain;
  savePlayer();
  console.log(`  [vendita] materiale ${id} x${n}: +${gain} munny`);
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(serverTime()) },
    userMaterial: { userMaterialId: id, materialId: id, number: have - n },
  });
}

// POST /moogleshop/buy (azione 248): scambio di un articolo del Moogle Shop (tabella master
// moogleshop, make-moogleshop.js). Corpo non ancora visto: moogleshopId e quantita' cercati
// con piu' nomi. payType 1 = jewel (freeStone), altrimenti munny; l'articolo arriva con
// grantItem(itemType, itemId, itemNum). Risposta: shuffleskillUserMedals, userMaterials,
// emblemIds; guiltBurstFirst/MaxUserMedalIds;
// userData.userPoint. I jewel non sono nella risposta.
// Trait (scheda Traits, type 1): corpo {moogleshopId, userMedalId, userShuffleSkillId} dal
// popup «Select Medal»; userShuffleSkillId = trait da sostituire (0 = slot libero). Il trait
// e' shuffleSkillId della riga; la medaglia aggiornata torna in shuffleskillUserMedals (stesso
// formato di userMedals). Il costo si scala solo se lo scambio riesce.
// Scambi gia' fatti per riga; quelli delle offerte a tempo (display 1) ripartono ogni settimana reale con la scadenza
function moogleshopBought() {
  const week = clock.weekIndex(realNow());
  if (player.moogleshopWeek !== week) {
    const timed = new Set(masterRows('moogleshop').filter((r) => r.display).map((r) => String(r.moogleshopId)));
    player.moogleshopBought = Object.fromEntries(Object.entries(player.moogleshopBought || {}).filter(([k]) => !timed.has(k)));
    player.moogleshopWeek = week;
  }
  return player.moogleshopBought;
}
// I-164: rows on sale now: none before story quest 881, then those whose original window overlaps the Shop week
function moogleshopListed(realMs = realNow()) { // the game clock (bench -RealNow shifts it), as moogleshopBought and vipActive
  const storyQuest = stageNumber(lastStoryStageId());
  const w = gachaData.shopWindow(gachaCatalog(), storyQuest, clock.weekIndex(realMs), (player.gacha || {}).rot);
  return moogleshopWindow.listed(masterRows('moogleshop'), moogleshopWindow.loadWindows(), storyQuest, w, vipActive(realMs))
    .sort((a, b) => a.sortId - b.sortId); // the client keeps the order it gets (universal Trait Medal first in Items, user 09-12)
}
function respondMoogleshopBuy(res, body) {
  body = body || {};
  const id = Number(body.moogleshopId ?? body.id);
  const n = Math.max(1, Number(body.num ?? body.number ?? body.count ?? 1) || 1);
  const row = masterRows('moogleshop').find((r) => r.moogleshopId === id);
  const now = serverTime();
  const changed = [];
  const snap = inventorySnapshot(now);
  const fail = (why) => {
    console.log(`  [moogle shop] articolo ${id} rifiutato: ${why} (corpo ${JSON.stringify(body)})`);
    // codice d'errore del server ignoto: senza i campi della risposta il client mostra
    // «200 ERROR :248» e non tocca i saldi
    send(res, 200, { ret: ret() });
  };
  if (!row) return fail('assente');
  if (!moogleshopListed().includes(row)) return fail('fuori finestra');
  const cost = row.price * n;
  const wallet = row.payType === 1 ? 'freeStone' : 'money';
  if ((player[wallet] || 0) < cost) return fail(`${wallet} insufficienti (${player[wallet] || 0} < ${cost})`);
  if (row.count && (moogleshopBought()[id] || 0) + n > row.count) return fail('scambi esauriti');
  if (row.type === 1) {
    const medal = userMedalList().find((m) => m.userMedalId === Number(body.userMedalId));
    const mrow = medal && masterRows('medal').find((r) => r.medalId === medal.medalId);
    if (!mrow) return fail('medaglia assente');
    player.medalTraits = player.medalTraits || {};
    const list = player.medalTraits[medal.userMedalId] || [];
    const replace = Number(body.userShuffleSkillId) || 0;
    const at = replace ? list.findIndex((x) => x.userShuffleSkillId === replace) : list.length;
    if (at < 0) return fail(`trait ${replace} assente dalla medaglia ${medal.userMedalId}`);
    // La Special Trait del Training del pet (shuffleskill type 2) ha uno slot a parte: non conta
    const special = new Set(masterRows('shuffleskill').filter((r) => r.type === 2).map((r) => r.shuffleSkillId));
    const normal = list.filter((x) => !special.has(x.shuffleSkillId)).length;
    if (!replace && normal >= (mrow.shuffleskillSlot || 0)) {
      return fail(`slot pieni (${normal}/${mrow.shuffleskillSlot})`);
    }
    player.nextShuffleSkillId = (player.nextShuffleSkillId || 1000) + 1;
    list[at] = { userShuffleSkillId: player.nextShuffleSkillId, shuffleSkillId: row.shuffleSkillId, type: 0,
      getDatetime: realNow() };
    player.medalTraits[medal.userMedalId] = list;
    changed.push(medal);
    console.log(`  [moogle shop] trait ${row.shuffleSkillId} sulla medaglia ${medal.userMedalId} (${mrow.name})` +
      `${replace ? `, sostituisce ${replace}` : ''}: ${list.length}/${mrow.shuffleskillSlot}`);
  } else grantItem(row.itemType, row.itemId, row.itemNum * n, row.skillId ? { skillId: row.skillId, skillLv: row.skillLv } : {}); // I-164: skill medals
  player[wallet] = player[wallet] - cost;
  player.moogleshopBought = moogleshopBought();
  player.moogleshopBought[id] = (player.moogleshopBought[id] || 0) + n;
  savePlayer();
  console.log(`  [moogle shop] articolo ${id} x${n}: tipo ${row.itemType} id ${row.itemId} x${row.itemNum * n}, -${cost} ${row.payType === 1 ? 'jewel' : 'munny'}`);
  // solo le voci cambiate (inventoryBlocks): con le liste intere (~2000 medaglie) il client
  // restava fermo ~5,8 s dopo «Set Trait» (banco 14-10), come lo sblocco dei nodi
  const inv = inventoryBlocks(now, snap);
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now) },
    shuffleskillUserMedals: changed.map((m) => userMedalElement(m, now)),
    // il client legge anche userMedals e userSkills (col nome
    // predefinito): senza, «200 ERROR :248»
    userMedals: inv.userMedals,
    userSkills: inv.userSkills,
    userMaterials: inv.userMaterials,
    emblemIds: activeEmblemIds(),
    ...guiltBurst().lists(), // guiltBurstFirst/MaxUserMedalIds
  });
}

// POST /user/medal/sell (azione 51): risposta con userData.userPoint.
// Il corpo elenca le medaglie vendute: si raccolgono tutti gli userMedalId (campi con quel
// nome o array di id), si tolgono dal salvataggio e si accredita il campo sell della
// tabella medal (moltiplicato per number, se c'e'). Le medaglie iniziali del deck
// (userMedalId 1-3) non sono nel salvataggio e il client non le lascia vendere.
function soldMedalIds(body) {
  const ids = new Map();          // userMedalId -> number
  // corpo visto sul banco: {"userMedalIds":[106],"numbers":[1], ...}
  if (Array.isArray(body.userMedalIds)) {
    body.userMedalIds.forEach((id, i) => ids.set(Number(id), Number(body.numbers?.[i]) || 1));
    return ids;
  }
  (function walk(v, key) {
    if (Array.isArray(v)) {
      for (const x of v) {
        if (typeof x === 'number' && /medal/i.test(key || '')) ids.set(x, (ids.get(x) || 0) + 1);
        else walk(x, key);
      }
    } else if (v && typeof v === 'object') {
      if (v.userMedalId !== undefined) ids.set(Number(v.userMedalId), Number(v.number) || 1);
      for (const [k, x] of Object.entries(v)) if (k !== 'userMedalId') walk(x, k);
    }
  })(body, '');
  return ids;
}

function respondMedalSell(res, body) {
  const sold = soldMedalIds(body || {});
  // 15-12: the cells before the sale, to answer with only the cells that changed (the whole userMedals list was ~1 MB with a
  // large inventory: the client froze for seconds after Sell, as Lock did before I-386). Vanished cells go in sellUserMedalIds.
  const snap = inventorySnapshot(serverTime());
  const rows = new Map(masterRows('medal').map((r) => [r.medalId, r]));
  // celle impilate: si vendono le prime N copie della pila. Elenco a celle calcolato una
  // volta sola (stackCopies lo ricostruiva per ogni medaglia venduta: vendite lente con
  // migliaia di medaglie)
  const cells = new Map(stackedMedalList().map((m) => [m.userMedalId, m]));
  // I-305: the cells of the sold medals before the sale (a later cell's head moves when a full cell is refilled)
  const cellsBefore = [...cells.values()].filter((c) => [...sold.keys()].some((id) => cells.get(Number(id))?.medalId === c.medalId)).map((c) => c.userMedalId);
  const copies = new Set([...sold].flatMap(([id, n]) => {
    const cell = cells.get(Number(id));
    return cell ? cell.copies.slice(0, Math.max(1, Number(n) || 1)) : [Number(id)];
  }));
  let gain = 0, points = 0, jewels = 0;
  const stSold = player.medalState || {};
  player.medals = (player.medals || []).filter((m) => {
    if (!copies.has(m.userMedalId)) return true;
    const now = { ...m, ...(stSold[m.userMedalId] || {}) };
    noteAlbumSeen(now);   // stays in the Album after the sale, with the ranks it had before its evolutions (I-503)
    for (const x of lowerRanks(m, now.medalId, rows)) noteAlbumSeen(x);
    // the price is the one of the present rank, not of the Medal as first obtained (I-503)
    gain += rows.get(now.medalId)?.sell || 0;
    points += rows.get(now.medalId)?.sellTicket || 0;
    jewels += rows.get(now.medalId)?.sellJewel || 0;
    copies.delete(m.userMedalId);
    return false;
  });
  // medaglie iniziali (1-3, startingInventory): non stanno in player.medals, si segnano
  // rimosse come dopo un Level Up (banco v33: Goofy venduto restava, +90 invece di 180)
  for (const m of startingInventory().medals) {
    if (!copies.has(m.userMedalId)) continue;
    const id = stSold[m.userMedalId]?.medalId || m.medalId;
    gain += rows.get(id)?.sell || 0;
    points += rows.get(id)?.sellTicket || 0;
    jewels += rows.get(id)?.sellJewel || 0;
    setMedalState(m.userMedalId, { removed: true });
  }
  player.money = (player.money || 0) + gain;
  // Sell Medals worth Jewels (medal.sellJewel: Riku & Moogle 6* 90296, 500 each, medal-restored.js)
  if (jewels) player.freeStone = (player.freeStone || 0) + jewels;
  // Draw Points (sellTicket = Tier of the Attack Medals of Tier >= 2, make-sell-ticket.js): only once the Story has reached
  // the first Draw Points Deal (the Sell screen still shows the master's number before)
  const dpOpen = drawPointsUnlocked();
  if (points && dpOpen) player.drawPoints = (player.drawPoints || 0) + points;
  savePlayer();
  console.log(`  [vendita] medaglie ${[...sold.keys()].join(',') || '(nessun id nel corpo)'}: +${gain} munny${jewels ? `, +${jewels} jewel` : ''}`
    + `${points ? (dpOpen ? `, +${points} Draw Points` : `, ${points} Draw Points not given (Story before the Draw Points Deal)`) : ''}`);
  // risposta dell'azione 51: userData.userPoint, poi
  // userSkills, userMedals, infine sellUserMedalIds;
  // senza i tre in radice «200 ERROR :51»
  const now = serverTime();
  const after = stackedMedalList();
  const left = new Set(after.map((m) => m.userMedalId));
  const medalsAfter = after.map((m) => userMedalElement(m, now));
  send(res, 200, {
    ret: ret(),
    userData: { userPoint: userPointData(now) },
    userSkills: userSkillsData(now),
    userMedals: snap ? medalsAfter.filter((e) => snap.userMedals.get(e.userMedalId) !== JSON.stringify(e)) : medalsAfter,
    // solo le celle sparite (una pila con copie rimaste resta)
    sellUserMedalIds: goneCellIds(cellsBefore, [...sold.keys()]).filter((id) => !left.has(id)),
  });
}

// POST /user/medal/lock (azione 46), corpo visto sul banco:
// {"userMedalIds":[110],"isLocks":[1], ...}. Lo stato va in player.medalLocks (anche per
// le medaglie iniziali 1-3, che non sono in player.medals) e torna nel campo lock di
// userMedals. Risposta: userMedals, deleteUserMedalIds,
// poi isSubslotUpdate (intero letto come flag != 0): senza, «200 ERROR :46».
function respondMedalLock(res, body) {
  const ids = Array.isArray(body?.userMedalIds) ? body.userMedalIds : [];
  player.medalLocks = player.medalLocks || {};
  // I-385: the id of a stack cell stands for every copy in it. Locking only the head copy split the stack (locked x1 + a new
  // unlocked cell of the rest) and the client kept the old cell too (duplicated stacks, other copies shown locked). Lock or unlock
  // every copy; cells that vanish (merged into another stack of the same medal) go in deleteUserMedalIds.
  const cells = new Map(stackedMedalList().map((c) => [c.userMedalId, c.copies]));
  const beforeIds = [...cells.keys()];
  const now = serverTime();
  const snap = inventorySnapshot(now); // I-386: only the cells this lock touched (the whole list took the client ~10 s)
  ids.forEach((id, i) => {
    for (const copy of cells.get(Number(id)) || [Number(id)]) {
      if (Number(body.isLocks?.[i])) player.medalLocks[copy] = 1;
      else delete player.medalLocks[copy];
    }
  });
  savePlayer();
  console.log(`  [lucchetto] ${ids.map((id, i) => `${id}=${Number(body.isLocks?.[i]) ? 1 : 0}`).join(',')}`);
  send(res, 200, { ret: ret(), userMedals: inventoryDelta(now, snap).userMedals, deleteUserMedalIds: goneCellIds(beforeIds),
    isSubslotUpdate: 0 });
}

function respondUserMedal(res) {
  // GET /user/medal (azione 15)
  send(res, 200, { ret: ret(), userMedals: userMedalsData(serverTime()) });
}

// medaglie del deck: player.deck (0 = slot vuoto) dopo Unequip, altrimenti quelle iniziali
function deckMedalIds() {
  return player.deck || startingInventory().medals.map((m) => m.userMedalId);
}

// Slot vuoti in battaglia: il client fa un turno per voce di deckMedals e non salta mai:
// uno 0 diventa una medaglia finta (master 1, Paperino blu) che attacca; i negativi fanno
// rifiutare tutto userDecks. Vedi stage_gen\deck_empty_slot e sentKeybladeDeck(id, compact).

// POST /user/medal/remove (azione 237, Unequip dal dettaglio), corpo visto sul banco:
// {"removeUserMedalId":2}. Lo slot del deck torna vuoto (0). Risposta:
// userKeyblades, userDecks, petSubslots,
// subslotMaxNum + userKeybladeSubslots.
// GET /user/medal/preremove (236) removeDecks (I-038): {userKeybladeId, userDeckId, slotNumber 1-based, isRemovePetBaseSlot} for every
// normal deck holding the medal, among the decks the client holds (userDecksData); the deck's pet 6th slot: slotNumber 6, flag 1
function deckRemovals(userMedalId) {
  const id = Number(userMedalId), out = [];
  if (!(id > 0)) return out;
  for (const d of userDecksData()) {
    (d.deckMedals || []).forEach((x, i) => { if (Number(x) === id) out.push({ userKeybladeId: d.userKeybladeId, userDeckId: d.userDeckId, slotNumber: i + 1, isRemovePetBaseSlot: 0 }); });
    if (Number(d.petBaseSlotMedal) === id) out.push({ userKeybladeId: d.userKeybladeId, userDeckId: d.userDeckId, slotNumber: 6, isRemovePetBaseSlot: 1 });
  }
  return out;
}
function respondMedalRemove(res, body) {
  const id = Number(body?.removeUserMedalId);
  player.deck = deckMedalIds().map((x) => (x === id ? 0 : x));
  // anche dai deck degli altri keyblade (il corpo non dice quale: la si toglie da tutti)
  for (const d of Object.values(player.keybladeDecks || {})) d.forEach((x, i) => { if (x === id) d[i] = 0; });
  for (const set of Object.values(player.keybladeDeckSets || {})) for (const n of [2, 3]) (set[n] || []).forEach((x, i) => { if (x === id) set[n][i] = 0; });
  if (PET_ENABLED) pet().onMedalRemoved(id); // Gear del pet e 6° slot dei deck
  kbEvo().removeMedal(id); // I-038: the Keyblade sub-slots too
  try { pvp().removeMedal(id); } catch (e) { console.log(`  [unequip] pvp: ${e.message}`); } // I-038: PvP setups and pet slots
  savePlayer();
  console.log(`  [unequip] ${id}: deck ${player.deck.join(',')}`);
  send(res, 200, {
    ret: ret(),
    userKeyblades: userKeybladesData(),
    userDecks: userDecksData(),
    // array (il primo elemento sarebbe letto come petSubslot): con un
    // elemento il client lo copia nel pet della sessione anche se il pet non esiste
    // (crash, I-005): il pet lo crea solo l'azione 170 (/pet/profile),
    // che il client chiede all'avvio solo con isPet 1. Quindi l'elemento solo con KHUX_PET=1.
    petSubslots: petOn() ? [pet().petSubslotData()] : [],
    subslotMaxNum: kbEvo().subslotMaxNum(), userKeybladeSubslots: userKeybladeSubslotsData(),
  });
}

// Keyblade posseduti. Starlight (initItem categoria 13) e' userKeybladeId 1, con il deck
// player.deck; gli altri arrivano come premio di tipo 13 (grantItem: es. Treasure Trove 2000
// dalla Quest 14, stage 1110) e stanno in player.keyblades [{userKeybladeId, keybladeId,
// getDatetime, burst}], con il deck in player.keybladeDecks[userKeybladeId] (0 = slot vuoto,
// come player.deck). Ogni keyblade ha userDeckId e userKeybladeSubslotId uguali al suo
// userKeybladeId. Preferito (isFavorite, Profilo): player.favoriteKeybladeId, di default 1.
function ownedKeyblades() {
  return [
    { userKeybladeId: USER_KEYBLADE_ID, keybladeId: kbEvo().starlightKeybladeId(startingInventory().keybladeId), burst: player.keybladeBurst || 0,
      getDatetime: realNow() },
    ...(player.keyblades || []).map((k) => ({ ...k, burst: k.burst || 0 })),
  ];
}

// 3 deck per keyblade (update 1.1.2 del 01/09/2016: «Save 3 decks per Keyblade», con almeno un keyblade a +20; pulsanti
// 1/2/3 di StartDeckEdit2_Panel_KB_ver230 e DeckEdit_SubChange_Ver131). Il client conta i deck di un keyblade dagli
// userDecks con il suo userKeybladeId, nell'ordine dell'array: il deck attivo e' userKeyblades[].userDeckId
// e i pulsanti cambiano quello, salvato con l'azione 45 (ricerca 20-10,
// D:\Progetto_Restauro_KH_UX	mp\deckset\RESEARCH.md). Deck 1 = userDeckId = userKeybladeId (player.deck /
// player.keybladeDecks, come prima), deck 2 e 3 = n x 1.000.000 + userKeybladeId in player.keybladeDeckSets[kb] =
// {active, 2: [...], 3: [...]}; il 6° slot del pet per deck (petBaseSlots per userDeckId).
const DECK_ID_STEP = 1000000;
const deckIdOf = (kb, n) => (n === 1 ? kb : n * DECK_ID_STEP + kb);
const deckOfId = (id) => ({ kb: id % DECK_ID_STEP, n: Math.floor(id / DECK_ID_STEP) || 1 });
function multiDecksUnlocked() {
  const rows = masterDerived('keyblade', 'byId', (r) => new Map(r.map((x) => [x.keybladeId, x])));
  return ownedKeyblades().some((k) => (rows.get(k.keybladeId)?.lv || 0) >= 20);
}
const activeDeck = (kb) => (multiDecksUnlocked() && [2, 3].includes(player.keybladeDeckSets?.[kb]?.active) ? player.keybladeDeckSets[kb].active : 1);
function deckMedalsOf(kb, n) {
  if (n !== 1) return player.keybladeDeckSets?.[kb]?.[n] || [];
  if (kb === USER_KEYBLADE_ID) return deckMedalIds();
  return (player.keybladeDecks || {})[kb] || [];
}
function keybladeDeckIds(userKeybladeId) {
  return deckMedalsOf(userKeybladeId, activeDeck(userKeybladeId));
}

// deckMedals da mandare: le medaglie non piu' possedute (vendute, usate come materiale) diventano
// 0, perche' un id sconosciuto il client lo cerca e non lo trova. Il client usa la lunghezza di
// deckMedals come numero di slot: Optimize
// riempie solo quelli, e il client segna il deck come cambiato (quindi lo manda in
// /user/keyblade/update/170516) confrontando solo quelle voci. Quindi fuori dalla battaglia il
// deck va completo, con uno 0 per ogni slot vuoto fino agli slot sbloccati (validConsist della
// riga keyblade): con il deck compatto Optimize riempiva solo gli slot gia' pieni (banco 12
// ottobre, Treasure Trove 2/5, I-075). compact = senza gli 0, solo per /stage/start (in
// battaglia uno 0 diventa una medaglia finta, vedi sopra deckMedalIds); un deck tutto vuoto resta
// a zeri anche li'.
function keybladeSlotCount(userKeybladeId) {
  const k = ownedKeyblades().find((x) => x.userKeybladeId === userKeybladeId);
  return Math.min(5, masterRows('keyblade').find((r) => r.keybladeId === k?.keybladeId)?.validConsist || 3);
}

function sentKeybladeDeck(userKeybladeId, compact = false, n = activeDeck(userKeybladeId)) {
  const owned = new Set(userMedalList().map((m) => m.userMedalId));
  const ids = deckMedalsOf(userKeybladeId, n).slice(0, 5).map((id) => (id > 0 && owned.has(id) ? id : 0));
  const filled = ids.filter((id) => id > 0);
  if (compact && filled.length) return filled;
  const slots = keybladeSlotCount(userKeybladeId);
  while (ids.length < slots) ids.push(0);
  while (ids.length > slots && ids[ids.length - 1] === 0) ids.pop();
  return ids;
}

function keybladeDeckStats(userKeybladeId) {
  if (userKeybladeId === USER_KEYBLADE_ID && activeDeck(userKeybladeId) === 1) return deckStats();
  const medals = masterRows('medal');
  const byId = new Map(userMedalList().map((m) => [m.userMedalId, m]));
  let attack = 0;
  let defense = 0;
  for (const id of sentKeybladeDeck(userKeybladeId)) {
    const m = byId.get(id), row = m && medals.find((r) => r.medalId === m.medalId);
    if (row) { const s = medalLevel.statsAt(row, m.level); attack += s.attack; defense += s.defense; }
  }
  return { attack, defense };
}

function favoriteKeybladeId() {
  const fav = player.favoriteKeybladeId;
  return ownedKeyblades().some((k) => k.userKeybladeId === fav) ? fav : USER_KEYBLADE_ID;
}

function favoriteKeyblade() {
  return ownedKeyblades().find((k) => k.userKeybladeId === favoriteKeybladeId());
}

// Premio di tipo 13 (keyblade): un keyblade per serie (category della tabella keyblade: le
// evoluzioni +N hanno la stessa), una copia gia' posseduta non si duplica.
function grantKeyblade(keybladeId) {
  const row = masterRows('keyblade').find((r) => r.keybladeId === keybladeId);
  if (!row) { console.log(`  [keyblade] ${keybladeId} assente dalla tabella keyblade`); return; }
  const cat = (id) => masterRows('keyblade').find((r) => r.keybladeId === id)?.category;
  if (ownedKeyblades().some((k) => cat(k.keybladeId) === row.category)) {
    console.log(`  [keyblade] ${row.name} (${keybladeId}) gia' posseduto`);
    return;
  }
  player.keyblades = player.keyblades || [];
  const userKeybladeId = Math.max(...ownedKeyblades().map((k) => k.userKeybladeId)) + 1;
  player.keyblades.push({ userKeybladeId, keybladeId, getDatetime: realNow(), burst: 0 });
  console.log(`  [keyblade] ottenuto ${row.name} (${keybladeId}): userKeybladeId ${userKeybladeId}`);
}

// Gauge degli attacchi speciali salvata nel keyblade usato (userKeybladeId di /stage/start)
function setKeybladeBurst(v) {
  const k = (player.keyblades || []).find((x) => x.userKeybladeId === player.currentUserKeybladeId);
  if (k) k.burst = v;
  else player.keybladeBurst = v;
}

// userKeyblades[], elemento (deckMedals: al massimo 5 uint64).
// totalAttack/totalDefense = somma del deck, come userPoint.attack/defense. category =
// quella della tabella keyblade (Starlight 1, Treasure Trove 201, ...).
function userKeybladeData(k, subslotIx) {
  const { attack, defense } = keybladeDeckStats(k.userKeybladeId);
  return {
    userKeybladeId: k.userKeybladeId, // uint64
    userDeckId: deckIdOf(k.userKeybladeId, activeDeck(k.userKeybladeId)), // uint64: il deck attivo
    userKeybladeSubslotId: k.userKeybladeId, // uint64 (vedi /keyblade/subslot)
    category: masterRows('keyblade').find((r) => r.keybladeId === k.keybladeId)?.category ?? 1,
    keybladeId: k.keybladeId,
    deckMedals: sentKeybladeDeck(k.userKeybladeId),
    // isFavorite: il Profilo mostra il keyblade preferito; senza
    // nessun preferito la riga del keyblade resta nulla (crash)
    burst: k.burst, totalAttack: attack, totalDefense: defense,
    isFavorite: k.userKeybladeId === favoriteKeybladeId() ? 1 : 0,
    skillUpperTotalHp: 0, skillUpperTotalBurst: 0, skillUpperTotalAttack: 0,
    skillUpperTotalDefence: 0, subslotRate: kbEvo().keybladeSubslotRate(k, subslotIx), // uint: the Subslot bonus added to every slot (I-475)
    getDatetime: outTime(k.getDatetime, serverTime()),
  };
}

function userKeybladesData() {
  const ix = kbEvo().subslotIndex(); // once for the whole list
  return ownedKeyblades().map((k) => userKeybladeData(k, ix));
}

function respondUserKeyblade(res) {
  // GET /user/keyblade (azione 11)
  send(res, 200, { ret: ret(), userKeyblades: userKeybladesData() });
}

// userDecks[], elemento: un deck per keyblade.
// petBaseSlotMedal (uint64, obbligatorio) = il 6° slot, quello del pet: 0 se
// KHUX_PET e' spento o lo slot e' vuoto (server/pet.js)
function userDecksData(compact = false) {
  const ownedMedals = new Set(userMedalList().map((m) => m.userMedalId));
  const ns = multiDecksUnlocked() ? [1, 2, 3] : [1];
  return ownedKeyblades().flatMap((k) => ns.map((n) => ({
    userDeckId: deckIdOf(k.userKeybladeId, n), userKeybladeId: k.userKeybladeId, // uint64
    deckMedals: sentKeybladeDeck(k.userKeybladeId, compact, n),
    petBaseSlotMedal: !petOn() ? 0 : petBaseSlotMedal(player, deckIdOf(k.userKeybladeId, n), ownedMedals),
  })));
}

// POST /user/keyblade/update/170516 (azione 45): il client salva i deck e il preferito.
// Corpo: userKeyblades [{userKeybladeId, userDeckId, isFavorite}] e
// userDecks [{userDeckId, medals (userMedalId[]), petBaseSlotMedal}]. Risposta: userKeyblades
// e userDecks, gli elenchi completi.
function respondKeybladeUpdate(res, body) {
  const owned = new Set(ownedKeyblades().map((k) => k.userKeybladeId));
  const multi = multiDecksUnlocked();
  for (const k of body?.userKeyblades || []) {
    const id = Number(k.userKeybladeId);
    if (owned.has(id) && Number(k.isFavorite)) player.favoriteKeybladeId = id;
    // deck attivo (pulsanti 1/2/3)
    const { kb, n } = deckOfId(Number(k.userDeckId) || id);
    if (owned.has(id) && kb === id && (n === 1 || (multi && n <= 3)) && n !== activeDeck(id)) {
      ((player.keybladeDeckSets ||= {})[id] ||= {}).active = n;
      console.log(`  [keyblade] ${id}: deck attivo ${n}`);
    }
  }
  for (const d of body?.userDecks || []) {
    const { kb: id, n } = deckOfId(Number(d.userDeckId)); // deck 1 = userKeybladeId, 2/3 = n x 1.000.000 + id
    if (!owned.has(id) || !Array.isArray(d.medals) || n > 3 || (n > 1 && !multi)) continue;
    const medals = d.medals.map(Number).slice(0, 5);
    if (n > 1) ((player.keybladeDeckSets ||= {})[id] ||= {})[n] = medals;
    else if (id === USER_KEYBLADE_ID) player.deck = medals;
    else (player.keybladeDecks = player.keybladeDecks || {})[id] = medals;
    if (petOn()) setPetBaseSlotMedal(player, deckIdOf(id, n), d.petBaseSlotMedal); // 6° slot (solo con KHUX_PET=1)
    console.log(`  [keyblade] deck ${id}/${n}: ${medals.join(',')}` + (PET_ENABLED ? ` + pet ${d.petBaseSlotMedal || 0}` : ''));
  }
  savePlayer();
  send(res, 200, { ret: ret(), userKeyblades: userKeybladesData(), userDecks: userDecksData() });
}

// GET /keyblade/subslot: subslotMaxNum (uint) e userKeybladeSubslots[]
// (elemento: keybladeSubslotId uint64, subslotRate uint,
// subslots[] = {slotNumber 1..subslotMaxNum, userMedalId uint64}). Ogni
// keyblade deve avere il suo subslot (userKeybladeSubslotId), anche senza slot: la
// schermata Equipment lo cerca e, se manca, va in
// crash.
function userKeybladeSubslotsData() {
  return kbEvo().userKeybladeSubslotsData(); // server/keyblade-evo.js
}

function respondKeybladeSubslot(res) {
  send(res, 200, { ret: ret(), subslotMaxNum: kbEvo().subslotMaxNum(), userKeybladeSubslots: userKeybladeSubslotsData() });
}

function respondUserDeck(res) {
  // GET /user/deck (azione 12)
  send(res, 200, { ret: ret(), userDecks: userDecksData() });
}

// GET /stage/event (azione 109, tasto «Events» dell'elenco Story):
// events[] obbligatorio (elemento: stages[] come in
// /stage/160310, eventStageId int, showIcon int, bannerUrl string, eventType int, status int,
// endTime "YYYY-MM-DD HH:MM:SS"; poi newStageId int, isLock uint, complete int),
// highScoreRank uint obbligatorio; eventCategory int facoltativo (radice).
// Senza eventi il client mostra Txt_NoEvent. Per provare un evento: save/event.json con
// l'array events (forma in docs/notes/server.md).
// eventCategory 1 = scheda Special di Quests (banco 29-10): l'elenco del periodo della storia (server/special.js),
// dalla missione misc 122 (6) in poi; le altre categorie (2 = Events) leggono ancora save/event.json, per le prove.
function respondStageEvent(res, body) {
  if (Number(body?.eventCategory) === 1) return send(res, 200, { ret: ret(), events: specialEventsNow(), highScoreRank: 0 });
  let events = [];
  const evPath = path.join(path.dirname(SAVE_FILE), 'event.json');
  if (fs.existsSync(evPath)) {
    try { events = JSON.parse(fs.readFileSync(evPath, 'utf8')); } catch (e) { console.log('[event] event.json non valido:', e.message); }
  }
  // Events tab (events-tab-order.js, user 10-11, 25-11 and 26-11): the Game Catalog banner (else, with an older master, the Coliseum,
  // Raid and Event Catalog banners), kept raid, kept event, then the week's raids and event quests (routes-events.js).
  if (Number(body?.eventCategory) === 2) {
    events = [...eventsTabNow(), ...events];
  }
  // «Current: Nth» of the High Score quest view: the shown rank of the HSC listed (routes-hsc.js), 0 without one
  let highScoreRank = 0;
  if (Number(body?.eventCategory) === 2) { try { highScoreRank = hsc().listedRank(events); } catch (e) { console.log(`[hsc] highScoreRank: ${e.message}`); } }
  send(res, 200, { ret: ret(), events, highScoreRank });
}
// ---------------------------------------------------------------------------
// Scheda Special (docs/superpowers/specs/2026-10-30-special-tab-design.md)
// ---------------------------------------------------------------------------
// Indice delle quest Special (game_data/special.json, make-special.js): catalogo (banner 7000 con la quest di
// allenamento) e quest dei periodi. Letto una volta; senza file la scheda resta vuota (avviso una volta sola).
function specialIndex() {
  if (specialMemo) return specialMemo;
  try {
    specialMemo = JSON.parse(fs.readFileSync(SPECIAL_FILE, 'utf8'));
    if (!Array.isArray(specialMemo.entries)) specialMemo.entries = [];
  } catch (e) {
    console.warn(`[special] ${SPECIAL_FILE} assente o non valido (${e.message}): scheda Special vuota`);
    specialMemo = { catalog: null, entries: [] };
  }
  return specialMemo;
}
const SPECIAL_FIRST = 970000, SPECIAL_LAST = 979999; // stageId delle quest Special (make-special.js)
const TRAINING_STAGE_ID = 970000; // Training Grounds (special.json catalog): solo i premi degli obiettivi, vedi respondStageClear
const isSpecialStage = (stageId) => Number(stageId) >= SPECIAL_FIRST && Number(stageId) <= SPECIAL_LAST;
// the Beginner mission counter of a Special quest clear (I-401): its family in game_data/special.json
const SPECIAL_MISSION_FAMILY = { SQ01: 'expSpecial', SQ07: 'kbSpecial' };
// user 11-12: from 2018-05-25 (Special period 3) the EXP Medals quests (SQ01) are gone; their successors count for 1011:
// «EXP & Evolve Medals: Power / Magic / Speed» (replacedBy of SQ01, and their VIP rows) and «Day of the Weekly Quest: Get EXP Medals!»
const SPECIAL_MISSION_KEYS = {
  'exp-evolve-power': 'expSpecial', 'exp-evolve-magic': 'expSpecial', 'exp-evolve-speed': 'expSpecial',
  'upgrade-vip-power': 'expSpecial', 'upgrade-vip-magic': 'expSpecial', 'upgrade-vip-speed': 'expSpecial', 'dwq-exp': 'expSpecial',
};
function specialMissionCounter(stageId) {
  const id = Number(stageId);
  const e = (specialIndex().entries || []).find((x) => (x.stageIds || []).includes(id));
  return e ? SPECIAL_MISSION_FAMILY[e.family] || SPECIAL_MISSION_KEYS[e.key] || null : null;
}
// user 11-12: no Keyblade Materials quest (SQ07) exists from Special period 3 (2018-05-25) on: Beginner 1012 counts as done there
const KB_SPECIAL_GONE_PERIOD = 3;
function kbSpecialGone() {
  try { return special.periodOf(storyCtx().shopFrom) >= KB_SPECIAL_GONE_PERIOD; } catch { return false; }
}
// la scheda si apre con la missione di storia misc 122 (6), come il pulsante del client
const specialUnlocked = () => stageNumber(lastStoryStageId()) >= miscValue(122, 6);

// Daily Cid (resetGroup): quando tutte le quest del gruppo hanno i 3 obiettivi se ne segna la settimana
// (player.special.resetDone[gruppo]); dalla settimana dopo (special.resetDue, con l'indice intero come gruppo) gli
// obiettivi del gruppo si azzerano e player.special.cidReset = settimana dell'azzeramento (unico gruppo: «cid»)
function specialResetCheck(realMs) {
  const index = specialIndex(), week = clock.weekIndex(realMs);
  const groups = [...new Map(index.entries.filter((en) => en.resetGroup).map((en) => [en.resetGroup, en])).values()];
  if (!groups.length) return;
  const sp = (player.special ||= {}), marks = (sp.resetDone ||= {});
  player.clearMissions ||= {};
  let changed = false;
  for (const en of groups) {
    const g = en.resetGroup;
    if (marks[g] === undefined && special.resetDue(en, player.clearMissions, -Infinity, week, index)) { marks[g] = week; changed = true; }
    if (marks[g] !== undefined && special.resetDue(en, player.clearMissions, marks[g], week, index)) {
      for (const m of index.entries.filter((x) => x.resetGroup === g)) for (const id of m.stageIds) delete player.clearMissions[id];
      delete marks[g];
      sp.cidReset = week;
      changed = true;
      console.log(`[special] gruppo ${g}: obiettivi azzerati (settimana ${week})`);
    }
  }
  if (changed) savePlayer();
}

// ctx di special.specialEvents: periodo dalla settimana dello Shop della storia (storyCtx().shopFrom), giorno di gioco,
// VIP delle Weekly Missions, quest fissata, scadenze in ora finta, stato degli stage come nell'elenco della storia
function specialCtx(realMs = realNow()) {
  specialResetCheck(realMs);
  const story = storyCtx(), scores = player.stageScores || {};
  return {
    period: special.periodOf(story.shopFrom), weekday: special.weekdayOf(realMs), vip: vipActive(realMs),
    pinnedKey: player.special?.pinned || '', shopFrom: story.shopFrom, shopTo: story.shopTo,
    nowStr: serverTimeAt(realMs), dayEndStr: serverTimeAt(clock.dayEnd(realMs)), weekEndStr: serverTimeAt(clock.weekEnd(realMs)),
    imgBase: WEB_BASE,
    stageState: (id) => ({ score: scores[id] || 0, playStatus: id in scores ? STAGE_CLEARED : 0, clearMissionIds: stageClearMissions(id) }),
    // obiettivi della riga del master (validSubmission, al piu' 3): complete = corona a destra del banner (31-10)
    objectiveCount: (id) => stageRowOf(id)?.validSubmission ?? 3,
  };
}
// events[] della scheda Special: vuoto prima della missione 6 o senza indice
function specialEventsNow(realMs = realNow()) {
  const index = specialIndex();
  if (!index.catalog || !specialUnlocked()) return [];
  const list = special.specialEvents(index, specialCtx(realMs));
  // with the Game Catalog banner in the Events tab (user 26-11) the Special and Avatar Board Catalog banners are not listed: their
  // catalogues are reached from its hub page
  if (gameCatalogOn()) return list.filter((e) => e.eventStageId !== index.catalog.evStageId);
  // the Avatar Board Catalog banner (Events Part 7 Task 5b) right after the Special Catalog banner; a failure never breaks the tab
  try { return eventRoutes().withAvatarCatalog(list); } catch (e) { console.log(`[event] avatar catalog banner: ${e.message}`); return list; }
}
const avatarCatalogBannerId = () => { try { return eventRoutes().avatarCatalogId(); } catch { return null; } };
// «Progress» of the Special and Events tabs (I-037; bench 25-11: Events counted only the raid quests and both left out the
// catalog banners): the objectives done / due of every quest the tab lists now and does not lock (isLock 1), the catalog
// banners included (their shared Training Grounds once: a Set of stage ids). A quest is worth min(3, validSubmission)
// objectives, 1 (cleared or not) when it has none, as the crown (special.stageDone). No quest: 0/1 as before.
function tabAchievement(list) {
  const ids = new Set((list || []).filter((e) => e.isLock !== 1).flatMap((e) => (e.stages || []).map((s) => s.stageId)));
  if (!ids.size) return ACHIEVEMENT_EMPTY;
  const done = player.clearMissions || {};
  let numerator = 0, denominator = 0;
  for (const id of ids) {
    const n = Math.min(3, stageRowOf(id)?.validSubmission ?? 3);
    if (n <= 0) { denominator += 1; numerator += id in (player.stageScores || {}) ? 1 : 0; continue; }
    denominator += n;
    numerator += new Set((done[id] || []).filter((m) => m >= 1 && m <= n)).size;
  }
  return { numerator, denominator };
}
const specialAchievement = (realMs = realNow()) => tabAchievement(specialEventsNow(realMs));
// Events: the catalog banners, the raids and the event cards (kept one included), as the Events tab lists them
const eventAchievement = (realMs = realNow()) => tabAchievement(eventsTabNow(realMs));
// GET /web/special/img/<eventStageId>.png e <id>-kept.png (banner della quest fissata): immagini 640x140 di
// game_data/special_img, 404 se mancano. /web/special/quest/<id> (e il vecchio /detail/<id>): pagina della quest (dal catalogo con
// ?from=catalog: barra BACK); /web/special/icon/<chiave>.png: icone di chip e pill (SPECIAL_ICON_KEYS)
// quest della storia che apre una voce «later» del catalogo (special.unlockQuest sulle righe story del catalogo dello Shop)
const specialUnlockQuest = (en) => special.unlockQuest(gachaCatalog().story, en, special.PERIODS);
// PROGRESS filter of the Special and Raid catalogues (user 03-11): a quest is done with the crown rule (special.stageDone:
// objectives 1..min(3, validSubmission) in clearMissions, none = cleared). The pages get only this yes / no per stage.
const catalogStageDone = (id) => special.stageDone({ clearMissionIds: stageClearMissions(id), playStatus: id in (player.stageScores || {}) ? STAGE_CLEARED : 0 },
  stageRowOf(id)?.validSubmission ?? 3);
function respondSpecialWeb(res, url) {
  const p = url.split('?')[0];
  const notFound = () => { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); res.end(b); };
  const page = (html) => { const b = Buffer.from(withPhone(html), 'utf8'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (p === '/web/special/catalog') {
    // no Avatar Board Catalog block at the top (user 23-11: it is reached from its own banner in the Special tab)
    return page(withHubBack(specialPages.catalogPage(specialIndex(), { ...specialCtx(), names: specialPages.buildNames(masterRows), unlockQuestOf: specialUnlockQuest, stageDone: catalogStageDone }))); // names: search box (drop and objective rewards)
  }
  const det = /^\/web\/special\/(?:quest|detail)\/(\d+)$/i.exec(p); // round 13: /quest/<id>; /detail/<id> (vecchi link) e' la stessa pagina
  if (det) {
    const fromCatalog = new URLSearchParams(url.split('?')[1] || '').get('from') === 'catalog';
    const html = specialPages.detailPage(specialIndex(), Number(det[1]), { ...specialCtx(), names: specialPages.buildNames(masterRows), unlockQuestOf: specialUnlockQuest, fromCatalog });
    return html ? page(html) : notFound();
  }
  const ic = /^\/web\/special\/icon\/([a-z]+)\.png$/.exec(p);
  if (ic) {
    const file = specialPages.SPECIAL_ICON_KEYS.includes(ic[1]) && path.join(SPECIAL_ICONS, `${ic[1]}.png`);
    if (!file || !fs.existsSync(file)) return notFound();
    const b = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length, 'Cache-Control': 'public, max-age=3600' });
    return res.end(b);
  }
  const img = /^\/web\/special\/img\/(?:v\d+\/)?(\d+)(-kept)?\.png$/i.exec(p);
  if (!img) return notFound();
  const file = path.join(SPECIAL_IMG, `${Number(img[1])}${img[2] ? '-kept' : ''}.png`);
  if (!fs.existsSync(file)) return notFound();
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
  return res.end(b);
}

// POST /web/special/pin/<eventStageId> e /web/special/unpin (spec Special 6), dai pulsanti del catalogo. Fissa solo le
// quest di periodi passati, o settimane di campagna gia' finite nella storia (special.pinnable con shopFrom); una alla volta (player.special.pinned = chiave). Risposta JSON {ok, why?}.
function respondSpecialPost(res, url) {
  const p = url.split('?')[0];
  const json = (code, o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length }); res.end(b); };
  if (/^\/web\/special\/unpin$/i.test(p)) {
    if (player.special) delete player.special.pinned;
    savePlayer();
    return json(200, { ok: true });
  }
  const m = /^\/web\/special\/pin\/(\d+)$/i.exec(p);
  if (!m) return json(404, { ok: false, why: 'unknown route' });
  const en = specialIndex().entries.find((x) => x.evStageId === Number(m[1]));
  if (!en) return json(404, { ok: false, why: 'unknown quest' });
  const sc = storyCtx(), can = special.pinnable(en, special.periodOf(sc.shopFrom), { shopFrom: sc.shopFrom });
  if (!can.ok) return json(409, { ok: false, why: can.why });
  (player.special ||= {}).pinned = en.key;
  savePlayer();
  return json(200, { ok: true });
}

// game_data/raids.json + raid_models.json (make-raid.js, not versioned). Read once; without them the raid routes answer
// empty, with one warning.
function raidIndex() {
  if (raidMemo) return raidMemo;
  try {
    raidMemo = { ...JSON.parse(fs.readFileSync(RAID_INDEX, 'utf8')), models: JSON.parse(fs.readFileSync(RAID_MODELS, 'utf8')) };
    if (!Array.isArray(raidMemo.entries)) raidMemo.entries = [];
  } catch (e) {
    console.warn(`[raid] ${RAID_INDEX} or ${RAID_MODELS} absent or not valid (${e.message}): no raids`);
    raidMemo = { entries: [], models: {} };
  }
  return raidMemo;
}
// A raid reports Lux, Munny and EXP as a stage does; the fight's keyblade keeps the gauge. luxFactor: 2 in bonus time
// (routes-raid.js luxFactorAt), the Lux the player gets and the getLux of the answer.
function raidBattlePoints(getPoint, burst, luxFactor = 1) {
  player.money = (player.money || 0) + (Number(getPoint?.money) || 0);
  const lux = Math.round((Number(getPoint?.lux) || 0) * luxFactor);
  addBattleLux(lux);
  missionCount('lux', lux);
  weeklyLux(lux);
  grantDeckSkillExp(Number(getPoint?.exp));
  if (typeof burst === 'number') setKeybladeBurst(burst);
  return lux;
}
function grantRaidItem(item) {
  const before = (player.medals || []).length;
  grantItem(item.type, item.id, item.num);
  if (item.type === 3 && item.skillId) giveSkill((player.medals || []).slice(before), item.skillId, item.skillLv);
}
// game_data/events.json (make-events.js). Read once; without it the Events tab lists only the raids, with one warning. The entries
// with avatar boards (Events Part 7 Task 5) are joined with game_data/avatar_boards.json (avatar-boards.js catalogIndex: served
// boards, prices, held reasons), again whenever that file changes
var eventJoined = null; // var: eventIndex can run before this line
function eventIndex() {
  const raw = eventIndexRaw(), doc = avatarBoardDoc();
  if (!eventJoined || eventJoined.raw !== raw || eventJoined.doc !== doc) eventJoined = { raw, doc, index: avatarBoardsMod.catalogIndex(raw, doc) };
  return eventJoined.index;
}
function eventIndexRaw() {
  if (eventMemo) return eventMemo;
  try {
    eventMemo = JSON.parse(fs.readFileSync(EVENT_INDEX, 'utf8'));
    if (!Array.isArray(eventMemo.entries)) eventMemo.entries = [];
  } catch (e) {
    console.warn(`[event] ${EVENT_INDEX} absent or not valid (${e.message}): no event quests`);
    eventMemo = { entries: [] };
  }
  return eventMemo;
}
var eventRoutesMemo = null; // var: respondStageClear and poiStageId can run before this line
function eventRoutes() {
  return eventRoutesMemo ??= routesEvents({
    player, savePlayer, masterRows, eventIndex, realNow, serverTimeAt, clock, webBase: WEB_BASE,
    // the Shop week of the story, as the raids (event-calendar.js)
    storyWeek: () => { const c = storyCtx(); return { shopFrom: c.shopFrom, shopTo: c.shopTo }; },
    stageState: (id) => ({ score: player.stageScores?.[id] || 0, playStatus: id in (player.stageScores || {}) ? STAGE_CLEARED : 0, clearMissionIds: stageClearMissions(id) }),
    grantItem, grantObjective: grantObjectiveReward,
    addEventCoins: (setKey, n) => eventBoards().addCoins(setKey, n), // Event Coins (type 15) into the entry's board set
    // a Spirit part (33) with the pet off is kept in player.pendingRewards, paid at a later login with the pet on (payPending)
    canPay: (type) => type !== 33 || PET_ENABLED,
    // the community-goal bonus of an event (routes-events.js, user rule 10-11-2026): into the Presents, once per event
    addPresent: (type, id, num, comment) => addPresent(type, id, num, comment),
    // a built Booster (type 34, Events Part 6): once per quest objective or first-clear item, ever (boosters.js)
    grantBooster: (emblemId, from) => playerBoosters().grant(emblemId, from),
    // the avatar board listing's decision for this player (Avatar Board Catalog status, Part 7 Task 5 fix round 2)
    avatarBoardState: (id) => avatarBoards().listState(player, id, avatarCtx(), null),
    // a kept board entry: its boards join avatarBoardsSent silently, never one popup per board (Task 5b, Task 6 bench)
    markBoardsSent: (kept) => avatarBoards().markKept(player, avatarCtx(), kept),
    // stages[].score of a High Score quest = its HSC best, not the Lux record (routes-hsc.js; null for any other quest)
    hscBest: (id) => hsc().bestOfStage(id),
  });
}
// High Score Challenges (Events Part 8 Task 5, server/routes-hsc.js): player.hsc, the score thresholds of the HSC entries
var hscMemo = null; // var: respondStageStart can run before this line
function hsc() {
  return hscMemo ??= routesHsc({ player, savePlayer, masterRows, realNow, serverTimeAt, clock, serverTime, send, ret,
    entryOfStage: (id) => eventRoutes().entryOfStage(id),
    listed: () => eventRoutes().events(),
    addPresent: (type, id, num, comment, skillId, skillLv) => addPresent(type, id, num, comment, skillId, undefined, skillLv),
    element: (score, rank) => hscElement(serverTime(), score, rank),
    log: (l) => console.log(l) });
}
// x3 [ex tres] (I-391, server/routes-xtres.js): player.lsi, the Classic Kingdom scores
var xtresMemo = null;
function xtres() {
  return xtresMemo ??= routesXtres({ player, savePlayer, masterRows, send, ret, serverTime, userObject, userDetailData, userAvatarData,
    communityUrl: `${SESSION_BASE.replace(/^https:/, 'http:')}${routesXtres.COMMUNITY_PAGE}`, // the WebView refuses our certificate (as /web/notices)
    helpDir: require('path').join(require('./local-paths').privateRoot(), 'xtres_help'), // archived text of the original «How to Play» pages (local, never versioned)
    addPresent: (type, id, num, comment) => addPresent(type, id, num, comment),
    log: (l) => console.log(l) });
}
// Swiftstriker Championships (I-352, server/routes-swift.js): player.swift, the time thresholds of the timeTrial entries
var swiftMemo = null; // var: respondStageClear can run before this line
function swift() {
  return swiftMemo ??= routesSwift({ player, entryOfStage: (id) => eventRoutes().entryOfStage(id),
    addPresent: (type, id, num, comment, skillId, skillLv) => addPresent(type, id, num, comment, skillId, undefined, skillLv),
    log: (l) => console.log(l) });
}
function hscStartScore(stageId) {
  if (!eventRoutes().isEventStage(stageId)) return 0;
  try { return hsc().startHighScore(stageId); } catch (e) { console.log(`[hsc] startHighScore ${stageId}: ${e.message}`); return 0; }
}
// the ranking element of the High Score parser (actions 135/136/179, bench 16-11): the full player record, not the Lux one:
// userData {user, userDetail}, userAvatar, rank int, userMedals[], userSkills[], userKeyblade {}, petBaseSlotMedal uint64,
// supportUserMedals[], supportUserSkills[], pet {petSubslot}, emblemIds[], then lux uint64 = the SCORE shown. A Lux-ranking row
// fails the whole parse («200 ERROR :135»)
function hscElement(now, score, rank) {
  const uk = userKeybladeData(favoriteKeyblade());
  const ids = new Set(uk.deckMedals.filter((id) => id > 0));
  const medals = userMedalList().filter((m) => ids.has(m.userMedalId));
  return {
    userData: { user: userObject(now), userDetail: userDetailData() }, userAvatar: userAvatarData(), rank,
    userMedals: medals.map((m) => userMedalElement(m, now)), userSkills: userSkillsData(now, medals), userKeyblade: uk,
    petBaseSlotMedal: 0, supportUserMedals: [], supportUserSkills: [], pet: { petSubslot: petSubslotNow() },
    emblemIds: activeEmblemIds(), lux: score,
  };
}
// Limited and level avatar boards (avatar-boards.js): game_data/avatar_boards.json, the story week of storyCtx(), the Lux level and
// the kept board entry (Avatar Board Catalog, Task 5b: player.avatarBoards.kept, a census id or an avatar entry key; an older save's
// BOARD entry in player.events.kept is read as it until migrateAvatarKeep moves it)
var avatarBoardsMemo = null; // var: userSphereData can run before this line
function avatarBoards() {
  return avatarBoardsMemo ??= avatarBoardsMod.avatarBoardRoutes({ index: avatarBoardIndex, master: masterRows, grantSphereReward, now: realNow, nextUserSphereId,
    log: (l) => console.log(l) });
}
function avatarCtx(realMs = realNow()) {
  const c = storyCtx();
  return { shopFrom: c.shopFrom, shopTo: c.shopTo, level: luxRankFor(player.lux), weekEnd: avatarBoardsMod.weekEndFake(clock, realMs) };
}
const avatarKept = () => eventRoutes().boardKept();
function migrateAvatarKeep() {
  try { if (player.created && eventRoutes().migrateKept()) console.log('[event] kept avatar board entry moved to the Avatar Board Catalog keep'); } catch (e) { console.log(`[event] migrateKept: ${e.message}`); }
}
// Event Coins and Event Boards (type 4, routes-event-boards.js): the sets of events.json boardSets, available while a feeder
// event is in the story week (eventRoutes().currentEntries) or is the kept one (Event Catalog)
var eventBoardsMemo = null; // var: grantItem and userPointData can run before this line
function eventBoards() {
  return eventBoardsMemo ??= eventBoardRoutes({
    player, master: masterRows, grantSphereReward, now: realNow, nextUserSphereId,
    events: { index: eventIndex, currentCensusIds: () => eventRoutes().currentEntries().map((e) => e.censusId), keptCensusId: () => eventRoutes().keptEntry()?.censusId || null },
  });
}
// userPoint.stageSpherePoint: an error here must never break GET /user (every userPoint key is required)
function eventCoinPoint() {
  try { return eventBoards().stagePoint(); } catch (e) { console.log(`[event boards] stagePoint: ${e.message}`); return 0; }
}
// PvE Coliseum (Coliseum Part 1 Task 3, server/routes-colosseum.js): player.colosseum, the season of the story clock or the kept one
var colosseumMemo = null; // var: userPointData, grantItem and stageResumptionData can run before this line
function colosseum() {
  return colosseumMemo ??= routesColosseum({
    player, savePlayer, masterRows, realNow, serverTime, serverTimeAt, clock, userPointData, userDetailData, stageResumptionData, inventoryBlocks, inventorySnapshot, userKeybladesData, send, ret,
    storyWeek: () => { const c = storyCtx(); return { storyQuest: c.storyQuest, shopFrom: c.shopFrom, shopTo: c.shopTo }; },
    // the Shop week of another real week (season end, routes-colosseum.js seasonBounds): the rotation of storyCtx, without its save
    shopFromAtWeek: (week) => gachaData.shopWindow(gachaCatalog(), stageNumber(lastStoryStageId()), week, (player.gacha || {}).rot).from,
    apNow: () => apState().ap, changeAp, campaignIds: () => servedCampaignIds(), campaignAp: (ap) => campaigns().colosseumAp(ap),
    battlePoints: (getPoint, burst) => raidBattlePoints(getPoint, burst),
    standings: weeklyBoard?.colosseum,
    onRoundsCleared: (n) => missionCount('colosseum', n), // 43 Beginner «Complete Coliseum round x 10» (I-401)
    beginBattle: (userKeybladeId) => { player.currentUserKeybladeId = Number(userKeybladeId) || USER_KEYBLADE_ID; },
    grantItem: grantRaidItem,
    addPresent: (r, text) => addPresent(r.type, r.id || 0, r.num, text, r.skillId || undefined, undefined, r.skillLv || undefined),
    // a reward medal that does not fit the medal storage goes to the Presents (as the raids and the Coliseum boards)
    medalCount: medalCells, medalCap: maxMedal,
    // ranking element (139/140/180): the client's full player-record parser (the one of the High Score ranking: userMedals, userSkills,
    // userKeyblade, petBaseSlotMedal, supportUser*, pet, emblemIds) + userColosseum + arrivalTime; with the short Lux record the
    // Ranking button answered «200 ERROR :139» (bench 25-11)
    element: (now, rank, userColosseum, arrivalTime) => ({ ...hscElement(now, player.lux || 0, rank), userColosseum, arrivalTime }),
    titleIds: () => player.titles || [],
    // the Coliseum Catalog banner's Training Grounds quest (as routes-raid.js) and the banner URLs
    stageState: (id) => ({ score: player.stageScores?.[id] || 0, playStatus: id in (player.stageScores || {}) ? STAGE_CLEARED : 0, clearMissionIds: stageClearMissions(id) }),
    webBase: WEB_BASE,
    log: (l) => console.log(l),
  });
}
// the Coliseum Catalog banner of the Events tab (routes-colosseum.js catalogEvents): an error here never breaks the Events tab
function colosseumCatalogEvents(realMs = realNow()) {
  try { return colosseum().catalogEvents(realMs); } catch (e) { console.log(`[colosseum] catalog banner: ${e.message}`); return []; }
}
// Game Catalog (user 26-11, make-game-catalog.js / game-catalog-pages.js): ONE catalogue banner, first in the Events tab, in place of
// the Coliseum / Raid / Event Catalog banners (Events) and the Special / Avatar Board Catalog banners (Special). Listed when the served
// master has its evStage row (an older master: the older banners as before); a tap opens the Training Grounds, Details the hub page.
const gameCatalogRow = () => masterRows('evStage').find((r) => r.eventStageId === makeGameCatalog.GAME_CATALOG_EV) || null;
const gameCatalogOn = () => { try { return !!gameCatalogRow(); } catch { return false; } };
function gameCatalogEvents(realMs = realNow()) {
  try {
    const ev = gameCatalogRow();
    if (!ev) return [];
    const ids = (ev.stageId || []).slice(0, ev.validStageId || 0).filter(Boolean);
    if (!ids.length) return [];
    const scores = player.stageScores || {};
    const stages = ids.map((stageId) => ({ stageId, useAp: Number(stageRowOf(stageId)?.useAp) || 0, score: scores[stageId] || 0,
      playStatus: stageId in scores ? STAGE_CLEARED : 0, clearMissionIds: stageClearMissions(stageId) || [] }));
    return [{ stages, eventStageId: ev.eventStageId, showIcon: 1, bannerUrl: `${WEB_BASE}${makeGameCatalog.bannerPath()}`, eventType: 0, status: 1,
      endTime: serverTimeAt(clock.weekEnd(realMs)), newStageId: 0, isLock: 0,
      // the crown right of the banner, as the other catalogue banners: every objective of the Training Grounds done
      complete: stages.every((x) => [1, 2, 3].every((m) => x.clearMissionIds.includes(m))) ? 1 : 0 }];
  } catch (e) { console.log(`[catalog] Game Catalog banner: ${e.message}`); return []; }
}
// the Events tab as /stage/event category 2 lists it (also the home banners and the tab's Progress)
const eventsTabNow = (realMs = realNow()) => eventsTabOrder(raid().events(realMs), eventRoutes().catalogEvents(), eventRoutes().events(realMs), colosseumCatalogEvents(realMs),
  gameCatalogEvents(realMs));
// a catalogue list page reached from the hub: its BACK bar to /web/catalog (only while the Game Catalog banner is served)
const withHubBack = (html) => (gameCatalogOn() ? gameCatalogPages.withHubBack(html) : html);
const countOf = (n, w, ws = `${w}s`) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? w : ws}`;
// the cards of the hub page (game-catalog-pages.js): one per catalogue, its banner, description, counts, kept item and coins; a
// catalogue whose data fails is left out (logged), never the whole page
// the «Kept now» list of the hub (user 26-11): the items kept now in the five hub catalogues, from the facts of the cards (keptId),
// each with its card, detail page and its catalogue's own Remove request; never the Shop's kept banner (user 26-11: the Banner
// Catalog is not a hub catalogue)
function gameCatalogKept(cards) {
  const by = Object.fromEntries(cards.map((c) => [c.key, c])), out = [];
  const add = (kind, fn) => { try { const k = fn(); if (k) out.push({ kind, ...k }); } catch (e) { console.log(`[catalog] kept ${kind}: ${e.message}`); } };
  const ev = (key) => (by[key] && by[key].keptId ? by[key] : null);
  add('colosseum', () => { const c = ev('colosseum'); return c && { catalog: 'Coliseum Catalog', name: c.kept, where: 'the Coliseum', remove: '/web/colosseum/unkeep',
    img: `/web/colosseum/img/v${routesColosseum.COLOSSEUM_IMG_VERSION}/${c.keptId}.png`, href: `/web/colosseum/season/${c.keptId}?from=catalog` }; });
  add('raid', () => { const c = ev('raid'); return c && { catalog: 'Raid Catalog', name: c.kept, where: 'Events', remove: '/web/raid/unkeep',
    img: `/web/raid/img/v${routesRaid.RAID_IMG_VERSION}/${c.keptId}.png`, href: `/web/raid/raid/${c.keptId}?from=catalog` }; });
  add('event', () => { const c = ev('event'); return c && { catalog: 'Event Catalog', name: c.kept, where: 'Events', remove: '/web/event/unkeep',
    img: `/web/event/img/v${routesEvents.EVENT_IMG_VERSION}/${c.keptId}.png`, href: `/web/event/event/${c.keptId}?from=catalog` }; });
  add('multi', () => { const c = ev('multi'); return c && { catalog: 'Union Cross Catalog', name: c.kept, where: 'Union Cross', remove: '/web/multi/unkeep',
    img: `/web/multi/img/v${multiPages.MULTI_IMG_VERSION}/${encodeURIComponent(multiPages.imgKey(c.keptId))}.png`, href: multiPages.detailHref(c.keptId) }; });
  add('avatar', () => { const c = ev('avatar'); return c && { catalog: 'Avatar Board Catalog', name: c.kept, where: 'Avatar Boards', remove: '/web/avatar/unkeep',
    // the card of the kept entry's first board (/web/avatar/img, as the Avatar Board Catalog rows); no card: the catalogue banner
    img: c.keptBoard ? `/web/avatar/img/v${avatarCards().version}/${c.keptBoard}.png` : c.img, href: `/web/avatar/board/${c.keptId}?from=catalog` }; });
  add('special', () => { const c = ev('special'); return c && { catalog: 'Special Catalog', name: c.kept, where: 'Special', remove: '/web/special/unpin',
    img: special.imgPath(c.keptId), href: `/web/special/quest/${c.keptId}?from=catalog` }; });
  return out;
}
function gameCatalogCards() {
  const cards = [], add = (key, fn) => { try { const c = fn(); if (c) cards.push({ key, ...c }); } catch (e) { console.log(`[catalog] ${key} card: ${e.message}`); } };
  add('colosseum', () => {
    const f = colosseumPages.catalogFacts(colosseum().catalogRows());
    return { title: 'Coliseum Catalog', href: '/web/colosseum/catalog', img: `/web/colosseum/img/v${routesColosseum.COLOSSEUM_IMG_VERSION}/${makeColosseum.CATALOG_IMG}.png`,
      line: 'Every Coliseum season, one a month: keep a past one and the Coliseum plays it again.', count: countOf(f.seasons, 'season'),
      kept: f.kept, keptId: f.keptId, keptNone: 'No season kept: the Coliseum plays the season of your Story', wallet: colosseumWallet(),
      note: colosseum().catalogCtx().unlocked ? null : 'The Coliseum opens at Story Quest 130' };
  });
  add('raid', () => {
    const index = raidIndex(), f = raidPages.catalogFacts(index, raid().catalogCtx());
    return { title: 'Raid Catalog', href: '/web/raid/catalog', img: `/web/raid/img/v${routesRaid.RAID_IMG_VERSION}/${(index.catalog || {}).evStageId || 8000}.png`,
      line: 'Every raid week of the game, with its bosses, tiers and Raid Boards.', count: `${countOf(f.raids, 'raid')}${f.jp ? ` · ${countOf(f.jp, 'Japan-only raid')}` : ''}`,
      kept: f.kept, keptId: f.keptId, keptNone: 'No raid kept', wallet: raidWallet() };
  });
  add('event', () => {
    eventRoutes().pruneKept();
    const index = eventIndex(), f = eventPages.catalogFacts(index, eventRoutes().catalogCtx());
    return { title: 'Event Catalog', href: '/web/event/catalog', img: `/web/event/img/v${routesEvents.EVENT_IMG_VERSION}/${(index.catalog || {}).evStageId || 20000}.png`,
      line: 'Every event of the game, with its quests, Event Boards and rewards.', count: countOf(f.entries, 'event'), kept: f.kept, keptId: f.keptId, keptNone: 'No event kept',
      wallet: eventWallet() };
  });
  add('multi', () => {
    const events = multiEvents();
    if (!events.length) return null;
    const f = multiPages.catalogFacts(events, multiPageCtx());
    // its own banner (make_special_banners.py --section multi, multi_img/catalog.png; user 06-12), not the kept or first event's card
    return { title: 'Union Cross Catalog', href: '/web/multi', img: `/web/multi/img/v${multiPages.MULTI_IMG_VERSION}/${multiPages.CATALOG_KEY}.png`,
      line: 'Every Union Cross event of the game, with its dates and quests.', count: countOf(f.events, 'event'), kept: f.kept, keptId: f.keptId, keptNone: 'No event kept',
      wallet: crossWallet() };
  });
  add('avatar', () => {
    const index = eventIndex();
    if (!index.avatarCatalog) return null;
    eventRoutes().pruneBoardKept();
    const f = eventPages.catalogFacts(index, eventRoutes().boardCatalogCtx(), true);
    return { title: 'Avatar Board Catalog', href: '/web/avatar/catalog', img: `/web/event/img/v${routesEvents.EVENT_IMG_VERSION}/${index.avatarCatalog.evStageId}.png`,
      line: 'Every past limited Avatar Board, with its dates, price and card.', count: `${countOf(f.entries, 'entry', 'entries')} · ${countOf(f.boards, 'board')}`,
      kept: f.kept, keptId: f.keptId, keptBoard: f.keptBoard, keptNone: 'No board kept', wallet: avatarWallets() };
  });
  add('special', () => {
    const index = specialIndex();
    if (!index.catalog) return null;
    const f = specialPages.catalogFacts(index, specialCtx());
    return { title: 'Special Catalog', href: '/web/special/catalog', img: special.imgPath(index.catalog.evStageId),
      line: 'Every Special quest and VIP campaign, with its days, objectives and drops.', count: `${countOf(f.quests, 'quest')} · ${countOf(f.campaigns, 'campaign')}`,
      kept: f.kept, keptId: f.keptId, keptNone: 'No quest kept', wallet: null };
  });
  return cards;
}
// GET /web/catalog (Details of the Game Catalog banner: the hub page) and /web/catalog/img/v<N>/<id>.png (its banner, from
// game_data/catalog_img; numeric ids only, none: 404)
function respondGameCatalogWeb(res, url) {
  const p = url.split('?')[0];
  const notFound = () => { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (/^\/web\/catalog\/?$/i.test(p)) {
    const cards = gameCatalogCards();
    const b = Buffer.from(withPhone(gameCatalogPages.hubPage(cards, gameCatalogKept(cards))), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length });
    return res.end(b);
  }
  const m = /^\/web\/catalog\/img\/(?:v\d+\/)?(\d{1,9})\.png$/i.exec(p);
  const file = m && path.join(CATALOG_IMG, `${Number(m[1])}.png`);
  if (!file || !fs.existsSync(file)) return notFound();
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
  return res.end(b);
}
// Coliseum Catalog page (colosseum-pages.js, Coliseum Part 1 Task 6): the rows of routes-colosseum.js and the lookups of the page
// (board names from the master; unlockQuestOf as the Raid Catalog, from the first day of the season's month)
// Coliseum Board web cards (26-11): game_data/colosseum_board_img written by recon/tools/make_avatar_card_web.py --tsv
// game_data/colosseum_board_art.tsv --all --strict (build-resources.ps1, git-ignored): <sphereBoardId>.png at most 160 px and cards.json
// {version, ids}, read at request time as the Avatar Board cards (avatarCards); no cards.json: no card, every board shows the neutral box
const COLOSSEUM_BOARD_IMG = process.env.KHUX_COLOSSEUM_BOARD_IMG || path.join(__dirname, 'game_data', 'colosseum_board_img');
let colosseumCardsMemo = { mtime: -1, version: 1, ids: new Set() };
function colosseumBoardCards() {
  const f = path.join(COLOSSEUM_BOARD_IMG, 'cards.json');
  try {
    const mtime = fs.statSync(f).mtimeMs;
    if (mtime !== colosseumCardsMemo.mtime) {
      const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
      colosseumCardsMemo = { mtime, version: Number(doc.version) || 1, ids: new Set((doc.ids || []).map(Number)) };
    }
  } catch { colosseumCardsMemo = { mtime: -1, version: 1, ids: new Set() }; }
  return colosseumCardsMemo;
}
// Raid and Event Board web cards (user 26-11: the boards tables of the detail pages show the board cards, as the Coliseum one):
// game_data/raid_board_img and event_board_img, written by recon/tools/make_avatar_card_web.py --tsv game_data/<kind>_board_art.tsv
// --all --strict (git-ignored; a build-resources.ps1 step since 26-11), read at request time like the Coliseum ones; served at
// /web/<kind>/board-img/v<version>/<sphereBoardId>.png (numeric ids only, else 404)
const BOARD_CARD_DIRS = { raid: process.env.KHUX_RAID_BOARD_IMG || path.join(__dirname, 'game_data', 'raid_board_img'),
  event: process.env.KHUX_EVENT_BOARD_IMG || path.join(__dirname, 'game_data', 'event_board_img'),
  // Cross Boards (Union Cross Catalog, user 07-12): game_data/multi_board_art.tsv (make-multi-boards.js) -> multi_board_img
  multi: process.env.KHUX_MULTI_BOARD_IMG || path.join(__dirname, 'game_data', 'multi_board_img') };
const boardCardsMemo = {};
function boardCards(kind) {
  const f = path.join(BOARD_CARD_DIRS[kind], 'cards.json'), memo = boardCardsMemo[kind] || { mtime: -1, version: 1, ids: new Set() };
  try {
    const mtime = fs.statSync(f).mtimeMs;
    if (mtime !== memo.mtime) {
      const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
      boardCardsMemo[kind] = { mtime, version: Number(doc.version) || 1, ids: new Set((doc.ids || []).map(Number)) };
    }
  } catch { boardCardsMemo[kind] = { mtime: -1, version: 1, ids: new Set() }; }
  return boardCardsMemo[kind];
}
// the URL of a board's web card, null when the folder has none
const boardCardUrl = (kind, id) => { const c = boardCards(kind); return c.ids.has(Number(id)) ? `/web/${kind}/board-img/v${c.version}/${Number(id)}.png` : null; };
function respondBoardCard(res, kind, p) {
  const m = new RegExp(`^/web/${kind}/board-img/v\\d+/(\\d{1,9})\\.png$`, 'i').exec(p);
  const file = m ? path.join(BOARD_CARD_DIRS[kind], `${Number(m[1])}.png`) : null;
  if (!file || !fs.existsSync(file)) { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); }
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length, 'Cache-Control': 'public, max-age=3600' });
  return res.end(b);
}
// The node progress of any board for the boards tables of the detail pages (detail-cards.js boardTable): {nodes, unlocked,
// coinsLeft, coinsTotal} from the master (sphereNodes, sphereMasu.spherePoint) and the save's unlocked nodes, read only (an
// avatar board's KEPT twin reads its original); null for a board not in the master
const BOARD_STORES = () => [player.sphere, player.raidSphere, player.eventSphere, ...Object.values(player.colosseumSphere || {}), player.avatarSphere, player.multiSphere];
function boardNodeProgress(sphereBoardId) {
  const ix = raidBoardIndex(), id = Number(sphereBoardId), board = ix.sphere.get(id);
  if (!board) return null;
  let orig = id;
  try { orig = Number(avatarBoards().origOf(id)) || id; } catch { /* not an avatar board */ }
  const st = BOARD_STORES().map((box) => (box || {})[id] || (box || {})[orig]).find((x) => x && Array.isArray(x.unlock));
  const unlock = new Set(((st && st.unlock) || []).map(Number)), nodes = sphereNodes(board), masu = ix.masu.get(id) || ix.masu.get(orig);
  const cost = (list) => list.reduce((t, n) => t + ((masu && masu.spherePoint[n - 1]) || 0), 0), todo = nodes.filter((n) => !unlock.has(n));
  return { nodes: nodes.length, unlocked: nodes.length - todo.length, coinsLeft: cost(todo), coinsTotal: cost(nodes) };
}
// Coin icons of the catalogue coin chips (user 26-11: the game's own icons, never drawn ones): game_data/coin_icons written by
// recon/tools/make_coin_icons.py (git-ignored; IncentiveIcon_14..17 of the game data, build-resources.ps1): <key>.png and icons.json
// {version, keys}, read at request time (a new run is seen without a restart; the version busts the WebView cache). Served at
// /web/coin/v<version>/<key>.png (COIN_KEYS only, else 404); a coin without its icon: the chip shows none (no substitute).
const COIN_ICONS = process.env.KHUX_COIN_ICONS || path.join(__dirname, 'game_data', 'coin_icons');
const COIN_KEYS = ['avatar', 'event', 'raid', 'coliseum', 'vip', 'cross'];
let coinIconsMemo = { mtime: -1, version: 1, keys: new Set() };
function coinIcons() {
  const f = path.join(COIN_ICONS, 'icons.json');
  try {
    const mtime = fs.statSync(f).mtimeMs;
    if (mtime !== coinIconsMemo.mtime) {
      const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
      coinIconsMemo = { mtime, version: Number(doc.version) || 1, keys: new Set((doc.keys || []).filter((k) => COIN_KEYS.includes(k))) };
    }
  } catch { coinIconsMemo = { mtime: -1, version: 1, keys: new Set() }; }
  return coinIconsMemo;
}
const coinIconUrl = (key) => { const c = coinIcons(); return c.keys.has(key) ? `/web/coin/v${c.version}/${key}.png` : null; };
// a coin chip (catalog-pages.js walletChip): the game's icon of the coin, its label and balance
const coinWallet = (key, label, value, title) => ({ img: coinIconUrl(key), label, value: Number(value) || 0, ...(title ? { title } : {}) });
const raidWallet = () => coinWallet('raid', 'Raid Coins', player.raidSpherePoint);
// the Event Coins the game shows now (userPoint.stageSpherePoint: the board set of the week's or the kept event); one coin icon for
// every set, as the Event Boards screen
const eventWallet = () => coinWallet('event', 'Event Coins', eventCoinPoint(), 'The Event Coins of the board set the Events tab plays now (one balance per set)');
const avatarWallet = () => coinWallet('avatar', 'Avatar Coins', player.spherePoint);
// I-330: the Limited VIP Coins (userPoint.limitedVipPoint) beside them, on the Avatar Board pages
const vipWallet = () => coinWallet('vip', 'Limited VIP Coins', player.limitedVipPoint);
const avatarWallets = () => [avatarWallet(), vipWallet()];
// the Cross Coins (Union Cross, I-056: player.multiPoint, userPoint.multiPoint), on the Union Cross Catalog and its hub card
const crossWallet = () => coinWallet('cross', 'Cross Coins', player.multiPoint);
function respondCoinIcon(res, url) {
  const m = /^\/web\/coin\/v\d+\/([a-z]+)\.png$/i.exec(url.split('?')[0]);
  const file = m && COIN_KEYS.includes(m[1].toLowerCase()) && path.join(COIN_ICONS, `${m[1].toLowerCase()}.png`);
  if (!file || !fs.existsSync(file)) { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); }
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length, 'Cache-Control': 'public, max-age=3600' });
  return res.end(b);
}
function colosseumWallet() {
  try {
    const s = colosseum().liveSeason();
    if (!s) return null;
    const [y, m] = s.month.split('-').map(Number);
    // short month (user 26-11: «Coliseum Coins · Dec 2017»), so the two-part chip fits the hub cards
    const month = `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
    return coinWallet('coliseum', `Coliseum Coins · ${month}`, colosseum().coinsOf(), s.kept ? 'The kept season' : 'The season of your Story');
  } catch (e) { return null; }
}
function colosseumPageCtx(extra = {}) {
  const sphere = masterRows('sphere'), cards = colosseumBoardCards();
  const skills = new Map(masterRows('skill').map((r) => [r.skillId, r.name]));
  return { unlocked: colosseum().catalogCtx().unlocked, shopFrom: storyCtx().shopFrom, // shopFrom: the «you are here» pin of the year tabs
     imgVersion: routesColosseum.COLOSSEUM_IMG_VERSION,
    boardImgVersion: cards.version, boardCard: (id) => cards.ids.has(Number(id)), bonusTier: (id) => makeColosseum.BONUS_TIER[id] || null,
    itemName: (type, id) => boardRewardName(raidBoardIndex(), type, id) || '', skillName: (id) => skills.get(id) || '',
    // the Coliseum Coins of the season the Coliseum plays now (kept or of the Story), on the header; none without a live season
    wallet: colosseumWallet(), ...extra,
    boardName: (id) => (sphere.find((r) => r.sphereBoardId === id) || {}).boardName || null,
    unlockQuestOf: (row) => special.unlockQuest(gachaCatalog().story, { campaign: { start: `${row.month}-01` }, periods: [] }, special.PERIODS) };
}
// GET /web/colosseum/catalog (Details of the Coliseum Catalog banner), /web/colosseum/season/<id>[?from=catalog] (a season's detail
// page; BACK with from=catalog; unknown season: 404), /web/colosseum/img/v<N>/<id>.png (its cards, from game_data/colosseum_img; none:
// 404) and /web/colosseum/board/v<N>/<sphereBoardId>.png (the Coliseum Board web cards of game_data/colosseum_board_img; numeric ids
// only, none: 404)
function respondColosseumWeb(res, url) {
  const p = url.split('?')[0];
  const notFound = () => { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  const page = (html) => { const b = Buffer.from(withPhone(html), 'utf8'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (/^\/web\/colosseum\/catalog$/i.test(p)) return page(withHubBack(colosseumPages.catalogPage(colosseum().catalogRows(), colosseumPageCtx())));
  const det = /^\/web\/colosseum\/season\/(\d{1,9})$/i.exec(p);
  if (det) {
    const id = Number(det[1]), from = new URLSearchParams(url.split('?')[1] || '').get('from');
    const html = colosseumPages.detailPage(colosseum().catalogRows(), id, colosseum().seasonDetail(id), colosseumPageCtx({ fromCatalog: from === 'catalog' }));
    return html ? page(html) : notFound();
  }
  const card = /^\/web\/colosseum\/board\/v\d+\/(\d{1,9})\.png$/i.exec(p);
  if (card) {
    const f = path.join(COLOSSEUM_BOARD_IMG, `${Number(card[1])}.png`);
    if (!fs.existsSync(f)) return notFound();
    const b = fs.readFileSync(f);
    // cached as the Avatar Board cards (the URL carries the cards.json version)
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length, 'Cache-Control': 'public, max-age=3600' });
    return res.end(b);
  }
  const m = /^\/web\/colosseum\/img\/(?:v\d+\/)?(\d+|catalog)\.png$/i.exec(p); // a season card, or the catalogue banner (CATALOG_IMG)
  const file = m && path.join(COLOSSEUM_IMG, `${/^\d+$/.test(m[1]) ? Number(m[1]) : makeColosseum.CATALOG_IMG}.png`);
  if (!file || !fs.existsSync(file)) return notFound();
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
  return res.end(b);
}
// POST /web/colosseum/keep/<colosseumStageId> and /web/colosseum/unkeep (buttons of the Coliseum Catalog): routes-colosseum.js keep /
// unkeep, JSON {ok, why?}
function respondColosseumPost(res, url) {
  const p = url.split('?')[0];
  const m = /^\/web\/colosseum\/keep\/(\d+)$/i.exec(p);
  const out = m ? colosseum().keep(Number(m[1])) : /^\/web\/colosseum\/unkeep$/i.test(p) ? colosseum().unkeep() : { code: 404, body: { ok: false, why: 'unknown route' } };
  const b = Buffer.from(JSON.stringify(out.body), 'utf8');
  res.writeHead(out.code, { 'Content-Type': 'application/json', 'Content-Length': b.length });
  return res.end(b);
}
// Coliseum boards (type 3, Coliseum Part 1 Task 5, routes-colosseum-boards.js): the live season's boards, bought with its coins;
// a medal cell with the medal storage full goes to the Presents
var colosseumBoardsMemo = null; // var: userSphereAll and nextUserSphereId can run before this line
function colosseumBoards() {
  return colosseumBoardsMemo ??= colosseumBoardRoutes({
    player, master: masterRows, colosseum, grantSphereReward, now: realNow, nextUserSphereId,
    medalCount: medalCells, medalCap: maxMedal,
    addPresent: (r, text) => addPresent(r.type, r.id || 0, r.num, text, r.skillId || undefined),
    log: (l) => console.log(l),
  });
}
// Cross Boards (type 9, Union Cross Part 2, routes-multi-boards.js): the boards of the coin of the Union Cross panel's event
// (shownCoin), bought with the Cross Coins (player.multiPoint); game_data/multi_boards.json (make-multi-boards.js) read once,
// none = no Cross Board («No Cross Boards.»); KHUX_MULTI_BOARDS overrides the path (tests)
const MULTI_BOARDS_FILE = process.env.KHUX_MULTI_BOARDS || path.join(__dirname, 'game_data', 'multi_boards.json');
let multiBoardsFile;
function multiBoardsData() {
  if (multiBoardsFile === undefined) {
    try { multiBoardsFile = JSON.parse(fs.readFileSync(MULTI_BOARDS_FILE, 'utf8')); } catch (e) {
      console.log(`[cross boards] ${MULTI_BOARDS_FILE} not read (${e.code || e.message}): no Cross Board`);
      multiBoardsFile = null;
    }
  }
  return multiBoardsFile;
}
// the coin whose boards are shown (decisions 4-5): the shown event's coin, else eventCoin of its key, else the Story week's coin
function shownCoin() {
  const boards = multiBoardsData();
  if (!boards) return null;
  let event = null, weekStart = null;
  try { event = (multi().current() || {}).event || null; } catch (e) { console.log(`[cross boards] current event: ${e.message}`); }
  try { weekStart = storyCtx().shopFrom; } catch { weekStart = null; }
  return multiBoardRoutes.shownCoinOf({ event, boards, weekStart });
}
var multiBoardsMemo = null; // var: userSphereAll can run before this line
function multiBoards() {
  return multiBoardsMemo ??= multiBoardRoutes({
    player, master: masterRows, boards: multiBoardsData, shownCoin, grantSphereReward, now: realNow, nextUserSphereId,
    medalCount: medalCells, medalCap: maxMedal,
    addPresent: (r, text) => addPresent(r.type, r.id || 0, r.num, text, r.skillId || undefined),
    log: (l) => console.log(l),
  });
}
// userPoint.colosseumSpherePoint: an error here must never break GET /user (every userPoint key is required)
function colosseumCoinPoint() {
  try { return colosseum().coinsOf(); } catch (e) { console.log(`[colosseum] coinsOf: ${e.message}`); return 0; }
}
var raidRoutes = null; // var: respondStageStart can run before this line
function raid() {
  const pair = require('node:worker_threads').workerData?.raids;
  return raidRoutes ??= routesRaid({
    assistance: pair && { ...pair, id: partyPair.localUserId(), save: SAVE_FILE, view: partyPair.view,
      deferSave: active => { raidSaving = active; } },
    player, savePlayer, masterRows, raidIndex, realNow, serverTime, serverTimeAt, userPointData, userDetailData, stageResumptionData, inventoryBlocks, inventorySnapshot, send, ret, clock,
    // the Shop week of the story (raid-calendar.js): the same rotation as the Shop and Special tabs, no counter of its own
    storyWeek: () => { const c = storyCtx(); return { shopFrom: c.shopFrom, shopTo: c.shopTo }; },
    // bench smoke (tmp/raid_p2/smoke_raids.ps1): save/raid_smoke.json {"key": "<entry key>"} forces that boss while the
    // file is younger than 2 h (routes-raid.js smokeReader); never in play
    smokeKey: routesRaid.smokeReader(path.join(path.dirname(SAVE_FILE), 'raid_smoke.json')),
    // bench switch: save/raid_ap0.json {"force": true} lists the raid AP 0 campaign at any hour while the file is younger
    // than 2 h (display only, the AP charge stays questApAt's); never in play
    ap0Force: routesRaid.smokeReader(path.join(path.dirname(SAVE_FILE), 'raid_ap0.json'), console.log, 'force'),
    apNow: () => apState().ap, changeAp,
    raidUser: () => ({ userId: partyPair.localUserId(), name: player.name, level: luxRankFor(player.lux), userAvatar: userAvatarData() }),
    supportUsers: (id, now) => {
      const self = () => { const medal = id && sharedMedalData(now); return medal && selfPlayerElement(now, medal); };
      return questSupport?.select(id, 0, self) ?? [self()].filter(Boolean);
    },
    guiltLists: () => guiltBurst().lists(),
    battlePoints: raidBattlePoints,
    // Daily 2007, Weekly 3001-3003/3011-3013, Beginner 1023/1024 (conditionId 3 and 6 -> counter 'raid'): one per boss defeated
    onDefeat: () => missionCount('raid', 1),
    beginBattle: (userKeybladeId) => { player.currentUserKeybladeId = Number(userKeybladeId) || USER_KEYBLADE_ID; },
    grantItem: grantRaidItem,
    addPresent: (item) => addPresent(item.type, item.id, item.num, 'Raid Boss reward', item.skillId),
    medalCount: medalCells, medalCap: maxMedal,
    stageState: (id) => ({ score: player.stageScores?.[id] || 0, playStatus: id in (player.stageScores || {}) ? STAGE_CLEARED : 0, clearMissionIds: stageClearMissions(id) }),
    webBase: WEB_BASE,
  });
}
// Raid Catalog pages (raid-pages.js, Task 9): the context of routes-raid.js plus the lookups of the pages. Board rewards by name
// from the master (sphereMasu of the board: rewardSelect = item type, raid-boards.js SEL / PARTS_SEL); unlockQuestOf as the
// Special catalogue (special.unlockQuest on the story rows of the Shop catalogue, from the row's start).
const RAID_TICKET_NAMES = ['Draw Ticket', 'Holiday Draw Ticket', 'Spooky Cookie', 'Moogle Points']; // gacha.js TICKET_CURRENCIES order
// Lookups indexed once per master version (task 3, 06-11): the catalogue asks for every board of every raid (642 boards), and a
// masterRows() call copies the whole table, so the plain finds took about a second per page. Rebuilt when one of the tables
// changes on disk (checked at most every 2 s).
const RAID_BOARD_TABLES = ['sphere', 'sphereMasu', 'medal', 'material', 'title', 'avatarParts', 'petParts'];
let raidBoardIx = null;
function raidBoardIndex() {
  if (raidBoardIx && Date.now() - raidBoardIx.checked < 2000) return raidBoardIx;
  const stamp = RAID_BOARD_TABLES.map((n) => { try { const s = fs.statSync(path.join(MASTER_DIR, n + '.json')); return `${s.mtimeMs}:${s.size}`; } catch { return '-'; } }).join('|');
  if (raidBoardIx && raidBoardIx.stamp === stamp) { raidBoardIx.checked = Date.now(); return raidBoardIx; }
  const by = (table, key) => new Map(masterRows(table).map((r) => [r[key], r]));
  raidBoardIx = { stamp, checked: Date.now(), sphere: by('sphere', 'sphereBoardId'), masu: by('sphereMasu', 'sphereBoardId'), medal: by('medal', 'medalId'), material: by('material', 'materialId'),
    title: by('title', 'titleId'), avatarParts: by('avatarParts', 'avatarPartsId'), petParts: by('petParts', 'petPartsId'), items: new Map() };
  return raidBoardIx;
}
// the name of one board reward (rewardSelect sel, rewardId x), '' when not a named item; shared by the raid and the event pages
function boardRewardName(ix, sel, x) {
  if (sel === 3) return ix.medal.get(x)?.name;
  if (sel === 5) return ix.material.get(x)?.name;
  if (sel === 7) return ix.title.get(x)?.title;
  if (sel === 19 || sel === 20 || sel === 23) return ix.avatarParts.get(x)?.name;
  if (sel === 33) return ix.petParts.get(x)?.name;
  if (sel === 2) return 'Jewels';
  if (sel === 41) return RAID_TICKET_NAMES[x] || RAID_TICKET_NAMES[0];
  return '';
}
function raidBoardItems(sphereBoardId) {
  const ix = raidBoardIndex(), id = Number(sphereBoardId);
  if (ix.items.has(id)) return ix.items.get(id).slice();
  const masu = ix.masu.get(id);
  if (!masu) return [];
  const out = [...new Set((masu.rewardSelect || []).map((sel, i) => (sel ? boardRewardName(ix, sel, masu.rewardId[i]) : '')).filter(Boolean))];
  ix.items.set(id, out);
  return out.slice();
}
const raidBoardName = (sphereBoardId) => raidBoardIndex().sphere.get(Number(sphereBoardId))?.boardName || '';
// Event Catalog (event-pages.js, Events Part 3 Task 6): one Event Board with its cells, as the board screen holds them: cell n
// (1..22, the nodes of sphereArray) costs spherePoint[n-1] Event Coins and pays rewardSelect[n-1]; the 23rd entry is the reward of
// the finished board; done = unlocked in player.eventSphere. Every cell of a served board has a cost and a reward (event-boards.js).
// null when the master has no such type 4 board.
function eventBoardCells(boardId) {
  const ix = raidBoardIndex(), id = Number(boardId), board = ix.sphere.get(id), masu = ix.masu.get(id);
  if (!board || board.type !== 4 || !masu) return null;
  const unlocked = ((player.eventSphere || {})[id] || {}).unlock || [];
  const text = (i) => {
    const sel = masu.rewardSelect[i], val = masu.rewardValue[i] || 1;
    if (!sel) return '';
    if (sel === 12) return `Max HP +${val}`;
    if (sel === 21) return `Max AP +${val}`;
    if (sel === 22) return `Max Cost +${val}`;
    const name = boardRewardName(ix, sel, masu.rewardId[i]);
    return name ? (val > 1 ? `${name} x${val}` : name) : 'Reward';
  };
  const nodes = sphereNodes(board);
  const cells = nodes.map((n) => ({ n, cost: masu.spherePoint[n - 1] || 0, reward: text(n - 1), done: unlocked.includes(n) }));
  return { id, name: board.boardName || `Board ${id}`, cells, finish: text(22), done: nodes.length > 0 && nodes.every((n) => unlocked.includes(n)) };
}
// FIND of the Event Catalog (13-11, filters like the Raid Catalog): the names of the objective rewards of a quest (stage
// submissionRewardType / submissionItemId), named as the board rewards; the stage rows are indexed once per page (lazily: only
// the catalogue asks), a quest without a row or without a named reward gives [].
const QUEST_REWARD_NAMES = { 15: 'Event Coins', 26: 'Skip Ticket', 28: 'Skip Ticket+', 40: 'Platinum Ticket' };
function eventQuestRewardLookup() {
  let stages = null;
  return (stageId) => {
    stages ??= new Map(masterRows('stage').map((r) => [r.stageId, r]));
    const st = stages.get(Number(stageId)), ix = raidBoardIndex();
    if (!st) return [];
    return [...new Set((st.submissionRewardType || []).map((t, i) => (t ? boardRewardName(ix, t, st.submissionItemId?.[i]) || QUEST_REWARD_NAMES[t] || '' : '')).filter(Boolean))];
  };
}
// RAID BOARDS filter of the Raid Catalog (user 03-11): a Raid Board is complete when every node is unlocked in player.raidSphere,
// the rule of the board screen (status 3 of userSphereData), whether it is handed out now or not (its progress is kept for good);
// a board never handed out or not served by the master is not complete.
function raidBoardDoneLookup() {
  const boards = new Map(masterRows('sphere').filter((b) => b.type === 5).map((b) => [b.sphereBoardId, b]));
  return (id) => {
    const b = boards.get(Number(id)), s = (player.raidSphere || {})[Number(id)];
    return !!(b && s && sphereNodes(b).every((n) => s.unlock.includes(n)));
  };
}
const raidPageCtx = (fromCatalog = false) => ({ ...raid().catalogCtx(), periods: special.PERIODS, imgVersion: routesRaid.RAID_IMG_VERSION, fromCatalog,
  unlockQuestOf: (row) => special.unlockQuest(gachaCatalog().story, { campaign: { start: row.start }, periods: [] }, special.PERIODS),
  // the Raid Coins owned, on the Raid Catalog header (catalog-pages.js walletChip; userPoint.raidSpherePoint)
  wallet: raidWallet(),
  boardItems: raidBoardItems, boardName: raidBoardName, stageDone: (id) => catalogStageDone(id), boardDone: raidBoardDoneLookup(),
  boardNodes: boardNodeProgress, boardCardUrl: (id) => boardCardUrl('raid', id),
  hasNotice: (censusId) => !!raidNotices()?.rows?.[censusId] });
// GET /web/raid/img/<evStageId>.png and <id>-kept.png (the kept raid's card): as /web/special/img, from game_data/raid_img. No
// card of its own: 0.png, the plate of make_special_banners.py (a missing -kept copy: the card itself); none: 404.
// GET /web/raid/catalog (Details of the Raid Catalog banner) and /web/raid/raid/<evStageId> (details page; ?from=catalog: BACK).
// GET /web/raid/notice/<evStageId> (Details of a raid banner): its original notice (raid-pages.js noticePage; ?from=raid: BACK),
// always a page, «not available» without the notice.
function respondRaidWeb(res, url) {
  const p = url.split('?')[0];
  const notFound = () => { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  const page = (html) => { const b = Buffer.from(withPhone(html), 'utf8'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (/^\/web\/raid\/catalog$/i.test(p)) return page(withHubBack(raidPages.catalogPage(raidIndex(), raidPageCtx())));
  const nt = /^\/web\/raid\/notice\/([^/]*)$/i.exec(p);
  if (nt) {
    const from = new URLSearchParams(url.split('?')[1] || '').get('from');
    let ctx = { from };
    try { ctx = { ...raidPageCtx(), from }; } catch (e) { console.warn(`raid notice page: ${e.message}`); }
    return page(raidPages.noticePage(raidIndex(), /^\d+$/.test(nt[1]) ? Number(nt[1]) : -1, raidNotices(), ctx));
  }
  const det = /^\/web\/raid\/raid\/(\d+)$/i.exec(p);
  if (det) {
    const html = raidPages.detailPage(raidIndex(), Number(det[1]), raidPageCtx(new URLSearchParams(url.split('?')[1] || '').get('from') === 'catalog'));
    return html ? page(html) : notFound();
  }
  if (/^\/web\/raid\/board-img\//i.test(p)) return respondBoardCard(res, 'raid', p);
  const m = /^\/web\/raid\/img\/(?:v\d+\/)?(\d+)(-kept)?\.png$/i.exec(p);
  const names = m ? [...(m[2] ? [`${Number(m[1])}-kept.png`] : []), `${Number(m[1])}.png`, '0.png'] : [];
  const file = names.map((n) => path.join(RAID_IMG, n)).find((x) => fs.existsSync(x));
  if (!file) return notFound();
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
  return res.end(b);
}
// Event Catalog pages (event-pages.js, Events Part 1 Task 5): the context of routes-events.js plus the lookups of the pages.
const eventPageCtx = (fromCatalog = false) => ({ ...eventRoutes().catalogCtx(), imgVersion: routesEvents.EVENT_IMG_VERSION, fromCatalog,
  unlockQuestOf: (row) => special.unlockQuest(gachaCatalog().story, { campaign: { start: row.start }, periods: [] }, special.PERIODS),
  stageDone: (id) => catalogStageDone(id), hasNotice: (censusId) => !!eventNotices()?.rows?.[censusId],
  // the Event Coins the game shows now (userPoint.stageSpherePoint: the board set of the week's or the kept event), on the header
  wallet: eventWallet(),
  eventBoardCard: (id) => boardCardUrl('event', id), eventBoard: eventBoardCells, eventCoins: (setKey) => Number((player.eventCoins || {})[setKey]) || 0, questRewards: eventQuestRewardLookup(),
  boardBought: (id) => (player.avatarBoardsBought || []).map(Number).includes(Number(id)),
  // the HSC best run of an event (routes-hsc.js player.hsc): «Your best score» of the details page, HIGH SCORE filter (I-276)
  hscBest: (censusId) => { const r = (player.hsc || {})[censusId]; return r && Number.isFinite(r.best) ? r.best : null; },
  // the best clear time of a Swiftstriker Championship (routes-swift.js player.swift, hundredths): «Your best time» (I-352)
  swiftBest: (censusId) => { const r = (player.swift || {})[censusId]; return r && Number.isFinite(r.best) ? r.best : null; }, ...boardCardCtx() });
// GET /web/event/catalog (Details of the Event Catalog banner; a kept event the index lost is cleared first), /web/event/event/
// <evStageId> (details page; ?from=catalog: BACK), /web/event/notice/<evStageId> (Details of an event card: its original
// notice, ?from=event: BACK; always a page, «not available» without it), /web/event/img/v<N>/<evStageId>[-kept].png (the card;
// no card of its own: 0.png of game_data/event_img; none: 404).
function respondEventWeb(res, url) {
  const p = url.split('?')[0], from = new URLSearchParams(url.split('?')[1] || '').get('from');
  const notFound = () => { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  const page = (html) => { const b = Buffer.from(withPhone(html), 'utf8'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (/^\/web\/event\/catalog$/i.test(p)) {
    eventRoutes().pruneKept();
    return page(withHubBack(eventPages.catalogPage(eventIndex(), eventPageCtx())));
  }
  const nt = /^\/web\/event\/notice\/([^/]*)$/i.exec(p);
  if (nt) {
    let ctx = { from };
    try { ctx = { ...eventPageCtx(), from }; } catch (e) { console.warn(`event notice page: ${e.message}`); }
    return page(eventPages.noticePage(eventIndex(), /^\d+$/.test(nt[1]) ? Number(nt[1]) : -1, eventNotices(), ctx));
  }
  const det = /^\/web\/event\/event\/(\d+)$/i.exec(p);
  if (det) {
    const html = eventPages.detailPage(eventIndex(), Number(det[1]), eventPageCtx(from === 'catalog'));
    return html ? page(html) : notFound();
  }
  if (/^\/web\/event\/board-img\//i.test(p)) return respondBoardCard(res, 'event', p);
  const m = /^\/web\/event\/img\/(?:v\d+\/)?(\d+)(-kept)?\.png$/i.exec(p);
  const names = m ? [...(m[2] ? [`${Number(m[1])}-kept.png`] : []), `${Number(m[1])}.png`, '0.png'] : [];
  const file = names.map((n) => path.join(EVENT_IMG, n)).find((x) => fs.existsSync(x));
  if (!file) return notFound();
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
  return res.end(b);
}
// Avatar Board Catalog (Events Part 7 Task 5b, event-pages.js boardCatalogPage / boardDetailPage): the entries with avatar boards of
// the event index, the board catalogue's context (routes-events.js boardCatalogCtx: its own keep) plus the page lookups.
// GET /web/avatar/catalog[?from=special|event] (BACK to that catalogue; an older keep moved and a lost one cleared first),
// /web/avatar/board/<evStageId> (?from=catalog&cat=<origin of the catalogue> or ?from=event[&cat=catalog]: BACK); the cards are those of /web/event/img. POST /web/avatar/keep/<evStageId> and
// /web/avatar/unkeep: routes-events.js keepBoard / unkeepBoard, JSON {ok, why?}.
const avatarPageCtx = (extra = {}) => ({ ...eventRoutes().boardCatalogCtx(), imgVersion: routesEvents.EVENT_IMG_VERSION,
  unlockQuestOf: (row) => special.unlockQuest(gachaCatalog().story, { campaign: { start: row.start }, periods: [] }, special.PERIODS),
  boardBought: (id) => (player.avatarBoardsBought || []).map(Number).includes(Number(id)), ...boardCardCtx(),
  // the Avatar Coins owned (userPoint.spherePoint), on the Avatar Board Catalog header
  wallet: avatarWallets(), ...extra });
// Board cards and marks of the Avatar Board pages (Task 5c): game_data/avatar_img written by recon/tools/make_avatar_card_web.py
// (git-ignored): <sphereBoardId>.png at most 160 px and cards.json {version, ids}, read at request time (a new run is seen without
// a restart; the version busts the WebView cache). No cards.json: no card, every board shows the neutral box.
const AVATAR_IMG = process.env.KHUX_AVATAR_IMG || path.join(__dirname, 'game_data', 'avatar_img');
let avatarCardsMemo = { mtime: -1, version: 1, ids: new Set() };
function avatarCards() {
  const f = path.join(AVATAR_IMG, 'cards.json');
  try {
    const mtime = fs.statSync(f).mtimeMs;
    if (mtime !== avatarCardsMemo.mtime) {
      const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
      avatarCardsMemo = { mtime, version: Number(doc.version) || 1, ids: new Set((doc.ids || []).map(Number)) };
    }
  } catch { avatarCardsMemo = { mtime: -1, version: 1, ids: new Set() }; }
  return avatarCardsMemo;
}
function boardCardCtx() {
  const cards = avatarCards();
  return { boardImgVersion: cards.version, boardCard: (id) => cards.ids.has(Number(id)),
    // owned (bought, or a free board handed out / a node unlocked) and node progress: avatar-boards.js owned / progress
    boardOwned: (id) => { try { return avatarBoards().owned(player, id); } catch { return false; } },
    boardProgress: (id) => { try { return avatarBoards().progress(player, id); } catch { return 'none'; } },
    // nodes unlocked and Avatar Coins still needed (the boards table of the detail pages, detail-cards.js boardTable)
    boardNodes: (id) => { try { return boardNodeProgress(id); } catch { return null; } } };
}
// GET /web/avatar/img/v<n>/<sphereBoardId>.png: a card of game_data/avatar_img; numeric ids only (no other name, no path), else 404
function respondAvatarCard(res, p) {
  const m = /^\/web\/avatar\/img\/v\d+\/(\d{1,9})\.png$/i.exec(p);
  const file = m ? path.join(AVATAR_IMG, `${Number(m[1])}.png`) : null;
  if (!file || !fs.existsSync(file)) { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); }
  const b = fs.readFileSync(file);
  // cached as the other image routes (the URL carries the cards.json version)
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length, 'Cache-Control': 'public, max-age=3600' });
  return res.end(b);
}
function respondAvatarWeb(res, url) {
  const p = url.split('?')[0], from = new URLSearchParams(url.split('?')[1] || '').get('from');
  const page = (html, code = 200) => { const b = Buffer.from(withPhone(html), 'utf8'); res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (/^\/web\/avatar\/img\//i.test(p)) return respondAvatarCard(res, p);
  if (/^\/web\/avatar\/catalog$/i.test(p)) {
    eventRoutes().pruneBoardKept();
    // opened from the Special / Event Catalog (?from=): its own BACK bar to that catalogue; else the hub's (withHubBack keeps an own bar)
    return page(withHubBack(eventPages.boardCatalogPage(eventIndex(), avatarPageCtx({ from }))));
  }
  const det = /^\/web\/avatar\/board\/(\d+)$/i.exec(p);
  const html = det && eventPages.boardDetailPage(eventIndex(), Number(det[1]), avatarPageCtx({ fromCatalog: from === 'catalog', from, cat: new URLSearchParams(url.split('?')[1] || '').get('cat') }));
  return html ? page(html) : page('not found', 404);
}
function respondAvatarPost(res, url) {
  const p = url.split('?')[0];
  const json = (code, o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length }); res.end(b); };
  const m = /^\/web\/avatar\/keep\/(\d+)$/i.exec(p);
  const out = m ? eventRoutes().keepBoard(Number(m[1])) : /^\/web\/avatar\/unkeep$/i.test(p) ? eventRoutes().unkeepBoard() : { code: 404, body: { ok: false, why: 'unknown route' } };
  return json(out.code, out.body);
}
// POST /web/event/keep/<evStageId> and /web/event/unkeep (buttons of the Event Catalog): routes-events.js keep / unkeep, JSON {ok, why?}
function respondEventPost(res, url) {
  const p = url.split('?')[0];
  const json = (code, o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length }); res.end(b); };
  const m = /^\/web\/event\/keep\/(\d+)$/i.exec(p);
  const out = m ? eventRoutes().keep(Number(m[1])) : /^\/web\/event\/unkeep$/i.test(p) ? eventRoutes().unkeep() : { code: 404, body: { ok: false, why: 'unknown route' } };
  return json(out.code, out.body);
}
// Medal Gallery (I-242, medal-gallery.js; docs/notes/medaglie.md#medal-gallery). GET /web/medals/gallery[?tab=art][&from=catalog]:
// the page, with the Medals of the save (boosted copies count for their base row). GET /web/medals/img/v<N>/<thumbId>.png (medal
// picture, -l: large) and /web/medals/art/v<N>/<artId>.jpg and <artId>-l.jpg (artwork, small / large): files of
// game_data/medal_img; GET /web/medals/bgm/v<N>/<soundId>.ogg (music of a BGM Medal, byte ranges): game_data/medal_bgm. Both
// written by recon/tools/make_medal_gallery_images.py (git-ignored, local data); another version or a missing file: 404.
const MEDAL_GALLERY_IMG = process.env.KHUX_MEDAL_GALLERY_IMG || path.join(__dirname, 'game_data', 'medal_img');
const MEDAL_GALLERY_BGM = process.env.KHUX_MEDAL_GALLERY_BGM || path.join(__dirname, 'game_data', 'medal_bgm');
function respondMedalWeb(res, url, req = { headers: {} }) {
  const p = url.split('?')[0];
  const notFound = () => { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (/^\/web\/medals\/gallery$/i.test(p)) {
    const q = new URLSearchParams(url.split('?')[1] || ''), medals = masterRows('medal');
    const html = medalGallery.galleryPage(medals, { owned: medalGallery.ownedBases(userMedalList(), medals), tab: q.get('tab'), fromCatalog: q.get('from') === 'catalog' });
    const b = Buffer.from(withPhone(html), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length });
    return res.end(b);
  }
  const f = medalGallery.mediaFile(p);
  const file = f && path.join(f.dir === 'bgm' ? MEDAL_GALLERY_BGM : MEDAL_GALLERY_IMG, f.file);
  if (!file || !fs.existsSync(file)) return notFound();
  const size = fs.statSync(file).size;
  // the music: byte ranges (the WebView's media player asks for them to stream and loop)
  const range = f.dir === 'bgm' && /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2])), end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { 'Content-Type': f.type, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': size, ...(f.dir === 'bgm' ? { 'Accept-Ranges': 'bytes' } : {}) });
  return fs.createReadStream(file).pipe(res);
}
// POST /web/raid/keep/<evStageId> and /web/raid/unkeep (buttons of the Raid Catalog): routes-raid.js keep / unkeep, JSON {ok, why?}
function respondRaidPost(res, url) {
  const p = url.split('?')[0];
  const json = (code, o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length }); res.end(b); };
  const m = /^\/web\/raid\/keep\/(\d+)$/i.exec(p);
  const out = m ? raid().keep(Number(m[1])) : /^\/web\/raid\/unkeep$/i.test(p) ? raid().unkeep() : { code: 404, body: { ok: false, why: 'unknown route' } };
  return json(out.code, out.body);
}

// GET /user/notice (azione 241): raidNotice {isSelfRaid, isOthersRaid} uint,
// obbligatori. Il client lo chiede scegliendo «Coliseum» nel popup PvP_SelectWindow.
// GET /colosseum (action 124) and the other PvE Coliseum actions: routes-colosseum.js (colosseum())
// Coliseum PvP (actions 193-205): routes-pvp.js (PvP Part 1), formats in its header comment. The live week comes from the master
// pvp rows (make-pvp.js, KHUX_PVP_SRC) through pvp-rules.js pickWeek: owned Keyblades by series (keyblade.category) and the story
// content date (the shown Shop week, storyCtx().shopFrom).
// PvP Part 4: the opponent generator's context (pvp-opponents.js generate) for a pvp row: the medal pool released by the week's
// date (gacha catalog dates), the week's Keyblade series (keyblade.category, by lv), the normal traits (shuffleskill type 1),
// avatar parts by gender and type (bodies 2 and accessories 7 only Avatar Board rewards: sphereMasu rewardSelect 23 body / 20 accessory), the
// served Spirit parts (petParts) and the server's Keyblade element shape (userKeybladeData)
function pvpOpponentCtx(pvpRow, playerPower) {
  const weekDate = String(pvpRow.startTime).slice(0, 10);
  const released = new Map();
  for (const v of Object.values(gachaCatalog().medals || {})) {
    for (const [id, , d] of v.ids || []) if (d && (!released.has(id) || d < released.get(id))) released.set(id, d);
  }
  const kbRows = masterRows('keyblade');
  const catOf = (id) => kbRows.find((r) => r.keybladeId === id)?.category;
  const series = [...new Set(pvpRow.holdKeyblade.slice(0, pvpRow.validHoldKeyblade).map(catOf).filter((c) => c !== undefined))];
  const keybladeRows = series.map((c) => kbRows.filter((r) => r.category === c).sort((a, b) => a.lv - b.lv)).filter((s) => s.length);
  const board = new Set(masterRows('sphereMasu').flatMap((r) => (r.rewardSelect || []).map((s, i) => (s === 20 || s === 23 ? r.rewardId[i] : 0))));
  const parts = { 1: {}, 2: {} };
  for (const r of masterRows('avatarParts')) {
    if (r.status !== 1 || !parts[r.gender] || r.partsType < 2 || r.partsType > 7) continue;
    if ((r.partsType === 2 || r.partsType === 7) && !board.has(r.avatarPartsId)) continue;
    (parts[r.gender][r.partsType] ||= []).push(r);
  }
  const now = serverTime();
  const subslotIx = kbEvo().subslotIndex();
  const subslotBest = Math.max(0, ...ownedKeyblades().map((k) => kbEvo().subslotSum(k, 0, subslotIx)));
  // user 01-12: the medals released up to the story content date, used only when the week's medals cannot reach the band
  const lateDate = String(storyCtx().shopFrom).slice(0, 10);
  return {
    weekDate, lateDate, keybladeRows, playerPower, now, parts,
    pool: pvpOpponents.buildMedalPool(masterRows('medal'), masterRows('burst'), released, weekDate),
    poolLate: lateDate > weekDate ? pvpOpponents.buildMedalPool(masterRows('medal'), masterRows('burst'), released, lateDate) : [],
    traits: masterRows('shuffleskill').filter((r) => r.type === 1).map((r) => ({ shuffleSkillId: r.shuffleSkillId, type: 1 })),
    petParts: masterRows('petParts'), // the served Spirit parts (make-pet-parts.js): the opponent's random outfit
    // the opponent's Subslots are as full as the player's best Keyblade (I-475), so filling them never makes the cards uneven
    keybladeElement: (row, userKeybladeId, userDeckId, deckMedals, totalAttack, totalDefense) => ({
      userKeybladeId, userDeckId, userKeybladeSubslotId: userKeybladeId, category: row.category, keybladeId: row.keybladeId, deckMedals,
      burst: 0, totalAttack, totalDefense, isFavorite: 0, skillUpperTotalHp: 0, skillUpperTotalBurst: 0, skillUpperTotalAttack: 0,
      skillUpperTotalDefence: 0, subslotRate: Math.trunc(subslotBest * row.subslotRate / 10000), getDatetime: now }),
  };
}

var arenaSeats = require('./hosted-pvp')(player);
var pvpMemo = null;
function pvp() {
  return pvpMemo ??= routesPvp({
    ...arenaSeats,
    player, savePlayer, masterRows, realNow, sessionRealMs, clock, serverTime, ret,
    storyDate: () => String(storyCtx().shopFrom).slice(0, 10),
    ownedSeries: () => new Set(ownedKeyblades().map((k) => keybladeSeries(k.keybladeId)).filter((c) => c !== undefined)),
    seriesOf: (id) => keybladeSeries(id),
    // PvP setups (Part 2): owned Keyblades, medals with their master attack, the normal active deck (read only), slot count, pet slot
    ownedKeyblades,
    // combat medals only (type 1, not stackable validPack): no Trait Medal or Moogle, no stack copy the client does not know
    // (final review I2)
    deckMedals: () => {
      const rows = new Map(masterRows('medal').map((r) => [r.medalId, r]));
      return userMedalList().filter((m) => { const r = rows.get(m.medalId); return r && r.type === 1 && !r.validPack; })
        .map((m) => ({ userMedalId: m.userMedalId, attack: medalLevel.statsAt(rows.get(m.medalId), m.level).attack }));
    },
    normalDeck: (kb) => sentKeybladeDeck(kb),
    slots: (kb) => keybladeSlotCount(kb),
    petOn: () => petOn(),
    petBaseSlot: (kb) => (!petOn() ? 0 : petBaseSlotMedal(player, deckIdOf(kb, activeDeck(kb)), new Set(userMedalList().map((m) => m.userMedalId)))),
    // battle loop (Part 3): the player's snapshot for the mirror opponent, the /stage/clear body, prizes, mission counter, VIP
    playerSnapshot: () => {
      const now = serverTime();
      const rows = new Map(masterRows('medal').map((r) => [r.medalId, r]));
      const medals = userMedalList();
      const power = Object.fromEntries(medals.map((m) => { const r = rows.get(m.medalId); return [m.userMedalId, r ? medalLevel.statsAt(r, m.level) : { attack: 0, defense: 0 }]; }));
      return {
        element: selfPlayerElement(now, sharedMedalData(now)),
        userData: { user: userObject(now), userPoint: userPointData(now), userDetail: userDetailData(), stageResumption: stageResumptionData(),
          medalResumption: medalResumptionData() },
        userKeyblades: userKeybladesData(), userMedals: userMedalsData(now), userSkills: userSkillsData(now), power,
        userAvatar: userAvatarData(), emblemIds: activeEmblemIds(), guiltBurstLv: guiltBurst().level(),
        pet: PET_ENABLED && petUnlocked() ? pet().profileData() : null,
      };
    },
    clearBody: () => stageClearInventory(serverTime()),
    pvpOpponentCtx,
    // addPresent(type, id, num, comment, skillId, dots, skillLv): the PvP rows carry no dots
    addPresent: (type, id, num, text, skillId, skillLv) => addPresent(type, id, num, text, skillId, undefined, skillLv),
    missionCount: (counter, n) => missionCount(counter, n),
    vipActive: () => vipActive(realNow()),
    fakeWeek: (realMs) => {
      const w = clock.weekIndex(realMs), off = clock.twinOffset(realMs);
      return { start: clock.fakeString(clock.weekStartOf(w), off), end: clock.fakeString(clock.weekStartOf(w + 1) - 1000, off) };
    },
  });
}
function keybladeSeries(keybladeId) {
  return masterRows('keyblade').find((r) => r.keybladeId === Number(keybladeId))?.category;
}
function respondPvp(res, p, method, body) {
  const out = pvp().respond(p, method, body);
  return send(res, out.status, out.body);
}
// playStatus di un elemento di stories[] (verificato sul client, I-201): 0 = mai completata (badge «NEW» nell'elenco
// Story), 2 = completata (timbro «COMPLETE» sul riquadro TARGET della Story). Il timbro dipende solo dal completamento,
// non dagli obiettivi: le tre spunte sotto la casella vengono da clearMissionIds. Nella Proud il timbro e «NEW» vengono
// invece da newStageId (COMPLETE = stage prima di newStageId, o newStageId 0).
const STAGE_CLEARED = Number(process.env.KHUX_STAGE_CLEARED || 2);
// newStageId quando tutte le missioni dell'elenco sono completate: 0 (il client mette il cursore sull'ultima, mostra
// «Coming Soon!» nelle caselle chiuse e, nella Proud, COMPLETE anche sull'ultima)
const ALL_CLEARED_NEW_STAGE = 0;

// prima missione di storia non ancora finita, nell'ordine di respondStageList
function nextStoryRow() {
  const scores = player.stageScores || {};
  return masterRows('stage').filter((r) => r.stageKind === 1).sort((a, b) => a.id - b.id).find((r) => !(r.stageId in scores));
}

function respondStageList(res) {
  // GET /stage/160310 (azione 108): stories[] (elemento:
  // stageId, useAp, score uint64, playStatus, clearMissionIds int[] <= 3),
  // newStageId, luxRank, openRankingId (uint).
  // Gli stage completati (player.stageScores: stageId -> record di Lux) e poi il primo
  // non ancora completato, nell'ordine del numero di missione (campo id della tabella
  // stage). playStatus: 0 = nuovo, STAGE_CLEARED (2) = completato; newStageId 0 se sono tutte completate.
  const stages = masterRows('stage').filter((r) => r.stageKind === 1).sort((a, b) => a.id - b.id);
  const scores = player.stageScores || {};
  const stories = [];
  let next = null;
  for (const r of stages) {
    if (r.stageId in scores) {
      stories.push({ stageId: r.stageId, useAp: r.useAp, score: scores[r.stageId], playStatus: STAGE_CLEARED,
        clearMissionIds: stageClearMissions(r.stageId) });
    } else {
      next = r;
      stories.push({ stageId: r.stageId, useAp: r.useAp, score: 0, playStatus: 0, clearMissionIds: [] });
      break;
    }
  }
  if (!stories.length) {
    stories.push({ stageId: START_STAGE_ID, useAp: 0, score: 0, playStatus: 0, clearMissionIds: [] });
    next = { stageId: START_STAGE_ID };
  }
  // Prova automatica delle missioni (tools/ldplayer/smoke_quests.ps1): se esiste
  // save/smoke.json {"stageId": N} l'elenco contiene solo quella missione, nuova;
  // {"stageIds": [N, ...]} (es. i tour 991001-991008) contiene solo quelle, tutte nuove
  const smokePath = path.join(path.dirname(SAVE_FILE), 'smoke.json');
  if (fs.existsSync(smokePath)) {
    const smoke = JSON.parse(fs.readFileSync(smokePath, 'utf8'));
    const ids = Array.isArray(smoke.stageIds) ? smoke.stageIds : [smoke.stageId];
    const rows = ids.map((id) => stages.find((x) => x.stageId === id)).filter(Boolean);
    if (rows.length) {
      stories.length = 0;
      for (const r of rows) stories.push({ stageId: r.stageId, useAp: 0, score: 0, playStatus: 0, clearMissionIds: [] });
      next = rows[0];
    }
  }
  send(res, 200, {
    ret: ret(),
    stories,
    newStageId: next ? next.stageId : ALL_CLEARED_NEW_STAGE,
    luxRank: 0,
    openRankingId: 0,
  });
}

// ---------------------------------------------------------------------------
// Proud Mode (I-200, docs/notes/mappe_storia.md#proud-mode): righe stage kind 4 di make-proud.js, stageId =
// 1 000 000 + stageId della storia, id = 1 000 000 + numero della missione.
// GET /stage/hard (azione 110, selezione della Proud Mode): stessa forma di /stage/160310.
// Il pulsante «Proud Mode» del client e' solo un flag (misc 125 != 0): lo sblocco e' del server.
// I-354 (user ruling 01-12, replaces the Story Quest 500 gate of 22-10): the original WW had no story gate, Proud quests
// were released in batches (proud_releases.json, proud-releases.js: 1-50 on 2017-01-26 ... 979 on 2021-06-09). The
// player's Story week (storyCtx, the Shop week used by events) decides which batches are released; within them Proud N
// opens after Proud N-1, like the Story (the original list = the cleared Proud quests + the next one, with «NEW»).
// ---------------------------------------------------------------------------
const PROUD_KIND = 4;
const PROUD_OFFSET = 1000000;
const proudRowsSorted = () => masterRows('stage').filter((r) => r.stageKind === PROUD_KIND && r.stageId > PROUD_OFFSET).sort((a, b) => a.id - b.id);
// Story date of the Proud releases: the last day of the shown Story week. The Shop week rotates inside a story tranche
// and starts again from its first week, so the latest date seen is kept (player.proudStoryDate): a released batch never
// closes again.
function proudStoryDate() {
  let day = null;
  try { day = String(storyCtx().shopTo).slice(0, 10); } catch { day = null; }
  const seen = player.proudStoryDate || null;
  if (day && /^\d{4}-\d\d-\d\d$/.test(day) && (!seen || day > seen)) { player.proudStoryDate = day; savePlayer(); return day; }
  return seen || day || '';
}
const proudReleased = (day = proudStoryDate()) => proudReleases.releasedUpTo(day);
function proudUnlocked(day) { return proudReleased(day) > 0; }
function nextProudRow() {
  const scores = player.stageScores || {};
  return proudRowsSorted().find((r) => !(r.stageId in scores));
}
// numero della Proud piu' avanzata superata (0 = nessuna): Beginner 41 «Complete up to story quest 3 in Proud Mode»
function lastProudNumber() {
  const scores = player.stageScores || {};
  let best = 0;
  for (const r of proudRowsSorted()) if (r.stageId in scores) best = Math.max(best, r.id - PROUD_OFFSET);
  return best;
}

// elenco di /stage/160310 e /stage/hard: le missioni superate e la prima non ancora superata, nell'ordine del numero
function questListOf(rows) {
  const scores = player.stageScores || {};
  const stories = [];
  let next = null;
  for (const r of rows) {
    if (r.stageId in scores) {
      stories.push({ stageId: r.stageId, useAp: r.useAp, score: scores[r.stageId], playStatus: STAGE_CLEARED,
        clearMissionIds: stageClearMissions(r.stageId) });
    } else {
      next = r;
      stories.push({ stageId: r.stageId, useAp: r.useAp, score: 0, playStatus: 0, clearMissionIds: [] });
      break;
    }
  }
  return { stories, next };
}

// storyDate: the Story date of the releases (default: the player's, proudStoryDate; the tests pass one)
function respondProudList(res, storyDate) {
  const day = storyDate || proudStoryDate();
  const released = proudReleased(day);
  const scores = player.stageScores || {};
  // released quests, plus any already cleared (never hidden again); after the last released one: newStageId 0,
  // so the client shows «Coming Soon!» on the cells after it, as in the original
  const rows = proudRowsSorted().filter((r) => r.id - PROUD_OFFSET <= released || r.stageId in scores);
  const open = released > 0 && rows.length > 0;
  const { stories, next } = open ? questListOf(rows) : { stories: [], next: null };
  if (!open) console.log(`[proud] /stage/hard: Proud Mode not released yet (Story date ${day}, first release 2017-01-26)`);
  send(res, 200, {
    ret: ret(),
    stories,
    newStageId: next ? next.stageId : ALL_CLEARED_NEW_STAGE, // chiusa (stories []) = 0 anche lei
    luxRank: 0,
    openRankingId: 0,
  });
}

// GET /stage/achievements (azione 169, schermata Quests con le categorie; I-037, docs/notes/server.md#achievements).
// Ogni coppia numeratore/denominatore (interi a 16 bit) e' il «Progress: N%» di una categoria; COMPLETE quando
// numeratore >= denominatore, quindi 0/0 = COMPLETE (il difetto di prima: tutte le categorie complete).
// - main = Story: obiettivi compiuti delle missioni Standard (1-979) e Proud (note di versione 2.2.0: «completion
//   percentage for Standard Mode and Proud Mode challenges»); denominatore = tutti gli obiettivi di quelle missioni.
// - strength (Special) / event (Events): tabAchievement, every unlocked quest the tab lists now, catalog banners included.
// - multi (Union Cross): multiAchievement, the served quests of the event the panel shows now (user 06-12, as Special/Events).
// - colosseumRank 0 e pvpRanking con rank 0: il client scrive «---» (nessuna classifica).
const ACHIEVEMENT_EMPTY = { numerator: 0, denominator: 1 };
function storyAchievement() {
  const done = player.clearMissions || {};
  let numerator = 0, denominator = 0;
  for (const r of masterRows('stage')) {
    const story = r.stageKind === 1 && r.id >= 1 && r.id <= STORY_LAST;
    const proud = r.stageKind === PROUD_KIND && r.stageId > PROUD_OFFSET;
    if (!story && !proud) continue;
    const n = Math.min(3, r.validSubmission || 0);
    denominator += n;
    numerator += new Set((done[r.stageId] || []).filter((m) => m >= 1 && m <= n)).size;
  }
  return { numerator, denominator };
}
// Union Cross (user 06-12, as the Special / Events tabs): the served quests of the event the panel shows now (multi().current():
// the kept event, else the Story week's). A multiStage has ONE completion mission (clearmission*), paid at every clear
// (multi-rewards.js), so each quest is one objective, done when cleared (player.stageScores by multiStageId, respondMultiClear),
// as the Union Cross Catalog progress. No event or no served quest: 0/1.
function multiAchievement() {
  let cur = null;
  try { cur = multi().current(); } catch (e) { console.log(`[multi] achievements: ${e.message}`); }
  if (!cur || !cur.event) return ACHIEVEMENT_EMPTY;
  const ids = multiPages.stagesOf(cur.event, masterRows('multiStage').map((r) => r.multiStageId));
  if (!ids.length) return ACHIEVEMENT_EMPTY;
  const scores = player.stageScores || {};
  return { numerator: ids.filter((id) => id in scores).length, denominator: ids.length };
}
function respondStageAchievements(res) {
  const main = storyAchievement(), strength = specialAchievement(), event = eventAchievement(), multiA = multiAchievement();
  const cap = (v) => Math.min(0x7fff, v); // il client li legge come short
  send(res, 200, {
    ret: ret(),
    stageAchievement: {
      mainNumerator: cap(main.numerator), mainDenominator: cap(main.denominator),
      strengthNumerator: cap(strength.numerator), strengthDenominator: cap(strength.denominator),
      eventNumerator: cap(event.numerator), eventDenominator: cap(event.denominator),
      multiNumerator: cap(multiA.numerator), multiDenominator: cap(multiA.denominator),
      // the Quests tile «PVE <rank>» (0 = «---»): the live Coliseum season's shown rank, as in the 124 response
      colosseumRank: (() => { try { return colosseum().shownRankNow(); } catch (e) { return 0; } })(),
      // the «Select a mode.» PVP card: rankingStatus 5 = disabled with «No event is being held.» when no PvP week can be played
      // (routes-pvp.js achievementsRanking; client research 30-11), 2 = a week is live
      pvpRanking: (() => { try { return pvp().achievementsRanking(sessionRealMs()); } catch (e) { console.log(`[pvp] achievements: ${e.message}`); return { rankingStatus: 5, userPvpRanking: { rank: 0, class: 0, point: 0 } }; } })(), // error: card off
    },
  });
}

// In tutte le risposte di avvio "maintenance" va OMESSO: il client controlla che
// il suo tipo JSON sia null. Anche un 0 numerico vale come manutenzione attiva.

function respondSession(res) {
  // Risposta di sessione: due stringhe, entrambe decise da noi.
  send(res, 200, {
    nativeSessionId: SESSION.nativeSessionId,
    sharedSecurityKey: SESSION.sharedSecurityKey,
  });
}

function respondBootstrap(res) {
  // GET /login/token?m=0. "url" non e' una base: e' l'URL
  // completo della richiesta di sessione (corpo UUID, deviceType, nativeToken;
  // risposta {nativeSessionId, sharedSecurityKey}).
  send(res, 200, {
    url: `${SESSION_BASE}/session`,
    nativeToken: SESSION.nativeToken,
  });
}

function send(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  // risposte grandi (inventario completo): il client impiega secondi a leggerle
  if (body.length > 200000) console.log(`[send] risposta di ${Math.round(body.length / 1024)} KB`);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
  });
  res.end(body);
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------
function handler(scheme) {
  return (req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
     beginStatScope();
     try {
      let buf = Buffer.concat(chunks);
      // Le GET portano il payload cifrato nella query: ?m=0&v=<base64>. Lo si
      // tratta come se fosse il corpo, cosi' passa dallo stesso decodificatore.
      const qv = new URLSearchParams(req.url.split('?')[1] || '').get('v');
      if (!buf.length && qv) buf = Buffer.from('v=' + encodeURIComponent(qv));
      const kind = route(req.url);
      const entry = {
        scheme,
        method: req.method,
        url: req.url,
        headers: req.headers,
        handled: Boolean(kind),
        route: kind,
        ...parseBody(buf, req.headers),
      };
      logRequest(entry);
      if (req.url.split('?')[0] === '/user/start') noteGameAtHome();   // KHUX_RESOURCE_STATE
      // chiusura dei periodi delle missioni prima di ogni altra elaborazione (spec 3.6)
      if (player.created) settleClock();
      // PvP week-end prizes (PvP Part 5): before any handler can prune the finished week
      if (player.created && player.pvp) { try { pvp().settleWeeks(); } catch (e) { console.log(`[pvp] settleWeeks: ${e.message}`); } }

      // I-018: «Save User Data» records the Dark Road responses, each with its own shape (dark-save.js); first, so that
      // /dark/tutorial/status never reaches the KHUX tutorial handler (route() matches «tutorial/status» anywhere)
      // I-327: the Dark Road data download (resource size 277, resource list 257, masters) and its files
      const dp = req.url.split('?')[0].toLowerCase();
      if (dp.startsWith('/resource/dark/')) return darkRes.serveFile(req, res);
      if (dp.startsWith('/darkmaster/')) return darkRes.serveMaster(req, res);
      if (dp === '/dark/system/resourcesize') {
        const size = darkRes.sizeFor(entry.bodyDecoded?.resourceRevision, SESSION_BASE);
        console.log(`[dark] resourcesize: client ${entry.bodyDecoded?.resourceRevision}, ours ${darkRes.revision()}, size ${size}`);
        return send(res, 200, { ret: ret(), size });
      }
      if (dp === '/dark/system/resource') return send(res, 200, { ret: ret(), resource: darkRes.resourceBody(SESSION_BASE) });
      if (dp === '/dark/system/master') {
        // The two common tables (descriptor kind 0: misc = m065, shop = m072) are installed from the Dark index too: the
        // Dark home reads misc id 2000 unchecked (FUN_00b96544), so a game that never ran KHUX START crashed there
        // (SIGSEGV 0x10 on GLThread, fresh install on instance 1, 11-12). Served as in the KHUX index.
        const body = { ret: ret(), ...darkRes.masterIndex(sessionRevision(), SESSION_BASE) };
        for (const name of DARK_COMMON_MASTERS) {
          if (!masterBody(name)) continue;
          body[name] = { revision: sessionRevision(), url: `${SESSION_BASE}/master/${name}`, key: masterKey(name), md5: masterBodyCache.get(name).md5 };
          body.master.count += 1;
        }
        return send(res, 200, body);
      }
      // MENU > Notice inside Dark Road (300): the client opens popUpViewUrl[0] with no check, so the empty list crashed it
      // (user 11-12); our in-game Notices, as the KHUX popup (informationPopup). The same call at the Dark home entry opens
      // the Notices popup by itself, as in the original (the crash after it on a fresh install was the missing misc table)
      if (dp === '/dark/system/information/list') return send(res, 200, { ret: ret(), ...infoAlbum.informationPopup(SESSION_BASE) });
      player.dark = player.dark || {};
      darkScene.before(req.method, dp, player.dark);
      const dark = darkSave.darkResponse(req.method, req.url, { ret, serverTime, userName: player.name,
        dark: player.dark, body: entry.bodyDecoded, save: savePlayer });
      if (dark) return send(res, 200, darkScene.after(req.method, dp, player.dark, dark));
      if (kind === 'status') return respondStatus(res);
      if (kind === 'login') return respondLogin(res);
      if (kind === 'coppa') return respondCoppa(res);
      if (kind === 'resourcesize') return respondResourceSize(res, entry.bodyDecoded);
      if (kind === 'master') return respondMaster(res);
      if (kind === 'masterfile') return respondMasterFile(req, res);
      if (kind === 'resource') return respondResource(res, entry.bodyDecoded);
      if (kind === 'resourceev') return respondResourceEv(res);
      if (kind === 'resourcefile') return respondResourceFile(req, res);
      if (kind === 'tutorialstatus') return respondTutorialStatus(res, entry.bodyDecoded);
      if (kind === 'khuxlogin') return respondKhuxLogin(res);
      if (kind === 'loginbonus') return respondLoginBonus(res);
      if (kind === 'usercreate') return respondUserCreate(res, entry.bodyDecoded);
      if (kind === 'userkeyblade') return respondUserKeyblade(res);
      if (kind === 'keybladeupdate') return respondKeybladeUpdate(res, entry.bodyDecoded);
      if (kind === 'userdeck') return respondUserDeck(res);
      if (kind === 'kbsubslot') return kbEvo().respondSubslot(res, req.method, entry.bodyDecoded);
      if (kind === 'kbenhance') return kbEvo().respondEnhance(res, entry.bodyDecoded);
      if (kind === 'kbburstmax') return kbEvo().respondBurstMax(res, entry.bodyDecoded);
      if (kind === 'passivepage') return kbEvo().respondPassivePage(res); // pagina passiveSettingList, I-065
      if (kind === 'passivelist') return kbEvo().respondPassiveList(res, entry.bodyDecoded); // PUT /passive/list (249), I-065
      // Pet (server/pet.js, solo con KHUX_PET=1): 170-175 e 236
      if (kind === 'petprofile') { notePetProfile(entry.bodyDecoded, req.url); return pet().respondProfile(res); }
      if (kind === 'petparts') return pet().respondParts(res);
      if (kind === 'petcoordall') return pet().respondCoordinateAll(res);
      if (kind === 'petcoordmembers') return respondPetCoordMembers(res);
      if (kind === 'petcoordupdate') return pet().respondCoordinateUpdate(res, entry.bodyDecoded);
      if (kind === 'petname') return pet().respondName(res, entry.bodyDecoded);
      if (kind === 'petsubslot') return pet().respondSubslot(res, entry.bodyDecoded);
      if (kind === 'petexpedition') return pet().respondExpedition(res, req.method, entry.bodyDecoded, req.url.split('?')[0]);
      if (kind === 'medalpreremove') return pet().respondPreremove(res, '/user/medal/preremove', entry.bodyDecoded);
      // GET /stage/pickup (azione 250, dopo ogni clear): missioni in evidenza, sotto la chiave
      // che il client cerca. Nessuna in evidenza: []
      if (kind === 'stagepickup') return send(res, 200, { ret: ret(), pisckupStages: [] });
      if (kind === 'usermedal') return respondUserMedal(res);
      // GET /user/skill (azione 13): userSkills completa. Senza risposta il client restava con la lista
      // vuota e la cella di una medaglia con skill (Scrooge, Overwrite) cercava il suo userSkillId nella
      // tabella delle skill senza trovarlo: crash.
      // Moogle Shop > Traits > Select Medal (I-121, banco 14-10)
      if (kind === 'userskill') return send(res, 200, { ret: ret(), userSkills: userSkillsData() });
      // GET /user/detail (azione 4, risposta userData.userDetail): dettaglio di un altro giocatore, chiesto
      // toccando la medaglia del friend nella lista amici (I-186). L'unico friend (supportUserId 1) e' il giocatore stesso
      if (kind === 'userdetail') return send(res, 200, { ret: ret(), userData: { userDetail: userDetailData() } });
      if (kind === 'medalsell') return respondMedalSell(res, entry.bodyDecoded);
      if (kind === 'medallock') return respondMedalLock(res, entry.bodyDecoded);
      if (kind === 'medalenhance') return respondMedalEnhance(res, entry.bodyDecoded);
      if (kind === 'medalshuffle') return respondMedalShuffleSkill(res, entry.bodyDecoded);
      if (kind === 'medalevolve') return respondMedalEvolve(res, entry.bodyDecoded);
      if (kind === 'medalremove') return respondMedalRemove(res, entry.bodyDecoded);
      if (kind === 'materialsell') return respondMaterialSell(res, entry.bodyDecoded);
      if (kind === 'moogleshopbuy') return respondMoogleshopBuy(res, entry.bodyDecoded);
      if (kind === 'medalmax') return respondMedalMax(res, entry.bodyDecoded);
      if (kind === 'unionparade') return respondUnionParade(res);
      if (kind === 'unionchange') return respondUnionChange(res, entry.bodyDecoded);
      if (kind === 'userupdate') return respondUserUpdate(res, entry.bodyDecoded);
      // GET /user/mission/list (azione 189): missions[] e beginnerLimitTime
      if (kind === 'missionlist') { const missions = missionsData(); const beginner = beginnerLimitTime(); savePlayer(); return send(res, 200, { ret: ret(), missions, beginnerLimitTime: beginner }); }
      if (kind === 'usermission') return respondUserMission(res); // GET /user/mission (187)
      if (kind === 'beginnerpage') return respondBeginnerPage(res); // WebView «Beginner's Guide»
      if (kind === 'beginnerimg') return respondBeginnerImg(res, req.url);
      if (kind === 'darkhelp') return require('./dark-help').serve(res, req.url);
      // Notices (azioni 30/31, WebView /web/notices) e Album (17): server/routes-info-album.js
      if (kind === 'infolist') return send(res, 200, { ret: ret(), ...infoAlbum.informationList(SESSION_BASE) });
      if (kind === 'infopopup') return send(res, 200, { ret: ret(), ...infoAlbum.informationPopup(SESSION_BASE) });
      // Shop > Draw (azioni 75/76) e pagine/immagini dei banner
      if (kind === 'gachalist') return respondGachaList(res);
      if (kind === 'gachadraw') return respondGachaDraw(res, entry.bodyDecoded);
      if (kind === 'gachapetdraw') return respondPetDraw(res, entry.bodyDecoded);
      if (kind === 'gachaweb') return req.method === 'POST' ? respondGachaPost(res, req.url) : respondGachaWeb(res, req.url);
      if (kind === 'specialweb') return req.method === 'POST' ? respondSpecialPost(res, req.url) : respondSpecialWeb(res, req.url);
      if (kind === 'raidweb') return req.method === 'POST' ? respondRaidPost(res, req.url) : respondRaidWeb(res, req.url);
      if (kind === 'colosseumweb') return req.method === 'POST' ? respondColosseumPost(res, req.url) : respondColosseumWeb(res, req.url);
      if (kind === 'eventweb') return req.method === 'POST' ? respondEventPost(res, req.url) : respondEventWeb(res, req.url);
      if (kind === 'avatarweb') return req.method === 'POST' ? respondAvatarPost(res, req.url) : respondAvatarWeb(res, req.url);
      if (kind === 'multiweb') return req.method === 'POST' ? respondMultiPost(res, req.url) : respondMultiWeb(res, req.url);
      if (kind === 'catalogweb') return respondGameCatalogWeb(res, req.url);
      if (kind === 'coinweb') return respondCoinIcon(res, req.url);
      if (kind === 'medalweb') return respondMedalWeb(res, req.url, req);
      // tempi del popup Notices (segnalazione dell'utente 19-10: a volte resta vuoto a lungo al primo avvio): la
      // pagina chiama /web/notices/shown appena disegnata; il log dice quanto e' passato dalla richiesta
      if (kind === 'noticesshown') {
        const q = new URLSearchParams((entry.url || req.url || '').split('?')[1] || '');
        console.log(`  [notices] pagina disegnata ${noticesServedAt ? Date.now() - noticesServedAt : '?'} ms dopo la richiesta; fasi nella WebView (ms): risposta ${q.get('resp')}, DOM ${q.get('dom')}, primo disegno ${q.get('paint')}, load ${q.get('load')}, ora ${q.get('now')}`);
        res.writeHead(204);
        return res.end();
      }
      if (kind === 'noticespage') {
        noticesServedAt = Date.now();
        const buf = Buffer.from(withPhone(infoAlbum.noticesPage(realNow(), { weeklyBoard })), 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length });
        return res.end(buf);
      }
      if (['agreementpage', 'licensepage', 'helppage', 'creditspage', 'closedpage'].includes(kind)) {
        const buf = Buffer.from(withPhone({ agreementpage: legalPages.agreementPage, licensepage: legalPages.licensePage,
          helppage: legalPages.helpPage, creditspage: legalPages.creditsPage, closedpage: legalPages.closedPage }[kind]()), 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length });
        return res.end(buf);
      }
      if (kind === 'album') return send(res, 200, { ret: ret(), ...infoAlbum.albumData(albumMedalList(), masterRows('medal'),
        (t) => (medalGuilt.GUILT_RANGES[t] || {}).max || 0) });
      // chat del party: /user/chat (6), /payment/info (24) e il servizio in chiaro sotto /chatsvc (server/routes-chat.js)
      if (['userchat', 'paymentinfo', 'chatsvc'].includes(kind)) {
        return chatRoutes.respondChat({ player, savePlayer, serverTime, ret, publicUrl: PUBLIC_URL,
          stampIds: () => masterRows('stamp').filter((r) => r.validStamp).map((r) => r.stampId) },
          res, kind, req.method, req.url, entry.bodyJson || entry.bodyDecoded);
      }
      // Party (82, 87) e classifiche (129-140, 178-184): server/routes-party-ranking.js
      if (['partylogin', 'partysearch', 'rankinglist', 'partycreate', 'party', 'partymembers', 'partydetail', 'partyupdate', 'partyleave', 'partyemptylist'].includes(kind)) {
        return respondPartyRanking(partyDeps(), res, kind, req.url.split('?')[0].toLowerCase(), entry.bodyDecoded);
      }
      // Avatar Boards: GET /user/sphere (azione 10, sostituisce l'elenco), POST /user/sphere/check e
      // /check/170119 (azioni 60/61: userSphere in merge, closeEventSphereBoardIds se checkTypes ha 3)
      if (kind === 'spherelist') { const userSphere = userSphereAll({ setSent: true }); savePlayer(); return send(res, 200, { ret: ret(), userSphere }); }
      if (kind === 'sphereupdate') return respondSphereUpdate(res, entry.bodyDecoded);
      if (kind === 'spherebuy') return respondSphereBuy(res, entry.bodyDecoded);
      if (kind === 'spherecheck') return respondSphereCheck(res, entry.bodyDecoded);
      if (kind === 'missionreceive') return respondMissionReceive(res, entry.bodyDecoded);
      if (kind === 'userdetailupdate') return respondUserDetailUpdate(res, req.url.split('?')[0], entry.bodyDecoded);
      // GET /moogleshop/list: moogleshops[] = {moogleshopId, limitCount} (acquisti
      // gia' fatti per riga); le righe vendute stanno nella tabella master moogleshop
      // Prova (10 ottobre): con la tabella piena ma moogleshops vuoto il client scrive «No
      // items available.»: si elencano le righe attive, limitCount = scambi rimasti
      if (kind === 'moogleshoplist') {
        const bought = moogleshopBought();
        return send(res, 200, { ret: ret(), moogleshops: moogleshopListed().map((r) => ({
          moogleshopId: r.moogleshopId, limitCount: r.count ? Math.max(0, r.count - (bought[r.moogleshopId] || 0)) : 0 })) });
      }
      if (kind === 'stagelist') return respondStageList(res);
      if (kind === 'stagehard') return respondProudList(res);
      if (kind === 'stageachievements') return respondStageAchievements(res);
      if (kind === 'stagestart') return respondStageStart(res, entry.bodyDecoded);
      if (kind === 'stagecontinue') return respondStageContinue(res, req.url.split('?')[0], entry.bodyDecoded);
      if (kind === 'stageclear') return respondStageClear(res, entry.bodyDecoded);
      if (kind === 'aprecover') return respondApRecover(res);
  if (kind === 'stageevent') return respondStageEvent(res, entry.bodyDecoded);
  if (kind === 'usernotice') return raid().notice(res);
  if (kind === 'useroption') return respondUserOption(res, entry.bodyDecoded);
  // PvE Coliseum (actions 124-128, 139/140/180): server/routes-colosseum.js
  if (kind === 'colosseum') return colosseum().list(res);
  if (kind === 'colosseumrewardlist') return colosseum().rewardList(res);
  if (kind === 'colosseumstart') return colosseum().start(res, entry.bodyDecoded);
  if (kind === 'colosseumretire') return colosseum().retire(res, entry.bodyDecoded);
  if (kind === 'colosseumclear') return colosseum().clear(res, entry.bodyDecoded);
  if (kind === 'colosseumranking') return colosseum().ranking(res, req.url.split('?')[0].toLowerCase());
      // GET /campaign (azione 143): campaigns, array di int (id delle campagne attive): the raid AP 0 campaign in the bonus hours
      if (kind === 'campaign') return send(res, 200, { ret: ret(), campaigns: servedCampaignIds() });
      if (kind === 'luxuptime') return respondLuxUpTime(res, req.method);
      if (kind === 'shopcampaign') return respondShopCampaign(res, req.headers);
      // POST /ranking/reward/check (azione 142): il client
      // vuole tre array in radice (lastRankingResults, rankingRewardIds, openRankingIds),
      // poi rankingReward: array vuoto = nessun premio di classifica.
      // Senza: «200 ERROR :142» al Challenge della Daily del Coliseum (banco 14-10)
      // High Score Challenge (routes-hsc.js): the «Score Ranking Results» popup of a new bracket, once; else the empty arrays
      // PvP (Part 5): {type: 6} from the PvP Rankings scene sends the end-of-week results (Ranking_Result_PvP popup), once
      if (kind === 'rankingrewardcheck' && Number(entry.bodyDecoded?.type) === 6) {
        let body = { lastRankingResults: [], rankingRewardIds: [], openRankingIds: [], rankingReward: [] };
        try { body = pvp().rewardCheck(); } catch (e) { console.log(`[pvp] rewardCheck: ${e.message}`); }
        return send(res, 200, { ret: ret(), ...body });
      }
      if (kind === 'rankingrewardcheck') return hsc().respondRewardCheck(res, entry.bodyDecoded); // HSC only on {type: 5}
      if (kind === 'hscranking') return hsc().respondRanking(res, req.url.split('?')[0].toLowerCase());
      // x3 [ex tres]: the x3 top, Classic Kingdom, its rankings, the Limited-Time Challenge, Community off (routes-xtres.js)
      if (routesXtres.routeXtres(req.url.split('?')[0].toLowerCase())) return xtres().handle(kind, res, req.url.split('?')[0].toLowerCase(), entry.bodyJson || entry.bodyDecoded || {});
      if (kind === 'hscrewardlist') return hsc().respondRewardList(res);
      if (kind === 'pvp') return respondPvp(res, req.url.split('?')[0], req.method, entry.bodyDecoded);
      // Raid (azioni 240, 122, 123, 120, 121): server/routes-raid.js
      if (kind === 'raidlist') return raid().list(res);
      if (kind === 'raidstart') return raid().start(res, entry.bodyDecoded);
      if (kind === 'raidclear') return raid().clear(res, entry.bodyDecoded);
      if (kind === 'raidreward') return raid().reward(res);
      if (kind === 'raidmember') return raid().member(res, entry.bodyDecoded);
      // GET /user/support: la medaglia di supporto del giocatore (supportUser). Con
      // medalId 0 la home cerca la medaglia 0 e va in crash (riga nulla):
      // si usa la prima medaglia del deck, con la keyblade iniziale.
      // POST /user/support/update {supportMedalId = userMedalId} (azione 47, Share del dettaglio della medaglia):
      // stessa risposta della 19; la medaglia scelta resta in player.supportUserMedalId.
      if (kind === 'usersupport') {
        const sid = Number(entry.bodyDecoded?.supportMedalId);
        if (sid && userMedalList().some((u) => u.userMedalId === sid)) {
          player.supportUserMedalId = sid; savePlayer();
          console.log(`  [support] medaglia condivisa ${sid}`);
        }
        const shared = player.supportUserMedalId && userMedalList().find((u) => u.userMedalId === player.supportUserMedalId);
        const m = shared || startingInventory().medals[0] || { userMedalId: 0, medalId: 0 };
        return send(res, 200, {
          ret: ret(),
          supportUser: {
            supportUserId: partyPair.localUserId(), userName: player.name, level: luxRankFor(player.lux),
            ...playerTitleIds(), partyId: partyPair.localPartyId(player),
            userKeybladeId: favoriteKeybladeId(), keybladeId: favoriteKeyblade().keybladeId,
            userMedalId: m.userMedalId, medalId: m.medalId, lastActionDatetime: serverTime(),
          },
        });
      }
      // GET /stage/support/list (azione 111, chiave "supportUsers"): prima della
      // scelta del deck. Con la lista vuota il client va in crash sulle statistiche di una
      // medaglia senza riga. Elemento con userMedal,
      // userSkills[] e userAvatar. Un
      // supporto: il giocatore stesso, con la medaglia condivisa (Share).
      if (kind === 'supportlist') {
        const now = serverTime();
        const medal = sharedMedalData(now);
        const self = medal && selfPlayerElement(now, medal);
        const supportUsers = questSupport?.list(self) ?? (self ? [self] : []);
        return send(res, 200, { ret: ret(), supportUsers });
      }
      // GET /user/avatar (21), /user/avatar/all (22), /user/avatar/parts (23)
      if (kind === 'useravatar') {
        const p = req.url.split('?')[0];
        if (p === '/user/avatar/parts') return send(res, 200, { ret: ret(), userAvatarParts: userAvatarPartsData() });
        if (p === '/user/avatar/all') return send(res, 200, { ret: ret(), userAvatars: userAvatarsData() });
        return send(res, 200, { ret: ret(), userAvatar: userAvatarData() });
      }
      if (kind === 'useravatarupdate') return respondAvatarUpdate(res, entry.bodyDecoded);
      // GET /user/point (azione 2) e POST /user/sphere/reset (azione 62): solo
      // userData.userPoint
      if (kind === 'userpoint') return send(res, 200, { ret: ret(), userData: { userPoint: userPointData(serverTime()) } });
      // GET /user/stone (azione 7): i jewel. freeStone = guadagnati in
      // gioco (premi delle missioni), payStone = comprati (sempre 0)
      if (kind === 'userstone') return send(res, 200, { ret: ret(), userStone: { freeStone: player.freeStone || 0, payStone: 0 } });
      // GET /user/shop (azione 8): userBenefits[] {benefitId, endDatetime} = il benefit VIP guadagnato (vip-benefit.js)
      if (kind === 'usershop') return send(res, 200, { ret: ret(), userBenefits: vipBenefits() });
      // Presents: GET /user/present (azione 20) e POST /user/present/receive (azione 49)
      if (kind === 'userpresent') return respondUserPresent(res);
      if (kind === 'presentreceive') return respondPresentReceive(res, entry.bodyDecoded);
      // GET /user/material (azione 16): userMaterials[]
      if (kind === 'usermaterial') return send(res, 200, { ret: ret(), userMaterials: userMaterialsData() });
      if (kind === 'user') return respondUser(res);
      if (kind === 'userprofile') return respondUserProfile(res);
      if (kind === 'mypage') return respondMyPage(res);
      // GET /user/birthday (azione 9): birthday = AAAAMM (anno = /100, mese =
      // %100), dalla data di POST /user/create. Con 0 il client tratta il giocatore come minore
      // di 13 anni: popup Name/Message senza messaggio (AvatarInfo_Comment_U13)
      // GET /user/title (azione 18): userTitles[] {userTitleId uint64, titleId}.
      // Titoli posseduti: quelli di categoria 1 («Default Title», li ha ogni giocatore) e quelli
      // guadagnati (player.titles). Li elenca il popup Titles del Profilo (Edit, Nameplate).
      if (kind === 'usertitle') {
        return send(res, 200, { ret: ret(), userTitles: userTitlesData() });

      }
      if (kind === 'userbirthday') {
        const m = /^(\d{4})-(\d{2})/.exec(player.birthday || '');
        return send(res, 200, { ret: ret(), birthday: m ? Number(m[1]) * 100 + Number(m[2]) : 0 });
      }
      if (kind === 'session') return respondSession(res);
      if (kind === 'bootstrap') return respondBootstrap(res);
      if (kind === 'multiclear') return respondMultiClear(res, entry.bodyDecoded || {}); // Union Cross clear (I-056)
      if (kind && kind.startsWith('multi')) return multi().respond(kind, res, entry.bodyDecoded);

      // PUT /emblem/list (188, login chain and the profile «Boosters» list): the owned Boosters; another player's profile: none
      if (req.url.split('?')[0].toLowerCase() === '/emblem/list') return send(res, 200, { ret: ret(), ...playerBoosters().list((entry.bodyDecoded || {}).userId) });
      const generated = schemaResponse(req.url.split('?')[0]);
      if (generated) return send(res, 200, generated);

      // Sconosciuta: rispondiamo il minimo che il client accetta, cioe' il solo
      // involucro "ret", perche' prosegua e ci mostri la richiesta successiva.
      // Scoprire la sequenza vale piu' che rispondere bene a una singola chiamata.
      send(res, 200, { ret: ret() });
     } catch (e) {
      // nessuna rotta deve poter abbattere il server: log con rotta e stack, risposta neutra
      console.log(`  [errore] rotta ${route(req.url)}: ${e && e.stack || e}`);
      if (!res.headersSent) send(res, 200, { ret: ret() });
     } finally {
      endStatScope();   // the synchronous part of the answer is done: later work (and the next request) stats again
     }
    });
  };
}

// Union Cross (server/multi.js): le funzioni del giocatore che gli servono
// Potenziamento/evoluzione dei keyblade e sub-slot (server/keyblade-evo.js)
var kbEvoInstance = null; // var: ownedKeyblades() puo' servire prima di questa riga
function kbEvo() {
  return kbEvoInstance ??= makeKeybladeEvo({
    ret, send, serverTime, masterRows, player, savePlayer, ownedKeyblades, userMedalList, stackedMedalList,
    userKeybladesData, userDecksData, userMaterialsData, userTitlesData, USER_KEYBLADE_ID,
    // full gauge: the traits of the active deck and of its 6th slot (Spirit), I-483
    deckMedalIds: (id) => [...sentKeybladeDeck(id),
      petOn() ? petBaseSlotMedal(player, deckIdOf(id, activeDeck(id)), new Set(userMedalList().map((m) => m.userMedalId))) : 0],
    luxLevel: () => luxRankFor(player.lux), // condizioni Lux delle passive (PUT /passive/list)
  });
}

// Burst: livello, isGuilt e liste guiltBurstFirst/MaxUserMedalIds (server/guilt-burst.js)
var guiltBurstInstance = null;
function guiltBurst() {
  return guiltBurstInstance ??= makeGuiltBurst({ getPlayer: () => player, userMedalList, masterRows });
}

// userDetail.isGuilt: Power Bangle, premio della Quest 34 (guida dell'utente p. 16, khuxwiki;
// docs/notes/guilt.md). lastClearStageId e' uno stageId, il confronto e' sul numero della
// missione (campo id di stage, come userDetail.lastClearStageId). Con KHUX_GUILT_BURST_LV (livello
// fisso per le prove del Burst) sempre 1, come prima.
const POWER_BANGLE_QUEST = 34;
function isGuiltUnlocked() {
  const fixed = process.env.KHUX_GUILT_BURST_LV;
  if (fixed !== undefined && fixed !== '' && Number(fixed) > 0) return 1;
  return stageNumber(player.lastClearStageId) >= POWER_BANGLE_QUEST ? 1 : 0;
}

// Pet / 6° slot (server/pet.js, KHUX_PET=1)
var petInstance = null;
function pet() {
  return petInstance ??= makePet({
    ret, send, serverTime, masterRows, player, savePlayer, userMedalList, userMedalElement, schemaResponse,
    realNow, outTime, monthIndex: clock.monthIndex, weekEnd: clock.weekEnd, monthEnd: clock.monthEnd,
    medalResumption: medalResumptionData, vipUntil, monthlyUntil,
    pvpRemovals: (ids) => { try { return pvp().removals(ids); } catch (e) { return []; } },
    deckRemovals, subslotRemovals: (id) => kbEvo().subslotRemovals(id), // I-038
  });
}
// I-329: the Spirit unlocks after Story Quest 14 «The Mine Pt. 2» (reference/pet/NOTE.md §1), not from the tutorial.
// userDetail.isPet follows the Story at once (petUnlocked), so the /stage/clear of Quest 14 already says 1 and the Home shows
// the Spirit (user 29-11: before, only after a relogin). The client creates its pet only from its own /pet/profile (170, no
// userId): in the startup chain when isPet is 1, and later by itself when isPet is 1 and it has no pet yet (pre-battle deck /
// Equipment, FUN_008f1468 of the WW 4.3.1 client). The pet data it copies into that pet without checking it (petSubslot,
// petSubslots of 237, 6th slot, steal) follow petOn: the pet built this session (player.sessionPet, set at the login and by
// notePetProfile), never a pet the client has not built (I-005 crash).
const PET_UNLOCK_QUEST = 14;
function petUnlocked() {
  return PET_ENABLED && stageNumber(lastStoryStageId()) >= PET_UNLOCK_QUEST; // the Story, not the Tour (lastClearStageId)
}
// GET /pet/coordinate/members (177): no Spirit on the home square before Story Quest 14 unlocks it (a new save showed one next
// to the avatar, owner 19-12): an empty list, as served before 18-12
function respondPetCoordMembers(res) {
  if (!petUnlocked()) return send(res, 200, { ret: ret(), userDataList: [] });
  return pet().respondCoordinateMembers(res);
}
function petOn() {
  return player.sessionPet === undefined ? petUnlocked() : player.sessionPet === 1;
}
// own GET /pet/profile served (body or query without userId; with one it is a support's pet): the client has its pet now
function notePetProfile(body, url = '') {
  const other = Number(body?.userId || new URLSearchParams(String(url).split('?')[1] || '').get('userId') || 0);
  if (!other && petUnlocked()) player.sessionPet = 1;
}
// petSubslot per le azioni 55/56: spento = il segnaposto di prima (tutto a 0)
function petSubslotNow() {
  return petOn() ? pet().petSubslotData()
    : { subslotUserMedalIds: [], openSkillIds: [], rank: 0, pt: 0, magnification: 0 };
}

// Union Cross schedule (make-multi.js: game_data/multi_events.json = {events, first}); read once, null without the file
let multiSchedule;
function multiScheduleData() {
  if (multiSchedule === undefined) {
    try { multiSchedule = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'multi_events.json'), 'utf8')); } catch (e) {
      console.log(`[multi] game_data/multi_events.json not read (${e.code || e.message}): the placeholder event`);
      multiSchedule = null;
    }
  }
  return multiSchedule;
}
let multiInstance = null;
function multi(scope) {
  // Ordinary server callers still take the original solo path. An authorized
  // integration may pass player and room state already scoped to its transaction.
  if (scope !== undefined) return makeScopedMulti(scope);
  return multiInstance ??= makeMulti({
    ret, send, serverTime, masterRows, userPointData, userKeybladesData, schemaResponse, player, savePlayer,
    publicHost: () => (/^https?:\/\/([^/:]+)/.exec(PUBLIC_URL) || [])[1] || '127.0.0.1',
    schedule: multiScheduleData,
    storyDay: () => storyCtx().storyDay, // the Story week, as the other event modes
    keptKey: () => multiKeep().keptKey(), // written by the Union Cross Catalog (Keep); only while it is a past event of the Story
    keptBanner: () => multiKeep().keptBanner(), // one banner of the kept event kept on its own (user 07-12): always shown
    realNow, // the kept event replays its original week on the real clock (user 07-12)
    endTime: () => serverTimeAt(clock.weekEnd(realNow())), // end of the Story / Shop week
    stageTreasures: (multiStageId) => { multiPoiFor(multiStageId); return startTreasures({ stageId: multiStageId }); }, // also player.chestDrops for the clear
    rollPartyEnemies: id => { multiPoiFor(id); return stageEnemyDrops(id); },
    stageEnemyDrops: multiEnemyDrops, // also player.enemyDrops for the clear
    absUrl: (u) => (String(u || '').startsWith('/') ? WEB_BASE + u : u), // the card path of the multi row (make-multi.js)
    boards: multiBoardsData, // talkStart: the chat phrases owned from the start (make-multi-boards.js)
  });
}
// POI of a Union Cross stage: game_data/multi_poi.json (the map import, keyed by map key = stageBinId || multiStageId, as
// make-multi.js) copied into STAGE_POI under the multiStageId the first time a room uses it; none = no chests
let multiPoi;
function multiPoiFor(multiStageId) {
  if (STAGE_POI[multiStageId]) return;
  if (multiPoi === undefined) {
    try { multiPoi = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'multi_poi.json'), 'utf8')); } catch { multiPoi = {}; }
  }
  const st = masterRows('multiStage').find((r) => r.multiStageId === multiStageId);
  const poi = multiPoi[st?.stageBinId || multiStageId];
  if (poi) STAGE_POI[multiStageId] = poi;
  return STAGE_POI[multiStageId] || null;
}
// the enemy drops of a Union Cross room (their Cross Coin bags, original rows 800003-800030), rolled at /multi/create and kept in
// player.enemyDrops for the clear, as /stage/start; no pet Steal (a solo room)
function multiEnemyDrops(multiStageId, roomDrops) {
  multiPoiFor(multiStageId);
  const drops = startEnemyDrops({ stageId: multiStageId }, roomDrops);
  player.steal = null;
  return drops;
}

let multiDropMaps = null; // the reward / medal lookups of multiStageDrops, rebuilt when the master tables change
// medals dropped by a Union Cross quest (event page Banners, user 07-12): [{name, rare, pct}] from its map's chests and enemies
function multiStageDrops(multiStageId) {
  multiPoiFor(multiStageId);
  const poi = STAGE_POI[multiStageId] || {};
  const rr = masterRows('reward'), mr = masterRows('medal');
  if (!multiDropMaps || multiDropMaps.rr !== rr || multiDropMaps.mr !== mr) {
    multiDropMaps = { rr, mr, rewards: new Map(rr.map((r) => [r.rewardId, r])), medals: new Map(mr.map((m) => [m.medalId, m])) };
  }
  const { rewards, medals } = multiDropMaps;
  const out = new Map();
  for (const x of [...(poi.chests || []), ...(poi.enemies || [])]) {
    const r = rewards.get(x.reward);
    if (!r) continue;
    (r.type || []).forEach((t, i) => {
      const m = t === 3 ? medals.get((r.id || [])[i]) : null;
      if (!m) return;
      const pct = Math.round(((r.odds || [])[i] ?? 10000) / 100), k = `${m.name}|${m.rare}`, o = out.get(k);
      if (!o || pct > o.pct) out.set(k, { name: m.name, rare: m.rare, pct });
    });
  }
  return [...out.values()];
}
// node progress of a Cross Board for the Union Cross Catalog (as boardNodeProgress, but Cross Boards share sphereMasu rows: the
// masu is looked up by the board's masuId, routes-multi-boards.js); {} for a board not in the master
function crossBoardProgress(board) {
  if (!board) return {};
  const masu = masterRows('sphereMasu').find((r) => r.masuId === board.masuId), nodes = sphereCore.nodesOf(masterRows, board);
  const unlock = new Set((((player.multiSphere || {})[board.sphereBoardId] || {}).unlock || []).map(Number)), todo = nodes.filter((n) => !unlock.has(n));
  return { nodes: nodes.length, unlocked: nodes.length - todo.length, coinsLeft: sphereCore.costOf(masu, todo), coinsTotal: sphereCore.costOf(masu, nodes) };
}
// Union Cross Catalog (I-056, multi-pages.js): the events of multi_events.json, Keep / Remove of a past event (player.multiKept)
const multiEvents = () => { const s = multiScheduleData(); return Array.isArray(s?.events) ? s.events : []; };
const multiWeek = () => { const c = storyCtx(); return { storyDay: c.storyDay, shopFrom: c.shopFrom, shopTo: c.shopTo }; };
let multiKeepMemo = null;
const multiKeep = () => multiKeepMemo ??= multiPages.makeKeep({ events: multiEvents, week: multiWeek, player, savePlayer });
function multiPageCtx() {
  const served = masterRows('multiStage').map((r) => r.multiStageId), scores = player.stageScores || {};
  return { ...multiWeek(), keptKey: multiKeep().keptKey(), keptBanner: multiKeep().keptBanner(), wallet: crossWallet(),
    // Cross Boards of the event's coin (routes-multi-boards.js boardCountOf: the panel's coin rule)
    boardsOf: (e) => multiBoardRoutes.boardCountOf({ event: e, boards: multiBoardsData() }),
    // the event's Cross Boards with their web card and node progress (catalog card strip, detail page boards table; user 07-12)
    boardsOfEvent: (e) => multiBoardRoutes.boardIdsOf({ event: e, boards: multiBoardsData() }).map((id) => {
      const row = raidBoardIndex().sphere.get(id), pg = crossBoardProgress(row);
      return { id, name: row ? row.boardName || null : null, img: boardCardUrl('multi', id), nodes: pg.nodes ?? null, unlocked: pg.unlocked || 0,
        coinsLeft: pg.coinsLeft || 0, coinsTotal: pg.coinsTotal || 0 };
    }),
    servedIds: served,
    // the medals a Union Cross quest's map drops (chests and enemies of game_data/multi_poi.json, reward rows of the master), with
    // the best chance of a slot: the Banners section of the event page (user 07-12: which banner to play to farm which medal)
    stageDrops: multiStageDrops,
    // the event and row the Union Cross panel shows now (multi.js current: the kept event on the real clock, else the Story week)
    shownNow: () => { try { return multi().current(); } catch { return null; } },
    // a served quest of the detail page: its clear mission (multiStage clearmissionName) and whether it is cleared
    stageInfo: (id) => {
      const r = masterRows('multiStage').find((x) => x.multiStageId === id);
      // ${1:%s} = the name of clearmissionId in its table (clearmissionIdType 1 enemy, 5 keyblade, 6 skill), ${2:%d} = clearmissionNum
      const tbl = { 1: ['enemy', 'enemyId'], 5: ['keyblade', 'keybladeId'], 6: ['skill', 'skillId'] }[r && r.clearmissionIdType];
      const what = tbl ? (masterRows(tbl[0]).find((x) => x[tbl[1]] === r.clearmissionId) || {}).name : null;
      return { objective: r ? multiPages.missionText(r.clearmissionName, what, r.clearmissionNum) : null, cleared: id in scores };
    },
    // progress of an event: its served quests cleared (player.stageScores by multiStageId, respondMultiClear)
    progress: (e) => { const ids = multiPages.stagesOf(e, served); return { cleared: ids.filter((id) => id in scores).length, total: ids.length }; } };
}
// GET /web/multi (Details of the Union Cross panel, the hub card), /web/multi/event/<eventKey>[?from=catalog] (an event's detail page,
// BACK with from=catalog; unknown event: 404), /web/multi/board-img/v<N>/<sphereBoardId>.png (the Cross Board web cards) and
// /web/multi/img/v<N>/<eventKey>.png (its banner; none: 0.png, then 404)
function respondMultiWeb(res, url) {
  if (url.startsWith('/web/multi/lobby/')) return require('./party-lobby-web').respond(res, multi, url, false);
  const p = url.split('?')[0];
  const notFound = () => { const b = Buffer.from('not found', 'utf8'); res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length }); return res.end(b); };
  if (/^\/web\/multi\/?$/i.test(p)) {
    const b = Buffer.from(withPhone(withHubBack(multiPages.catalogPage(multiEvents(), multiPageCtx()))), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length });
    return res.end(b);
  }
  const det = /^\/web\/multi\/event\/([^/]{1,400})$/i.exec(p);
  if (det) {
    let key = null;
    try { key = decodeURIComponent(det[1]); } catch { key = null; }
    const from = new URLSearchParams(url.split('?')[1] || '').get('from');
    const html = key === null ? null : multiPages.detailPage(multiEvents(), key, { ...multiPageCtx(), fromCatalog: from === 'catalog' });
    if (!html) return notFound();
    const page = require('./party-lobby-web').detail(multi, key, html);
    const b = Buffer.from(withPhone(page), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length,
      ...(page === html ? {} : { 'Cache-Control': 'no-store' }) });
    return res.end(b);
  }
  if (/^\/web\/multi\/board-img\//i.test(p)) return respondBoardCard(res, 'multi', p);
  const m = /^\/web\/multi\/img\/(?:v\d+\/)?([A-Za-z0-9_-]{1,128})\.png$/.exec(p);
  const file = m && [`${m[1]}.png`, '0.png'].map((n) => path.join(MULTI_IMG, n)).find((x) => fs.existsSync(x));
  if (!file) return notFound();
  const b = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.length });
  return res.end(b);
}
// POST /web/multi/keep/<eventKey>[?banner=<bannerKey>] and /web/multi/unkeep (Keep / Remove of the Union Cross Catalog): JSON {ok, why?}
function respondMultiPost(res, url) {
  if (url.startsWith('/web/multi/lobby/')) return require('./party-lobby-web').respond(res, multi, url, true);
  const p = url.split('?')[0];
  const json = (code, o) => { const b = Buffer.from(JSON.stringify(o), 'utf8'); res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': b.length }); res.end(b); };
  const m = /^\/web\/multi\/keep\/([^/]+)$/i.exec(p);
  if (m) {
    let key = '';
    try { key = decodeURIComponent(m[1]); } catch { key = ''; }
    // ?banner=<bannerKey> (user 07-12): keep one banner of the event on its own
    const banner = new URLSearchParams(url.split('?')[1] || '').get('banner');
    const r = multiKeep().keep(key, banner);
    if (r.ok) console.log(`[multi] Union Cross Catalog: ${key}${banner ? ` banner ${banner}` : ''} kept`);
    return json(r.ok ? 200 : r.why === 'unknown event' || r.why === 'unknown banner' ? 404 : 409, r);
  }
  if (/^\/web\/multi\/unkeep$/i.test(p)) return json(200, multiKeep().unkeep());
  return json(404, { ok: false, why: 'unknown route' });
}

// ---------------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------------
function start(attach) {
  const serveGame = (kind, server, ...binding) => {
    if (typeof attach === 'function') { attach(kind, server); return server; }
    return server.listen(...binding);
  };
  console.log('--- server privato KHUX (fase B) ---');
  // MD5 dei pacchetti di risorse calcolati subito, non alla prima richiesta del client;
  // solo l'ultima versione (l'unica annunciata): con tutte, a dozzine di GB, il server si
  // metteva in ascolto dopo minuti e il client andava in timeout («28 ERROR :251», curl 28)
  // the chain of the latest version (resourcePlan): base pieces and appended packs
  const latest = latestResourceVersion();
  for (const v of (latest && resourceChain(latest)) || []) {
    const n = resourceFiles(v, 'data').length + resourceFiles(v, 'index').length;
    console.log(`risorse versione ${v}: ${n} file pronti`);
  }
  console.log('url consegnata al client :', PUBLIC_URL);
  console.log('nativeSessionId          :', SESSION.nativeSessionId);
  console.log('sharedSecurityKey        :', SESSION.sharedSecurityKey);
  console.log('log delle richieste      :', LOG_FILE);
  // una tabella che non passa lo schema non viene servita e il client tiene la sua copia vecchia senza errori
  // (20-10: burst scartata per 4 valori oltre int32, Lexaeus A 7★ fermo a x1.95): avviso all'avvio
  const allTables = fs.existsSync(MASTER_DIR) ? fs.readdirSync(MASTER_DIR).filter((f) => f.endsWith('.json') && MASTER_SCHEMA[f.slice(0, -5)]).length : 0;
  const served = masterTables().filter((n) => MASTER_SCHEMA[n]).length;
  if (served < allTables) console.log(`!!! MASTER: ${allTables - served} tabelle scartate dallo schema (vedi [master] sopra), il client non le riceve`);
  else console.log(`master                   : ${served} tabelle valide`);
  console.log();

  serveGame('http', http.createServer(handler('http')), HTTP_PORT, BIND_HOST, () => {
    console.log(`in ascolto su http://${BIND_HOST}:${HTTP_PORT}`);
  }).on('error', (e) => console.error('HTTP non avviato:', e.message));

  const key = path.join(CERT_DIR, 'server.key');
  const cert = path.join(CERT_DIR, 'server.crt');
  if (fs.existsSync(key) && fs.existsSync(cert)) {
    // Lo SNI dice quale host il client voleva raggiungere, anche quando l'handshake
    // poi fallisce: e' l'unico modo di vedere il nome se il DNS non passa da noi
    // (LDPlayer risolve fuori dal guest e noi dirottiamo solo il TCP).
    const sniSeen = new Set();
    serveGame('https', https.createServer(
      {
        key: fs.readFileSync(key),
        cert: fs.readFileSync(cert),
        SNICallback: (servername, cb) => {
          if (!sniSeen.has(servername)) {
            sniSeen.add(servername);
            console.log(`\x1b[36m[tls:sni]\x1b[0m ${servername}`);
          }
          cb(null);
        },
      },
      handler('https')
    ), HTTPS_PORT, BIND_HOST, () => {
      console.log(`in ascolto su https://${BIND_HOST}:${HTTPS_PORT}`);
    }).on('tlsClientError', (e, sock) => {
      const sni = sock.servername || '-';
      console.log(`\x1b[31m[tls:errore]\x1b[0m ${sni}  ${e.code || ''} ${e.message}`);
    }).on('error', (e) => console.error('HTTPS non avviato:', e.message));
  } else {
    console.log('HTTPS disattivato: certificato assente. Generalo con server/make-cert.sh');
  }

  if (typeof attach === 'function') return;
  multi().startPhoton(); // Photon emulator for the Union Cross rooms (photon.js; KHUX_PHOTON=0 off, KHUX_PHOTON_PORT)

  if (DNS_ENABLED) {
    // L'IP da annunciare e' quello della nostra url pubblica.
    const m = PUBLIC_URL.match(/^https?:\/\/([^/:]+)/);
    const ip = m ? m[1] : '127.0.0.1';
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
      console.log(`DNS disattivato: KHUX_PUBLIC_URL deve contenere un IP, non "${ip}"`);
    } else {
      startDns({ ip, hijack: HIJACK, upstream: DNS_UPSTREAM, port: DNS_PORT, host: BIND_HOST, logFile: DNS_LOG_FILE });
    }
  }
}

// Keyblade da dare senza passare dal premio (I-087), a ogni avvio e alla creazione del giocatore:
// 1. premi gia' ricevuti, cioe' primo completamento (clearGetItemType 13, es. stage 1110 ->
//    Treasure Trove) e obiettivi compiuti (submissionRewardType 13): riparazione dei salvataggi
//    (prima solo con player.keyblades assente; il salvataggio del 12-10 aveva la Quest 34 superata
//    senza Three Wishes);
// 2. serie senza nessun premio nel master 5.0.1: Moogle O' Glory (Moogle Quest), Sleeping Lion,
//    Counterpoint, Fenrir, Darkgnaw, Missing Ache, Diamond Dust (Proud Mode, assente), Stroke of
//    Midnight, Fairy Stars, Bad Guy Breaker (quest 595/683/880: con le righe 526-979 del master sono premi di
//    missione e da qui non passano piu'): altrimenti irraggiungibili (khuxwiki,
//    reference\keyblades\keyblade_levels.json «obtain»);
// 3. KHUX_KB_ALL=1: anche le serie della storia non ancora raggiunte (Divine Rose, Quest 433).
// KHUX_KB_UNOBTAINABLE=0 spegne il punto 2. Un keyblade per serie (grantKeyblade), mai doppioni.
function keybladeRewardIds() {
  const ids = [];
  for (const st of masterRows('stage')) {
    (st.clearGetItemType || []).forEach((t, i) => { if (t === 13) ids.push({ id: st.clearGetItemId[i], st, clear: true }); });
    (st.submissionRewardType || []).forEach((t, i) => { if (t === 13) ids.push({ id: st.submissionItemId[i], st, mission: i + 1 }); });
  }
  return ids;
}

// I-286: tester start saves up to 16-11 owned 14 series twice (make-package-save.js matched keybladeIds, not series):
// one keyblade per series, the higher level stays; a favorite or current keyblade on a dropped copy moves to the kept one
function dedupeKeybladeSeries() {
  const rows = new Map(masterRows('keyblade').map((r) => [r.keybladeId, r]));
  const keep = new Map(); // category -> kept entry
  const moved = new Map(); // dropped userKeybladeId -> kept userKeybladeId
  const starlightCat = rows.get(startingInventory().keybladeId)?.category;
  for (const k of player.keyblades || []) {
    const r = rows.get(k.keybladeId);
    if (!r) continue;
    // Starlight is always the implicit userKeybladeId 1 (ownedKeyblades): an explicit Starlight entry (tester start save
    // 2026-11-22, merged from the Proud save) showed it twice. Keep the higher level on the implicit one (user 22-11)
    if (r.category === starlightCat) {
      const cur = rows.get(kbEvo().starlightKeybladeId(startingInventory().keybladeId));
      if ((r.lv ?? 0) > (cur?.lv ?? 0)) player.starlightKeybladeId = k.keybladeId;
      moved.set(k.userKeybladeId, USER_KEYBLADE_ID);
      continue;
    }
    const own = keep.get(r.category);
    if (!own) { keep.set(r.category, k); continue; }
    const [hi, lo] = (r.lv > (rows.get(own.keybladeId)?.lv ?? 0)) ? [k, own] : [own, k];
    keep.set(r.category, hi);
    moved.set(lo.userKeybladeId, hi.userKeybladeId);
  }
  if (!moved.size) return 0;
  player.keyblades = player.keyblades.filter((k) => !moved.has(k.userKeybladeId));
  if (moved.has(player.favoriteKeybladeId)) player.favoriteKeybladeId = moved.get(player.favoriteKeybladeId);
  if (moved.has(player.currentUserKeybladeId)) player.currentUserKeybladeId = moved.get(player.currentUserKeybladeId);
  console.log(`[save] keyblade series owned twice: dropped userKeybladeIds ${[...moved.keys()].join(', ')} (I-286)`);
  return moved.size;
}

function grantMissingKeyblades() {
  player.keyblades = player.keyblades || [];
  dedupeKeybladeSeries();
  const cat = (id) => masterRows('keyblade').find((r) => r.keybladeId === id)?.category;
  const owned = () => new Set(ownedKeyblades().map((k) => cat(k.keybladeId)));
  const give = (id, why) => {
    if (owned().has(cat(id))) return;
    grantKeyblade(id);
    console.log(`[save] keyblade ${id} dato: ${why}`);
  };
  const rewards = keybladeRewardIds();
  for (const r of rewards) {
    const got = r.clear ? r.st.validClearGetItem && r.st.stageId in (player.stageScores || {})
      : ((player.clearMissions || {})[r.st.stageId] || []).includes(r.mission);
    if (got) give(r.id, `premio gia' ricevuto (stage ${r.st.stageId})`);
    else if (process.env.KHUX_KB_ALL === '1') give(r.id, `KHUX_KB_ALL (premio dello stage ${r.st.stageId})`);
  }
  if (process.env.KHUX_KB_UNOBTAINABLE !== '0') {
    const rewarded = new Set(rewards.map((r) => cat(r.id)));
    const base = masterRows('keyblade').filter((r) => r.lv === 0 && !rewarded.has(r.category));
    for (const r of base.sort((a, b) => a.category - b.category)) give(r.keybladeId, 'nessun premio nel master');
  }
}

// skill (I-146): qui e non accanto a migrateClock() perche' usa le tabelle (medalSkillTables, userMedalList)
// definite piu' avanti nel file
// id Organizzazione XIII (medalMapVersion 2), prima delle skill: migrateSkills cerca le medaglie nel master
// a master generated before the cut-in renumbering (I-225) still has the old ids: then neither the save migration nor
// the catalogue mapping runs (medal-renumber.js disabled), so save, catalogue and master keep agreeing
const cutinRenumbered = require('./medal-renumber').syncWithMaster(MASTER_DIR);
if (!cutinRenumbered) console.warn('[master] medal.json without the cut-in renumbering (I-225): regenerate it (make-game-tables.js) or run node server/medal-renumber.js; save migration off');
if (player.created) { migrateMedalMap(); if (cutinRenumbered) migrateCutinRenumber(); } else player.medalMapVersion = cutinRenumbered ? 3 : 2;
if (player.created) migrateLegacyDropMedals(); else player.legacyDropMedals = 1;
if (player.created) removeMissingDropMedals();
if (player.created && masterRows('rankingReward').length) returnLostPartPrizes();
// I-388 follow-up (user 09-12): a created save with no avatar data (the first ENDGAME start save, made without the tutorial's
// avatar editor) had no player model on the home screen: the tutorial's base avatar (the bench saves made through it)
if (player.created && !player.avatar) {
  player.avatar = { ...BASE_AVATAR, accessoriesPartsIds: [...BASE_AVATAR.accessoriesPartsIds] };
  player.gender = BASE_AVATAR.gender;
  console.log('[save] no avatar data: the base avatar of the tutorial');
}
// I-476: 7★ Medals reach LV 120: only with a master that has the original levels, else at a later start
if (!player.created) player.medalLevelVersion = 1;
else if (masterRows('medal').some((r) => r.type === 1 && r.maxLv === 120)) {
  const pending = !(player.medalLevelVersion >= 1);
  const n = medalLevel.migrateSave(player, new Map(masterRows('medal').map((r) => [r.medalId, r])), medalExpToPass, startingInventory().medals);
  if (n) console.log(`[save] I-476: ${n} 7★ Medal entries moved to the original level curve (old maximum LV 100 -> LV 120)`);
  if (pending) savePlayer();
}
if (player.created) { migrateSkills(); raiseScroogeSkills(); } else player.skillVersion = 1; // nuovo giocatore: gia' sulla tabella completa

if (player.created) {
  const before = JSON.stringify(player.keyblades || []);
  grantMissingKeyblades();
  if (JSON.stringify(player.keyblades) !== before) savePlayer();
}

// Initial migrations can save before the support exchange is ready.
var questSupport = require('./quest-support')(() => {
  const id = player.supportUserMedalId;
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const owned = userMedalList().find(m => m.userMedalId === id);
  const row = owned && medalSkillTables().medals.get(owned.medalId);
  if (row?.type !== 1 || row.validPack || !row.validBurst) return null;
  const now = serverTime();
  return selfPlayerElement(now, userMedalElement(owned, now), 1);
});
questSupport?.publish();
var weeklyBoard = require('./weekly-lux')(() => {
  if (!player.created) return null;
  const userData = { user: userObject(serverTime()), userDetail: userDetailData() };
  return { row: { userData, userAvatar: userAvatarData() },
    ...require('./party-lux').project(partyDeps()),
    colosseum: colosseumProjection(),
    current: player.weeklyLux, previous: player.previousWeeklyLux };
});

function colosseumProjection() {
  const scores = {};
  for (const [course, { last, bestAt }] of Object.entries(player.colosseum?.seasons || {})) {
    if (last > 0) scores[course] = { last, bestAt };
  }
  if (!Object.keys(scores).length) return null;
  return { scores, row: hscElement(serverTime(), player.lux || 0, 0) };
}
// Loading a save can initialize Coliseum routes before the channel exists.
if (weeklyBoard) colosseumMemo = null;
weeklyBoard?.publish();

const savedPair = require('node:worker_threads').workerData?.raids;
if (savedPair && !player.raid?.character) {
  require('./raid-rewards').raidState(player).character = savedPair.characters[partyPair.localUserId() - 1];
  savePlayer();
}

if (require.main === module) start();
module.exports = { SESSION, parseBody, start, route, multi };
// per i test senza client (server/test-medal-enhance.js, con KHUX_SAVE e KHUX_MASTER_DIR propri)
module.exports._test = {
  enemyDropTypes, chestDropTypes, // test-missing-drop-medals.js (I-440)
  beginStatScope, endStatScope, fileStat, pvp, migrateLegacyDropMedals, respondBeginnerPage, respondBeginnerImg, // test-legacy-drop-medals.js (I-407), test-beginner-guide.js
  checkCampaignGifts, respondUserPresent, respondPresentReceive, livePresents, // server/test-campaign-gifts.js (I-234)
  respondCoppa, // server/test-coppa.js (I-322)
  grantClearItems, // server/test-clear-skill.js
  respondTutorialStatus, SPIRIT_TUTORIAL_ENABLED, setSpiritTutorial: (on) => { spiritTutorialEnabled = !!on; }, // server/test-spirit-tutorial.js
  addBattleLux, luxRankFor, // server/test-level-coins.js (I-325)
  userDetailData, petSubslotNow, notePetProfile, respondPetCoordMembers, // server/test-pet-unlock.js (I-329)
  respondMedalSell, drawPointsUnlocked, albumMedalList, // server/test-draw-points.js (album after a sale: bug report 21-12)
  userTitlesData, // server/test-title-popup.js (I-220)
  raid, respondRaidWeb, respondRaidPost, // server/test-raid-routes.js
  eventRoutes, eventIndex, // server/test-event-routes.js
  hsc, // server/test-hsc-routes.js
  multiBoards, // server/test-multi-boards.js
  returnLostPartPrizes, // test-coliseum-part-prizes.js (I-477)
  colosseum, colosseumBoards, inventoryBlocks, serverTime, respondColosseumWeb, respondColosseumPost, // server/test-colosseum-routes.js, test-colosseum-boards.js
  eventBoards, // server/test-event-board-routes.js
  avatarBoards, avatarCtx, respondSphereBuy, grantSphereReward, // server/test-avatar-boards.js
  respondEventWeb, respondEventPost, respondAvatarWeb, respondAvatarPost, migrateAvatarKeep, // server/test-event-pages.js
  respondMultiWeb, respondMultiPost, // server/test-multi-pages.js
  respondGameCatalogWeb, gameCatalogEvents, gameCatalogCards, gameCatalogOn, eventsTabNow, respondCoinIcon, coinWallet, // server/test-game-catalog.js
  raidIndex, respondSphereCheck, respondSphereUpdate, userSphereAll, raidPageCtx, // server/test-raid-boards.js
  storyCtx, // server/test-raid-routes.js, server/test-raid-boards.js (the Shop week the raids follow)
  respondShopCampaign, // server/test-shop-campaign.js (Task 15)
  fileMd5, MD5_CACHE_FILE, // server/test-md5-cache.js (startup MD5 cache on disk)
  writeResourceState, noteGameAtHome, resourceFiles, resourceChain, resourcePlan, respondResource, // server/test-resource-state.js, test-resource-remote.js
  vipBenefits, // server/test-gacha-server.js (I-134)
  moogleshopBought, moogleshopListed, respondMoogleshopBuy, servedMasterRows, // server/test-moogleshop.js (I-021)
  route, respondAvatarUpdate, userAvatarData, userAvatarsData, userAvatarPartsData, // server/test-avatar-update.js
  pvpOpponentCtx, // server/test-pvp-ctx.js (PvP Part 4)
  player, respondMedalEnhance, respondMedalShuffleSkill, respondUser, respondMedalEvolve, userMedalList, userMedalElement, userPointData, isGuiltUnlocked, userSkillsData,
  stackedMedalList, // server/test-medal-enhance.js (I-205 Evolve with a stack)
  respondMedalLock, userMedalsData, // server/test-medal-lock-newest.js (I-384, I-385)
  // server/test-keyblades.js
  kbEvo, ownedKeyblades, grantKeyblade, grantMissingKeyblades, userKeybladesData, userDecksData, masterRows,
  // server/test-keyblade-unlock.js
  respondUserProfile, respondUserCreate, respondStageClear, grantDeckSkillExp, skillExpOf, respondMultiClear, // server/test-multi-clear.js
  multiAchievement, multi, // server/test-achievements.js (Union Cross Progress)
  multiPoiFor, multiEnemyDrops, // server/test-multi-clear.js (Cross Coin drops)
  // server/test-home-banners.js (home banner carousel)
  respondMyPage, homeBannersNow,
  // server/test-objective-skill.js (VIP! Skill, round 18)
  grantObjectiveReward, giveSkill,
  // server/test-skill-migration.js
  migrateSkills, raiseScroogeSkills, migrateMedalMap,
  // server/test-clock-migration.js
  migrateClock, clockMonthIndex: clock.monthIndex, userSkillElement, userSphereData, userKeybladeData,
  // server/test-clock-server.js
  serverTime, serverTimeAt, realNow, clockOffset, outTime, respondKhuxLogin,
  // server/test-login-bonus.js
  respondLoginBonus, loginBonusAcquirable, loginSpecialStoryDay, respondLuxUpTime, clearLuxFactor,
  // server/test-deck-sets.js
  respondKeybladeUpdate, userDecksData, multiDecksUnlocked, activeDeck, keybladeDeckIds, respondMedalRemove,
  // server/test-pet-tricks.js
  applySteal, stealMultiplier, stageRandomEnemies, rareEnemyLuck, respondStageStart, respondStageClear, STAGE_POI, rewardRowById, ENEMY_DROP_TYPE,
  // server/test-limited.js
  missionsData, missionCount, respondMissionReceive, specialMissionCounter, kbSpecialGone, // server/test-mission-settle.js (I-365: respondParty)
  respondUnionParade, respondUnionChange, respondParty: (res, kind, body) => respondPartyRanking(partyDeps(), res, kind, `/party/${kind.replace(/^party/, '')}`, body), limitedActive, LIMITED_ROTATION, pet, limitedGroupQuest, forceStoryQuest: (q) => { storyQuestForced = q; },
  monthlySlot, limitedStoryMonth, forceLimitedStoryDay: (d) => { limitedStoryDayForced = d; },
  forceBeginnerStoryDay: (d) => { beginnerStoryDayForced = d; }, // server/test-beginner-switch.js (I-348 part 5)
  missionPeriod, limitedUnique, forcePvpWeekStart: (d) => { pvpWeekStartForced = d; pvpWeekMemo = { minute: null, start: null }; },
  pvpWeekLookups: () => pvpWeekLookupCount,
  // server/test-mission-settle.js
  settleClock, MISSION_COUNTER, MISSION_DERIVED, missionProgress, petSubslotNow, guiltBurst,
  // server/test-master-clock.js
  masterRevisionNow, servedMasterRows, HSC_PHANTOM, startSession, sessionRevision, respondLogin, respondMasterFile, respondResourceFile, masterBody, respondMaster, respondResourceSize, masterBytes, respondStatus,
  // server/test-story-oltre.js (missioni 526-979)
  respondStageList, lastStoryStageId, stageNumber, stageRowOf, userDetailData, ensureUnion,
  // server/test-proud.js (Proud Mode, I-200)
  respondProudList, proudUnlocked, proudStoryDate, lastProudNumber, poiStageId, stageTreasures, startTreasures, stageEnemyDrops, rollDropTypes, startEnemyDrops, enemyDropTypes,
  // server/test-achievements.js (I-037)
  respondStageAchievements, raidEventsNow: (ms) => raid().events(ms),
  // server/test-special-server.js (scheda Special)
  deckRemovals, respondApRecover, freeApSession, jpVoiceSession, respondStageEvent, respondStageContinue, specialCtx, isSpecialStage, specialEvents: specialEventsNow, specialIndex, respondSpecialWeb, respondSpecialPost, ret, WEB_BASE,
  weekIndex: clock.weekIndex,
  // server/test-gacha-server.js
  sessionRealMs, handler, sanitizeBanners, gachaCatalog, gachaShopList, respondGachaList, respondGachaDraw, respondPetDraw, respondGachaWeb, respondGachaPost, reloadGachaBanners, grantItem, maxMedal, stackedMedalList, medalCells, inventoryBlocks,
};
