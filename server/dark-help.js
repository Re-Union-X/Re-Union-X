// Dark Road «How to Play» (I-327): the client opens login.darkHelp in a WebView; online it was a publisher page, the offline
// 5.0.1 APK carries its own copy (assets/html/top/dummy/dr_howtoplay.html with css/ and img/). That copy is served from
// server/dark_help (gitignored, game files: never in the repo); without it the window stays blank as before.
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = process.env.KHUX_DARK_HELP_DIR || path.join(__dirname, 'dark_help');
const PAGE = 'dr_howtoplay.html';
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', jpg: 'image/jpeg' };

const available = () => fs.existsSync(path.join(DIR, PAGE));

// /web/darkhelp/<file>: the page, css/<name>.css or img/<name>.(png|jpg) only
function file(url) {
  const m = /^\/web\/darkhelp\/((?:css|img)\/[A-Za-z0-9_-]+\.(?:css|png|jpg)|dr_howtoplay\.html)$/.exec(String(url).split('?')[0]);
  if (!m) return null;
  const f = path.join(DIR, m[1]);
  return fs.existsSync(f) ? { file: f, type: TYPES[path.extname(f).slice(1)] } : null;
}

function serve(res, url) {
  const hit = file(url);
  if (!hit) { res.writeHead(404); return res.end(); }
  const buf = fs.readFileSync(hit.file);
  res.writeHead(200, { 'Content-Type': hit.type, 'Content-Length': buf.length, 'Cache-Control': 'max-age=86400' });
  return res.end(buf);
}

module.exports = { available, file, serve, PAGE };
