// Run from the repository root with node server/test-multiplayer.js.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');

// Keep separate processes for the game clock, route singletons and worker hooks.
const raidTests = ['raid-assistance', 'raid-fight', 'raid-rewards', 'raid-calendar', 'raid-pages'];
const raidTables = ['hosted-raids', 'raid-routes', 'raid-boards'];
const unit = [
  'multi-routes', 'multi-clear', 'multi-schedule', 'multi-boards', 'multi-pages', 'multi-talk',
  'pvp-rules', 'pvp-opponents', 'pvp-preremove', 'pvp-routes', 'party-term',
  'party-discovery', 'party-membership', 'party-pair-view', 'party-lobby', 'party-panel',
  'party-ui', 'party-window', 'party-clock', 'party-pacing', 'party-contention', 'party-worker',
  'party-waiting', 'native-stage', 'party-lux', 'weekly-lux',
  'hosted-bridge', 'hosted-calendar', 'hosted-cli', 'hosted-dispatch', 'hosted-frames',
  'hosted-game', 'hosted-listen', 'hosted-profiles', 'hosted-pvp', 'quest-support',
  'cross-coins', 'weekly', 'combined', 'waiting', 'gameplay-boundary', 'stock-coop-composition',
  'interrupted-clear', 'colosseum-routes',
  'burst-zero-served', 'burst-zero-fallback',
];
const local = [
  'hosted-loopback', 'hosted-ingress', 'hosted-client', 'hosted-link', 'hosted-player',
  'hosted-start', 'hosted-ready', 'hosted-joins', 'hosted-recovery', 'embedded-services',
];
const tables = [
  'multi-clock', 'pvp-ctx', 'pvp-missions', 'skip', 'stage-retries', 'rankings', 'paired-clear',
  'paired-drops', 'quest-loans', 'character-progress', 'paired-settlement', 'party-processes', 'party-details',
];

function run(names, cwd) {
  for (const name of names) {
    const file = 'test-' + name + '.js';
    console.log('Running', file);
    const dir = fs.mkdtempSync(path.join(cwd, 'case-'));
    const env = {
      PATH: process.env.PATH, TMPDIR: dir, TEMP: dir, TMP: dir, HOME: dir, USERPROFILE: dir,
      KHUX_SAVE: path.join(dir, 'player.json'), KHUX_LOG_DIR: path.join(dir, 'logs'),
    };
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    execFileSync(process.execPath, [file], { cwd, env, stdio: 'inherit', timeout: 60000 });
  }
}

// A server instance resolves its fixtures beside the JavaScript. Recreate just
// that layout, even when this checkout also contains real profiles and logs.
function copy(relative, target) {
  const source = path.join(__dirname, relative);
  if (!fs.lstatSync(source).isFile()) throw Error('Expected a regular file at ' + relative);
  fs.copyFileSync(source, path.join(target, relative));
}

function installTables(target) {
  const files = [
    'raids', 'raid_models', 'raid_notices', 'raid_maps', 'multi_events', 'multi_boards', 'multi_poi', 'special', 'boosters', 'gacha_catalog', 'stage_poi',
  ].map(name => 'game_data/' + name + '.json');
  const schema = require('../recon/out/master_types_ww431.json');
  for (const table of Object.keys(schema)) files.push('master_data/' + table + '.json');
  const missing = files.filter(file => !fs.existsSync(path.join(__dirname, file)));
  if (missing.length) throw Error('Incomplete game tables. Missing ' + missing.join(', '));
  for (const dir of ['game_data', 'master_data']) fs.mkdirSync(path.join(target, dir));
  for (const file of files) copy(file, target);
}

const root = fs.mkdtempSync(path.join(tmpdir(), 'multiplayer-'));
try {
  const cwd = path.join(root, 'server');
  fs.mkdirSync(cwd);
  const scripts = [...raidTests, ...raidTables, ...unit, ...local, ...tables].map(name => 'test-' + name + '.js');
  scripts.push('test-party-retry.js', 'test-native-match.js', 'test-native-events.js', 'test-party-ticks.js');
  fs.mkdirSync(path.join(cwd, 'test-fixtures'));
  for (const name of fs.readdirSync(path.join(__dirname, 'test-fixtures'))) {
    if (name.endsWith('.js')) copy('test-fixtures/' + name, cwd);
  }
  for (const file of fs.readdirSync(__dirname)) {
    if (file.startsWith('test-') && !scripts.includes(file)) continue;
    if (file.endsWith('.js')) copy(file, cwd);
  }
  for (const file of [
    'campaign_gifts.json', 'event_config.json', 'event_ids.json', 'jp_voice_motions.json',
    'limited_missions.tsv', 'limited_rotation.json', 'medal_bgm.json', 'medal_gallery_groups.json',
    'medal_renumber.json', 'moogleshop_source.json', 'multi_boards_config.json', 'pet_draws.json',
    'pet_parts.tsv', 'pet_points.json', 'proud_releases.json', 'raid_config.json', 'raid_ids.json',
    'raid_jp_banners.json', 'raid_stats.json', 'random_squads.json', 'shop_notice_map.tsv',
    'special_km_materials.json', 'special_periods.json', 'time_trials.json', 'trait_medals.json',
    'vip_coin_deals.json',
  ]) copy(file, cwd);
  fs.mkdirSync(path.join(root, 'recon/out'), { recursive: true });
  for (const name of ['master_types', 'api_responses', 'api_responses_auto']) {
    copy('../recon/out/' + name + '_ww431.json', cwd);
  }
  const installed = ['master_data', 'game_data'].some(dir => fs.existsSync(path.join(__dirname, dir)));
  if (installed) installTables(cwd);
  run(raidTests, cwd);
  if (installed) run(raidTables, cwd);
  if (process.argv.includes('--raids')) {
    if (!installed) throw Error('The raid integration checks need served tables');
    console.log('PASS raid assistance');
    return;
  }
  console.log('Unit tests and isolated regressions');
  run(unit, cwd);
  console.log('Two-player loopback integration');
  run(local, cwd);
  if (installed) {
    console.log('Game table integration');
    run(tables, cwd);
  } else {
    console.log('Skipped without master_data:', tables.join(', '));
    console.log('Partial upstream checks: multi-routes, multi-clear, multi-pages and multi-boards.');
  }
  console.log('PASS multiplayer');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
