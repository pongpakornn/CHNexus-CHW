/* Isometric "database office" scene. Canvas 2D, no libraries.
   mountScene(host, D, onPick): D = {sys:[{k,name,c,th}], t:[{s,n,sys,rows,fk:[[col,'Schema.Table',ref]]}]}
   onPick(sysKey) on room click, onPick(sysKey,'Schema.Table') on block click. */
function mountScene(host, D, onPick) {
  'use strict';
  var FONT = 'system-ui,"Segoe UI","Noto Sans Thai",sans-serif';
  var G = 1.7, WALL = 0.55, SPEED = 1.7, STAGGER = 0.06, RISE = 0.75;

  /* ---------- styles (once) ---------- */
  if (!document.getElementById('dbs-style')) {
    var st = document.createElement('style');
    st.id = 'dbs-style';
    st.textContent =
      '.dbs{position:relative;width:100%;overflow:hidden}.dbs canvas{display:block;width:100%}' +
      '.dbs-bar{position:absolute;top:8px;right:8px;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;z-index:2;max-width:calc(100% - 16px)}' +
      '.dbs-bar button{font:600 12px/1 ' + FONT + ';padding:0 13px;min-height:32px;border-radius:999px;border:1px solid var(--line);background:var(--sf);color:var(--ink);cursor:pointer;transition:background .2s,color .2s,border-color .2s,transform .15s}' +
      '.dbs-bar button:hover{border-color:var(--ac)}.dbs-bar button:active{transform:scale(.96)}' +
      '.dbs-bar button[aria-pressed=true]{background:var(--ac);color:var(--sf);border-color:var(--ac)}' +
      '.dbs-bar button:focus-visible{outline:2px solid var(--ac);outline-offset:2px}' +
      '@media(max-width:639px){.dbs-bar button{min-height:44px}.dbs-bar{position:static;justify-content:flex-start;padding:6px 8px;max-width:none}}' +
      '.dbs-tip{position:absolute;left:0;top:0;pointer-events:none;z-index:3;background:var(--sf);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:6px 10px;font:12px/1.4 ' + FONT + ';white-space:pre-line;max-width:240px;box-shadow:0 6px 20px rgb(0 0 0/.18);opacity:0;transition:opacity .12s}';
    document.head.appendChild(st);
  }

  /* ---------- small helpers ---------- */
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
  var WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function bezier(x1, y1, x2, y2) { // CSS cubic-bezier(x1,y1,x2,y2), solved by bisection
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

  /* ---------- model (screen independent) ---------- */
  var sysIdx = {}, byName = {};
  var rooms = D.sys.map(function (s, i) { sysIdx[s.k] = i; return { s: s, i: i, tabs: [], total: 0, col: rgb(s.c) }; });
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
    r.w = Math.max(r.cols + 1, 3); r.d = Math.max(r.rws + 1, 3);
    r.gx0 = (r.w - r.cols) / 2; r.gy0 = (r.d - r.rws) / 2;
    r.tabs.forEach(function (tb, i) { tb.ci = i % r.cols; tb.ri = (i / r.cols) | 0; });
  });
  // pack in a grid, biggest systems first
  var order = rooms.slice().sort(function (a, b) { return b.tabs.length - a.tabs.length || a.i - b.i; });
  var NC = Math.ceil(Math.sqrt(order.length)), NR = Math.ceil(order.length / NC);
  var cw = [], rh = [], cx0 = [], cy0 = [], WX = 0, WY = 0, c0, r0;
  order.forEach(function (r, i) {
    r.col_ = i % NC; r.row_ = (i / NC) | 0;
    cw[r.col_] = Math.max(cw[r.col_] || 0, r.w); rh[r.row_] = Math.max(rh[r.row_] || 0, r.d);
  });
  for (c0 = 0; c0 < NC; c0++) { cx0[c0] = WX; WX += (cw[c0] || 0) + (c0 < NC - 1 ? G : 0); }
  for (r0 = 0; r0 < NR; r0++) { cy0[r0] = WY; WY += (rh[r0] || 0) + (r0 < NR - 1 ? G : 0); }
  order.forEach(function (r) {
    r.ox = cx0[r.col_]; r.oy = cy0[r.row_];
    r.gx = r.ox + r.gx0; r.gy = r.oy + r.gy0;
    r.xl = cx0[r.col_] + cw[r.col_] + G / 2;  // corridor line right of the column
    r.yl = cy0[r.row_] + rh[r.row_] + G / 2;                      // corridor line below the row
    r.tabs.forEach(function (tb) {
      tb.x0 = r.gx + tb.ci + 0.15; tb.y0 = r.gy + tb.ri + 0.15; tb.x1 = tb.x0 + 0.7; tb.y1 = tb.y0 + 0.7;
      tb.dep = tb.x1 + tb.y1;
    });
  });
  var M = 1.3, TH = 0.45;
  var rr = rng(7);
  order.forEach(function (r) { r.plants = [rr() < 0.8, rr() < 0.6]; });
  var rAsc = order.slice().sort(function (a, b) { return (a.ox + a.oy) - (b.ox + b.oy); }); // paint order
  var totalRows = 0; rooms.forEach(function (r) { totalRows += r.total; });

  /* ---------- state ---------- */
  var mode = 'all', showPeople = true;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var edges = [], eOut = rooms.map(function () { return []; }), live = [], vblocks = [];
  var T = null, dpr = 1, cssW = 0, cssH = 0, k = 10, X0 = 0, Y0 = 0, X = 0, Y = 0;
  var baseSp = null, t0 = reduced ? -1e9 : Infinity, vis = false, raf = 0, last = 0, dirty = true;
  var hoverRoom = null, hoverTb = null, mx = 0, my = 0;
  var rnd = rng(42);

  function refreshVisibility() {
    edges = []; live = []; vblocks = [];
    eOut.forEach(function (a) { a.length = 0; });
    rooms.forEach(function (r) {
      r.tabs.forEach(function (tb) { tb.vis = mode === 'all' || tb.rows > 0; });
      r.nvis = r.tabs.filter(function (tb) { return tb.vis; }).length;
      if (r.nvis) live.push(r);
    });
    D.t.forEach(function (t) {
      var a = byName[t.s + '.' + t.n];
      if (!a || !a.vis || !t.fk) return;
      t.fk.forEach(function (f) {
        var b = byName[f[1]];
        if (b && b.vis && b !== a) { var e = { a: a, b: b }; edges.push(e); eOut[a.room.i].push(e); }
      });
    });
  }

  /* ---------- people ---------- */
  var SKIN = ['#f6d2b0', '#e8b48a', '#c98d62', '#8d5a3b'];
  var SHIRT = ['#ef5350', '#42a5f5', '#66bb6a', '#ffa726', '#ab47bc', '#26c6da', '#ec407a', '#7e57c2'];
  var HAIR = ['#2b2118', '#4a3322', '#1c1c1c', '#7a5230', '#c9a15a'];
  var people = [];
  (function () {
    refreshVisibility();
    var cnt = Math.min(26, Math.max(8, Math.round(rooms.length * 1.4)));
    for (var i = 0; i < cnt; i++) {
      var r = live[(rnd() * live.length) | 0] || rooms[0];
      people.push({
        room: r.i, x: r.gx + ((rnd() * (r.cols + 1)) | 0), y: r.gy + ((rnd() * (r.rws + 1)) | 0),
        path: new Float32Array(48), n: 0, pi: 0, pick: 1e9, lx: 0, ly: 0, pause: rnd() * 2.5, ph: rnd() * 6,
        walk: 0, skin: SKIN[(rnd() * 4) | 0], shirt: SHIRT[(rnd() * SHIRT.length) | 0], hair: HAIR[(rnd() * HAIR.length) | 0],
        pcol: [255, 255, 255]
      });
    }
  })();
  var ord = people.slice();

  function wp(p, x, y) { p.path[p.n * 2] = x; p.path[p.n * 2 + 1] = y; p.n++; p.lx = x; p.ly = y; }
  // Walk along aisle lines inside rooms and corridor lines between rooms (every leg is axis aligned).
  function routeTo(p, A, B, tx, ty) {
    if (A === B) { wp(p, tx, p.ly); wp(p, tx, ty); return; }
    var sx = A.gx + (A.cols >> 1), ey = B.gy + (B.rws >> 1);
    wp(p, sx, p.ly); wp(p, sx, A.oy + A.d); wp(p, sx, A.yl);   // out of A's south door
    wp(p, B.xl, A.yl); wp(p, B.xl, ey);                        // along corridors
    wp(p, B.ox + B.w, ey); wp(p, B.gx + B.cols, ey);           // in through B's east door
    wp(p, tx, ey); wp(p, tx, ty);
  }
  function plan(p) {
    var A = rooms[p.room], r = rnd(), eo = eOut[A.i], B, tx, ty;
    p.n = 0; p.pi = 0; p.pick = 1e9; p.lx = p.x; p.ly = p.y;
    if (eo.length && r < 0.7) { // follow a foreign key: child table -> parent table, carrying a packet
      var e = eo[(rnd() * eo.length) | 0], cx = A.gx + e.a.ci + 1, cy = A.gy + e.a.ri + 1;
      wp(p, cx, p.ly); wp(p, cx, cy); p.pick = p.n; p.pcol = A.col;
      B = e.b.room; routeTo(p, A, B, B.gx + e.b.ci + 1, B.gy + e.b.ri + 1);
      p.room = B.i;
    } else if (A.nvis && (r < 0.85 || live.length < 2)) { // idle wander
      tx = A.gx + ((rnd() * (A.cols + 1)) | 0); ty = A.gy + ((rnd() * (A.rws + 1)) | 0);
      wp(p, tx, p.ly); wp(p, tx, ty);
    } else if (live.length) { // visit another room
      B = live[(rnd() * live.length) | 0];
      tx = B.gx + ((rnd() * (B.cols + 1)) | 0); ty = B.gy + ((rnd() * (B.rws + 1)) | 0);
      routeTo(p, A, B, tx, ty); p.room = B.i;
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
        if (d <= step) { p.x = tx; p.y = ty; step -= d; if (++p.pi >= p.n) { p.n = 0; p.pi = 0; p.pick = 1e9; p.pause = 0.5 + rnd() * 1.8; p.walk = 0; break; } }
        else { p.x += dx / d * step; p.y += dy / d * step; step = 0; }
      }
    }
  }

  /* ---------- DOM ---------- */
  var wrap = document.createElement('div'); wrap.className = 'dbs';
  var cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'ผังสำนักงานฐานข้อมูล ' + rooms.length + ' ระบบ ' + D.t.length + ' ตาราง รวม ' + fmt(totalRows) + ' แถว: แต่ละห้องคือหนึ่งระบบ แต่ละโต๊ะคือหนึ่งตาราง คนเดินส่งข้อมูลตามความสัมพันธ์ FK');
  var bar = document.createElement('div'); bar.className = 'dbs-bar';
  var tip = document.createElement('div'); tip.className = 'dbs-tip'; tip.setAttribute('aria-hidden', 'true');
  function chip(label, pressed, fn) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    b.addEventListener('click', fn); bar.appendChild(b); return b;
  }
  var cAll = chip('ทั้งหมด', true, function () { setMode('all'); });
  var cAct = chip('เฉพาะที่ทำงาน', false, function () { setMode('active'); });
  var cPpl = chip('ซ่อนคน', false, function () {
    showPeople = !showPeople; cPpl.setAttribute('aria-pressed', showPeople ? 'false' : 'true'); kick();
  });
  function setMode(m) {
    mode = m;
    cAll.setAttribute('aria-pressed', m === 'all'); cAct.setAttribute('aria-pressed', m === 'active');
    refreshVisibility(); hoverTb = null; hoverRoom = null; dirty = true; kick();
  }
  wrap.appendChild(cv); wrap.appendChild(bar); wrap.appendChild(tip); host.appendChild(wrap);

  /* ---------- theme ---------- */
  function readTheme() {
    var cs = getComputedStyle(document.documentElement);
    function v(n, d) { return rgb(cs.getPropertyValue(n) || d); }
    T = { bg: v('--bg', '#f4f6f9'), sf: v('--sf', '#ffffff'), ink: v('--ink', '#1a1c1e'), soft: v('--soft', '#5f5b66'), line: v('--line', '#e3e1e8'), ac: v('--ac', '#6750a4') };
    T.dark = (T.bg[0] * 0.3 + T.bg[1] * 0.59 + T.bg[2] * 0.11) < 110;
    T.plate = mix(T.sf, T.bg, 0.5);
  }

  /* ---------- projection + static layer ---------- */
  function pr(x, y, z) { X = X0 + (x - y) * k; Y = Y0 + (x + y) * k * 0.5 - z * k * 0.8; }
  function P3(a) { var o = []; for (var i = 0; i < a.length; i += 3) { pr(a[i], a[i + 1], a[i + 2]); o.push(X, Y); } return o; }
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

  function wallSeg(c, r, x1, y1, x2, y2) {
    if (Math.abs(x1 - x2) + Math.abs(y1 - y2) < 0.01) return;
    c.fillStyle = css(r.col, T.dark ? 0.18 : 0.14); poly(c, P3([x1, y1, 0, x2, y2, 0, x2, y2, WALL, x1, y1, WALL])); c.fill();
    c.strokeStyle = css(r.col, 0.95); c.lineWidth = Math.max(1.4, k * 0.11); c.lineCap = 'round';
    pr(x1, y1, WALL); c.beginPath(); c.moveTo(X, Y); pr(x2, y2, WALL); c.lineTo(X, Y); c.stroke();
  }
  function plant(c, x, y) {
    pr(x, y, 0);
    var u = k, bx = X, by = Y;
    c.fillStyle = '#c8734a'; c.beginPath();
    c.moveTo(bx - 0.12 * u, by - 0.22 * u); c.lineTo(bx + 0.12 * u, by - 0.22 * u); c.lineTo(bx + 0.08 * u, by); c.lineTo(bx - 0.08 * u, by); c.fill();
    var g = [['#2e7d32', -0.13, -0.34], ['#43a047', 0.13, -0.34], ['#66bb6a', 0, -0.5]];
    g.forEach(function (q) { c.fillStyle = q[0]; c.beginPath(); c.arc(bx + q[1] * u, by + q[2] * u, 0.16 * u, 0, 6.2832); c.fill(); });
  }
  function drawBlock(c, tb) {
    var pal = tb.room.pal, on = tb.rows > 0;
    c.fillStyle = on ? pal.top : pal.topD; poly(c, tb.top); c.fill();
    c.fillStyle = on ? pal.l : pal.lD; poly(c, tb.l); c.fill();
    c.fillStyle = on ? pal.r : pal.rD; poly(c, tb.r); c.fill();
    c.strokeStyle = pal.line; c.lineWidth = 1; c.lineJoin = 'round'; poly(c, tb.sil); c.stroke();
    var ns = Math.min(5, Math.max(1, (tb.h / 0.3) | 0)), lw = Math.max(1, k * 0.06);
    c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = lw; c.beginPath();
    for (var i = 1; i <= ns; i++) {
      var z = i * tb.h / (ns + 1);
      pr(tb.x0 + 0.1, tb.y1, z); c.moveTo(X, Y); pr(tb.x1 - 0.1, tb.y1, z); c.lineTo(X, Y);
    }
    c.stroke();
    if (on) { // status LED
      pr(tb.x1 - 0.2, tb.y1, tb.h * 0.8); c.fillStyle = 'rgba(255,255,255,.85)';
      c.beginPath(); c.arc(X, Y, Math.max(0.9, k * 0.05), 0, 6.2832); c.fill();
    }
  }

  function buildRoom(r) {
    // geometry
    r.floor = P3([r.ox, r.oy, 0, r.ox + r.w, r.oy, 0, r.ox + r.w, r.oy + r.d, 0, r.ox, r.oy + r.d, 0]);
    var bb = [1e9, 1e9, -1e9, -1e9], hmax = 0;
    bbox(r.floor, bb);
    r.tabs.forEach(function (tb) {
      var x0 = tb.x0, y0 = tb.y0, x1 = tb.x1, y1 = tb.y1, h = tb.h;
      tb.top = P3([x0, y0, h, x1, y0, h, x1, y1, h, x0, y1, h]);
      tb.l = P3([x0, y1, 0, x1, y1, 0, x1, y1, h, x0, y1, h]);
      tb.r = P3([x1, y1, 0, x1, y0, 0, x1, y0, h, x1, y1, h]);
      tb.sil = P3([x0, y0, h, x1, y0, h, x1, y0, 0, x1, y1, 0, x0, y1, 0, x0, y1, h]);
      tb.bb = [1e9, 1e9, -1e9, -1e9]; bbox(tb.sil, tb.bb);
      if (tb.vis) { bbox(tb.sil, bb); vblocks.push(tb); if (tb.h > hmax) hmax = tb.h; }
    });
    var col = r.col, pl = T.plate, dk = T.dark;
    var top = mix(col, WHITE, dk ? 0.25 : 0.5), l = mix(col, BLACK, 0.06), rt = mix(col, BLACK, 0.28);
    r.pal = {
      top: css(top), l: css(l), r: css(rt), line: css(mix(col, BLACK, 0.5), 0.55),
      topD: css(mix(top, pl, 0.6)), lD: css(mix(l, pl, 0.6)), rD: css(mix(rt, pl, 0.6)),
      edge: css(mix(col, WHITE, dk ? 0.35 : 0), 1)
    };
    r.hmax = hmax;
    // sprite
    var pad = 8, up = WALL * k * 0.8 + k * 1.2;
    r.bx = Math.floor(bb[0] - pad); r.by = Math.floor(bb[1] - up); r.bw = Math.ceil(bb[2] + pad) - r.bx; r.bh = Math.ceil(bb[3] + pad) - r.by;
    var s = mk(r.bw, r.bh), c = s.x; c.translate(-r.bx, -r.by);
    c.fillStyle = css(mix(pl, col, dk ? 0.3 : 0.26)); poly(c, r.floor); c.fill();
    c.strokeStyle = css(col, 0.28); c.lineWidth = 1; c.beginPath();
    for (var i = 0; i <= r.cols; i++) { pr(r.gx + i, r.gy, 0); c.moveTo(X, Y); pr(r.gx + i, r.gy + r.rws, 0); c.lineTo(X, Y); }
    for (var j = 0; j <= r.rws; j++) { pr(r.gx, r.gy + j, 0); c.moveTo(X, Y); pr(r.gx + r.cols, r.gy + j, 0); c.lineTo(X, Y); }
    c.stroke();
    var x1 = r.ox + r.w, y1 = r.oy + r.d;
    wallSeg(c, r, r.ox, y1, r.ox, r.oy); wallSeg(c, r, r.ox, r.oy, x1, r.oy); // back walls
    r.tabs.filter(function (tb) { return tb.vis; }).sort(function (a, b) { return a.dep - b.dep; }).forEach(function (tb) { drawBlock(c, tb); });
    if (r.plants[0]) plant(c, r.ox + 0.28, y1 - 0.28);
    if (r.plants[1]) plant(c, x1 - 0.28, r.oy + 0.28);
    var dx = r.gx + (r.cols >> 1), dy = r.gy + (r.rws >> 1), hw = 0.5;  // door gaps (south + east)
    wallSeg(c, r, r.ox, y1, dx - hw, y1); wallSeg(c, r, dx + hw, y1, x1, y1);
    wallSeg(c, r, x1, y1, x1, dy + hw); wallSeg(c, r, x1, dy - hw, x1, r.oy);
    r.sp = s.c;
    // label pin
    var fs = clamp(k * 0.62, 9, 12.5), name = k < 7 ? '' : r.s.name, lh = name ? fs + 9 : 12; // phones: dot pin only, name is in the tap tooltip
    s = mk(10, 10); s.x.font = '700 ' + fs + 'px ' + FONT;
    var tw = Math.ceil(s.x.measureText(name).width), pw = name ? tw + 26 : lh, lift = Math.max(14, (hmax * 0.8 - 0.5) * k + 12);
    var lw = pw + 4, lhgt = lh + lift + 6;
    s = mk(lw, lhgt); c = s.x; c.font = '700 ' + fs + 'px ' + FONT; c.textBaseline = 'middle';
    c.strokeStyle = css(col, 0.9); c.lineWidth = 1.5; c.beginPath(); c.moveTo(lw / 2, lh + 1); c.lineTo(lw / 2, lhgt - 3); c.stroke();
    c.fillStyle = css(col); c.beginPath(); c.arc(lw / 2, lhgt - 3, 2.6, 0, 6.2832); c.fill();
    c.save(); c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 6; c.shadowOffsetY = 2;
    c.fillStyle = css(T.sf); c.beginPath(); c.arc(lh / 2 + 2, lh / 2 + 1, lh / 2, Math.PI / 2, Math.PI * 1.5); c.arc(lw - lh / 2 - 2, lh / 2 + 1, lh / 2, -Math.PI / 2, Math.PI / 2); c.closePath(); c.fill(); c.restore();
    c.strokeStyle = css(col, 0.85); c.lineWidth = 1.4; c.stroke();
    c.fillStyle = css(col); c.beginPath(); c.arc(name ? 14 : lw / 2, lh / 2 + 1, fs * 0.28, 0, 6.2832); c.fill();
    c.fillStyle = css(T.ink); c.fillText(name, 22, lh / 2 + 1.5);
    pr(r.ox, r.oy, 0);
    r.lx = X - lw / 2; r.ly = Y - lift - lh - 1; r.lw = lw; r.lh = lhgt; r.lsp = s.c;
  }

  function buildBase() {
    var s = mk(cssW, cssH), c = s.x, pl = T.plate;
    var x1 = WX + M, y1 = WY + M, x0 = -M;
    var top = P3([x0, x0, 0, x1, x0, 0, x1, y1, 0, x0, y1, 0]);
    c.save(); c.shadowColor = T.dark ? 'rgba(0,0,0,.55)' : 'rgba(40,40,80,.22)'; c.shadowBlur = k * 1.6; c.shadowOffsetY = k * 0.9;
    c.fillStyle = css(mix(pl, T.ink, 0.2)); poly(c, P3([x0, y1, -TH, x1, y1, -TH, x1, x0, -TH, x1, x0, 0, x0, x0, 0, x0, y1, 0])); c.fill(); c.restore();
    c.fillStyle = css(mix(pl, T.ink, 0.12)); poly(c, P3([x0, y1, 0, x1, y1, 0, x1, y1, -TH, x0, y1, -TH])); c.fill();
    c.fillStyle = css(mix(pl, T.ink, 0.22)); poly(c, P3([x1, y1, 0, x1, x0, 0, x1, x0, -TH, x1, y1, -TH])); c.fill();
    c.fillStyle = css(pl); poly(c, top); c.fill();
    c.fillStyle = css(T.ink, T.dark ? 0.05 : 0.035);
    for (var i = Math.ceil(x0); i < x1; i++) for (var j = Math.ceil(x0); j < y1; j++) {
      if ((i + j) & 1) continue;
      var ax = Math.max(i, x0), ay = Math.max(j, x0), bx = Math.min(i + 1, x1), by = Math.min(j + 1, y1);
      poly(c, P3([ax, ay, 0, bx, ay, 0, bx, by, 0, ax, by, 0])); c.fill();
    }
    c.strokeStyle = css(T.line, 0.9); c.lineWidth = 1; poly(c, top); c.stroke();
    baseSp = s.c;
  }

  function build() {
    readTheme();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = Math.max(240, host.clientWidth || 800);
    cssH = Math.round(Math.max(220, Math.min(window.innerHeight * 0.7, cssW * 0.62)));
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); cv.style.height = cssH + 'px';
    // fit the plate: project at k=1 first
    k = 1; X0 = 0; Y0 = 0;
    var bb = [1e9, 1e9, -1e9, -1e9];
    bbox(P3([-M, -M, 0, WX + M, -M, 0, WX + M, WY + M, 0, -M, WY + M, 0, -M, WY + M, -TH, WX + M, WY + M, -TH, WX + M, -M, -TH]), bb);
    var padX = 14, padT = clamp(cssH * 0.15, 36, 70), padB = 14;
    var bw = bb[2] - bb[0], bh = bb[3] - bb[1];
    k = Math.min((cssW - 2 * padX) / bw, (cssH - padT - padB) / bh);
    X0 = (cssW - bw * k) / 2 - bb[0] * k; Y0 = padT + ((cssH - padT - padB) - bh * k) / 2 - bb[1] * k;
    vblocks = [];
    buildBase();
    rooms.forEach(buildRoom);
    vblocks.sort(function (a, b) { return b.dep - a.dep; }); // front first (hit testing); painted back to front
    dirty = false;
  }

  /* ---------- per-frame drawing ---------- */
  function drawPerson(c, p, now) {
    pr(p.x, p.y, 0);
    var sx = X, sy = Y, u = k * 1.3, bob = p.walk ? Math.abs(Math.sin(p.ph)) * u * 0.07 : 0;
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(sx, sy, u * 0.26, u * 0.11, 0, 0, 6.2832); c.fill();
    if (p.walk) { // feet
      var f = Math.sin(p.ph) * u * 0.09; c.fillStyle = '#2b2b33'; c.beginPath();
      c.arc(sx - u * 0.1, sy - Math.max(0, f), u * 0.07, 0, 6.2832); c.arc(sx + u * 0.1 + 1e-3, sy - Math.max(0, -f), u * 0.07, 0, 6.2832); c.fill();
    }
    c.lineCap = 'round'; c.strokeStyle = p.shirt; c.lineWidth = u * 0.44; c.beginPath();
    c.moveTo(sx, sy - bob - u * 0.27); c.lineTo(sx, sy - bob - u * 0.5); c.stroke();
    var hy = sy - bob - u * 0.98;
    c.fillStyle = p.skin; c.beginPath(); c.arc(sx, hy, u * 0.22, 0, 6.2832); c.fill();
    c.fillStyle = p.hair; c.beginPath(); c.arc(sx, hy, u * 0.23, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill();
    if (p.n > 0 && p.pi >= p.pick) { // glowing data packet
      var gx = sx + u * 0.34, gy = sy - bob - u * 0.55, pu = 1 + 0.18 * Math.sin(now * 7 + p.ph);
      c.fillStyle = css(p.pcol, 0.3); c.beginPath(); c.arc(gx, gy, u * 0.3 * pu, 0, 6.2832); c.fill();
      c.fillStyle = css(mix(p.pcol, WHITE, 0.25)); c.beginPath(); c.arc(gx, gy, u * 0.14, 0, 6.2832); c.fill();
      c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(gx - u * 0.04, gy - u * 0.04, u * 0.05, 0, 6.2832); c.fill();
    }
  }

  function render(now, dt) {
    var c = ctx, i, j, r, p, e, el = now - t0;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.drawImage(baseSp, 0, 0, cssW, cssH);
    for (i = 0; i < rAsc.length; i++) {
      r = rAsc[i];
      e = el > 2 + rooms.length * STAGGER ? 1 : ease(clamp((el - r.ord * STAGGER) / RISE, 0, 1));
      r.e = e; if (e <= 0) continue;
      c.globalAlpha = Math.min(1, e * 1.6);
      c.drawImage(r.sp, r.bx, r.by + (1 - e) * 22, r.bw, r.bh);
      var tgt = r === hoverRoom ? 1 : 0;
      r.hv += (tgt - r.hv) * (dt > 0 ? 1 - Math.exp(-dt * 14) : 1);
      if (r.hv > 0.01) {
        c.globalAlpha = r.hv; c.fillStyle = T.dark ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.28)';
        poly(c, r.floor); c.fill(); c.strokeStyle = r.pal.edge; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();
      }
    }
    c.globalAlpha = 1;
    if (hoverTb && hoverTb.vis) { c.fillStyle = 'rgba(255,255,255,.35)'; poly(c, hoverTb.sil); c.fill(); }
    if (showPeople && el > rooms.length * STAGGER + RISE * 0.6) {
      c.globalAlpha = clamp((el - rooms.length * STAGGER - RISE * 0.6) / 0.5, 0, 1);
      // painter's sort by depth (nearly sorted already -> insertion sort, no allocation)
      for (i = 1; i < ord.length; i++) {
        p = ord[i]; for (j = i - 1; j >= 0 && ord[j].x + ord[j].y > p.x + p.y; j--) ord[j + 1] = ord[j]; ord[j + 1] = p;
      }
      for (i = 0; i < ord.length; i++) {
        p = ord[i]; drawPerson(c, p, now);
        pr(p.x, p.y, 0);
        var l = X - k * 0.4, rt = X + k * 0.4, tp = Y - k * 1.7, bt = Y + k * 0.15, pd = p.x + p.y;
        for (j = vblocks.length - 1; j >= 0; j--) { // re-paint blocks standing in front of this person
          var tb = vblocks[j];
          if (tb.dep > pd + 0.05 && tb.bb[0] < rt && tb.bb[2] > l && tb.bb[1] < bt && tb.bb[3] > tp) drawBlock(c, tb);
        }
      }
      c.globalAlpha = 1;
    }
    for (i = 0; i < rAsc.length; i++) {
      r = rAsc[i]; if (r.e <= 0) continue;
      c.globalAlpha = Math.min(1, r.e * 1.6);
      c.drawImage(r.lsp, r.lx, r.ly + (1 - r.e) * 22, r.lw, r.lh);
    }
    c.globalAlpha = 1;
  }

  /* ---------- loop ---------- */
  function tick(ts) {
    raf = requestAnimationFrame(tick);
    var now = ts / 1000, dt = last ? Math.min(0.05, now - last) : 0; last = now;
    if (dirty) build();
    if (t0 === Infinity) t0 = now;
    if (showPeople && now - t0 > rooms.length * STAGGER + RISE * 0.6) updatePeople(dt);
    render(now, dt);
  }
  function once() { // single frame (reduced motion / paused states)
    if (dirty) build();
    rooms.forEach(function (r) { r.hv = r === hoverRoom ? 1 : 0; });
    render(performance.now() / 1000, 0);
  }
  function sync() {
    var want = vis && !document.hidden && !reduced;
    if (want && !raf) { last = 0; raf = requestAnimationFrame(tick); }
    else if (!want && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (reduced) once();
  }
  var pend = 0;
  function kick() { // rebuild/redraw request when the loop is not running
    if (raf || pend) return;
    pend = requestAnimationFrame(function () { pend = 0; if (!raf) once(); });
  }

  /* ---------- interaction ---------- */
  function hit(x, y) {
    var i, tb, r;
    hoverTb = null; hoverRoom = null;
    for (i = 0; i < vblocks.length; i++) { tb = vblocks[i]; if (tb.bb[0] <= x && x <= tb.bb[2] && inPoly(tb.sil, x, y) && tb.room.e > 0.9) { hoverTb = tb; hoverRoom = tb.room; return; } }
    for (i = rAsc.length - 1; i >= 0; i--) { r = rAsc[i]; if (r.e > 0.9 && inPoly(r.floor, x, y)) { hoverRoom = r; return; } }
  }
  function showTip() {
    if (hoverTb) tip.textContent = hoverTb.name + ' · ' + fmt(hoverTb.rows) + ' แถว';
    else if (hoverRoom) tip.textContent = hoverRoom.s.name + '\n' + hoverRoom.tabs.length + ' ตาราง · ' + fmt(hoverRoom.total) + ' แถว' + (hoverRoom.s.th ? '\n' + hoverRoom.s.th : '');
    else { tip.style.opacity = '0'; return; }
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var tx = mx + 14, ty = my + 16;
    if (tx + tw > cssW - 4) tx = mx - tw - 12;
    if (ty + th > cssH - 4) ty = my - th - 12;
    tip.style.transform = 'translate3d(' + Math.max(4, tx) + 'px,' + Math.max(4, ty) + 'px,0)'; tip.style.opacity = '1';
  }
  function move(ev) {
    var b = cv.getBoundingClientRect(); mx = ev.clientX - b.left; my = ev.clientY - b.top;
    hit(mx, my); cv.style.cursor = hoverRoom ? 'pointer' : 'default'; showTip(); if (!raf) kick();
  }
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerdown', move);
  cv.addEventListener('pointerleave', function () { hoverTb = null; hoverRoom = null; tip.style.opacity = '0'; if (!raf) kick(); });
  cv.addEventListener('click', function (ev) {
    move(ev);
    if (!onPick) return;
    if (hoverTb) onPick(hoverTb.room.s.k, hoverTb.name); else if (hoverRoom) onPick(hoverRoom.s.k);
  });

  /* ---------- observers ---------- */
  rAsc.forEach(function (r, i) { r.ord = i; r.hv = 0; r.e = 0; });
  var rb = 0, lastW = 0;
  function rebuild() { dirty = true; if (!raf) kick(); }
  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      var w = host.clientWidth; if (w === lastW) return; lastW = w;
      cancelAnimationFrame(rb); rb = requestAnimationFrame(rebuild);
    }).observe(host);
  } else window.addEventListener('resize', rebuild);
  new MutationObserver(rebuild).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (window.matchMedia) {
    var dm = matchMedia('(prefers-color-scheme: dark)');
    (dm.addEventListener ? dm.addEventListener.bind(dm, 'change') : dm.addListener.bind(dm))(rebuild);
  }
  document.addEventListener('visibilitychange', sync);
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0.12 }).observe(wrap);
  } else { vis = true; }

  build();
  if (reduced) once(); else if (!window.IntersectionObserver) sync(); else kick();
}
