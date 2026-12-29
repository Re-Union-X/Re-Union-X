'use strict';
// Only the server-generated page path enters markup. Party and player names are text.
module.exports = base => `<section id="uc-party" aria-label="Union Cross party">
<style>
#uc-party{background:#092b46;border:1px solid #478bb2;border-radius:14px;padding:12px 18px;
 margin:0 auto 14px;color:#f2faff;font:600 18px/1.4 sans-serif;text-align:left;overflow-wrap:anywhere}
#uc-party header,#uc-party div{display:flex;align-items:center;gap:14px;justify-content:space-between}
#uc-party header{font-size:23px;color:#ffeaa0}
#uc-party span{background:#123f60;padding:8px 12px;flex:1;border-radius:8px;margin:10px 0}
#uc-party span[data-ready="true"]{background:#136558;color:#effff8}
#uc-party button{background:#ffd874;color:#132847;min-width:128px;padding:11px 24px;border:0;
 border-radius:30px;font:700 20px sans-serif;cursor:pointer}
#uc-party button:disabled{opacity:.6}
#uc-party footer{font-weight:400;color:#d4edff}
</style>
<header><strong>Party · <b id="uc-party-name"></b></strong><button id="uc-action" disabled>Ready</button></header>
<div><span id="uc-host">Host</span><span id="uc-guest">Guest</span></div>
<footer id="uc-hint" aria-live="polite">Checking party…</footer>
<script>(function(){
  const get = id => document.getElementById('uc-' + id), button = get('action'), hint = get('hint');
  let timer, seq = 0;
  async function request(action) {
    clearTimeout(timer);
    const version = ++seq;
    if (action !== 'state') button.disabled = true;
    try {
      const response = await fetch('${base}' + action, {method: action === 'state' ? 'GET' : 'POST', cache: 'no-store'});
      if (!response.ok) throw Error();
      const s = await response.json();
      if (seq !== version) return;
      get('party-name').textContent = s.party;
      ['Host', 'Guest'].forEach((role, i) => {
        const node = get(role.toLowerCase());
        node.textContent = role + (s.slot === i ? ' (you)' : '') + ' · ' + s.names[i] + ' · ' + (s.ready[i] ? 'Ready' : 'Waiting');
        node.setAttribute('data-ready', s.ready[i]);
      });
      button.textContent = s.ready[s.slot] ? 'Cancel' : 'Ready';
      button.onclick = () => request(s.ready[s.slot] ? 'cancel' : 'ready');
      button.disabled = false;
      hint.textContent = s.both ? 'Close Details and choose Begin. Host taps Begin Now first, guest follows within 10 seconds.'
        : 'Both players tap Ready. Ready lasts 3 minutes. Use Begin Now only.';
    } catch (e) {
      if (seq !== version) return;
      button.disabled = true;
      hint.textContent = 'Party unavailable. Reopen Details to check this event.';
    }
    timer = setTimeout(() => request('state'), 1500);
  }
  request('state');
})();</script></section>`;
