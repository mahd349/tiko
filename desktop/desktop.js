/* TikoChi Desktop landing — live flame studio, scroll choreography, download mirrors. */
(function () {
  'use strict';

  var faDigits = function (n) { return String(n).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ---------- geometry ---------- */
  function bez(p0, p1, p2, p3, n) {
    n = n || 8;
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      out.push([
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
      ]);
    }
    return out;
  }
  function chain(segs) {
    var out = [];
    segs.forEach(function (s, i) {
      var pts = bez(s[0], s[1], s[2], s[3]);
      out = out.concat(i ? pts.slice(1) : pts);
    });
    return out;
  }
  var DROP = chain([
    [[0, -22], [9, -9], [13, -1], [13, 7]],
    [[13, 7], [13, 16], [7, 21], [0, 21]],
    [[0, 21], [-7, 21], [-13, 16], [-13, 7]],
    [[-13, 7], [-13, -1], [-9, -9], [0, -22]]
  ]);
  var SPARK = chain([
    [[0, -4], [2, -2], [2.5, 0], [1.5, 2]],
    [[1.5, 2], [0.8, 3.4], [-0.8, 3.4], [-1.5, 2]],
    [[-1.5, 2], [-2.5, 0], [-2, -2], [0, -4]]
  ]);
  var HOOD = chain([
    [[48, 26], [60, 30], [66, 40], [64, 50]],
    [[64, 50], [62, 58], [54, 64], [48, 68]],
    [[48, 68], [42, 64], [34, 58], [32, 50]],
    [[32, 50], [30, 40], [36, 30], [48, 26]]
  ]);
  var FROST = chain([
    [[48, 24], [62, 29], [68, 40], [66, 51]],
    [[66, 51], [63, 60], [55, 66], [48, 70]],
    [[48, 70], [41, 66], [33, 60], [30, 51]],
    [[30, 51], [28, 40], [34, 29], [48, 24]]
  ]);
  var SWIRL_R = chain([[[18, 82], [26, 90], [46, 92], [62, 86]], [[62, 86], [48, 94], [26, 92], [18, 82]]]);
  var SWIRL_B = chain([[[78, 82], [70, 90], [50, 92], [34, 86]], [[34, 86], [48, 94], [70, 92], [78, 82]]]);

  var RED_DROPS = [[44, 18, -10, .9, 0], [36, 34, -24, .95, 0], [30, 46, -38, .7, 0], [40, 40, -14, .45, 1]];
  var BLUE_DROPS = [[52, 14, 8, 1.05, 0], [60, 34, 24, .95, 0], [66, 46, 38, .7, 0], [56, 40, 14, .45, 1]];
  var TAIL = [[44, 74, 180, .55, 0], [52, 74, 180, .55, 2]];
  var SPARKS = [[22, 26, -20, 1, 0], [74, 24, 20, 1, 2], [18, 60, -30, .7, 1], [78, 58, 30, .7, 3]];

  var EYES = {
    calm: [[[37, 49], [46, 45.5], [45, 50.5], [38.5, 51.5]], [[59, 49], [50, 45.5], [51, 50.5], [57.5, 51.5]]],
    proud: [[[37, 49], [46, 45.5], [45, 50.5], [38.5, 51.5]], [[59, 49], [50, 45.5], [51, 50.5], [57.5, 51.5]]],
    excited: [[[37, 48.5], [46, 44.5], [45, 50.5], [38.5, 51.5]], [[59, 48.5], [50, 44.5], [51, 50.5], [57.5, 51.5]]],
    worried: [[[39, 49.5], [45, 47.5], [44.5, 50.5], [40, 51]], [[57, 49.5], [51, 47.5], [51.5, 50.5], [56, 51]]],
    sleepy: [[[38, 49], [46, 47.5], [45, 50.5], [38.5, 51]], [[58, 49], [50, 47.5], [51, 50.5], [57.5, 51]]],
    frozen: [[[38, 50], [46, 48.5], [45.5, 51], [38.5, 51.5]], [[58, 50], [50, 48.5], [50.5, 51], [57.5, 51.5]]]
  };
  var MOOD_FA = { calm: 'آرام', excited: 'هیجان‌زده', proud: 'مفتخر', worried: 'نگران', sleepy: 'خواب‌آلود', frozen: 'یخ‌زده' };

  var PALETTES = {
    classic: { r: '#ff304d', r2: '#ff8a5c', b: '#168bff', b2: '#7ee3ff', hood: '#090719', ring: '#713bff' },
    ember: { r: '#ff2d20', r2: '#ffb020', b: '#ff6038', b2: '#ffd166', hood: '#1a0a06', ring: '#ffb020' },
    ice: { r: '#2f7bff', r2: '#7ee3ff', b: '#34d5ff', b2: '#d6f6ff', hood: '#04121f', ring: '#34d5ff' },
    aurora: { r: '#ff3d9a', r2: '#c084fc', b: '#22c55e', b2: '#7ee3ff', hood: '#07101a', ring: '#22c55e' },
    toxic: { r: '#a3e635', r2: '#facc15', b: '#22c55e', b2: '#34d5ff', hood: '#0a1408', ring: '#a3e635' }
  };

  function hex2rgb(h) {
    var s = h.replace('#', '');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function mix(a, b, t) {
    var A = hex2rgb(a), B = hex2rgb(b);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ')';
  }
  function rgba(h, a) { var c = hex2rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* ---------- flame renderer ---------- */
  function Flame(canvas, opts) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.o = Object.assign({
      size: 110, glow: 55, speed: 100, particles: 24, progress: 60, opacity: 100, bob: 6,
      mood: 'calm', palette: 'classic', scene: 'desk',
      ring: true, sparks: true, motion: true, frost: true, shadow: true,
      interactive: true
    }, opts || {});
    this.t = 0;
    this.sp = [];
    this.pos = { x: .5, y: .54 };
    this.tilt = 0;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.visible = true;
    this._bind();
    this.resize();
  }
  Flame.prototype._bind = function () {
    var self = this;
    this._ro = new ResizeObserver(function () { self.resize(); });
    this._ro.observe(this.cv);
    if (!this.o.interactive) return;
    var drag = null;
    this.cv.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, px: self.pos.x, py: self.pos.y };
      self.cv.setPointerCapture(e.pointerId);
      self.cv.style.cursor = 'grabbing';
    });
    this.cv.addEventListener('pointermove', function (e) {
      var r = self.cv.getBoundingClientRect();
      if (drag) {
        self.pos.x = clamp(drag.px + (e.clientX - drag.x) / r.width, .14, .86);
        self.pos.y = clamp(drag.py + (e.clientY - drag.y) / r.height, .18, .84);
      } else {
        self.tilt = clamp(((e.clientX - r.left) / r.width - .5) * 2, -1, 1);
      }
    });
    function up(e) {
      if (drag) { drag = null; self.cv.style.cursor = 'grab'; try { self.cv.releasePointerCapture(e.pointerId); } catch (err) {} }
    }
    this.cv.addEventListener('pointerup', up);
    this.cv.addEventListener('pointercancel', up);
    this.cv.addEventListener('pointerleave', function () { if (!drag) self.tilt = 0; });
    this.cv.style.cursor = 'grab';
  };
  Flame.prototype.resize = function () {
    var r = this.cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.round(r.width * this.dpr);
    this.cv.height = Math.round(r.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };
  Flame.prototype.set = function (patch) { Object.assign(this.o, patch); };
  Flame.prototype.step = function () { if (this.o.motion) this.t += 0.016 * (this.o.speed / 100); };

  Flame.prototype.draw = function (ctx, w, h, transparent) {
    var o = this.o, P = PALETTES[o.palette] || PALETTES.classic;
    var frozen = o.mood === 'frozen';
    var col = [
      frozen ? mix(P.r, P.b, .62) : P.r,
      frozen ? mix(P.r2, P.b2, .62) : P.r2,
      P.b, P.b2
    ];
    ctx.clearRect(0, 0, w, h);
    if (!transparent) this._scene(ctx, w, h, P);

    var s = o.size / 96;
    var cx = w * this.pos.x;
    var bob = o.motion ? Math.sin(this.t * 1.7) * (o.bob / 6) * 2.2 : 0;
    var cy = h * this.pos.y + bob;
    var sway = o.motion ? Math.sin(this.t * 2.1) * 1.3 : 0;
    var lean = this.tilt * 2.2;

    ctx.save();
    ctx.globalAlpha = o.opacity / 100;

    if (o.shadow && !transparent) {
      ctx.save();
      ctx.globalAlpha *= .38;
      var g = ctx.createRadialGradient(cx, cy + o.size * .52, 2, cx, cy + o.size * .52, o.size * .46);
      g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy + o.size * .52, o.size * .44, o.size * .13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (o.glow > 0) {
      var hg = ctx.createRadialGradient(cx, cy, o.size * .1, cx, cy, o.size * .95);
      hg.addColorStop(0, rgba(frozen ? P.b : P.r, .30 * (o.glow / 100)));
      hg.addColorStop(.55, rgba(P.b, .16 * (o.glow / 100)));
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(cx - o.size, cy - o.size, o.size * 2, o.size * 2);
    }

    if (o.ring) {
      var rr = o.size * .56;
      ctx.lineWidth = Math.max(2, s * 2.6);
      ctx.strokeStyle = 'rgba(150,166,200,.20)';
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
      var pct = clamp(o.progress / 100, 0, 1);
      if (pct > 0) {
        ctx.strokeStyle = pct >= 1 ? '#22c55e' : P.ring;
        ctx.lineCap = 'round';
        ctx.shadowColor = pct >= 1 ? 'rgba(34,197,94,.6)' : rgba(P.ring, .55);
        ctx.shadowBlur = 10 * (o.glow / 100);
        ctx.beginPath();
        ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }

    var self = this;
    function map(p) { return [cx + (p[0] - 48) * s + lean * ((48 - p[1]) / 48), cy + (p[1] - 48) * s]; }
    function poly(pts, fill) {
      ctx.beginPath();
      pts.forEach(function (p, i) { var q = map(p); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }
    function shape(base, tx, ty, rot, sc, fill) {
      var a = rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      var pts = base.map(function (p) {
        var x = p[0] * sc, y = p[1] * sc;
        return [x * ca - y * sa + tx, x * sa + y * ca + ty];
      });
      poly(pts, fill);
    }

    ctx.shadowColor = rgba(frozen ? P.b : P.r, .55);
    ctx.shadowBlur = o.glow * .22;
    poly(SWIRL_R, col[0]); poly(SWIRL_B, col[2]);
    TAIL.forEach(function (d) { shape(DROP, d[0], d[1], d[2], d[3], col[d[4]]); });
    RED_DROPS.forEach(function (d) { shape(DROP, d[0] - sway + lean, d[1], d[2], d[3], col[d[4]]); });
    BLUE_DROPS.forEach(function (d) { shape(DROP, d[0] + sway + lean, d[1], d[2], d[3], col[d[4] + 2]); });
    ctx.shadowBlur = 0;
    poly(HOOD, P.hood);
    shape(DROP, 52, 62, 150, .4, col[2]);
    if (frozen && o.frost) { ctx.save(); ctx.globalAlpha *= .3; poly(FROST, P.b2); ctx.restore(); }

    ctx.shadowColor = 'rgba(255,255,255,.7)';
    ctx.shadowBlur = 4;
    (EYES[o.mood] || EYES.calm).forEach(function (e) { poly(e, '#ffffff'); });
    ctx.shadowBlur = 0;

    if (o.mood === 'worried') {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, s * 1.4); ctx.lineCap = 'round';
      [[[38, 44], [45, 45.8]], [[58, 44], [51, 45.8]]].forEach(function (seg) {
        var a = map(seg[0]), b = map(seg[1]);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      });
    }
    if (frozen) {
      ctx.strokeStyle = P.b2; ctx.lineWidth = Math.max(1, s * 1.2); ctx.lineCap = 'round';
      var fx = map([70, 28])[0], fy = map([70, 28])[1], u = s * 4;
      ctx.beginPath();
      ctx.moveTo(fx, fy - u); ctx.lineTo(fx, fy + u);
      ctx.moveTo(fx - u, fy); ctx.lineTo(fx + u, fy);
      ctx.moveTo(fx - u * .7, fy - u * .7); ctx.lineTo(fx + u * .7, fy + u * .7);
      ctx.moveTo(fx + u * .7, fy - u * .7); ctx.lineTo(fx - u * .7, fy + u * .7);
      ctx.stroke();
    }
    if (o.mood === 'sleepy') {
      ctx.fillStyle = P.b2; ctx.font = '900 ' + Math.round(s * 9) + 'px Vazirmatn, Tahoma';
      var z = map([68, 30]);
      ctx.fillText('z', z[0], z[1]);
    }

    SPARKS.forEach(function (d) { shape(SPARK, d[0], d[1], d[2], d[3], col[d[4]]); });

    if (o.sparks && o.particles > 0) this._sparks(ctx, cx, cy, s, col, o);
    ctx.restore();
  };

  Flame.prototype._sparks = function (ctx, cx, cy, s, col, o) {
    var target = o.particles;
    while (this.sp.length < target) {
      this.sp.push({
        x: cx + (Math.random() - .5) * o.size * .9,
        y: cy + (Math.random() - .2) * o.size * .5,
        vx: (Math.random() - .5) * .35,
        vy: -.25 - Math.random() * .55,
        life: Math.random(), c: col[Math.floor(Math.random() * 4)],
        r: .8 + Math.random() * 1.9
      });
    }
    if (this.sp.length > target) this.sp.length = target;
    for (var i = 0; i < this.sp.length; i++) {
      var p = this.sp[i];
      if (o.motion) { p.x += p.vx; p.y += p.vy; p.life += .012 * (o.speed / 100); }
      if (p.life >= 1) {
        p.x = cx + (Math.random() - .5) * o.size * .8;
        p.y = cy + o.size * .28; p.life = 0;
      }
      var a = Math.sin(Math.PI * p.life) * .85;
      ctx.globalAlpha = (o.opacity / 100) * a;
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * s * .9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = o.opacity / 100;
  };

  Flame.prototype._scene = function (ctx, w, h, P) {
    var sc = this.o.scene;
    if (sc === 'grid') {
      ctx.fillStyle = '#0c1122'; ctx.fillRect(0, 0, w, h);
      var q = 16;
      ctx.fillStyle = 'rgba(150,166,200,.07)';
      for (var y = 0; y < h; y += q) for (var x = 0; x < w; x += q) if (((x / q) + (y / q)) % 2 === 0) ctx.fillRect(x, y, q, q);
      return;
    }
    var g = ctx.createLinearGradient(0, 0, w, h);
    if (sc === 'night') { g.addColorStop(0, '#04060f'); g.addColorStop(.6, '#080d1e'); g.addColorStop(1, '#0d0a1c'); }
    else { g.addColorStop(0, '#0b1024'); g.addColorStop(.55, '#131a34'); g.addColorStop(1, '#0a0f1f'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var r = ctx.createRadialGradient(w * .8, h * .1, 10, w * .8, h * .1, Math.max(w, h) * .8);
    r.addColorStop(0, rgba(P.b, .16)); r.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
    if (sc === 'night') {
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (var i = 0; i < 40; i++) {
        var sx = (i * 97 % 100) / 100 * w, sy = (i * 53 % 100) / 100 * h * .7;
        ctx.globalAlpha = .18 + ((i * 31) % 10) / 26;
        ctx.fillRect(sx, sy, 1.4, 1.4);
      }
      ctx.globalAlpha = 1;
    }
  };

  Flame.prototype.png = function (size) {
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var ctx = c.getContext('2d');
    var keep = { x: this.pos.x, y: this.pos.y };
    this.pos.x = .5; this.pos.y = .52;
    var transparent = this.o.scene === 'grid';
    this.draw(ctx, size, size, transparent);
    this.pos = keep;
    return c;
  };

  /* ---------- boot instances ---------- */
  var hero = null, studio = null, raf = 0;
  var heroCv = document.getElementById('heroCanvas');
  var studioCv = document.getElementById('studioCanvas');
  if (heroCv) hero = new Flame(heroCv, { size: 132, glow: 72, particles: 30, progress: 68, mood: 'excited', scene: 'night', interactive: false });
  if (studioCv) studio = new Flame(studioCv, {});

  var heroVisible = true, studioVisible = true;
  if ('IntersectionObserver' in window) {
    var vis = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.target === heroCv) heroVisible = e.isIntersecting;
        if (e.target === studioCv) studioVisible = e.isIntersecting;
      });
    }, { threshold: .05 });
    if (heroCv) vis.observe(heroCv);
    if (studioCv) vis.observe(studioCv);
  }

  var heroMoods = ['calm', 'excited', 'proud', 'worried', 'sleepy', 'frozen'], heroIdx = 0, heroSwap = 0;
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    if (hero && heroVisible) {
      hero.step();
      heroSwap += 1;
      if (heroSwap > 300) { heroSwap = 0; heroIdx = (heroIdx + 1) % heroMoods.length; hero.set({ mood: heroMoods[heroIdx] }); }
      hero.draw(hero.ctx, hero.w, hero.h, false);
    }
    if (studio && studioVisible) {
      studio.step();
      studio.draw(studio.ctx, studio.w, studio.h, false);
    }
  }
  raf = requestAnimationFrame(loop);
  window.addEventListener('pagehide', function () { cancelAnimationFrame(raf); });

  /* ---------- studio controls ---------- */
  function bindRange(id, out, key, fmt) {
    var el = document.getElementById(id), o = document.getElementById(out);
    if (!el || !studio) return;
    function apply() {
      var v = Number(el.value);
      var patch = {}; patch[key] = v;
      studio.set(patch);
      if (o) o.textContent = fmt ? fmt(v) : faDigits(v);
    }
    el.addEventListener('input', apply);
    apply();
  }
  bindRange('cSize', 'oSize', 'size');
  bindRange('cGlow', 'oGlow', 'glow');
  bindRange('cSpeed', 'oSpeed', 'speed', function (v) { return faDigits(v) + '٪'; });
  bindRange('cParticles', 'oParticles', 'particles');
  bindRange('cProgress', 'oProgress', 'progress', function (v) { return faDigits(v) + '٪'; });
  bindRange('cOpacity', 'oOpacity', 'opacity', function (v) { return faDigits(v) + '٪'; });
  bindRange('cBob', 'oBob', 'bob');

  function bindSelect(id, key, after) {
    var el = document.getElementById(id);
    if (!el || !studio) return;
    function apply() { var p = {}; p[key] = el.value; studio.set(p); if (after) after(el.value); }
    el.addEventListener('change', apply);
    apply();
  }
  bindSelect('cMood', 'mood', function (v) {
    var tag = document.getElementById('moodTag');
    if (tag) tag.textContent = MOOD_FA[v] || v;
  });
  bindSelect('cPalette', 'palette');
  bindSelect('cScene', 'scene');

  function bindSwitch(id, key) {
    var el = document.getElementById(id);
    if (!el || !studio) return;
    function apply() { var p = {}; p[key] = el.checked; studio.set(p); }
    el.addEventListener('change', apply);
    apply();
  }
  bindSwitch('cRing', 'ring');
  bindSwitch('cSparks', 'sparks');
  bindSwitch('cMotion', 'motion');
  bindSwitch('cFrost', 'frost');
  bindSwitch('cShadow', 'shadow');

  var DEFAULT_UI = {
    cSize: 110, cGlow: 55, cSpeed: 100, cParticles: 24, cProgress: 60, cOpacity: 100, cBob: 6,
    cMood: 'calm', cPalette: 'classic', cScene: 'desk',
    cRing: true, cSparks: true, cMotion: true, cFrost: true, cShadow: true
  };
  function pushUI(vals) {
    Object.keys(vals).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!vals[id];
      else el.value = vals[id];
      el.dispatchEvent(new Event(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    });
  }
  var btnReset = document.getElementById('btnReset');
  if (btnReset) btnReset.addEventListener('click', function () {
    pushUI(DEFAULT_UI);
    if (studio) { studio.pos = { x: .5, y: .54 }; studio.sp.length = 0; }
    toast('به حالت اولیه برگشت.');
  });
  var btnRandom = document.getElementById('btnRandom');
  if (btnRandom) btnRandom.addEventListener('click', function () {
    var pk = Object.keys(PALETTES), mk = Object.keys(EYES);
    pushUI({
      cSize: 60 + Math.floor(Math.random() * 96),
      cGlow: 20 + Math.floor(Math.random() * 80),
      cSpeed: 40 + Math.floor(Math.random() * 160),
      cParticles: Math.floor(Math.random() * 70),
      cProgress: Math.floor(Math.random() * 101),
      cOpacity: 62 + Math.floor(Math.random() * 39),
      cBob: Math.floor(Math.random() * 19),
      cMood: mk[Math.floor(Math.random() * mk.length)],
      cPalette: pk[Math.floor(Math.random() * pk.length)],
      cScene: ['desk', 'night', 'grid'][Math.floor(Math.random() * 3)]
    });
    toast('یک ترکیب تازه ساخته شد.');
  });
  function saveBlob(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  var btnPng = document.getElementById('btnPng');
  if (btnPng) btnPng.addEventListener('click', function () {
    if (!studio) return;
    studio.png(512).toBlob(function (b) {
      if (!b) { toast('خروجی ساخته نشد.'); return; }
      saveBlob(b, 'tiko-flame-' + studio.o.mood + '.png');
      toast('عکس PNG دانلود شد.');
    }, 'image/png');
  });
  var btnCfg = document.getElementById('btnCfg');
  if (btnCfg) btnCfg.addEventListener('click', function () {
    if (!studio) return;
    var o = studio.o;
    var cfg = {
      size: clamp(Math.round(o.size), 48, 160),
      anim: !!o.motion,
      topmost: true,
      remind: true,
      time: '20:00',
      quiet: true, qfrom: 23, qto: 7,
      code: '', file: '', x: null, y: null,
      snooze_until: 0, last_reminded: ''
    };
    saveBlob(new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json;charset=utf-8' }), 'tiko-widget-config.json');
    toast('فایل تنظیمات دانلود شد؛ کنار TikoWidget.exe بگذارش.');
  });

  /* ---------- feature mini flames ---------- */
  function miniSVG(mood, uid) {
    var P = PALETTES.classic;
    var frozen = mood === 'frozen';
    var r = frozen ? mix(P.r, P.b, .62) : P.r;
    function pts(base, tx, ty, rot, sc) {
      var a = rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      return base.map(function (p) {
        var x = p[0] * sc, y = p[1] * sc;
        return (x * ca - y * sa + tx).toFixed(1) + ',' + (x * sa + y * ca + ty).toFixed(1);
      }).join(' ');
    }
    var out = '<svg viewBox="0 0 96 96" role="img" aria-label="شعلهٔ ' + (MOOD_FA[mood] || '') + '">';
    out += '<polygon points="' + pts(SWIRL_R, 0, 0, 0, 1) + '" fill="' + r + '"/>';
    out += '<polygon points="' + pts(SWIRL_B, 0, 0, 0, 1) + '" fill="' + P.b + '"/>';
    TAIL.forEach(function (d) { out += '<polygon points="' + pts(DROP, d[0], d[1], d[2], d[3]) + '" fill="' + (d[4] === 2 ? P.b : r) + '"/>'; });
    RED_DROPS.forEach(function (d) { out += '<polygon points="' + pts(DROP, d[0], d[1], d[2], d[3]) + '" fill="' + (d[4] ? (frozen ? mix(P.r2, P.b2, .6) : P.r2) : r) + '"/>'; });
    BLUE_DROPS.forEach(function (d) { out += '<polygon points="' + pts(DROP, d[0], d[1], d[2], d[3]) + '" fill="' + (d[4] ? P.b2 : P.b) + '"/>'; });
    out += '<polygon points="' + HOOD.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" fill="' + P.hood + '"/>';
    if (frozen) out += '<polygon opacity=".3" points="' + FROST.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" fill="' + P.b2 + '"/>';
    (EYES[mood] || EYES.calm).forEach(function (e) {
      out += '<polygon points="' + e.map(function (p) { return p[0] + ',' + p[1]; }).join(' ') + '" fill="#fff"/>';
    });
    out += '</svg>';
    return out;
  }
  document.querySelectorAll('.feat-art').forEach(function (el, i) {
    el.innerHTML = miniSVG(el.getAttribute('data-mood') || 'calm', 'm' + i);
  });

  /* ---------- nav, reveal, parallax ---------- */
  var nav = document.getElementById('nav');
  var links = document.getElementById('navLinks');
  var burger = document.getElementById('burger');
  if (burger) burger.addEventListener('click', function () {
    var open = links.classList.toggle('open');
    burger.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  if (links) links.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') { links.classList.remove('open'); if (burger) { burger.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); } }
  });

  var orbs = Array.prototype.slice.call(document.querySelectorAll('[data-par]'));
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY || 0;
      if (nav) nav.classList.toggle('scrolled', y > 12);
      orbs.forEach(function (o) {
        var f = parseFloat(o.getAttribute('data-par')) || .2;
        o.style.transform = 'translate3d(0,' + (-y * f).toFixed(1) + 'px,0)';
      });
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if ('IntersectionObserver' in window) {
    var rev = new IntersectionObserver(function (es) {
      es.forEach(function (e, i) {
        if (e.isIntersecting) {
          e.target.style.transitionDelay = (Math.min(i, 6) * 60) + 'ms';
          e.target.classList.add('in');
          rev.unobserve(e.target);
        }
      });
    }, { threshold: .12, rootMargin: '0px 0px -40px' });
    document.querySelectorAll('.reveal').forEach(function (el) { rev.observe(el); });

    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var id = e.target.id;
        document.querySelectorAll('[data-nav]').forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('data-nav') === id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['features', 'studio', 'install', 'phone', 'trust', 'faq'].forEach(function (id) {
      var s = document.getElementById(id);
      if (s) spy.observe(s);
    });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- download size + mirrors ---------- */
  function fmtSize(bytes) {
    var mb = bytes / (1024 * 1024);
    return faDigits(mb.toFixed(mb < 10 ? 1 : 0)) + ' مگابایت';
  }
  fetch('/downloads/TikoWidget.exe', { method: 'HEAD' }).then(function (r) {
    if (!r.ok) throw new Error('missing');
    var len = Number(r.headers.get('content-length') || 0);
    if (!len) return;
    var a = document.getElementById('metaSize'); if (a) a.textContent = fmtSize(len);
    var b = document.getElementById('trustSize'); if (b) b.textContent = fmtSize(len);
    var note = document.getElementById('dlNote');
    if (note) note.textContent = 'فایل آمادهٔ دانلود است؛ دانلود از همین سایت انجام می‌شود.';
  }).catch(function () {
    var note = document.getElementById('dlNote');
    if (note) note.textContent = 'فایل در حال آماده‌سازی است؛ اگر دانلود شروع نشد از آینه‌های پایین صفحه استفاده کن.';
  });
})();
