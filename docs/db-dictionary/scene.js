/* Isometric "database office" scene v2. Canvas 2D, no libraries.
   mountScene(host, D, cb) -> { focus(sysKey), overview() }
   D = {sys:[{k,name,th,how,c}], t:[{s,n,sys,rows,desc,fk:[[col,'Schema.Table',ref]]}], howto:{bySys:{k:[...]}}}
   cb = { onTable('Schema.Table'), onBackup(sysKey), onQueries(sysKey) }
   Rendering: static sprites (plate + one per room) are drawn once per size/theme; zoom = one canvas transform of
   those sprites (no geometry work per frame); the zoomed room is re-rendered crisp when the move ends. */
function mountScene(host, D, cb) {
  'use strict';
  cb = cb || {};
  var FONT = 'inherit,system-ui,"Segoe UI","Noto Sans Thai",sans-serif';
  var GAP = 0.9, PADP = 0.8, WALL = 0.55, TH = 0.45, SPEED = 1.7, STAGGER = 0.05, RISE = 0.7, DUR = 0.65, FADE = 0.25;
  var XCH = -GAP / 2; // vertical walkway left of every room

  /* ---------- styles (once) ---------- */
  if (!document.getElementById('dbs-style')) {
    var st = document.createElement('style');
    st.id = 'dbs-style';
    var EZ = 'cubic-bezier(.22,1,.36,1)';
    st.textContent =
      '.dbs{position:relative;width:100%;overflow:hidden}.dbs canvas{display:block;width:100%;outline:none}' +
      '.dbs-bar{position:absolute;top:8px;left:8px;z-index:2}' +
      '.dbs-bar button{font:600 12px/1 ' + FONT + ';padding:0 14px;min-height:34px;border-radius:999px;border:1px solid var(--line);background:var(--sf);color:var(--ink);cursor:pointer;transition:background .2s,color .2s,border-color .2s,transform .15s}' +
      '.dbs-bar button:hover{border-color:var(--ac)}.dbs-bar button:active{transform:scale(.96)}' +
      '.dbs-bar button[aria-pressed=true]{background:var(--ac);color:var(--sf);border-color:var(--ac)}' +
      '.dbs button:focus-visible{outline:2px solid var(--ac);outline-offset:2px}' +
      '.dbs-sr{position:absolute;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;list-style:none}' +
      '.dbs-tip{position:absolute;left:0;top:0;pointer-events:none;z-index:4;background:var(--sf);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:6px 10px;font:12px/1.4 ' + FONT + ';white-space:pre-line;max-width:240px;box-shadow:0 6px 20px rgb(0 0 0/.18);opacity:0;transition:opacity .12s}' +
      '.dbs-panel{position:absolute;top:10px;right:10px;bottom:10px;width:min(360px,44%);z-index:3;display:none;flex-direction:column;gap:10px;padding:14px;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;' +
      'background:var(--sf);color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:var(--sh,0 10px 30px rgb(0 0 0/.18));font-family:inherit;' +
      'clip-path:inset(0 0 100% 0 round 16px);opacity:0;transition:clip-path .45s ' + EZ + ',opacity .45s ' + EZ + '}' +
      '.dbs-panel.dbs-vis{display:flex}.dbs-panel.dbs-on{clip-path:inset(0 0 0 0 round 16px);opacity:1}' +
      '.dbs-phone .dbs-panel{position:relative;top:auto;right:auto;bottom:auto;width:auto;margin:0 8px 8px;overflow:visible}' +
      '.dbs-back{align-self:flex-start;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--ink);font:600 13px/1 inherit;cursor:pointer;transition:background .2s,border-color .2s}' +
      '.dbs-back:hover{background:var(--act,rgb(127 127 127/.12));border-color:var(--ac)}' +
      '.dbs-h{margin:0;font:700 17px/1.3 inherit;display:flex;align-items:center;gap:8px;outline:none}.dbs-dot{width:12px;height:12px;border-radius:50%;flex:none}' +
      '.dbs-p{margin:0;font-size:13px;line-height:1.55;color:var(--soft)}.dbs-p b{color:var(--ink)}' +
      '.dbs-chips{display:flex;gap:6px;flex-wrap:wrap}.dbs-chips span{font:700 11px/1 inherit;letter-spacing:.04em;padding:7px 10px;border-radius:999px;background:var(--act,rgb(127 127 127/.12));color:var(--ink)}' +
      '.dbs-acts{display:flex;gap:8px;flex-wrap:wrap}.dbs-acts button{flex:1 1 140px;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--ac);background:transparent;color:var(--ac);font:700 12px/1.2 inherit;cursor:pointer;transition:background .2s,color .2s,transform .15s}' +
      '.dbs-acts button:hover{background:var(--ac);color:var(--sf)}.dbs-acts button:active{transform:scale(.97)}.dbs-acts .dbs-q{border-color:var(--bl,var(--ac));color:var(--bl,var(--ac))}.dbs-acts .dbs-q:hover{background:var(--bl,var(--ac));color:var(--sf)}' +
      '.dbs-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}' +
      '.dbs-li{opacity:0;transform:translateY(26px);transition:transform .45s ' + EZ + ',opacity .45s ' + EZ + '}.dbs-on .dbs-li{opacity:1;transform:none}.dbs-panel:not(.dbs-on) .dbs-li{transition-delay:0s!important}' +
      '.dbs-row{display:grid;grid-template-columns:1fr auto;gap:2px 10px;width:100%;min-height:44px;padding:8px 10px;text-align:left;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--ink);font:inherit;cursor:pointer;transition:background .15s,border-color .15s}' +
      '.dbs-row:hover,.dbs-row:focus-visible{background:var(--act,rgb(127 127 127/.12));border-color:var(--line)}' +
      '.dbs-tn{font-weight:700;font-size:12.5px;word-break:break-all}.dbs-tr{font-size:11.5px;color:var(--soft);font-variant-numeric:tabular-nums;text-align:right}' +
      '.dbs-td{grid-column:1/-1;font-size:12px;line-height:1.4;color:var(--soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '@media(max-width:639px){.dbs-bar button{min-height:44px}}' +
      '@media(prefers-reduced-motion:reduce){.dbs-panel,.dbs-li{transition:none!important}}';
    document.head.appendChild(st);
  }

  /* ---------- helpers ---------- */
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  function rgb(s) {
    s = (s || '').trim();
    if (s.charAt(0) === '#') {
      if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
      return [parseInt(s.substr(1, 2), 16), parseInt(s.substr(3, 2), 16), parseInt(s.substr(5, 2), 16)];
    }
    var m = s.match(/[\d.]+/g);
    return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : [128, 128, 128];
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function css(a, al) {
    return (al == null ? 'rgb(' : 'rgba(') + (a[0] | 0) + ',' + (a[1] | 0) + ',' + (a[2] | 0) + (al == null ? ')' : ',' + al + ')');
  }
  var WHITE = [255, 255, 255], BLACK = [0, 0, 0], TAU = 6.2832;
  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function bezier(x1, y1, x2, y2) { // CSS cubic-bezier solved by bisection
    return function (x) {
      var lo = 0, hi = 1, t = x, u;
      for (var i = 0; i < 14; i++) {
        t = (lo + hi) / 2; u = 1 - t;
        if (3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t < x) lo = t; else hi = t;
      }
      u = 1 - t;
      return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
    };
  }
  var ease = bezier(0.22, 1, 0.36, 1);
  function poly(c, a) {
    c.beginPath(); c.moveTo(a[0], a[1]);
    for (var i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.closePath();
  }
  function inPoly(a, x, y) {
    var ins = false;
    for (var i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
      if ((a[i + 1] > y) !== (a[j + 1] > y) && x < (a[j] - a[i]) * (y - a[i + 1]) / (a[j + 1] - a[i + 1]) + a[i]) ins = !ins;
    }
    return ins;
  }
  function fmt(n) { return n.toLocaleString('en-US'); }
  function el(tag, cls, txt) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e;
  }

  /* ---------- model + layout (screen independent) ---------- */
  var sysIdx = {}, byName = {};
  var rooms = D.sys.map(function (s, i) { sysIdx[s.k] = i; return { s: s, i: i, tabs: [], total: 0, col: rgb(s.c), fa: 1, hv: 0, e: 0 }; });
  D.t.forEach(function (t) {
    var r = rooms[sysIdx[t.sys]];
    if (!r) return;
    var tb = { t: t, room: r, name: t.s + '.' + t.n, rows: Math.max(0, t.rows || 0) };
    tb.h = 0.25 + Math.log10(tb.rows + 1) * 0.34; // busy tables are taller
    r.tabs.push(tb); r.total += tb.rows; byName[tb.name] = tb;
  });
  rooms.forEach(function (r) {
    var n = Math.max(1, r.tabs.length);
    r.tabs.sort(function (a, b) { return b.rows - a.rows; }); // tall ones at the back
    r.cols = Math.ceil(Math.sqrt(n)); r.rws = Math.ceil(n / r.cols);
    r.w = Math.max(r.cols + 0.9, 2.8); r.d = Math.max(r.rws + 0.9, 2.8);
    r.gx0 = (r.w - r.cols) / 2; r.gy0 = (r.d - r.rws) / 2;
    r.tabs.forEach(function (tb, i) { tb.ci = i % r.cols; tb.ri = (i / r.cols) | 0; });
  });
  // shelf packing: deepest first, left aligned rows, row width ~ sqrt(area) so the plate is near square
  var order = rooms.slice().sort(function (a, b) { return b.d - a.d || b.w - a.w || a.i - b.i; });
  var area = 0; order.forEach(function (r) { area += (r.w + GAP) * (r.d + GAP); });
  var Wt = Math.sqrt(area) * 1.08, prow = [], cur = null, WX = 0, WY = 0;
  order.forEach(function (r) {
    if (!cur || cur.w + GAP + r.w > Wt) { cur = { items: [], w: 0, d: 0, y: 0 }; prow.push(cur); }
    cur.w += (cur.items.length ? GAP : 0) + r.w; cur.d = Math.max(cur.d, r.d); cur.items.push(r);
  });
  (function () {
    var y = 0;
    prow.forEach(function (row) {
      var x = 0; row.y = y;
      row.items.forEach(function (r) {
        r.row = row; r.ox = x; r.oy = y; x += r.w + GAP;
        r.gx = r.ox + r.gx0; r.gy = r.oy + r.gy0;
        r.tabs.forEach(function (tb) {
          tb.x0 = r.gx + tb.ci + 0.15; tb.y0 = r.gy + tb.ri + 0.15; tb.x1 = tb.x0 + 0.7; tb.y1 = tb.y0 + 0.7; tb.dep = tb.x1 + tb.y1;
        });
      });
      WX = Math.max(WX, row.w); row.yl = y + row.d + GAP / 2; y += row.d + GAP;
    });
    WY = y - GAP;
  })();
  var plateW = []; // stepped plate outline (world x,y pairs)
  prow.forEach(function (row, j) {
    var t = j ? row.y - GAP / 2 : -PADP, b = j === prow.length - 1 ? row.y + row.d + PADP : row.yl;
    plateW.push(row.w + PADP, t, row.w + PADP, b);
  });
  for (var pj = prow.length - 1; pj >= 0; pj--) {
    var prw = prow[pj], pb = pj === prow.length - 1 ? prw.y + prw.d + PADP : prw.yl, pt = pj ? prw.y - GAP / 2 : -PADP;
    plateW.push(-PADP, pb, -PADP, pt);
  }
  var rr = rng(7);
  rooms.forEach(function (r) { r.plants = [rr() < 0.8, rr() < 0.6]; });
  var rAsc = rooms.slice().sort(function (a, b) { return (a.ox + a.oy) - (b.ox + b.oy); }); // paint order
  rAsc.forEach(function (r, i) { r.ord = i; });
  var totalRows = 0; rooms.forEach(function (r) { totalRows += r.total; });
  // room-to-room foreign-key links (both directions) for the walkers
  var links = rooms.map(function () { return []; });
  D.t.forEach(function (t) {
    var a = byName[t.s + '.' + t.n];
    if (!a || !t.fk) return;
    t.fk.forEach(function (f) {
      var b = byName[f[1]];
      if (b && b.room !== a.room) { links[a.room.i].push({ a: a, b: b }); links[b.room.i].push({ a: b, b: a }); }
    });
  });
  var queries = D.howto && D.howto.bySys || {};

  /* ---------- state ---------- */
  var showPeople = true, focus = null, listTb = null, kbRoom = null;
  var reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var T = null, dpr = 1, cssW = 0, cssH = 0, k = 10, X0 = 0, Y0 = 0, X = 0, Y = 0, phone = false;
  var cam0 = { k: 10, X0: 0, Y0: 0 }, cam = { k: 10, X0: 0, Y0: 0 }, camFrom = { k: 10, X0: 0, Y0: 0 }, camTo = { k: 10, X0: 0, Y0: 0 };
  var L1 = null, anim = false, at = 0, invS = 1;
  var baseSp = null, t0 = reduced ? -1e9 : Infinity, vis = false, raf = 0, pend = 0, last = 0, dirty = true, inval = true, busy = true;
  var hoverRoom = null, hoverTb = null, mx = 0, my = 0, hitList = [], fs = 11;
  var rnd = rng(42);

  /* ---------- people: exactly one per zone ---------- */
  var SKIN = ['#f6d2b0', '#e8b48a', '#c98d62', '#8d5a3b'];
  var SHIRT = ['#ef5350', '#42a5f5', '#66bb6a', '#ffa726', '#ab47bc', '#26c6da', '#ec407a', '#7e57c2'];
  var HAIR = ['#2b2118', '#4a3322', '#1c1c1c', '#7a5230', '#c9a15a'];
  var people = rooms.map(function (r, i) {
    return {
      home: i, room: i, away: false, carry: false, x: r.gx + (r.cols >> 1), y: r.gy + (r.rws >> 1),
      path: new Float32Array(64), n: 0, pi: 0, pick: 1e9, lx: 0, ly: 0, pause: rnd() * 3, ph: rnd() * 6, walk: 0,
      skin: SKIN[(rnd() * 4) | 0], shirt: SHIRT[(rnd() * SHIRT.length) | 0], hair: HAIR[(rnd() * HAIR.length) | 0], pcol: r.col
    };
  });
  var ord = people.slice();
  function wp(p, x, y) { p.path[p.n * 2] = x; p.path[p.n * 2 + 1] = y; p.n++; p.lx = x; p.ly = y; }
  // every leg is axis aligned: aisles inside rooms, row corridors, one vertical walkway on the left
  function routeTo(p, A, B, tx, ty) {
    if (A === B) { wp(p, tx, p.ly); wp(p, tx, ty); return; }
    var sa = A.gx + (A.cols >> 1), sb = B.gx + (B.cols >> 1);
    wp(p, sa, p.ly); wp(p, sa, A.oy + A.d); wp(p, sa, A.row.yl);
    if (A.row !== B.row) { wp(p, XCH, A.row.yl); wp(p, XCH, B.row.yl); }
    wp(p, sb, B.row.yl); wp(p, sb, B.oy + B.d); wp(p, sb, ty); wp(p, tx, ty);
  }
  function plan(p) {
    var H = rooms[p.home], A = rooms[p.room], L = links[H.i], r = rnd(), tx, ty;
    p.n = 0; p.pi = 0; p.pick = 1e9; p.lx = p.x; p.ly = p.y;
    if (p.away) { // back to the own room
      tx = H.gx + ((rnd() * (H.cols + 1)) | 0); ty = H.gy + ((rnd() * (H.rws + 1)) | 0);
      routeTo(p, A, H, tx, ty); p.room = H.i; p.away = false;
    } else if (L.length && r < 0.28) { // carry a packet over a foreign key
      var e = L[(rnd() * L.length) | 0], cx = H.gx + e.a.ci + 1, cy = H.gy + e.a.ri + 1, B = e.b.room;
      wp(p, cx, p.ly); wp(p, cx, cy); p.pick = p.n; p.carry = true; p.pcol = H.col;
      routeTo(p, H, B, B.gx + e.b.ci + 1, B.gy + e.b.ri + 1); p.room = B.i; p.away = true;
    } else { // idle wander in the own room
      tx = H.gx + ((rnd() * (H.cols + 1)) | 0); ty = H.gy + ((rnd() * (H.rws + 1)) | 0);
      wp(p, tx, p.ly); wp(p, tx, ty);
    }
  }
  function updatePeople(dt) {
    for (var i = 0; i < people.length; i++) {
      var p = people[i];
      if (p.pause > 0) { p.pause -= dt; p.walk = 0; continue; }
      if (p.n === 0) plan(p);
      p.walk = 1; p.ph += dt * 11;
      var step = SPEED * dt;
      while (step > 0 && p.n > 0) {
        var tx = p.path[p.pi * 2], ty = p.path[p.pi * 2 + 1], dx = tx - p.x, dy = ty - p.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= step) {
          p.x = tx; p.y = ty; step -= d;
          if (++p.pi >= p.n) { p.n = 0; p.pi = 0; p.pick = 1e9; p.carry = false; p.pause = p.away ? 1.2 : 1 + rnd() * 3; p.walk = 0; break; }
        } else { p.x += dx / d * step; p.y += dy / d * step; step = 0; }
      }
    }
  }

  /* ---------- DOM ---------- */
  var wrap = el('div', 'dbs');
  var cv = el('canvas'), ctx = cv.getContext('2d');
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'ผังสำนักงานฐานข้อมูล ' + rooms.length + ' ระบบ ' + D.t.length + ' ตาราง รวม ' + fmt(totalRows) + ' แถว: แต่ละห้องคือหนึ่งระบบ แต่ละโต๊ะคือหนึ่งตาราง คนเดินส่งข้อมูลตามความสัมพันธ์ FK เลือกระบบจากรายการปุ่มเพื่อซูมเข้า');
  var bar = el('div', 'dbs-bar');
  var tog = el('button', null, 'ซ่อนคน'); tog.type = 'button'; tog.setAttribute('aria-pressed', 'false');
  tog.addEventListener('click', function () {
    showPeople = !showPeople; tog.textContent = showPeople ? 'ซ่อนคน' : 'แสดงคน';
    tog.setAttribute('aria-pressed', showPeople ? 'false' : 'true'); invalidate();
  });
  bar.appendChild(tog);
  var tip = el('div', 'dbs-tip'); tip.setAttribute('aria-hidden', 'true');
  var sr = el('ul', 'dbs-sr'), srBtn = [];
  rooms.forEach(function (r) {
    var li = el('li'), b = el('button', null, 'ซูมเข้าระบบ ' + r.s.name + ' (' + r.tabs.length + ' ตาราง)'); b.type = 'button';
    b.addEventListener('click', function () { go(r); });
    b.addEventListener('focus', function () { kbRoom = r; invalidate(); });
    b.addEventListener('blur', function () { if (kbRoom === r) { kbRoom = null; invalidate(); } });
    li.appendChild(b); sr.appendChild(li); srBtn.push(b);
  });
  var panel = el('div', 'dbs-panel'), hideT = 0;
  panel.setAttribute('role', 'region');
  wrap.appendChild(cv); wrap.appendChild(bar); wrap.appendChild(sr); wrap.appendChild(tip); wrap.appendChild(panel); host.appendChild(wrap);

  function fillPanel(r) {
    panel.textContent = '';
    panel.setAttribute('aria-label', 'รายละเอียดระบบ ' + r.s.name);
    var back = el('button', 'dbs-back', '← ภาพรวม'); back.type = 'button';
    back.addEventListener('click', function () { var f = r; go(null); srBtn[f.i].focus({ preventScroll: true }); });
    var h = el('h3', 'dbs-h'), dot = el('i', 'dbs-dot'); dot.style.background = r.s.c; h.tabIndex = -1;
    h.appendChild(dot); h.appendChild(document.createTextNode(r.s.name));
    panel.appendChild(back); panel.appendChild(h);
    if (r.s.th) panel.appendChild(el('p', 'dbs-p', r.s.th));
    if (r.s.how) panel.appendChild(el('p', 'dbs-p', r.s.how));
    var ch = el('div', 'dbs-chips');
    ch.appendChild(el('span', null, r.tabs.length + ' TABLES')); ch.appendChild(el('span', null, fmt(r.total) + ' ROWS'));
    panel.appendChild(ch);
    var ac = el('div', 'dbs-acts'), b1 = el('button', null, 'BACKUP ทั้งระบบ'); b1.type = 'button';
    b1.addEventListener('click', function () { if (cb.onBackup) cb.onBackup(r.s.k); }); ac.appendChild(b1);
    if (queries[r.s.k] && queries[r.s.k].length) {
      var b2 = el('button', 'dbs-q', 'QUERY ที่ใช้บ่อย'); b2.type = 'button';
      b2.addEventListener('click', function () { if (cb.onQueries) cb.onQueries(r.s.k); }); ac.appendChild(b2);
    }
    panel.appendChild(ac);
    var ul = el('ul', 'dbs-list');
    r.tabs.forEach(function (tb, i) {
      var li = el('li', 'dbs-li'), b = el('button', 'dbs-row'); b.type = 'button';
      li.style.transitionDelay = (120 + Math.min(i, 14) * 60) + 'ms';
      b.appendChild(el('span', 'dbs-tn', tb.name)); b.appendChild(el('span', 'dbs-tr', fmt(tb.rows) + ' แถว'));
      if (tb.t.desc) b.appendChild(el('span', 'dbs-td', tb.t.desc));
      b.addEventListener('click', function () { if (cb.onTable) cb.onTable(tb.name); });
      var on = function () { listTb = tb; invalidate(); }, off = function () { if (listTb === tb) { listTb = null; invalidate(); } };
      b.addEventListener('mouseenter', on); b.addEventListener('focus', on); b.addEventListener('mouseleave', off); b.addEventListener('blur', off);
      li.appendChild(b); ul.appendChild(li);
    });
    panel.appendChild(ul);
    return h;
  }
  function showPanel(r) {
    clearTimeout(hideT);
    if (!r) {
      panel.classList.remove('dbs-on'); listTb = null;
      hideT = setTimeout(function () { if (!focus) panel.classList.remove('dbs-vis'); }, 480);
      return;
    }
    var h = fillPanel(r);
    panel.classList.remove('dbs-on'); panel.classList.add('dbs-vis');
    void panel.offsetWidth; // restart the unfold
    panel.classList.add('dbs-on');
    h.focus({ preventScroll: !phone });
  }

  /* ---------- theme ---------- */
  function readTheme() {
    var cs = getComputedStyle(document.documentElement);
    function v(n, d) { return rgb(cs.getPropertyValue(n) || d); }
    T = { bg: v('--bg', '#f4f6f9'), sf: v('--sf', '#ffffff'), ink: v('--ink', '#1a1c1e'), soft: v('--soft', '#5f5b66'), line: v('--line', '#e3e1e8'), ac: v('--ac', '#6750a4') };
    T.dark = (T.bg[0] * 0.3 + T.bg[1] * 0.59 + T.bg[2] * 0.11) < 110;
    T.plate = mix(T.sf, T.bg, 0.5);
  }

  /* ---------- projection + sprites ---------- */
  function pr(x, y, z) { X = X0 + (x - y) * k; Y = Y0 + (x + y) * k * 0.5 - z * k * 0.8; }
  function P3(a) { var o = [], i; for (i = 0; i < a.length; i += 3) { pr(a[i], a[i + 1], a[i + 2]); o.push(X, Y); } return o; }
  function P2(a, z) { var o = [], i; for (i = 0; i < a.length; i += 2) { pr(a[i], a[i + 1], z); o.push(X, Y); } return o; }
  function bbox(a, b) {
    for (var i = 0; i < a.length; i += 2) {
      if (a[i] < b[0]) b[0] = a[i]; if (a[i] > b[2]) b[2] = a[i];
      if (a[i + 1] < b[1]) b[1] = a[i + 1]; if (a[i + 1] > b[3]) b[3] = a[i + 1];
    }
  }
  function mk(w, h) {
    var c = document.createElement('canvas'); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    var x = c.getContext('2d'); x.scale(dpr, dpr); return { c: c, x: x };
  }
  function palette(r) {
    var col = r.col, pl = T.plate, dk = T.dark;
    var top = mix(col, WHITE, dk ? 0.25 : 0.5), l = mix(col, BLACK, 0.06), rt = mix(col, BLACK, 0.28);
    r.pal = {
      top: css(top), l: css(l), r: css(rt), line: css(mix(col, BLACK, 0.5), 0.55), hi: css(WHITE, dk ? 0.35 : 0.7),
      topD: css(mix(top, pl, 0.6)), lD: css(mix(l, pl, 0.6)), rD: css(mix(rt, pl, 0.6)), edge: css(mix(col, WHITE, dk ? 0.35 : 0)), cs: css(col, 0.9)
    };
  }
  function geom(r) { // projected polygons of one room under the current k/X0/Y0
    var g = { floor: P3([r.ox, r.oy, 0, r.ox + r.w, r.oy, 0, r.ox + r.w, r.oy + r.d, 0, r.ox, r.oy + r.d, 0]), tb: [], bb: [1e9, 1e9, -1e9, -1e9] };
    bbox(g.floor, g.bb); bbox(P3([r.ox, r.oy, WALL, r.ox + r.w, r.oy, WALL, r.ox, r.oy + r.d, WALL]), g.bb);
    r.tabs.forEach(function (tb, i) {
      var x0 = tb.x0, y0 = tb.y0, x1 = tb.x1, y1 = tb.y1, h = tb.h, q = {};
      q.top = P3([x0, y0, h, x1, y0, h, x1, y1, h, x0, y1, h]);
      q.l = P3([x0, y1, 0, x1, y1, 0, x1, y1, h, x0, y1, h]);
      q.rr = P3([x1, y1, 0, x1, y0, 0, x1, y0, h, x1, y1, h]);
      q.sil = P3([x0, y0, h, x1, y0, h, x1, y0, 0, x1, y1, 0, x0, y1, 0, x0, y1, h]);
      q.bb = [1e9, 1e9, -1e9, -1e9]; bbox(q.sil, q.bb); bbox(q.sil, g.bb); g.tb[i] = q;
    });
    return g;
  }

  function wallSeg(c, r, x1, y1, x2, y2) {
    if (Math.abs(x1 - x2) + Math.abs(y1 - y2) < 0.01) return;
    c.fillStyle = css(r.col, T.dark ? 0.2 : 0.15); poly(c, P3([x1, y1, 0, x2, y2, 0, x2, y2, WALL, x1, y1, WALL])); c.fill();
    c.strokeStyle = css(r.col, 0.95); c.lineWidth = Math.max(1.4, k * 0.11); c.lineCap = 'round';
    pr(x1, y1, WALL); c.beginPath(); c.moveTo(X, Y); pr(x2, y2, WALL); c.lineTo(X, Y); c.stroke();
  }
  function plant(c, x, y) {
    pr(x, y, 0);
    var u = k, bx = X, by = Y;
    c.fillStyle = '#c8734a'; c.beginPath();
    c.moveTo(bx - 0.12 * u, by - 0.22 * u); c.lineTo(bx + 0.12 * u, by - 0.22 * u); c.lineTo(bx + 0.08 * u, by); c.lineTo(bx - 0.08 * u, by); c.fill();
    c.fillStyle = '#2e7d32'; c.beginPath(); c.arc(bx - 0.13 * u, by - 0.34 * u, 0.16 * u, 0, TAU); c.fill();
    c.fillStyle = '#43a047'; c.beginPath(); c.arc(bx + 0.13 * u, by - 0.34 * u, 0.16 * u, 0, TAU); c.fill();
    c.fillStyle = '#66bb6a'; c.beginPath(); c.arc(bx, by - 0.5 * u, 0.16 * u, 0, TAU); c.fill();
  }
  // lw = 1 in sprites, 1/zoom when repainted per frame under the camera transform
  function drawBlock(c, tb, g, lw) {
    var pal = tb.room.pal, on = tb.rows > 0, ns = Math.min(5, Math.max(1, (tb.h / 0.3) | 0)), i, z, t = g.top;
    c.fillStyle = on ? pal.top : pal.topD; poly(c, t); c.fill();
    c.fillStyle = on ? pal.l : pal.lD; poly(c, g.l); c.fill();
    c.fillStyle = on ? pal.r : pal.rD; poly(c, g.rr); c.fill();
    c.strokeStyle = pal.line; c.lineWidth = lw; c.lineJoin = 'round'; poly(c, g.sil); c.stroke();
    c.strokeStyle = pal.hi; c.lineWidth = lw * 1.3; c.beginPath(); c.moveTo(t[6], t[7]); c.lineTo(t[0], t[1]); c.lineTo(t[2], t[3]); c.stroke(); // top highlight
    c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = Math.max(1, k * 0.06) * lw; c.beginPath();
    for (i = 1; i <= ns; i++) {
      z = i * tb.h / (ns + 1);
      pr(tb.x0 + 0.1, tb.y1, z); c.moveTo(X, Y); pr(tb.x1 - 0.1, tb.y1, z); c.lineTo(X, Y);
    }
    c.stroke();
    if (on) {
      pr(tb.x1 - 0.2, tb.y1, tb.h * 0.8); c.fillStyle = 'rgba(255,255,255,.85)';
      c.beginPath(); c.arc(X, Y, Math.max(0.9, k * 0.05) * lw, 0, TAU); c.fill();
    }
  }
  function shadowOf(c, tb) { // baked soft contact shadow: three growing footprints, low alpha
    var e, a = T.dark ? 0.1 : 0.06;
    c.fillStyle = 'rgba(10,10,30,' + a + ')';
    for (e = 0.26; e > 0.05; e -= 0.1) {
      poly(c, P3([tb.x0 - e * 0.3, tb.y0 - e * 0.3, 0, tb.x1 + e * 1.1, tb.y0 - e * 0.3, 0, tb.x1 + e * 1.1, tb.y1 + e * 1.1, 0, tb.x0 - e * 0.3, tb.y1 + e * 1.1, 0])); c.fill();
    }
  }

  // one room as a bitmap, drawn under the current k/X0/Y0
  function sprite(r, g) {
    var col = r.col, pl = T.plate, dk = T.dark, pad = 8, bb = g.bb;
    var bx = Math.floor(bb[0] - pad), by = Math.floor(bb[1] - pad), bw = Math.ceil(bb[2] + pad) - bx, bh = Math.ceil(bb[3] + pad) - by;
    var s = mk(bw, bh), c = s.x, i, j;
    c.translate(-bx, -by);
    c.fillStyle = css(mix(pl, col, dk ? 0.3 : 0.26)); poly(c, g.floor); c.fill();
    c.strokeStyle = css(col, 0.28); c.lineWidth = 1; c.beginPath();
    for (i = 0; i <= r.cols; i++) { pr(r.gx + i, r.gy, 0); c.moveTo(X, Y); pr(r.gx + i, r.gy + r.rws, 0); c.lineTo(X, Y); }
    for (j = 0; j <= r.rws; j++) { pr(r.gx, r.gy + j, 0); c.moveTo(X, Y); pr(r.gx + r.cols, r.gy + j, 0); c.lineTo(X, Y); }
    c.stroke();
    var x1 = r.ox + r.w, y1 = r.oy + r.d;
    wallSeg(c, r, r.ox, y1, r.ox, r.oy); wallSeg(c, r, r.ox, r.oy, x1, r.oy);
    var idx = r.tabs.map(function (tb, n) { return n; }).sort(function (a, b) { return r.tabs[a].dep - r.tabs[b].dep; });
    idx.forEach(function (n) { shadowOf(c, r.tabs[n]); });
    idx.forEach(function (n) { drawBlock(c, r.tabs[n], g.tb[n], 1); });
    if (r.plants[0]) plant(c, r.ox + 0.28, y1 - 0.28);
    if (r.plants[1]) plant(c, x1 - 0.28, r.oy + 0.28);
    var dx = r.gx + (r.cols >> 1);
    wallSeg(c, r, r.ox, y1, dx - 0.5, y1); wallSeg(c, r, dx + 0.5, y1, x1, y1); wallSeg(c, r, x1, y1, x1, r.oy); // south door gap
    return { c: s.c, bx: bx, by: by, bw: bw, bh: bh };
  }

  function pillSprite(r) {
    var name = phone ? '' : r.s.name, lh = fs + 10, c, s;
    s = mk(10, 10); s.x.font = '700 ' + fs + 'px ' + FONT;
    var tw = name ? Math.ceil(s.x.measureText(name).width) : 0, lw = (name ? tw + 32 : lh) + 6, hh = lh + 8;
    s = mk(lw, hh); c = s.x; c.font = '700 ' + fs + 'px ' + FONT; c.textBaseline = 'middle';
    var x = 3, y = 2, rad = lh / 2;
    c.save(); c.shadowColor = 'rgba(0,0,0,.2)'; c.shadowBlur = 6; c.shadowOffsetY = 2;
    c.fillStyle = css(T.sf); c.beginPath(); c.arc(x + rad, y + rad, rad, Math.PI / 2, Math.PI * 1.5); c.arc(lw - 3 - rad, y + rad, rad, -Math.PI / 2, Math.PI / 2); c.closePath(); c.fill(); c.restore();
    c.strokeStyle = css(r.col, 0.85); c.lineWidth = 1.4; c.stroke();
    var dxc = name ? x + rad : lw / 2, dyc = y + rad;
    c.fillStyle = css(r.col); c.beginPath(); c.arc(dxc, dyc, fs * 0.36, 0, TAU); c.fill();
    c.fillStyle = css(WHITE, 0.9); c.beginPath(); c.arc(dxc, dyc, fs * 0.14, 0, TAU); c.fill();
    if (name) { c.fillStyle = css(T.ink); c.fillText(name, x + rad * 2 + 1, dyc + 0.5); }
    r.pill = s.c; r.pw = lw; r.ph = lh + 4;
  }

  function buildBase() {
    var s = mk(cssW, cssH), c = s.x, pl = T.plate, top = P2(plateW, 0), th = TH * k * 0.8, d, i, x, y;
    c.save(); c.shadowColor = T.dark ? 'rgba(0,0,0,.55)' : 'rgba(40,40,80,.24)'; c.shadowBlur = k * 1.8; c.shadowOffsetY = k * 0.9;
    c.fillStyle = css(mix(pl, T.ink, 0.2)); c.translate(0, th); poly(c, top); c.fill(); c.restore();
    for (d = th; d >= 0; d -= 1) { // slab thickness, darker towards the bottom
      c.fillStyle = css(mix(pl, T.ink, 0.12 + 0.12 * d / th)); c.save(); c.translate(0, d); poly(c, top); c.fill(); c.restore();
    }
    c.fillStyle = css(pl); poly(c, top); c.fill();
    c.save(); poly(c, top); c.clip(); // subtle floor grid
    c.strokeStyle = css(T.ink, T.dark ? 0.06 : 0.045); c.lineWidth = 1; c.beginPath();
    for (i = Math.floor(-PADP); i <= Math.ceil(WX + PADP); i++) { pr(i, -PADP, 0); c.moveTo(X, Y); pr(i, WY + PADP, 0); c.lineTo(X, Y); }
    for (i = Math.floor(-PADP); i <= Math.ceil(WY + PADP); i++) { pr(-PADP, i, 0); c.moveTo(X, Y); pr(WX + PADP, i, 0); c.lineTo(X, Y); }
    c.stroke(); c.restore();
    c.strokeStyle = css(T.line, 0.95); c.lineWidth = 1.2; c.lineJoin = 'round'; poly(c, top); c.stroke();
    baseSp = s.c;
  }

  function roomFit(r) { // zoom camera that puts room r in the free part of the canvas
    var bb = [1e9, 1e9, -1e9, -1e9], pts = [r.ox, r.oy, 0, r.ox + r.w, r.oy, 0, r.ox + r.w, r.oy + r.d, 0, r.ox, r.oy + r.d, 0], i, tb;
    for (i = 0; i < pts.length; i += 3) { var sx = pts[i] - pts[i + 1], sy = (pts[i] + pts[i + 1]) * 0.5; bb[0] = Math.min(bb[0], sx); bb[2] = Math.max(bb[2], sx); bb[1] = Math.min(bb[1], sy); bb[3] = Math.max(bb[3], sy); }
    for (i = 0; i < r.tabs.length; i++) {
      tb = r.tabs[i]; var ty = (tb.x0 + tb.y0) * 0.5 - tb.h * 0.8; bb[1] = Math.min(bb[1], ty);
    }
    bb[1] = Math.min(bb[1], r.oy * 0.5 + r.ox * 0.5 - WALL * 0.8);
    var rx0 = 12, rx1 = phone ? cssW - 12 : cssW - Math.min(360, cssW * 0.44) - 26, ry0 = 58, ry1 = cssH - 12;
    var bw = bb[2] - bb[0], bh = bb[3] - bb[1], z = Math.min((rx1 - rx0) / bw, (ry1 - ry0) / bh) * 0.97;
    z = Math.min(z, cam0.k * 3.4, 80);
    return { k: z, X0: (rx0 + rx1) / 2 - (bb[0] + bw / 2) * z, Y0: ry0 + (ry1 - ry0 - bh * z) / 2 - bb[1] * z };
  }
  function buildL1(r) { // crisp bitmap of the focused room at the zoomed camera
    var sk = k, sx = X0, sy = Y0, z = roomFit(r);
    k = z.k; X0 = z.X0; Y0 = z.Y0;
    var g = geom(r); r.s1 = sprite(r, g);
    k = sk; X0 = sx; Y0 = sy;
    L1 = { k: z.k, X0: z.X0, Y0: z.Y0, r: r };
  }

  function build() {
    readTheme();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = Math.max(240, host.clientWidth || 800);
    phone = cssW < 640; wrap.classList.toggle('dbs-phone', phone);
    cssH = Math.round(Math.min(window.innerHeight * 0.78, cssW * 0.62));
    cssH = Math.max(phone ? 420 : 300, cssH);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); cv.style.height = cssH + 'px';
    k = 1; X0 = 0; Y0 = 0; // fit the plate, project at k=1 first
    var bb = [1e9, 1e9, -1e9, -1e9];
    bbox(P2(plateW, 0), bb); bbox(P2(plateW, -TH), bb);
    var padX = 14, padT = clamp(cssH * 0.14, 38, 64), padB = 12, bw = bb[2] - bb[0], bh = bb[3] - bb[1];
    k = Math.min((cssW - 2 * padX) / bw, (cssH - padT - padB) / bh);
    X0 = (cssW - bw * k) / 2 - bb[0] * k; Y0 = padT + ((cssH - padT - padB) - bh * k) / 2 - bb[1] * k;
    cam0.k = k; cam0.X0 = X0; cam0.Y0 = Y0;
    fs = clamp(k * 0.62, 9, 12.5);
    buildBase();
    hitList = [];
    rooms.forEach(function (r) {
      palette(r);
      var g = geom(r); r.g = g; r.tabs.forEach(function (tb, i) { tb.g = g.tb[i]; });
      r.hmax = 0; r.tabs.forEach(function (tb) { if (tb.h > r.hmax) r.hmax = tb.h; });
      r.s0 = sprite(r, g); r.s1 = null;
      pillSprite(r);
      pr(r.ox, r.oy, 0); r.ax = X; r.ay = Y; r.ldy = 0;
    });
    // label pins: front ones keep their place, rooms behind lift above whatever they would overlap
    var lift = function (r) { return Math.max(12, (r.hmax * 0.8 - 0.5) * k + 10); }, placed = [];
    rooms.slice().sort(function (a, b) { return b.ay - a.ay; }).forEach(function (r) {
      var x = r.ax - r.pw / 2, w = r.pw, h = r.ph, y = r.ay - lift(r) - h, n = 0, hit = true, q, i;
      while (hit && n++ < 12) {
        hit = false;
        for (i = 0; i < placed.length; i++) { q = placed[i]; if (x < q.x + q.w + 2 && x + w + 2 > q.x && y < q.y + q.h + 2 && y + h + 2 > q.y) { y = q.y - h - 3; hit = true; } }
      }
      r.ldy = y - (r.ay - lift(r) - h); placed.push({ x: x, y: y, w: w, h: h });
    });
    for (var ri = rAsc.length - 1; ri >= 0; ri--) { // hit order: front room first, tall blocks last within a room
      var rm = rAsc[ri], tl = rm.tabs.slice().sort(function (a, b) { return b.dep - a.dep; });
      tl.forEach(function (tb) { hitList.push(tb); });
    }
    L1 = null;
    if (focus) { var z = roomFit(focus); cam.k = z.k; cam.X0 = z.X0; cam.Y0 = z.Y0; anim = false; buildL1(focus); }
    else { cam.k = cam0.k; cam.X0 = cam0.X0; cam.Y0 = cam0.Y0; anim = false; }
    dirty = false; inval = true;
  }

  /* ---------- per-frame drawing ---------- */
  function drawPerson(c, p, now) {
    pr(p.x, p.y, 0);
    var sx = X, sy = Y, u = k * 1.3, bob = p.walk ? Math.abs(Math.sin(p.ph)) * u * 0.07 : 0;
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(sx, sy, u * 0.26, u * 0.11, 0, 0, TAU); c.fill();
    if (p.walk) {
      var f = Math.sin(p.ph) * u * 0.09; c.fillStyle = '#2b2b33'; c.beginPath();
      c.arc(sx - u * 0.1, sy - Math.max(0, f), u * 0.07, 0, TAU); c.arc(sx + u * 0.1 + 1e-3, sy - Math.max(0, -f), u * 0.07, 0, TAU); c.fill();
    }
    c.lineCap = 'round'; c.strokeStyle = p.shirt; c.lineWidth = u * 0.44; c.beginPath();
    c.moveTo(sx, sy - bob - u * 0.27); c.lineTo(sx, sy - bob - u * 0.5); c.stroke();
    var hy = sy - bob - u * 0.98;
    c.fillStyle = p.skin; c.beginPath(); c.arc(sx, hy, u * 0.22, 0, TAU); c.fill();
    c.fillStyle = p.hair; c.beginPath(); c.arc(sx, hy, u * 0.23, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill();
    if (p.carry && p.pi >= p.pick) { // glowing data packet
      var gx = sx + u * 0.34, gy = sy - bob - u * 0.55, pu = 1 + 0.18 * Math.sin(now * 7 + p.ph), pc = p.pcol;
      c.fillStyle = 'rgba(' + (pc[0] | 0) + ',' + (pc[1] | 0) + ',' + (pc[2] | 0) + ',.3)'; c.beginPath(); c.arc(gx, gy, u * 0.3 * pu, 0, TAU); c.fill();
      c.fillStyle = 'rgba(' + Math.min(255, (pc[0] + 40) | 0) + ',' + Math.min(255, (pc[1] + 40) | 0) + ',' + Math.min(255, (pc[2] + 40) | 0) + ',1)'; c.beginPath(); c.arc(gx, gy, u * 0.14, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(gx - u * 0.04, gy - u * 0.04, u * 0.05, 0, TAU); c.fill();
    }
  }

  function render(now, dt) { // returns true while something is still settling
    var c = ctx, i, j, r, p, el = now - t0, b = false, introEnd = rooms.length * STAGGER + RISE;
    var s = cam.k / cam0.k, tx = cam.X0 - cam0.X0 * s, ty = cam.Y0 - cam0.Y0 * s, ex = dt > 0 ? 1 - Math.exp(-dt * 14) : 1, fx = dt > 0 ? 1 - Math.exp(-dt * 9) : 1;
    var hr = hoverRoom || kbRoom, hl = listTb || hoverTb, l1 = L1 && !anim && L1.r === focus;
    invS = 1 / s;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
    c.globalAlpha = 1; c.drawImage(baseSp, 0, 0, cssW, cssH);
    for (i = 0; i < rAsc.length; i++) {
      r = rAsc[i];
      var tg = focus && r !== focus ? FADE : 1; r.fa += (tg - r.fa) * fx; if (Math.abs(tg - r.fa) > 0.004) b = true; else r.fa = tg;
      r.e = el > introEnd ? 1 : ease(clamp((el - r.ord * STAGGER) / RISE, 0, 1)); if (r.e < 1) b = true;
      var al = r.fa * Math.min(1, r.e * 1.6); if (al <= 0.003) continue;
      c.globalAlpha = al;
      if (l1 && r === focus) {
        var s1 = cam.k / L1.k; c.setTransform(dpr * s1, 0, 0, dpr * s1, dpr * (cam.X0 - L1.X0 * s1), dpr * (cam.Y0 - L1.Y0 * s1));
        c.drawImage(r.s1.c, r.s1.bx, r.s1.by, r.s1.bw, r.s1.bh);
        c.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
      } else c.drawImage(r.s0.c, r.s0.bx, r.s0.by + (1 - r.e) * 22, r.s0.bw, r.s0.bh);
      var ht = r === hr ? 1 : 0; r.hv += (ht - r.hv) * ex; if (Math.abs(ht - r.hv) > 0.01) b = true; else r.hv = ht;
      if (r.hv > 0.01) {
        c.globalAlpha = al * r.hv; c.fillStyle = T.dark ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.28)';
        poly(c, r.g.floor); c.fill(); c.strokeStyle = r.pal.edge; c.lineWidth = 2.5 * invS; c.lineJoin = 'round'; c.stroke();
      }
    }
    c.globalAlpha = 1;
    if (hl) { c.fillStyle = 'rgba(255,255,255,.4)'; poly(c, hl.g.sil); c.fill(); c.strokeStyle = hl.room.pal.edge; c.lineWidth = 2 * invS; c.lineJoin = 'round'; c.stroke(); }
    if (showPeople && el > introEnd * 0.8) {
      var pa = clamp((el - introEnd * 0.8) / 0.5, 0, 1);
      for (i = 1; i < ord.length; i++) { // nearly sorted -> insertion sort, no allocation
        p = ord[i]; for (j = i - 1; j >= 0 && ord[j].x + ord[j].y > p.x + p.y; j--) ord[j + 1] = ord[j]; ord[j + 1] = p;
      }
      for (i = 0; i < ord.length; i++) {
        p = ord[i]; c.globalAlpha = pa * (focus && p.home !== focus.i && p.room !== focus.i ? FADE : 1);
        drawPerson(c, p, now);
        pr(p.x, p.y, 0);
        var lf = X - k * 0.4, rt = X + k * 0.4, tp = Y - k * 1.7, bt = Y + k * 0.15, pd = p.x + p.y;
        for (j = 0; j < hitList.length; j++) { // re-paint blocks standing in front of this person
          var tb = hitList[j], q = tb.g;
          if (tb.dep > pd + 0.05 && q.bb[0] < rt && q.bb[2] > lf && q.bb[1] < bt && q.bb[3] > tp) drawBlock(c, tb, q, invS);
        }
      }
      c.globalAlpha = 1;
    }
    // label pins live in screen space: constant size at every zoom
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var z = clamp((cam.k / cam0.k - 1) / 0.6, 0, 1);
    for (i = 0; i < rAsc.length; i++) {
      r = rAsc[i]; var la = r.fa * Math.min(1, r.e * 1.6); if (la <= 0.003) continue;
      var ax = s * r.ax + tx, ay = s * r.ay + ty + (1 - r.e) * 22, lift = Math.max(12, (r.hmax * 0.8 - 0.5) * cam.k + 10);
      var py = ay - lift - r.ph + r.ldy * (1 - z), px = ax - r.pw / 2;
      if (px + r.pw < 0 || px > cssW || py + r.ph < 0 || py > cssH) continue;
      c.globalAlpha = la; c.strokeStyle = r.pal.cs; c.lineWidth = 1.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(ax, py + r.ph - 2); c.lineTo(ax, ay); c.stroke();
      c.fillStyle = r.pal.cs; c.beginPath(); c.arc(ax, ay, 2.6, 0, TAU); c.fill();
      c.drawImage(r.pill, px, py, r.pw, r.pill.height / dpr);
    }
    c.globalAlpha = 1;
    return b || el < introEnd;
  }

  /* ---------- camera / zoom ---------- */
  function go(r) {
    if (r === focus && !anim) return;
    var was = focus; focus = r; hoverTb = null; hoverRoom = null; tip.style.opacity = '0';
    if (r) showPanel(r); else showPanel(null);
    var to = r ? roomFit(r) : cam0;
    L1 = null; rooms.forEach(function (q) { q.s1 = null; });
    if (reduced) { cam.k = to.k; cam.X0 = to.X0; cam.Y0 = to.Y0; anim = false; if (r) buildL1(r); rooms.forEach(function (q) { q.fa = r && q !== r ? FADE : 1; }); invalidate(); return; }
    camFrom.k = cam.k; camFrom.X0 = cam.X0; camFrom.Y0 = cam.Y0; camTo.k = to.k; camTo.X0 = to.X0; camTo.Y0 = to.Y0;
    anim = true; at = 0; invalidate();
    void was;
  }
  function stepAnim(dt) {
    at += dt / DUR;
    var u = ease(Math.min(1, at));
    cam.k = camFrom.k + (camTo.k - camFrom.k) * u; cam.X0 = camFrom.X0 + (camTo.X0 - camFrom.X0) * u; cam.Y0 = camFrom.Y0 + (camTo.Y0 - camFrom.Y0) * u;
    if (at >= 1) { cam.k = camTo.k; cam.X0 = camTo.X0; cam.Y0 = camTo.Y0; anim = false; if (focus) buildL1(focus); }
  }

  /* ---------- loop ---------- */
  function tick(ts) {
    raf = requestAnimationFrame(tick);
    var now = ts / 1000, dt = last ? Math.min(0.05, Math.max(0, now - last)) : 0; last = now;
    if (dirty) build();
    if (t0 === Infinity) t0 = now;
    if (anim) stepAnim(dt);
    var walking = showPeople && !reduced && now - t0 > rooms.length * STAGGER;
    if (walking) updatePeople(dt);
    if (walking || anim || busy || inval) { busy = render(now, dt); inval = false; }
  }
  function once() {
    if (dirty) build();
    if (t0 === Infinity) t0 = -1e9;
    busy = render(performance.now() / 1000, 0); inval = false;
  }
  function sync() {
    var want = vis && !document.hidden && !reduced;
    if (want && !raf) { last = 0; raf = requestAnimationFrame(tick); }
    else if (!want && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (reduced) once();
  }
  function invalidate() {
    inval = true;
    if (raf || pend) return;
    pend = requestAnimationFrame(function () { pend = 0; if (!raf) once(); });
  }

  /* ---------- interaction ---------- */
  function hit(x0, y0) {
    var i, tb, r;
    hoverTb = null; hoverRoom = null;
    if (anim) return;
    for (i = 0; i < hitList.length; i++) {
      tb = hitList[i];
      if (focus && tb.room !== focus) continue;
      if (tb.g.bb[0] <= x0 && x0 <= tb.g.bb[2] && inPoly(tb.g.sil, x0, y0) && tb.room.e > 0.9) { hoverTb = tb; hoverRoom = tb.room; return; }
    }
    for (i = rAsc.length - 1; i >= 0; i--) { r = rAsc[i]; if (r.e > 0.9 && inPoly(r.g.floor, x0, y0)) { hoverRoom = r; return; } }
  }
  function showTip() {
    if (hoverTb) tip.textContent = hoverTb.name + ' · ' + fmt(hoverTb.rows) + ' แถว' + (hoverTb.t.desc ? '\n' + hoverTb.t.desc : '');
    else if (hoverRoom) tip.textContent = hoverRoom.s.name + '\n' + hoverRoom.tabs.length + ' ตาราง · ' + fmt(hoverRoom.total) + ' แถว' + (hoverRoom.s.th && !focus ? '\n' + hoverRoom.s.th : '');
    else { tip.style.opacity = '0'; return; }
    var tw = tip.offsetWidth, th = tip.offsetHeight, tx = mx + 14, ty = my + 16;
    if (tx + tw > cssW - 4) tx = mx - tw - 12;
    if (ty + th > cssH - 4) ty = my - th - 12;
    tip.style.transform = 'translate3d(' + Math.max(4, tx) + 'px,' + Math.max(4, ty) + 'px,0)'; tip.style.opacity = '1';
  }
  function move(ev) {
    var b = cv.getBoundingClientRect(), s = cam.k / cam0.k, o = hoverRoom, ot = hoverTb;
    mx = ev.clientX - b.left; my = ev.clientY - b.top;
    hit((mx - (cam.X0 - cam0.X0 * s)) / s, (my - (cam.Y0 - cam0.Y0 * s)) / s);
    cv.style.cursor = hoverRoom || (focus && !anim) ? 'pointer' : 'default'; showTip();
    if (o !== hoverRoom || ot !== hoverTb) invalidate();
  }
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerdown', move);
  cv.addEventListener('pointerleave', function () { hoverTb = null; hoverRoom = null; tip.style.opacity = '0'; invalidate(); });
  cv.addEventListener('click', function (ev) {
    if (anim) return;
    move(ev);
    if (!focus) { if (hoverRoom) go(hoverRoom); return; }
    if (hoverTb && hoverTb.room === focus) { if (cb.onTable) cb.onTable(hoverTb.name); return; }
    if (hoverRoom && hoverRoom !== focus) go(hoverRoom); else if (!hoverRoom) go(null);
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape' || !focus) return;
    var a = document.activeElement;
    if (a && a !== document.body && !wrap.contains(a)) return; // a modal on the page owns Esc
    var f = focus; go(null); if (a && wrap.contains(a)) srBtn[f.i].focus({ preventScroll: true });
  });

  /* ---------- observers ---------- */
  var rb = 0, lastW = 0;
  function rebuild() { dirty = true; invalidate(); }
  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      var w = host.clientWidth; if (w === lastW) return; lastW = w;
      cancelAnimationFrame(rb); rb = requestAnimationFrame(rebuild);
    }).observe(host);
  } else window.addEventListener('resize', rebuild);
  new MutationObserver(rebuild).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  if (window.matchMedia) {
    var dm = matchMedia('(prefers-color-scheme: dark)');
    (dm.addEventListener ? dm.addEventListener.bind(dm, 'change') : dm.addListener.bind(dm))(rebuild);
  }
  document.addEventListener('visibilitychange', sync);
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0.05 }).observe(wrap);
  } else vis = true;

  build();
  if (reduced) once(); else if (!window.IntersectionObserver) sync(); else invalidate();

  return {
    focus: function (key) { var r = rooms[sysIdx[key]]; if (r) go(r); },
    overview: function () { go(null); }
  };
}
