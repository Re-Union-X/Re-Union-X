// Re-Union X portal: tabs, status list (status.json), updates (updates.json), gallery (gallery.json) with a lightbox.
(function () {
  'use strict';
  var doc = document;
  doc.documentElement.className += ' js';
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  // ---- tabs: one section visible, chosen by the address hash (#status, #updates...);
  // the sections have ids «sec-...» so the browser does not jump down to them ----
  var sections = [].slice.call(doc.querySelectorAll('[data-section]'));
  var tabs = [].slice.call(doc.querySelectorAll('[data-tab]'));
  function show(id, scroll) {
    var key = function (s) { return s.getAttribute('data-section'); };
    if (id === 'help') id = 'updates'; // the old «Help us» tab became «Updates»
    if (!sections.some(function (s) { return key(s) === id; })) id = 'home';
    sections.forEach(function (s) { s.classList.toggle('on', key(s) === id); });
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === id;
      t.classList.toggle('on', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    if (id === 'notices') {
      var f = doc.getElementById('notices-frame');
      // ?v=<hour>: the embedded page is cached apart from the home (Ctrl+F5 does not reload it), so a new hourly URL
      // shows the latest Notices without waiting for the browser cache
      if (f && !f.getAttribute('src')) f.setAttribute('src', f.getAttribute('data-src') + '?v=' + Math.floor(Date.now() / 3600000));
    }
    if (scroll) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { show(location.hash.slice(1), true); });
  show(location.hash.slice(1), false);

  // ---- status (site/status.json): a quest-log panel per area, «More» opens the rest of the text and the breakdown ----
  var GROUPS = [
    { state: 'progress', title: 'In progress', label: 'IN PROGRESS' },
    { state: 'done', title: 'Works today', label: 'WORKS' },
    { state: 'missing', title: 'Not there yet', label: 'MISSING' }
  ];
  // status texts may mark key words with **...**: shown in light gold bold
  function rich(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b class="k">$1</b>'); }
  function plain(t) { return String(t || '').replace(/\*\*/g, ''); }
  function fmt(n) { return typeof n === 'number' ? n.toLocaleString('en-US') : n; }
  // first sentence (outside parentheses) and the rest
  function split(t) {
    t = String(t || ''); var depth = 0;
    for (var i = 0; i < t.length - 1; i++) {
      var c = t[i];
      if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0 && /[.!?]/.test(c) && /\s/.test(t[i + 1]) && /[A-Z0-9*]/.test(t[i + 2] || '')) return [t.slice(0, i + 1), t.slice(i + 2)];
    }
    return [t, ''];
  }
  // optional «breakdown» of an area: {title, parts: [{tag, kind, count, label, detail, names?}], note?}
  function breakdown(b) {
    if (!b || !b.parts) return '';
    return '<h4>' + esc(b.title || 'Details') + '</h4><ul class="parts">' + b.parts.map(function (p) {
      var names = p.names && p.names.length ? '<span class="names">' + p.names.map(function (n) { return '<i>' + esc(n) + '</i>'; }).join('') + '</span>' : '';
      return '<li><span class="tag ' + esc(p.kind || 't-info') + '">' + esc(p.tag) + '</span><span class="pn">' + esc(fmt(p.count)) + '</span>'
        + '<span class="pl"><b>' + esc(p.label) + '</b> ' + rich(p.detail) + names + '</span></li>';
    }).join('') + '</ul>' + (b.note ? '<p class="pnote">' + rich(b.note) + '</p>' : '');
  }
  doc.getElementById('status-list').addEventListener('click', function (e) {
    var b = e.target.closest('.ql-morebtn'); if (!b) return;
    var open = b.getAttribute('aria-expanded') !== 'true', body = doc.getElementById(b.getAttribute('aria-controls'));
    var line = b.closest('li').querySelector('.ql-line');
    // a first sentence cut by the two-line limit is shown whole at the top of «More»
    if (open && line && line.scrollHeight > line.clientHeight + 2 && !body.querySelector('.ql-full')) {
      var f = doc.createElement('p'); f.className = 'ql-full'; f.innerHTML = line.innerHTML; body.insertBefore(f, body.firstChild);
    }
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    body.hidden = !open;
  });
  function renderStatus(data) {
    var areas = data.areas || [], qmN = 0;
    var done = areas.filter(function (a) { return a.state === 'done'; }).length;
    doc.getElementById('meter-val').textContent = done + '/' + areas.length;
    doc.getElementById('meter-fill').style.width = Math.round(100 * done / Math.max(1, areas.length)) + '%';
    doc.getElementById('status-summary').innerHTML = esc(data.summary) + ' <span class="small">Updated ' + esc(data.updated) + '.</span>';
    doc.getElementById('status-list').innerHTML = GROUPS.map(function (g) {
      var rows = areas.filter(function (a) { return a.state === g.state; });
      if (!rows.length) return '';
      return '<div class="ql-group"><h3 class="sq">' + g.title + '</h3><ul class="ql">' + rows.map(function (a) {
        var total = a.total || 1, n = Math.min(a.done || 0, total), pct = a.state === 'done' && !a.unit ? 100 : Math.round(100 * n / total);
        var mid = 'qm-' + (++qmN), d = split(a.detail), extra = (d[1] ? '<p>' + rich(d[1]) + '</p>' : '') + breakdown(a.breakdown);
        var noFig = !a.unit && a.state !== 'done' && !n;  // in progress with no figure yet: no «0%» and no empty bar
        var pctPill = (noFig || pct >= 100) ? '' : '<span class="qn-pct">' + pct + '%</span>';
        var num = (a.unit ? '<span class="qn-badge"><b>' + fmt(n) + '</b> <span class="qn-of">/ ' + fmt(total) + '</span> <span class="qn-unit">' + esc(a.unit) + '</span></span>' : '') + pctPill;
        return '<li class="s-' + g.state + '"><div class="ql-top"><span class="stamp">' + g.label + '</span>'
          + '<span class="ql-name">' + esc(a.name) + '</span><span class="ql-num">' + num + '</span>'
          + (extra ? '<button type="button" class="ql-morebtn" aria-expanded="false" aria-controls="' + mid + '">More</button>' : '') + '</div>'
          + '<p class="ql-line" title="' + esc(plain(d[0])) + '">' + rich(d[0]) + '</p>'
          + (noFig ? '' : '<div class="ql-bar"><i style="width:' + pct + '%"></i></div>')
          + (extra ? '<div class="ql-body" id="' + mid + '" hidden>' + extra + '</div>' : '') + '</li>';
      }).join('') + '</ul></div>';
    }).join('');
  }
  fetch('site/status.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(renderStatus).catch(function () {
    doc.getElementById('status-summary').innerHTML = 'The status list could not be loaded. See the <a href="https://github.com/Re-Union-X/Re-Union-X#status">README</a>.';
  });

  // ---- updates (site/updates.json: {updates: [{id, date, text}]}, newest first; text = light markdown:
  // **bold**, *italic*, «• » bullet lines, a line all in bold = a heading, blank line = new paragraph).
  // The newest is shown open as «Latest update»; the others form a timeline by month, each one a fold
  // with its title and a one-line summary. ----
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var GENERIC = /^(What's new|New|Fixed|Fixes)$/i;
  var BULLET = /^[•\-] /;
  function inline(t) {
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<b class="k">$1</b>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<i>$2</i>');
  }
  function plain(t) { return t.replace(/\*\*?/g, ''); }
  function isSize(line) { return !BULLET.test(line) && line.length < 170 && /download/i.test(line) && !/\bsheet\b/i.test(line); }
  function sizeLabel(line) {
    var m = /(\d[\d,.]*\s*[MG]B)/i.exec(line);
    return m ? 'Download about ' + m[1] : 'Small download';
  }
  // split an update in {title, lines (body), size, more (other bold points, for the summary)}
  function parse(u) {
    var lines = u.text.split('\n'), title = '', size = '';
    var m = /^\*\*([^*]+)\*\*(.*)$/.exec((lines[0] || '').trim());
    if (m && !GENERIC.test(m[1])) {
      title = m[1].replace(/[:.]\s*$/, '');
      // only an emoji (or other symbols) after the bold title: it belongs to the title, not to a line of its own
      if (m[2].trim() && !/[0-9A-Za-zÀ-ɏ]/.test(m[2])) { title += ' ' + m[2].trim(); m[2] = ''; }
      if (!m[2].trim()) lines = lines.slice(1); else lines[0] = m[2].trim();
    } else if (m && !m[2].trim()) {
      lines = lines.slice(1);  // drop a generic «What's new» / «Fixed» heading
    }
    lines = lines.filter(function (l) { if (isSize(l.trim())) { size = sizeLabel(l); return false; } return true; });
    var leads = [];
    lines.forEach(function (l) { var b = /^[•\-] \*\*(.+?)\*\*/.exec(l) || /^\*\*([^*]+)\*\*$/.exec(l.trim()); if (b) leads.push(b[1].replace(/[:.]\s*$/, '')); });
    var own = !!title;
    if (!title) title = leads.shift() || 'Fixes and improvements';
    else leads = leads.filter(function (x) { return x !== title; });
    var sum = leads.length ? (own ? '' : 'Also: ') + leads.join(' · ') : plain((lines.filter(function (l) { return l.trim() && !/^\*\*[^*]+\*\*$/.test(l.trim()); })[0] || '').replace(BULLET, ''));
    if (sum.length > 150) sum = sum.slice(0, 147).replace(/\s+\S*$/, '') + '…';
    return { title: title, lines: lines, size: size, sum: sum };
  }
  function body(lines) {
    var html = '', list = false;
    lines.forEach(function (line) {
      var bullet = BULLET.test(line);
      if (list && !bullet) { html += '</ul>'; list = false; }
      if (!line.trim()) return;
      if (bullet) {
        if (!list) { html += '<ul class="up-pts">'; list = true; }
        html += '<li>' + inline(line.replace(BULLET, '')) + '</li>';
      } else if (/^\*\*[^*]+\*\*$/.test(line.trim())) {
        html += '<h4>' + esc(line.trim().slice(2, -2)) + '</h4>';
      } else {
        html += '<p>' + inline(line) + '</p>';
      }
    });
    return html + (list ? '</ul>' : '');
  }
  function foot(u, p) {
    if (u.kind === 'installer') return '<div class="up-foot"><span class="up-id">Re-Union X app ' + esc(u.version) + '</span></div>';
    if (u.from) return '<div class="up-foot"><span class="up-id">Before the release notes: a summary of the week\'s work</span></div>';
    return '<div class="up-foot">' + (p.size ? '<span class="up-size">' + esc(p.size) + '</span>' : '') + '<span class="up-id">Package ' + esc(u.id) + '</span></div>';
  }
  function longDate(d) { return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function latestCard(u) {
    var p = parse(u), d = new Date(u.date);
    return '<article class="up-latest' + (u.kind === 'installer' ? ' up-inst' : '') + '"><div class="up-lhead"><span class="up-ribbon">' + (u.kind === 'installer' ? 'LATEST: RE-UNION X APP ' + esc(u.version) : 'LATEST UPDATE') + '</span><span class="up-ldate">' + esc(longDate(d)) + '</span></div>'
      + '<h3 class="up-ltitle">' + esc(p.title) + '</h3><div class="up-body">' + body(p.lines) + foot(u, p) + '</div></article>';
  }
  function item(u) {
    var p = parse(u), d = new Date(u.date), from = u.from ? new Date(u.from) : null;
    var day = from ? '<span class="up-day up-week"><b>' + from.getUTCDate() + '–' + d.getUTCDate() + '</b><i>' + MONTHS[from.getUTCMonth()].slice(0, 3) + (from.getUTCMonth() !== d.getUTCMonth() ? '–' + MONTHS[d.getUTCMonth()].slice(0, 3) : '') + '</i></span>'
      : '<span class="up-day"><b>' + d.getUTCDate() + '</b><i>' + DAYS[d.getUTCDay()] + '</i></span>';
    var inst = u.kind === 'installer';
    return '<li' + (from ? ' class="up-msli"' : inst ? ' class="up-instli"' : '') + '><details class="up-item' + (from ? ' up-ms' : inst ? ' up-inst' : '') + '"><summary>' + day
      + '<span class="up-head">' + (from ? '<span class="up-pill">PROGRESS REPORT</span>' : inst ? '<span class="up-pill up-pill-inst">RE-UNION X APP ' + esc(u.version) + '</span>' : '') + '<span class="up-title">' + esc(p.title) + '</span>' + (p.sum ? '<span class="up-sum">' + esc(p.sum) + '</span>' : '') + '</span>'
      + '<span class="up-chev" aria-hidden="true"></span></summary><div class="up-body">' + body(p.lines) + foot(u, p) + '</div></details></li>';
  }
  var upAll = [], upShown = 0, upMonth = '', UP_PAGE = 12;
  function upMore() {
    var list = doc.getElementById('updates-list'), html = '', open = false;
    if (!upShown && upAll.length) { html += latestCard(upAll[0]); upShown = 1; }
    upAll.slice(upShown, upShown + UP_PAGE).forEach(function (u) {
      var d = new Date(u.date), key = MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
      if (key !== upMonth) {
        if (open) html += '</ol>';
        html += '<h3 class="up-month"><span>' + esc(key) + '</span></h3><ol class="up-tl">';
        upMonth = key; open = true;
      } else if (!open) { html += '<ol class="up-tl">'; open = true; }
      html += item(u);
      upShown++;
    });
    if (open) html += '</ol>';
    list.insertAdjacentHTML('beforeend', html);
    doc.getElementById('updates-more-wrap').hidden = upShown >= upAll.length;
  }
  doc.getElementById('updates-more').onclick = upMore;
  // site/milestones.json: {milestones: [{id, from, date, text}]}: weekly progress reports of the weeks before the
  // release notes started (13 November 2026), merged into the same timeline
  var getJson = function (url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { return r.json(); }); };
  // site/installer.json: {installer: [{id, kind: "installer", version, date, text}]}: updates of the Re-Union X app
  var none = function () { return {}; };
  Promise.all([getJson('site/updates.json'), getJson('site/milestones.json').catch(none), getJson('site/installer.json').catch(none)]).then(function (res) {
    var data = res[0];
    // Play: the download card shows the newest app version (site/installer.json, newest first)
    var latestApp = res[2] && res[2].installer && res[2].installer[0], dlVer = document.getElementById('dl-ver');
    if (latestApp && dlVer) dlVer.textContent = latestApp.version;
    // the APK of each release is reunionx-<version>.apk (release tag v<version> on reunionx-releases/app)
    var dlLink = document.getElementById('dl-link');
    if (latestApp && dlLink) dlLink.href = 'https://github.com/reunionx-releases/app/releases/download/v' + latestApp.version + '/reunionx-' + latestApp.version + '.apk';
    upAll = ((data && data.updates) || []).concat((res[1] && res[1].milestones) || [], (res[2] && res[2].installer) || [])
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    doc.getElementById('updates-list').innerHTML = '';
    upMore();
  }).catch(function () {
    doc.getElementById('updates-list').innerHTML = '<p class="note">The updates could not be loaded. Try again later, or see the Discord.</p>';
  });

  // ---- gallery (site/gallery.json: [{"file": "x.png", "caption": "..."}], images in site/gallery/) ----
  var items = [], cur = 0;
  var lb = doc.getElementById('lightbox'), lbImg = doc.createElement('img'), lbCap = doc.getElementById('lb-cap');
  function open(i) {
    cur = (i + items.length) % items.length;
    lbImg.src = 'site/gallery/' + encodeURIComponent(items[cur].file);
    lbImg.alt = items[cur].caption || '';
    lbCap.textContent = items[cur].caption || '';
    lb.hidden = false;
  }
  doc.getElementById('lb-fig').insertBefore(lbImg, lbCap);
  function close() { lb.hidden = true; lbImg.removeAttribute('src'); }
  lb.querySelector('.lb-close').onclick = close;
  lb.querySelector('.lb-prev').onclick = function () { open(cur - 1); };
  lb.querySelector('.lb-next').onclick = function () { open(cur + 1); };
  lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
  doc.addEventListener('keydown', function (e) {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') open(cur - 1);
    else if (e.key === 'ArrowRight') open(cur + 1);
  });
  fetch('site/gallery.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (list) {
    items = (list || []).filter(function (it) { return it && it.file; });
    if (!items.length) return;
    doc.getElementById('gallery-empty').hidden = true;
    var grid = doc.getElementById('gallery-grid');
    grid.innerHTML = items.map(function (it, i) {
      return '<button type="button" data-i="' + i + '"><img loading="lazy" src="site/gallery/' + esc(encodeURIComponent(it.file))
        + '" alt="' + esc(it.caption) + '"><span>' + esc(it.caption) + '</span></button>';
    }).join('');
    grid.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) open(+b.getAttribute('data-i'));
    });
  }).catch(function () { /* keep the «coming soon» panel */ });
})();
