(function(){
'use strict';

/* ============================================================
   CONFIG — cambia aquí el contacto real de la marca
   ============================================================ */
var CONFIG = {
  email: 'taller@piyion.co',
  instagram: 'https://www.instagram.com/piyion/'
};

var TEX = {"01": {"u": "img/t-01.webp", "a": 0.8}, "02": {"u": "img/t-02.webp", "a": 0.8}, "04": {"u": "img/t-04.webp", "a": 0.8}, "05": {"u": "img/t-05.webp", "a": 0.8}, "06": {"u": "img/t-06.webp", "a": 0.7812}, "07": {"u": "img/t-07.webp", "a": 0.75}, "08": {"u": "img/t-08.webp", "a": 0.5641}, "taxi": {"u": "img/t-taxi.webp", "a": 1.5023}};

var $ = function(s, r){ return (r || document).querySelector(s); };
var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var clamp = function(x, a, b){ a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, x)); };
var sstep = function(a, b, x){ var t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
var lerp = function(a, b, t){ return a + (b - a) * t; };

var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
var finePointer = matchMedia('(hover:hover) and (pointer:fine)').matches;
var mqMobile = matchMedia('(max-width: 899px)');
var SNAP = /[?&]snap/.test(location.search);   // solo para pruebas

var S = { p: 0, mx: 0, my: 0, pt: -9999, obraV: 0, burst: 0 };   // progreso del viaje + puntero normalizado

/* ---------- calidad: se ajusta sola al equipo ---------- */
var Q = (function(){
  var m = /[?&]q=(high|mid|low)/.exec(location.search);
  var coarse = matchMedia('(pointer:coarse)').matches;
  var mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
  var tier = coarse ? 1 : 2;                       // 2 alta, 1 media, 0 baja
  if (mem <= 4 || cores <= 4) tier = Math.max(0, tier - 1);
  if (m) tier = { high: 2, mid: 1, low: 0 }[m[1]];
  return { tier: tier, forced: !!m, coarse: coarse };
})();

/* ---------- hora real de Fusagasugá (el cielo cambia con ella) ---------- */
var HORA = (function(){
  var m = /[?&]hora=(\d+(\.\d+)?)/.exec(location.search);   // ?hora=21 para previsualizar
  if (m) return parseFloat(m[1]) % 24;
  try {
    var parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Bogota' }).formatToParts(new Date());
    var hh = 0, mm = 0;
    parts.forEach(function(p){ if (p.type === 'hour') hh = +p.value; if (p.type === 'minute') mm = +p.value; });
    return (hh % 24) + mm / 60;
  } catch (e) { return 12; }
})();
var tickers = [];
var hero = $('#top');
var heroMax = 1;

/* ---------- contacto ---------- */
(function(){
  var f = $('#foot-mail'); if (f){ f.href = 'mailto:' + CONFIG.email; f.textContent = CONFIG.email; }
  var i = $('#foot-ig'); if (i) i.href = CONFIG.instagram;
})();

/* ---------- relojes Fusagasugá / Oslo ---------- */
(function(){
  var els = $$('[data-clock]');
  if (!els.length || !window.Intl) return;
  var fmts = {};
  function fmt(tz, kind){
    var k = tz + kind;
    if (!fmts[k]){
      var o = { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz };
      if (kind === 'hms') o.second = '2-digit';
      try { fmts[k] = new Intl.DateTimeFormat('es-CO', o); } catch (e) { fmts[k] = null; }
    }
    return fmts[k];
  }
  function tick(){
    var now = new Date();
    els.forEach(function(el){
      var f = fmt(el.getAttribute('data-clock'), el.getAttribute('data-fmt'));
      if (f) el.textContent = f.format(now);
    });
  }
  tick(); setInterval(tick, 1000);
})();

/* ---------- menú móvil ---------- */
(function(){
  var burger = $('#burger'), menu = $('#menu');
  if (!burger || !menu) return;
  function set(open){
    menu.classList.toggle('open', open);
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    document.documentElement.classList.toggle('lock', open);
  }
  burger.addEventListener('click', function(){ set(!menu.classList.contains('open')); });
  $$('a', menu).forEach(function(a){ a.addEventListener('click', function(){ set(false); }); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') set(false); });
  mqMobile.addEventListener && mqMobile.addEventListener('change', function(){ set(false); });
})();

/* ---------- puntero ---------- */
function setPointer(x, y){
  S.mx = x / window.innerWidth - 0.5; S.my = y / window.innerHeight - 0.5;
  S.cx = x; S.cy = y; S.moved = true; S.pt = performance.now();
}
window.addEventListener('pointermove', function(e){ setPointer(e.clientX, e.clientY); }, { passive: true });
['touchstart', 'touchmove'].forEach(function(ev){
  window.addEventListener(ev, function(e){ var t = e.touches && e.touches[0]; if (t) setPointer(t.clientX, t.clientY); }, { passive: true });
});

/* ---------- giroscopio: inclinar el teléfono mueve la mirada ---------- */
(function(){
  if (!Q.coarse || reduce || !window.DeviceOrientationEvent) return;
  var base = null, btn = $('#gyro');
  function onOri(e){
    if (e.gamma == null || e.beta == null) return;
    var land = Math.abs(window.orientation || 0) === 90;
    var gx = land ? e.beta : e.gamma, gy = land ? e.gamma : e.beta;
    if (!base) base = { x: gx, y: gy };
    S.gx = clamp((gx - base.x) / 28, -1, 1) * 0.5; S.gy = clamp((gy - base.y) / 28, -1, 1) * 0.5; S.gyro = true;
  }
  function start(){ window.addEventListener('deviceorientation', onOri, { passive: true }); }
  window.addEventListener('orientationchange', function(){ base = null; });
  if (typeof DeviceOrientationEvent.requestPermission === 'function'){      // iOS pide permiso con un toque
    if (!btn) return;
    btn.hidden = false;
    btn.addEventListener('click', function(){
      DeviceOrientationEvent.requestPermission().then(function(r){ if (r === 'granted') start(); btn.hidden = true; }).catch(function(){ btn.hidden = true; });
    });
  } else { start(); }
})();

/* ---------- progreso del viaje ---------- */
function measure(){ heroMax = Math.max(1, hero.offsetHeight - window.innerHeight); }
function onScroll(){ S.p = clamp(window.scrollY / heroMax); }
measure(); onScroll();
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', function(){ measure(); onScroll(); });

/* ---------- el 3D aparece sobre la imagen del cielo cuando ya está listo ---------- */
var raiz = document.documentElement;
function lista(){ if (SKY && !raiz.classList.contains('sin-gl')) requestAnimationFrame(function(){ requestAnimationFrame(function(){ raiz.classList.add('con-3d'); }); }); }

var fontsReady = (document.fonts && document.fonts.load)
  ? Promise.race([
      Promise.all([document.fonts.load('800 80px Syne'), document.fonts.load('600 40px Archivo')]),
      new Promise(function(r){ setTimeout(r, 2600); })
    ]).catch(function(){})
  : Promise.resolve();

/* ============================================================
   THREE.JS — el viaje
   ============================================================ */
var SKY = null;     // lo que la interfaz puede pedirle al mundo 3D
var texReady = new Promise(function(resolveTex){
  if (!window.THREE){ raiz.classList.add('sin-gl'); measure(); resolveTex(); return; }
  var THREE = window.THREE;
  var canvas = $('#sky-gl'), renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { raiz.classList.add('sin-gl'); measure(); resolveTex(); return; }
  canvas.addEventListener('webglcontextlost', function(){ raiz.classList.remove('con-3d'); raiz.classList.add('sin-gl'); measure(); });
  var gl2 = renderer.capabilities.isWebGL2;

  var TRAVEL = 170, FZ = 400;
  var fin = $('#pedido'), obraEl = $('#obra');
  var tier = Q.tier;
  var small = window.innerWidth < 900;

  /* ---- el cielo según la hora de Fusagasugá ---- */
  var nightK = clamp(1 - sstep(5, 6.4, HORA) + sstep(18.2, 19.6, HORA));
  var warmK = clamp(Math.max(1 - Math.abs(HORA - 5.9) / 1.1, 1 - Math.abs(HORA - 18.1) / 1.1));
  S.sky = nightK > 0.5 ? 'noche' : (warmK > 0.3 ? (HORA < 12 ? 'amanecer' : 'atardecer') : 'día');
  function dayTint(hex, dusk){
    var c = new THREE.Color(hex);
    if (dusk) c.lerp(new THREE.Color(dusk), warmK * 0.38);
    return c.lerp(new THREE.Color(c.r * 0.3, c.g * 0.33, c.b * 0.6), nightK * 0.85);
  }
  var COL = {
    cobalt: dayTint(0x1b27cf, 0x5a2fb8), night: dayTint(0x0b1260), bright: dayTint(0x2b45ea, 0x7a3fc4),
    deep: dayTint(0x111b96), sky: dayTint(0x5b74f7, 0xf08d6e), studio: new THREE.Color(0xeef0f3)
  };
  var cloudCol = new THREE.Color(0xe3e9ff).lerp(new THREE.Color(0xffc4a0), warmK * 0.85).lerp(new THREE.Color(0x7586d6), nightK * 0.65);
  var sunCol = new THREE.Color(0xffffff).lerp(new THREE.Color(0xffc38a), warmK * 0.9).lerp(new THREE.Color(0xdfe7ff), nightK);

  var STOPS = [[0, COL.cobalt], [0.13, COL.cobalt], [0.22, COL.night], [0.345, COL.night], [0.42, COL.bright],
               [0.59, COL.bright], [0.66, COL.deep], [0.74, COL.cobalt], [0.88, COL.sky], [0.975, COL.studio], [1, COL.studio]];
  function zoneColor(p, out){
    for (var i = 0; i < STOPS.length - 1; i++){
      if (p <= STOPS[i + 1][0]){
        var f = (p - STOPS[i][0]) / Math.max(1e-5, STOPS[i + 1][0] - STOPS[i][0]);
        return out.copy(STOPS[i][1]).lerp(STOPS[i + 1][1], clamp(f));
      }
    }
    return out.copy(COL.studio);
  }

  var scene = new THREE.Scene();
  var bg = new THREE.Color().copy(COL.cobalt);
  scene.background = bg;
  scene.fog = new THREE.Fog(0x1b27cf, 6, 36);
  var U = { time: { value: 0 }, fogColor: { value: scene.fog.color }, fogNear: { value: 6 }, fogFar: { value: 36 } };
  var camera = new THREE.PerspectiveCamera(52, 1, 0.1, 140);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x1a2390, lerp(0.82, 0.6, nightK)));
  var key = new THREE.DirectionalLight(0xffffff, lerp(0.62, 0.4, nightK)); key.position.set(-4, 7, 6); scene.add(key);
  var rim = new THREE.DirectionalLight(0x9fb2ff, 0.3); rim.position.set(5, -2, -5); scene.add(rim);

  var mgr = new THREE.LoadingManager();
  var tl = new THREE.TextureLoader(mgr);
  var texCount = 0;
  mgr.onLoad = function(){ resolveTex(); };
  mgr.onError = function(){ /* sigue sin esa imagen */ };
  function noMip(t){ t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; }
  function photoTex(k){ texCount++; return noMip(tl.load(TEX[k].u)); }
  function canvasTex(c){ return noMip(new THREE.CanvasTexture(c)); }
  var whiteTex = noMip(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat)); whiteTex.needsUpdate = true;

  /* ---- responsive del mundo 3D ---- */
  var aspect = 1, kR = 1, spread = 1, sizeK = 1, AMP = 2.4, baseFov = 52;
  var placed = [];
  function place(o, bx, s){ o.userData.bx = bx; o.userData.bs = s || 0; placed.push(o); return o; }
  function applySpread(){
    placed.forEach(function(o){
      o.position.x = o.userData.bx * spread;
      if (o.userData.bs) o.scale.setScalar(o.userData.bs * sizeK);
    });
  }

  /* ---- paloma (origami low-poly, alas de dos tramos) ---- */
  var G = {}, M = {};
  (function(){
    function flat(shape, seg){ var g = new THREE.ShapeGeometry(shape, seg || 5); g.rotateX(Math.PI / 2); g.rotateY(-Math.PI / 2); return g; }
    var a = new THREE.Shape();
    a.moveTo(0, -0.42); a.quadraticCurveTo(0.5, -0.62, 0.95, -0.5); a.lineTo(0.95, 0.42); a.quadraticCurveTo(0.45, 0.6, 0, 0.36); a.closePath();
    G.wingIn = flat(a);
    var b = new THREE.Shape();
    b.moveTo(0, -0.5); b.quadraticCurveTo(0.7, -0.5, 1.25, 0.06);
    b.lineTo(1.02, 0.2); b.lineTo(1.08, 0.36); b.lineTo(0.8, 0.36); b.lineTo(0.78, 0.52); b.lineTo(0.5, 0.44); b.lineTo(0.42, 0.56); b.lineTo(0, 0.42); b.closePath();
    G.wingOut = flat(b);
    var ts = new THREE.Shape();
    ts.moveTo(0, -0.16); ts.lineTo(-0.8, -0.5); ts.lineTo(-0.98, -0.22); ts.lineTo(-0.9, -0.1); ts.lineTo(-1.04, 0); ts.lineTo(-0.9, 0.1); ts.lineTo(-0.98, 0.22); ts.lineTo(-0.8, 0.5); ts.lineTo(0, 0.16); ts.closePath();
    G.tail = new THREE.ShapeGeometry(ts, 4); G.tail.rotateX(Math.PI / 2);
    G.body = new THREE.SphereGeometry(0.5, 10, 8);
    G.head = new THREE.SphereGeometry(0.25, 9, 7);
    G.beak = new THREE.ConeGeometry(0.055, 0.2, 5);
    G.eye = new THREE.SphereGeometry(0.034, 6, 5);
    G.leaf = new THREE.CircleGeometry(0.11, 6);
    G.stem = new THREE.CylinderGeometry(0.014, 0.014, 0.9, 5);
    var glow = { emissive: 0x7f8fe6, emissiveIntensity: 0.5 };
    M.white = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.65, metalness: 0, flatShading: true }, glow));
    M.wing = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.65, metalness: 0, flatShading: true, side: THREE.DoubleSide }, glow));
    M.wing2 = new THREE.MeshStandardMaterial(Object.assign({ color: 0xeef1ff, roughness: 0.65, metalness: 0, flatShading: true, side: THREE.DoubleSide }, glow));
    M.beak = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.6, flatShading: true });
    M.eye = new THREE.MeshBasicMaterial({ color: 0x0a0e45 });
    M.leaf = new THREE.MeshBasicMaterial({ color: 0xa9baff, side: THREE.DoubleSide });
  })();
  function buildDove(withBranch){
    var outer = new THREE.Group(), inner = new THREE.Group();
    inner.rotation.y = -Math.PI / 2;
    outer.add(inner);
    var body = new THREE.Mesh(G.body, M.white); body.scale.set(1.3, 0.8, 0.8); body.rotation.z = 0.12; inner.add(body);
    var chest = new THREE.Mesh(G.body, M.white); chest.scale.set(0.8, 0.72, 0.74); chest.position.set(0.3, -0.06, 0); inner.add(chest);
    var head = new THREE.Mesh(G.head, M.white); head.position.set(0.66, 0.26, 0); inner.add(head);
    var beak = new THREE.Mesh(G.beak, M.beak); beak.rotation.z = -Math.PI / 2 - 0.15; beak.position.set(0.95, 0.22, 0); inner.add(beak);
    [0.19, -0.19].forEach(function(z){ var e = new THREE.Mesh(G.eye, M.eye); e.position.set(0.76, 0.31, z); inner.add(e); });
    var tail = new THREE.Mesh(G.tail, M.wing2); tail.position.set(-0.42, 0.1, 0); tail.rotation.z = -0.06; inner.add(tail);
    function wing(sign){
      var sh = new THREE.Group(); sh.position.set(0.1, 0.24, sign * 0.16);
      var mi = new THREE.Mesh(G.wingIn, M.wing); mi.scale.z = sign; sh.add(mi);
      var el = new THREE.Group(); el.position.set(0, 0, sign * 0.95);
      var mo = new THREE.Mesh(G.wingOut, M.wing2); mo.scale.z = sign; el.add(mo);
      sh.add(el); inner.add(sh);
      return { sh: sh, el: el, sign: sign };
    }
    outer.userData.wings = [wing(1), wing(-1)];
    if (withBranch){
      var br = new THREE.Group();
      var stem = new THREE.Mesh(G.stem, M.leaf); stem.rotation.z = Math.PI / 2; stem.position.set(0.45, 0, 0); br.add(stem);
      for (var i = 0; i < 8; i++){
        var lf = new THREE.Mesh(G.leaf, M.leaf); lf.scale.set(1.7, 0.55, 1);
        lf.position.set(0.16 + i * 0.1, (i % 2 ? 0.1 : -0.1), 0); lf.rotation.z = (i % 2 ? 0.75 : -0.75); lf.rotation.x = 0.5; br.add(lf);
      }
      br.position.set(1.0, 0.18, 0); br.rotation.z = -0.55; br.rotation.y = 0.25; inner.add(br);
    }
    return outer;
  }
  function flap(d, t){
    var u = d.userData, ph = t * u.flap + u.phase, s = Math.sin(ph), s2 = Math.sin(ph - 0.9);
    for (var i = 0; i < 2; i++){
      var w = u.wings[i];
      w.sh.rotation.x = -w.sign * (0.1 + s * 0.72);
      w.el.rotation.x = -w.sign * (0.12 + s2 * 0.62);
    }
  }

  /* ---- sprites generados ---- */
  function radialTex(stops){
    var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d');
    var g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(function(s){ g.addColorStop(s[0], s[1]); });
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return canvasTex(c);
  }
  var cloudT = radialTex([[0, 'rgba(255,255,255,0.95)'], [0.45, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
  var sunT = radialTex([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.9)'], [0.6, 'rgba(235,240,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
  var featherT = (function(){
    var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d');
    x.translate(32, 32); x.rotate(-0.6);
    var g = x.createLinearGradient(-26, 0, 26, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,.75)');
    x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 26, 8, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(190,200,240,.9)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(-28, 0); x.lineTo(24, 0); x.stroke();
    return canvasTex(c);
  })();

  var journey = new THREE.Group(); scene.add(journey);
  var fx = new THREE.Group(); journey.add(fx);          // lo que no entra en el pase de profundidad
  var finale = new THREE.Group(); finale.position.z = FZ; scene.add(finale);
  var fxF = new THREE.Group(); finale.add(fxF);

  /* ============ BANDADA: boids con instancing ============ */
  var NB_MAX = 120, NB_TIER = [22, 50, small ? 70 : 110];
  var flock, B;
  (function(){
    var pos = [], nor = [], col = [], part = [];
    var bake = new THREE.Matrix4().makeRotationY(-Math.PI / 2);          // cabeza al +z
    function M4(px, py, pz, rz, sx, sy, sz){
      return new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz || 0)), new THREE.Vector3(sx, sy, sz));
    }
    function add(geo, m, p, c){
      var g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(m); g.applyMatrix4(bake);
      var P = g.attributes.position.array, N = g.attributes.normal.array;
      for (var i = 0; i < P.length; i += 3){ pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); col.push(c[0], c[1], c[2]); part.push(p); }
    }
    var W = [1, 1, 1], W2 = [0.93, 0.945, 1], Y = [0.95, 0.76, 0.19], D = [0.04, 0.055, 0.27];
    add(G.body, M4(0, 0, 0, 0.12, 1.3, 0.8, 0.8), 0, W);
    add(G.body, M4(0.3, -0.06, 0, 0, 0.8, 0.72, 0.74), 0, W);
    add(G.head, M4(0.66, 0.26, 0, 0, 1, 1, 1), 0, W);
    add(G.beak, M4(0.95, 0.22, 0, -Math.PI / 2 - 0.15, 1, 1, 1), 0, Y);
    add(G.eye, M4(0.76, 0.31, 0.19, 0, 1, 1, 1), 0, D); add(G.eye, M4(0.76, 0.31, -0.19, 0, 1, 1, 1), 0, D);
    add(G.tail, M4(-0.42, 0.1, 0, -0.06, 1, 1, 1), 0, W2);
    add(G.wingIn, M4(0.1, 0.24, 0.16, 0, 1, 1, 1), 1, W);
    add(G.wingOut, M4(0.1, 0.24, 0.16 + 0.95, 0, 1, 1, 1), 2, W2);
    add(G.wingIn, M4(0.1, 0.24, -0.16, 0, 1, 1, -1), 3, W);
    add(G.wingOut, M4(0.1, 0.24, -0.16 - 0.95, 0, 1, 1, -1), 4, W2);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
    geo.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(part), 1));
    var fl = new Float32Array(NB_MAX * 2);
    for (var i = 0; i < NB_MAX; i++){ fl[i * 2] = Math.random() * 6.28; fl[i * 2 + 1] = 4.6 + Math.random() * 2.4; }
    geo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(fl, 2));
    var mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.65, metalness: 0, flatShading: true, side: THREE.DoubleSide, emissive: 0x7f8fe6, emissiveIntensity: 0.4 });
    mat.onBeforeCompile = function(sh){
      sh.uniforms.uTime = U.time;
      sh.vertexShader = 'attribute float aPart;\nattribute vec2 aFlap;\nuniform float uTime;\nvec3 rZ(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);}\n' +
        sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n' +
          'if(aPart>0.5){\n' +
          '  float sg=aPart<2.5?1.0:-1.0; float ph=uTime*aFlap.y+aFlap.x;\n' +
          '  float a1=-sg*(0.1+sin(ph)*0.72); float a2=-sg*(0.12+sin(ph-0.9)*0.62);\n' +
          '  vec3 shd=vec3(-sg*0.16,0.24,0.1); vec3 q=transformed-shd;\n' +
          '  if(aPart>3.5||(aPart>1.5&&aPart<2.5)){ vec3 el=vec3(-sg*0.95,0.0,0.0); q=rZ(q-el,a2)+el; }\n' +
          '  transformed=rZ(q,a1)+shd;\n' +
          '}\n');
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vColor.rgb;');
    };
    flock = new THREE.InstancedMesh(geo, mat, NB_MAX); flock.frustumCulled = false; flock.count = NB_TIER[tier];
    journey.add(flock);
    B = { p: new Float32Array(NB_MAX * 3), v: new Float32Array(NB_MAX * 3), s: new Float32Array(NB_MAX) };
    for (i = 0; i < NB_MAX; i++){
      var a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.7;
      B.p[i * 3] = Math.cos(a) * r * 8; B.p[i * 3 + 1] = (Math.random() - 0.5) * 5; B.p[i * 3 + 2] = Math.sin(a) * r * 8;
      var va = Math.random() * 6.28;
      B.v[i * 3] = Math.cos(va) * 2.4; B.v[i * 3 + 1] = (Math.random() - 0.5) * 0.6; B.v[i * 3 + 2] = Math.sin(va) * 2.4;
      B.s[i] = 0.3 + Math.random() * 0.26;
    }
  })();
  var flockC = new THREE.Vector3(), flockZPrev = 0, dummy = new THREE.Object3D();
  var camR = new THREE.Vector3(), camU = new THREE.Vector3(), prj = new THREE.Vector3();
  function updateFlock(dt, p){
    var n = flock.count, P = B.p, V = B.v;
    var rise = sstep(0.14, 0.24, p) - sstep(0.82, 0.92, p);
    var dA = 17 - 13 * sstep(0.02, 0.13, p) + 20 * sstep(0.14, 0.24, p) - 13 * sstep(0.82, 0.92, p);
    var pc = p + dA / TRAVEL;
    var over = 2.6 * (1 - sstep(0.03, 0.1, p));                       // al inicio vuelan por encima del título
    flockC.set(pathX(pc) * 0.6, pathY(pc) + 0.3 + over + rise * 6.5, pathZ(p) - dA);
    var Rx = lerp(3.2, 10.5, kR) * (1 + rise * 0.4), Ry = 3.0 + rise * 0.4, Rz = 8.5 + rise * 3;
    var travel = dt > 0 ? (flockC.z - flockZPrev) / dt : 0; flockZPrev = flockC.z;
    travel = clamp(travel, -40, 40);
    var scatter = !reduce && (performance.now() - S.pt) < 450;
    var px = S.mx * 2, py = -S.my * 2;
    camR.setFromMatrixColumn(camera.matrixWorld, 0); camU.setFromMatrixColumn(camera.matrixWorld, 1);
    var cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    var i, j, ix, jx;
    for (i = 0; i < n; i++){
      ix = i * 3;
      var x = P[ix], y = P[ix + 1], z = P[ix + 2], vx = V[ix], vy = V[ix + 1], vz = V[ix + 2];
      var ax = 0, ay = 0, az = 0, cnt = 0, mx = 0, my = 0, mz = 0, avx = 0, avy = 0, avz = 0;
      for (j = 0; j < n; j++){
        if (j === i) continue; jx = j * 3;
        var dx = P[jx] - x, dy = P[jx + 1] - y, dz = P[jx + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 9) continue;
        cnt++; mx += dx; my += dy; mz += dz; avx += V[jx]; avy += V[jx + 1]; avz += V[jx + 2];
        if (d2 < 4.4){ var inv = 1 / (d2 + 0.05); ax -= dx * inv * 3.4; ay -= dy * inv * 3.4; az -= dz * inv * 3.4; }
      }
      if (cnt){ ax += mx / cnt * 0.22 + (avx / cnt - vx) * 0.8; ay += my / cnt * 0.22 + (avy / cnt - vy) * 0.8; az += mz / cnt * 0.22 + (avz / cnt - vz) * 0.8; }
      var e = (x * x) / (Rx * Rx) + (y * y) / (Ry * Ry) + (z * z) / (Rz * Rz);
      if (e > 1){ var k = (e - 1) * 1.4 + 0.4; ax -= x / Rx * k; ay -= y / Ry * k * 1.6; az -= z / Rz * k; }
      var wx = flockC.x + x, wy = flockC.y + y, wz = flockC.z + z;
      // no quedarse a la altura de los ojos (el ala se vería de canto) ni tapar el centro
      var ey = wy - cy; if (ey > -0.9 && ey < 0.9) ay += (ey < 0 ? -1 : 1) * 1.5;
      var rr = Math.sqrt(x * x + (wy - cy) * (wy - cy)); if (rr < 2.2) ax += (x < 0 ? -1 : 1) * (2.2 - rr) * 2.4;
      // la cámara las abre al pasar
      var qx = wx - cx, qy = wy - cy, qz = wz - cz, qd = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (qd < 4){ var f = (4 - qd) * 3 / (qd + 0.01); ax += qx * f; ay += qy * f + (4 - qd); az += qz * f * 0.3; }
      // el cursor o el dedo las espanta
      if (scatter){
        prj.set(wx, wy, wz).project(camera);
        if (prj.z < 1){
          var sx = (prj.x - px) * aspect, sy = prj.y - py, sd = Math.sqrt(sx * sx + sy * sy);
          if (sd < 0.34){ var sf = (0.34 - sd) * 46 / (sd + 0.02); ax += (camR.x * sx + camU.x * sy) * sf; ay += (camR.y * sx + camU.y * sy) * sf; az += (camR.z * sx + camU.z * sy) * sf; }
        }
      }
      vx += ax * dt; vy += ay * dt; vz += az * dt;
      vy *= (1 - 0.6 * dt);
      var sp = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1, lim = sp < 1.9 ? 1.9 : (sp > 5.2 ? 5.2 : sp);
      vx *= lim / sp; vy *= lim / sp; vz *= lim / sp;
      x += vx * dt; y += vy * dt; z += vz * dt;
      P[ix] = x; P[ix + 1] = y; P[ix + 2] = z; V[ix] = vx; V[ix + 1] = vy; V[ix + 2] = vz;
      dummy.position.set(flockC.x + x, flockC.y + y, flockC.z + z);
      prj.set(dummy.position.x + vx, dummy.position.y + vy, dummy.position.z + vz + travel * 0.5);
      dummy.rotation.set(0, 0, 0); dummy.lookAt(prj);
      dummy.rotateZ(clamp((ax * vz - az * vx) * 0.035, -0.75, 0.75));
      dummy.scale.setScalar(B.s[i] * lerp(0.8, 1, kR));
      dummy.updateMatrix(); flock.setMatrixAt(i, dummy.matrix);
    }
    flock.instanceMatrix.needsUpdate = true;
  }

  /* ---- paloma guía (lleva la rama de olivo) ---- */
  var lead = buildDove(true);
  lead.userData.phase = 0; lead.userData.flap = 4.6;
  journey.add(lead);

  /* ---- nubes: ruido animado (o sprite simple en calidad baja) ---- */
  var clouds = [];
  var CLOUD_FS = [
    'uniform float uTime,uOp,uSeed,fogNear,fogFar; uniform vec3 uCol,fogColor; varying vec2 vUv; varying float vF;',
    'float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }',
    'float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }',
    'float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+7.1; a*=0.5; } return s; }',
    'void main(){',
    '  vec2 q=vUv-0.5; float r=length(q)*2.0;',
    '  float a1=fbm(vUv*3.0+uSeed+vec2(uTime*0.035,0.0)); float a2=fbm(vUv*6.4-uSeed+vec2(-uTime*0.02,uTime*0.016));',
    '  float a=smoothstep(1.0,0.12,r+(a1-0.5)*1.1)*(0.5+0.5*a2)*uOp;',
    '  vec3 c=mix(uCol*0.82,vec3(1.0),a2*0.55+0.18*(1.0-vUv.y)+0.2*vUv.y);',
    '  float f=smoothstep(fogNear,fogFar,vF);',
    '  gl_FragColor=vec4(mix(c,fogColor,f*0.85),a*(1.0-f*0.5));',
    '}'].join('\n');
  var CLOUD_VS = 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vF=-mv.z; gl_Position=projectionMatrix*mv; }';
  var cloudGeo = new THREE.PlaneGeometry(1, 1);
  function addCloud(x, y, z, s, op, parent){
    var mA = new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uOp: { value: op * 1.5 }, uSeed: { value: Math.random() * 40 }, uCol: { value: cloudCol }, fogColor: U.fogColor, fogNear: U.fogNear, fogFar: U.fogFar },
      vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false });
    var mB = new THREE.MeshBasicMaterial({ map: cloudT, transparent: true, depthWrite: false, opacity: op, color: cloudCol });
    var m = new THREE.Mesh(cloudGeo, tier > 0 ? mA : mB);
    m.userData.mA = mA; m.userData.mB = mB;
    m.scale.set(s * 1.25, s * 0.8, 1); m.position.set(x, y, z); m.userData.drift = (Math.random() - 0.5) * 0.25;
    parent.add(m); clouds.push(m); return m;
  }
  var i;
  var NC = small ? 13 : 24;
  for (i = 0; i < NC; i++) addCloud((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 13, -3 - Math.random() * 40, 4 + Math.random() * 9, 0.42, fx);
  for (i = 0; i < (small ? 6 : 10); i++) addCloud((Math.random() - 0.5) * 26, -3 + (Math.random() - 0.5) * 9, -132 - Math.random() * 40, 7 + Math.random() * 10, 0.6, fx);
  for (i = 0; i < 9; i++) addCloud((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 12, -6 - Math.random() * 16, 6 + Math.random() * 8, 0.36, fxF);

  /* ---- plumas ---- */
  function makeFeathers(n, zc, zr, parent){
    var pos = new Float32Array(n * 3), sp = new Float32Array(n);
    for (var j = 0; j < n; j++){
      pos[j * 3] = (Math.random() - 0.5) * 24; pos[j * 3 + 1] = -8 + Math.random() * 17; pos[j * 3 + 2] = zc + (Math.random() - 0.5) * zr;
      sp[j] = 0.18 + Math.random() * 0.5;
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(g, new THREE.PointsMaterial({ map: featherT, size: 0.34, transparent: true, depthWrite: false, opacity: 0.9, sizeAttenuation: true }));
    pts.userData.sp = sp; pts.frustumCulled = false; parent.add(pts); return pts;
  }
  var feathers = makeFeathers(small ? 150 : 300, -68, 160, fx);
  var feathersF = makeFeathers(small ? 60 : 110, -3, 14, fxF);
  function dropFeathers(pts, dt, t){
    if (reduce) return;
    var a = pts.geometry.attributes.position, sp = pts.userData.sp;
    for (var j = 0; j < a.count; j++){
      var y = a.getY(j) - sp[j] * dt;
      if (y < -8) y = 9;
      a.setY(j, y); a.setX(j, a.getX(j) + Math.sin(t * 0.8 + j) * dt * 0.25);
    }
    a.needsUpdate = true;
  }
  /* ---- ráfaga de plumas al cambiar de capítulo ---- */
  var burst = (function(){
    var n = 80, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n);
    for (var j = 0; j < n; j++) pos[j * 3 + 1] = -999;
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(g, new THREE.PointsMaterial({ map: featherT, size: 0.5, transparent: true, depthWrite: false, opacity: 0.95, sizeAttenuation: true }));
    pts.frustumCulled = false; fx.add(pts);
    return { pts: pts, pos: pos, vel: vel, life: life, n: n, last: 0 };
  })();
  function fireBurst(at){
    for (var j = 0; j < burst.n; j++){
      var a = Math.random() * 6.28, b = (Math.random() - 0.5) * 3.14, sp = 1.2 + Math.random() * 3.4;
      burst.pos[j * 3] = at.x + (Math.random() - 0.5) * 0.6; burst.pos[j * 3 + 1] = at.y + (Math.random() - 0.5) * 0.4; burst.pos[j * 3 + 2] = at.z + (Math.random() - 0.5) * 0.6;
      burst.vel[j * 3] = Math.cos(a) * Math.cos(b) * sp; burst.vel[j * 3 + 1] = Math.sin(b) * sp + 1.2; burst.vel[j * 3 + 2] = Math.sin(a) * Math.cos(b) * sp * 0.6 + 2.5;
      burst.life[j] = 1.4 + Math.random() * 1.6;
    }
  }
  function updateBurst(dt){
    var P = burst.pos, V = burst.vel, L = burst.life;
    for (var j = 0; j < burst.n; j++){
      if (L[j] <= 0) continue;
      L[j] -= dt;
      if (L[j] <= 0){ P[j * 3 + 1] = -999; continue; }
      V[j * 3 + 1] -= 1.5 * dt; V[j * 3] *= (1 - 0.8 * dt); V[j * 3 + 2] *= (1 - 0.8 * dt);
      P[j * 3] += V[j * 3] * dt; P[j * 3 + 1] += V[j * 3 + 1] * dt; P[j * 3 + 2] += V[j * 3 + 2] * dt;
    }
    burst.pts.geometry.attributes.position.needsUpdate = true;
  }

  /* ---- estrellas: zona noche + todo el cielo si de verdad es de noche ---- */
  function addStars(n, z0, zr, op){
    var pos = new Float32Array(n * 3);
    for (var j = 0; j < n; j++){ pos[j * 3] = (Math.random() - 0.5) * 46; pos[j * 3 + 1] = -6 + Math.random() * 22; pos[j * 3 + 2] = z0 - Math.random() * zr; }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 0.09, transparent: true, opacity: op, depthWrite: false }));
    pts.frustumCulled = false; fx.add(pts);
  }
  addStars(small ? 120 : 260, -26, 40, 0.9);
  if (nightK > 0.05) addStars(small ? 260 : 620, 4, 170, 0.95 * nightK);

  /* ============ CAMPO DE DENIM: viento y tejido en la GPU ============ */
  function denimTex(base, light, dark, seed, word){
    var W = 512, H = 768, c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d');
    var s = seed; var R = function(){ s = (s * 16807) % 2147483647; return (s % 10000) / 10000; };
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    var g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(0,0,0,.2)'); g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.22)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var tones = [light, dark, base];
    for (var k = 0; k < 4; k++){
      var w = 90 + R() * 170, h = 80 + R() * 200, px = R() * (W - w), py = R() * (H - h);
      x.globalAlpha = 0.92; x.fillStyle = tones[k % 3]; x.fillRect(px, py, w, h); x.globalAlpha = 1;
      x.setLineDash([10, 7]); x.strokeStyle = 'rgba(244,236,216,.9)'; x.lineWidth = 2.6; x.strokeRect(px + 5, py + 5, w - 10, h - 10); x.setLineDash([]);
    }
    for (k = 0; k < 3; k++){
      var ry = 80 + R() * 590, rx = 40 + R() * 250, rw = 90 + R() * 160;
      for (var j = 0; j < 15; j++){
        x.strokeStyle = 'rgba(236,241,252,' + (0.35 + R() * 0.55) + ')'; x.lineWidth = 1 + R() * 1.6;
        x.beginPath(); x.moveTo(rx + R() * 14, ry + j * 4.2); x.lineTo(rx + rw - R() * 18, ry + j * 4.2 + R() * 2.5); x.stroke();
      }
    }
    x.setLineDash([11, 8]); x.strokeStyle = 'rgba(224,170,82,.95)'; x.lineWidth = 3.4;
    x.beginPath(); x.moveTo(18, 0); x.lineTo(18, H); x.moveTo(W - 18, 0); x.lineTo(W - 18, H); x.stroke(); x.setLineDash([]);
    if (word){
      x.save(); x.translate(W / 2, H * 0.5); x.rotate(-0.07);
      x.fillStyle = 'rgba(232,236,246,.92)'; x.font = '800 104px Syne, "Arial Black", sans-serif'; x.textAlign = 'center'; x.fillText(word, 0, 0);
      x.restore();
    }
    return canvasTex(c);
  }
  var washes = [['#5b7fc0', '#a9c3ea', '#22397a'], ['#1f3576', '#5b7fc0', '#111d4a'], ['#93b1e0', '#d3e0f5', '#5b7fc0'], ['#23262f', '#6b7181', '#0e1016']];
  var NP = small ? 7 : 11;
  var panelGeo = new THREE.PlaneGeometry(4.4, 6.6, 18, 28);
  function denimMat(tex, ph){
    var m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    var uPh = { value: ph };
    m.onBeforeCompile = function(sh){
      sh.uniforms.uTime = U.time; sh.uniforms.uPh = uPh;
      sh.vertexShader = 'uniform float uTime;\nuniform float uPh;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n' +
          'float hang=(3.3-position.y)/6.6; float w1=position.x*0.7+uTime*1.25+uPh; float w2=position.y*0.55+uTime*0.9+uPh;\n' +
          'float wv=sin(w1)*0.34+cos(w2)*0.26;\n' +
          'objectNormal=normalize(vec3(-cos(w1)*0.238*hang, sin(w2)*0.143*hang+wv/6.6, 1.0));\n')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z+=wv*hang;\n');
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\n' +
        '{ vec2 tw=vUv*vec2(150.0,225.0); float sarga=step(0.25,fract((tw.x+floor(tw.y))*0.25));\n' +
        '  float hilo=(0.84+0.16*sarga)*(0.93+0.07*sin(tw.y*6.2831));\n' +
        '  float cerca=smoothstep(11.0,3.5,length(vViewPosition));\n' +
        '  diffuseColor.rgb*=mix(1.0,hilo,cerca); }\n');
    };
    return m;
  }
  function buildPanels(){
    for (var i = 0; i < NP; i++){
      var w = washes[i % washes.length];
      var m = new THREE.Mesh(panelGeo, denimMat(denimTex(w[0], w[1], w[2], 97 + i * 131, (i === 1 || i === 6) ? 'PIYION' : ''), Math.random() * 6.28));
      var side = (i % 2 ? 1 : -1);
      m.position.set(0, 0.4 + (Math.random() - 0.5) * 1.6, -34 - i * (25 / NP) - Math.random());
      m.rotation.y = -side * (0.42 + Math.random() * 0.3); m.rotation.z = (Math.random() - 0.5) * 0.12;
      place(m, side * (4.5 + Math.random() * 2.0), 1);
      journey.add(m);
    }
  }

  /* ---- material que se deshila: la imagen se vuelve hilos al acercarte ---- */
  var THREAD_FS = [
    'uniform sampler2D map; uniform float uD,uRows,uOp,fogNear,fogFar; uniform vec3 fogColor; varying vec2 vUv; varying float vF;',
    'float h(float n){ return fract(sin(n*91.345)*47453.5453); }',
    'void main(){',
    '  float r=h(floor(vUv.y*uRows)+1.0); vec2 uv=vUv; uv.x+=(r-0.5)*uD*uD*1.5;',
    '  vec4 t=(uv.x<0.0||uv.x>1.0)?vec4(0.0):texture2D(map,uv);',
    '  float gone=smoothstep(r*0.75,r*0.75+0.25,uD);',
    '  float thin=mix(1.0,step(0.55,fract(vUv.y*uRows)),smoothstep(0.0,0.35,uD));',
    '  float a=t.a*(1.0-gone)*thin*uOp; if(a<0.02) discard;',
    '  gl_FragColor=vec4(mix(t.rgb,fogColor,smoothstep(fogNear,fogFar,vF)),a);',
    '}'].join('\n');
  function threadMat(tex, rows, blend){
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uD: { value: 0 }, uRows: { value: rows }, uOp: { value: 1 }, fogColor: U.fogColor, fogNear: U.fogNear, fogFar: U.fogFar },
      vertexShader: CLOUD_VS, fragmentShader: THREAD_FS, transparent: !!blend, depthWrite: !blend });
  }

  /* ---- texto en canvas ---- */
  function textTex(lines, o){
    o = o || {};
    var fs = o.size || 120, font = (o.weight || 800) + ' ' + fs + 'px ' + (o.family || 'Syne, "Arial Black", sans-serif');
    var mc = document.createElement('canvas').getContext('2d'); mc.font = font;
    var w = 0; lines.forEach(function(l){ w = Math.max(w, mc.measureText(l).width); });
    w = Math.ceil(w + fs * 0.5); var lh = fs * 1.1, h = Math.ceil(lh * lines.length + fs * 0.35);
    var k = Math.min(1, 2048 / w);
    var c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    var x = c.getContext('2d'); x.scale(k, k); x.font = font; x.textBaseline = 'middle';
    x.textAlign = o.align || 'center';
    var tx = o.align === 'left' ? fs * 0.2 : w / 2;
    lines.forEach(function(l, i){
      var ty = fs * 0.2 + lh * (i + 0.5);
      if (o.outline){ x.lineWidth = fs * 0.028; x.strokeStyle = '#fff'; x.lineJoin = 'round'; x.strokeText(l, tx, ty); }
      else { x.fillStyle = o.color || '#fff'; x.fillText(l, tx, ty); }
    });
    return { tex: canvasTex(c), a: w / h };
  }
  function textPlane(lines, height, o){
    var t = textTex(lines, o);
    if (o && o.maxW) height = Math.min(height, o.maxW / t.a);
    var m = new THREE.Mesh(new THREE.PlaneGeometry(height * t.a, height), threadMat(t.tex, (o && o.rows) || 22, true));
    m.userData.w = height * t.a;
    return m;
  }

  /* ============ GALERÍA EN EL AIRE (se puede tocar) ============ */
  var frames = [], pickables = [];
  var GAL = [
    ['05', 'Hoodie intervenido', 'Prenda curada. Intervención estructural y costura expuesta.'],
    ['02', 'Jorts negros', 'Letras aplicadas sobre denim negro, panel lateral gris.'],
    ['04', 'Jean camo azul', 'Panel mixtos, parches y cremallera a la vista.'],
    ['07', 'Flores en jean', 'Denim para mujer. Aplicaciones cosidas a mano y pedrería artesanal.'],
    ['08', 'Bolso y patchwork', 'Laboratorio textil. Cuero grabado y jean de retazos.'],
    ['06', 'Set de denim', 'Chaqueta y short con estrella aplicada y panel de paisley.'],
    ['01', 'Jean destruido a rayas', 'Error controlado. Textura viva.']
  ];
  GAL.forEach(function(it, n){
    var k = it[0]; if (!TEX[k]) return;
    var a = TEX[k].a, h = 4.1, w = h * a;
    var g = new THREE.Group();
    var back = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.26, h + 0.26), threadMat(whiteTex, 70)); back.position.z = -0.02; g.add(back);
    var ph = new THREE.Mesh(new THREE.PlaneGeometry(w, h), threadMat(photoTex(k), 70)); g.add(ph);
    var side = (n % 2 ? 1 : -1);
    g.position.set(0, 0.55 + ((n % 3) - 1) * 0.3, -66 - n * 5.3);
    g.rotation.y = -side * 0.5;
    g.userData = { i: n, w: w, h: h, by: g.position.y, mats: [back.material, ph.material], near: 3.2,
                   info: { n: ('0' + (n + 1)).slice(-2), title: it[1], desc: it[2] }, label: ('0' + (n + 1)).slice(-2) + '   ' + it[1] };
    ph.userData.frame = g;
    place(g, side * 3.9, 1);
    journey.add(g); frames.push(g); pickables.push(ph);
  });

  /* ---- ARCHIVO (Tasisito) ---- */
  var taxi = null;
  if (TEX.taxi){
    taxi = new THREE.Group();
    var ta = TEX.taxi.a, tw = 8.2, th = tw / ta;
    var tb = new THREE.Mesh(new THREE.PlaneGeometry(tw + 0.4, th + 0.4), threadMat(whiteTex, 90)); tb.position.z = -0.02; taxi.add(tb);
    var tp = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), threadMat(photoTex('taxi'), 90)); taxi.add(tp);
    var sq = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ color: 0xf2c230 })); sq.position.set(-tw / 2 + 0.17, -th / 2 - 0.62, 0); taxi.add(sq);
    taxi.position.set(0, 0.5, -113); taxi.rotation.y = 0.5;
    taxi.userData = { w: tw, h: th, by: 0.5, mats: [tb.material, tp.material], near: 4.2,
                      info: { n: 'A', title: 'Tasisito (1987–1993)', desc: 'Archivo, 1 de 1. Un jean del taller sobre el taxi amarillo de Fusagasugá.' } };
    tp.userData.frame = taxi;
    place(taxi, -5.6, 1);
    journey.add(taxi); pickables.push(tp);
  }

  /* ---- PALABRAS (se deshilan al llegar) ---- */
  var words = [];
  var WORDS = [['OBRA', 0], ['1 DE 1', 1], ['PROCESO LENTO', 0], ['FUSAGASUGÁ', 1], ['OSLO', 0], ['PA LA GENTE', 1], ['CON FLOW', 0]];
  function buildText(){
    frames.forEach(function(g){
      var lab = textPlane([g.userData.label], 0.3, { size: 60, weight: 600, family: 'Archivo, Arial, sans-serif', align: 'left', rows: 1 });
      lab.position.set(-g.userData.w / 2 + lab.userData.w / 2 - 0.1, -g.userData.h / 2 - 0.42, 0);
      g.add(lab);
    });
    if (taxi){
      var l1 = textPlane(['Tasisito (1987–1993)'], 0.62, { size: 110, align: 'left', rows: 1 });
      l1.position.set(-taxi.userData.w / 2 + l1.userData.w / 2 + 0.5, -taxi.userData.h / 2 - 0.62, 0); taxi.add(l1);
      var l2 = textPlane(['4.3448420, -74.3657520   —   1 de 1'], 0.3, { size: 60, weight: 500, family: 'Archivo, Arial, sans-serif', align: 'left', rows: 1 });
      l2.position.set(-taxi.userData.w / 2 + l2.userData.w / 2 - 0.05, -taxi.userData.h / 2 - 1.2, 0); taxi.add(l2);
    }
    WORDS.forEach(function(wd, n){
      var m = textPlane([wd[0]], 1.2, { size: 150, outline: !!wd[1], maxW: 5.4, rows: 24 });
      var side = (n % 2 ? 1 : -1);
      m.position.set(0, (n % 2 ? 1.75 : -0.85) + ((n % 3) - 1) * 0.3, -122 - n * 4.7);
      m.userData.by = m.position.y; m.userData.ph = n * 1.7;
      place(m, side * (1.5 + (n % 3) * 0.7), 1);
      journey.add(m); words.push(m);
    });
    buildPanels();
    applySpread();
  }
  fontsReady.then(buildText);

  /* ---- la luz (sol de día, luna de noche) ---- */
  var sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: sunT, transparent: true, depthWrite: false, fog: false, opacity: 0, color: sunCol }));
  var sunS = lerp(110, 52, nightK);
  sun.scale.set(sunS, sunS, 1); sun.position.set(0, 1.5, -238); fx.add(sun);

  /* ---- cielo final: palomas en órbita ---- */
  var orbit = [], NF = small ? 8 : 12;
  for (i = 0; i < NF; i++){
    var od = buildDove(i === 0);
    od.userData.phase = Math.random() * 6.28; od.userData.flap = 5 + Math.random() * 2;
    od.userData.ring = i % 2; od.userData.a0 = (i / NF) * Math.PI * 2;
    od.userData.s0 = od.userData.ring ? 0.46 : 0.62; od.scale.setScalar(od.userData.s0);
    finale.add(od); orbit.push(od);
  }

  /* ---- recorrido de cámara ---- */
  function envF(p){ return 1 - 0.84 * (sstep(0.33, 0.385, p) - sstep(0.69, 0.735, p)) - 0.42 * (sstep(0.13, 0.18, p) - sstep(0.33, 0.385, p)); }
  function pathX(p){ return Math.sin(p * Math.PI * 5) * AMP * envF(p) * sstep(0, 0.05, p); }
  function pathY(p){ return 0.35 + Math.sin(p * Math.PI * 3.2) * 0.7 * sstep(0, 0.06, p) - sstep(0.9, 1, p) * 1.4; }
  function pathZ(p){ return 8 - p * TRAVEL; }

  /* ============ POSTPROCESADO: resplandor, foco, grano, aberración ============ */
  var post = (function(){
    var tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    var VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
    var blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb*0.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*0.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*0.0703; gl_FragColor=vec4(c,1.0); }' });
    var comp = new THREE.ShaderMaterial({
      uniforms: { tS: { value: null }, tB: { value: null }, tD: { value: null }, uBloom: { value: 0.5 }, uCA: { value: 0.001 }, uGrain: { value: 0.035 },
                  uTime: U.time, uVig: { value: 0.45 }, uDof: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 140 }, uRes: { value: new THREE.Vector2(1, 1) } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: [
        'uniform sampler2D tS,tB,tD; uniform float uBloom,uCA,uGrain,uTime,uVig,uDof,uNear,uFar; uniform vec2 uRes; varying vec2 vUv;',
        'float unp(vec4 v){ return dot(v, (255.0/256.0)/vec4(16777216.0,65536.0,256.0,1.0)); }',
        'float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
        'void main(){',
        '  vec2 c=vUv-0.5; float r2=dot(c,c); vec2 o=c*uCA*(0.35+r2*2.6);',
        '  vec3 col=vec3(texture2D(tS,vUv+o).r, texture2D(tS,vUv).g, texture2D(tS,vUv-o).b);',
        '  vec3 bl=texture2D(tB,vUv).rgb;',
        '  if(uDof>0.5){ float d=unp(texture2D(tD,vUv)); float dist=(uNear*uFar)/(uFar-(uFar-uNear)*d);',
        '    float coc=smoothstep(4.8,1.4,dist); col=mix(col,bl,coc); }',
        '  float lum=dot(bl,vec3(0.3,0.59,0.11)); col+=bl*smoothstep(0.6,1.0,lum)*uBloom;',
        '  col*=1.0-uVig*r2*1.7;',
        '  col+=(hs(vUv*uRes+fract(uTime)*61.0)-0.5)*uGrain;',
        '  gl_FragColor=vec4(col,1.0);',
        '}'].join('\n') });
    var qs = new THREE.Scene(), qc = new THREE.Camera(), qm = new THREE.Mesh(tri, blur); qm.frustumCulled = false; qs.add(qm);
    var depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    var rtS = null, rtA = null, rtB = null, rtD = null, W = 1, H = 1;
    function pass(mat, target){ qm.material = mat; renderer.setRenderTarget(target); renderer.render(qs, qc); }
    return {
      comp: comp,
      size: function(w, h, pr){
        W = Math.max(2, Math.floor(w * pr)); H = Math.max(2, Math.floor(h * pr));
        [rtS, rtA, rtB, rtD].forEach(function(r){ if (r) r.dispose(); });
        if (gl2 && THREE.WebGLMultisampleRenderTarget){ rtS = new THREE.WebGLMultisampleRenderTarget(W, H); rtS.samples = 4; }
        else rtS = new THREE.WebGLRenderTarget(W, H);
        rtS.texture.minFilter = rtS.texture.magFilter = THREE.LinearFilter;
        var w4 = Math.max(2, W >> 2), h4 = Math.max(2, H >> 2);
        rtA = new THREE.WebGLRenderTarget(w4, h4, { depthBuffer: false }); rtB = new THREE.WebGLRenderTarget(w4, h4, { depthBuffer: false });
        rtD = new THREE.WebGLRenderTarget(Math.max(2, W >> 1), Math.max(2, H >> 1), { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
        comp.uniforms.uRes.value.set(W, H);
      },
      render: function(sc, cam, dof){
        renderer.setRenderTarget(rtS); renderer.render(sc, cam);
        var w4 = rtA.width, h4 = rtA.height;
        blur.uniforms.t.value = rtS.texture; blur.uniforms.d.value.set(1 / w4, 0); pass(blur, rtA);
        blur.uniforms.t.value = rtA.texture; blur.uniforms.d.value.set(0, 1 / h4); pass(blur, rtB);
        blur.uniforms.t.value = rtB.texture; blur.uniforms.d.value.set(2 / w4, 0); pass(blur, rtA);
        blur.uniforms.t.value = rtA.texture; blur.uniforms.d.value.set(0, 2 / h4); pass(blur, rtB);
        if (dof){
          var b0 = sc.background; sc.background = null; sc.overrideMaterial = depthMat; fx.visible = false; fxF.visible = false;
          renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(rtD); renderer.render(sc, cam);
          sc.overrideMaterial = null; sc.background = b0; fx.visible = true; fxF.visible = true; renderer.setClearColor(0x000000, 1);
          comp.uniforms.tD.value = rtD.texture; comp.uniforms.uNear.value = cam.near; comp.uniforms.uFar.value = cam.far;
        }
        comp.uniforms.uDof.value = dof ? 1 : 0;
        comp.uniforms.tS.value = rtS.texture; comp.uniforms.tB.value = rtB.texture;
        pass(comp, null);
      }
    };
  })();

  /* ============ OBRA: las fotos se comportan como tela (solo escritorio) ============ */
  var cloth = (function(){
    if (!finePointer || reduce || !obraEl) return null;
    var cards = $$('.card', obraEl); if (!cards.length) return null;
    var sc = new THREE.Scene(); sc.background = COL.studio;
    var cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
    var geo = new THREE.PlaneGeometry(1, 1, 30, 30);
    var VS = [
      'uniform float uVel,uTime,uHover; uniform vec2 uMouse,uSize; varying vec2 vUv; varying float vSh;',
      'void main(){ vUv=uv; vec3 p=position;',
      '  float bend=cos((uv.y-0.5)*3.14159);',
      '  float dx=-uVel*bend*1.1;',
      '  float wave=sin(uv.y*9.0+uTime*3.0+uv.x*4.0)*min(abs(uVel)*0.14,10.0);',
      '  float d=distance(uv,uMouse); float rip=sin(d*24.0-uTime*7.0)*exp(-d*4.2)*uHover*7.0;',
      '  vec2 dir=(uv-uMouse)/(d+0.08);',
      '  p.x+=(dx+wave+rip*dir.x)/uSize.x; p.y+=(rip*dir.y+abs(uVel)*0.12*sin(uv.x*3.14159))/uSize.y;',
      '  vSh=wave*0.014+rip*0.022;',
      '  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }'].join('\n');
    var FS = [
      'uniform sampler2D map; uniform vec2 uA; uniform float uVel,uHover; varying vec2 vUv; varying float vSh;',
      'void main(){ vec2 uv=(vUv-0.5)*uA*(1.0-uHover*0.04)+0.5; float o=clamp(uVel*0.00035,-0.012,0.012);',
      '  vec3 c=vec3(texture2D(map,uv+vec2(o,0.0)).r, texture2D(map,uv).g, texture2D(map,uv-vec2(o,0.0)).b);',
      '  gl_FragColor=vec4(c*(1.0+vSh),1.0); }'].join('\n');
    var items = cards.map(function(card){
      var img = $('img', card), box = $('.card-img', card);
      var it = { card: card, img: img, box: box, mesh: null, hover: 0, hv: 0 };
      function mk(){
        if (it.mesh || !img.naturalWidth) return;
        var t = noMip(new THREE.Texture(img)); t.needsUpdate = true;
        var m = new THREE.ShaderMaterial({ uniforms: { map: { value: t }, uVel: { value: 0 }, uTime: U.time, uHover: { value: 0 },
          uMouse: { value: new THREE.Vector2(0.5, 0.5) }, uSize: { value: new THREE.Vector2(1, 1) }, uA: { value: new THREE.Vector2(1, 1) } }, vertexShader: VS, fragmentShader: FS });
        it.mesh = new THREE.Mesh(geo, m); it.mesh.frustumCulled = false; sc.add(it.mesh); card.classList.add('gl');
      }
      if (img.complete && img.naturalWidth) mk(); else img.addEventListener('load', mk);
      card.addEventListener('pointerenter', function(){ it.hover = 1; });
      card.addEventListener('pointerleave', function(){ it.hover = 0; });
      card.addEventListener('pointermove', function(e){
        if (!it.mesh) return; var r = box.getBoundingClientRect();
        it.mesh.material.uniforms.uMouse.value.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
      });
      return it;
    });
    return { scene: sc, cam: cam, items: items, on: false };
  })();
  function setObraGL(on){
    if (!cloth || cloth.on === on) return;
    cloth.on = on; document.documentElement.classList.toggle('gl-obra', on);
  }
  function renderCloth(){
    var w = window.innerWidth, h = window.innerHeight, v = S.obraV || 0;
    cloth.items.forEach(function(it){
      if (!it.mesh) return;
      var r = it.box.getBoundingClientRect(), u = it.mesh.material.uniforms;
      it.mesh.visible = r.right > -80 && r.left < w + 80 && r.bottom > -80 && r.top < h + 80;
      if (!it.mesh.visible) return;
      it.mesh.position.set(r.left + r.width / 2 - w / 2, h / 2 - (r.top + r.height / 2), 0);
      it.mesh.scale.set(r.width, r.height, 1);
      it.hv += (it.hover - it.hv) * 0.1;
      u.uVel.value = clamp(v, -55, 55); u.uHover.value = it.hv; u.uSize.value.set(r.width, r.height);
      var pa = r.width / r.height, ia = it.img.naturalWidth / it.img.naturalHeight;
      if (ia > pa) u.uA.value.set(pa / ia, 1); else u.uA.value.set(1, ia / pa);
    });
    renderer.setRenderTarget(null); renderer.render(cloth.scene, cloth.cam);
  }

  /* ---- calidad adaptativa ---- */
  var PR_TIER = [1, 1.5, 2];
  function applyTier(){
    flock.count = NB_TIER[tier];
    clouds.forEach(function(m){ m.material = tier > 0 ? m.userData.mA : m.userData.mB; });
    if (tier === 0) setObraGL(false);
    resize();
  }
  var acc = 0, accN = 0, warm = 0, skipFrame = false;
  document.addEventListener('visibilitychange', function(){ skipFrame = true; });
  function watchFps(dt){        // mide por tiempo real: un equipo muy lento también baja de nivel
    if (Q.forced || tier === 0) return;
    if (skipFrame){ skipFrame = false; return; }
    warm += dt; if (warm < 1.5) return;
    acc += dt; accN++;
    if (acc >= 2.5){
      if (acc / accN > 0.03){ tier--; warm = 0; applyTier(); }
      acc = 0; accN = 0;
    }
  }

  function resize(){
    var w = window.innerWidth, h = window.innerHeight;
    var pr = Math.min(window.devicePixelRatio || 1, PR_TIER[tier], w < 900 ? 1.5 : 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    if (tier > 0) post.size(w, h, pr);
    aspect = w / h; camera.aspect = aspect;
    kR = clamp((aspect - 0.46) / (1.6 - 0.46));
    spread = lerp(0.47, 1, kR); sizeK = lerp(0.62, 1, kR); AMP = lerp(0.55, 2.4, kR); baseFov = lerp(68, 52, kR);
    camera.fov = baseFov; camera.updateProjectionMatrix();
    lead.scale.setScalar(lerp(0.66, 1.05, kR));
    applySpread();
    if (cloth){ cloth.cam.left = -w / 2; cloth.cam.right = w / 2; cloth.cam.top = h / 2; cloth.cam.bottom = -h / 2; cloth.cam.updateProjectionMatrix(); }
  }
  resize(); window.addEventListener('resize', resize);

  /* ---- tocar una obra: la cámara vuela hasta ella ---- */
  var focus = { g: null, k: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };
  var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), journeyOn = false;
  function pick(cx, cy){
    if (!journeyOn) return null;
    ndc.set(cx / window.innerWidth * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera); ray.far = 30;
    var hit = ray.intersectObjects(pickables, false)[0];
    return hit ? hit.object.userData.frame : null;
  }
  function setFocus(g){
    focus.g = g;
    if (!g) return;
    var u = g.userData, s = g.scale.x, ry = g.rotation.y;
    var hh = (u.h * s) / 2 + 0.75, hw = (u.w * s) / 2 + 0.45, tf = Math.tan(baseFov * Math.PI / 360);
    var wide = aspect > 1.15;
    var dist = Math.max(hh / (tf * (wide ? 1 : 0.62)), hw / (tf * aspect * (wide ? 0.5 : 1)));
    // la obra queda a la derecha (escritorio) o arriba (teléfono) para dejarle sitio a la ficha
    var sx = wide ? tf * dist * aspect * 0.42 : 0, sy = wide ? 0 : tf * dist * 0.36;
    focus.look.set(g.position.x - Math.cos(ry) * sx, u.by - 0.22 * s - sy, g.position.z + Math.sin(ry) * sx);
    focus.pos.set(focus.look.x + Math.sin(ry) * dist, focus.look.y, focus.look.z + Math.cos(ry) * dist);
  }
  SKY = {
    pick: function(x, y){ var g = pick(x, y); return g ? g.userData.info : null; },
    focus: function(x, y){ var g = pick(x, y); if (!g) return null; setFocus(g); return g.userData.info; },
    unfocus: function(){ focus.g = null; },
    tier: function(){ return tier; },
    sky: S.sky
  };

  var pS = 0, pPrev = 0, vel = 0, tx = 0, ty = 0, t = 0, last = performance.now(), kick = 0, lastBurst = 0;
  var tmp = new THREE.Vector3(), tgt = new THREE.Vector3(), leadPos = new THREE.Vector3();
  var pA = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();

  function frame(now){
    var rawDt = (now - last) / 1000, dt = Math.min(0.05, rawDt); last = now;
    var hr = hero.getBoundingClientRect();
    var showJ = hr.bottom > 0, showO = false, showF = false;
    if (!showJ && cloth && tier > 0){ var or = obraEl.getBoundingClientRect(); showO = or.top < window.innerHeight && or.bottom > 0; }
    if (!showJ && !showO && fin){ var fr = fin.getBoundingClientRect(); showF = fr.top < window.innerHeight && fr.bottom > 0; }
    journeyOn = showJ;
    setObraGL(showO);
    if (!showJ && !showO && !showF) return;
    if (!reduce) t += dt;
    U.time.value = t;
    if (showO){ renderCloth(); return; }

    var gmx = S.gyro ? S.gx : S.mx, gmy = S.gyro ? S.gy : S.my;
    tx += (gmx - tx) * 0.05; ty += (gmy - ty) * 0.05;
    var ptx = reduce ? 0 : tx, pty = reduce ? 0 : ty;
    journey.visible = showJ; finale.visible = showF;
    var wo = 0, bloom = 0.3;

    if (showJ){
      pS += (S.p - pS) * ((reduce || SNAP) ? 1 : 0.075);
      vel += (((pS - pPrev) / Math.max(dt, 0.001)) - vel) * 0.1; pPrev = pS; if (SNAP) vel = 0;
      var p = pS;
      zoneColor(p, bg); scene.fog.color.copy(bg);
      wo = sstep(0.93, 1, p);
      scene.fog.near = lerp(6, 0.5, wo); scene.fog.far = lerp(36, 9, wo);

      var cz = pathZ(p), cx = pathX(p), cy = pathY(p);
      camera.position.set(cx + ptx * 0.6, cy - pty * 0.35, cz);
      var pa = p + 0.035;
      tgt.set(pathX(pa) * 0.92 + ptx * 1.3, pathY(pa) - 0.1 - pty * 0.8, cz - 6);

      var pl = p + 8.5 / TRAVEL;
      leadPos.set(pathX(pl) + 0.35 * spread, pathY(pl) - 1.25 + Math.sin(t * 1.3) * 0.2, Math.min(pathZ(pl), -8));
      lead.position.copy(leadPos);
      tmp.set(pathX(pl + 0.03) + 0.35 * spread, pathY(pl + 0.03) - 1.1, leadPos.z - 5); lead.lookAt(tmp);
      lead.rotateZ(Math.sin(t * 0.9) * 0.14);
      flap(lead, t);
      tgt.lerp(leadPos, 0.3);
      camera.lookAt(tgt);
      if (!reduce) camera.rotateZ(clamp(-(pathX(p + 0.008) - pathX(p - 0.008)) * 0.9, -0.16, 0.16));

      // foco en una obra
      focus.k += ((focus.g ? 1 : 0) - focus.k) * (reduce ? 1 : 0.07);
      if (focus.k > 0.002){
        var e = focus.k * focus.k * (3 - 2 * focus.k);
        pA.copy(camera.position); qA.copy(camera.quaternion);
        if (focus.g){ focus._p = focus.pos; focus._l = focus.look; }
        camera.position.copy(focus._p); camera.lookAt(focus._l); qB.copy(camera.quaternion);
        camera.position.lerpVectors(pA, focus._p, e); camera.quaternion.copy(qA).slerp(qB, e);
      }
      kick += ((reduce || focus.g ? 0 : Math.min(Math.abs(vel) * 60, 15)) - kick) * 0.08;
      camera.fov = baseFov + kick; camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      updateFlock(reduce ? 0 : dt, p);

      // lo que está por pasar se deshila
      var cpz = camera.position.z, n, g, dz, dv;
      for (n = 0; n < frames.length; n++){
        g = frames[n]; g.position.y = g.userData.by + Math.sin(t * 0.6 + n * 1.3) * 0.07;
        dz = cz - g.position.z; dv = focus.g === g ? 0 : sstep(g.userData.near, 0.5, dz);
        g.userData.mats[0].uniforms.uD.value = dv; g.userData.mats[1].uniforms.uD.value = dv;
      }
      if (taxi){ dz = cz - taxi.position.z; dv = focus.g === taxi ? 0 : sstep(taxi.userData.near, 0.8, dz); taxi.userData.mats[0].uniforms.uD.value = dv; taxi.userData.mats[1].uniforms.uD.value = dv; }
      for (n = 0; n < words.length; n++){
        var wm = words[n]; wm.position.y = wm.userData.by + Math.sin(t * 0.5 + wm.userData.ph) * 0.14; wm.quaternion.copy(camera.quaternion);
        wm.material.uniforms.uD.value = sstep(7.5, 1.6, cz - wm.position.z);
      }
      sun.material.opacity = sstep(0.62, 0.9, p);
      sun.quaternion.copy(camera.quaternion);
      dropFeathers(feathers, dt, t);
      if (S.burst && S.burst !== lastBurst){ lastBurst = S.burst; if (!reduce && p > 0.03 && p < 0.93) fireBurst(leadPos); }
      updateBurst(dt);
      bloom = 0.3 + wo * 0.3;
      watchFps(rawDt);
    } else {
      bg.copy(COL.cobalt); scene.fog.color.copy(bg); scene.fog.near = 7; scene.fog.far = 30;
      camera.fov = baseFov; camera.updateProjectionMatrix();
      camera.position.set(ptx * 0.9, -pty * 0.6, FZ + 10); camera.rotation.set(0, 0, 0); camera.lookAt(ptx * 0.4, 0, FZ);
      var halfH = Math.tan(baseFov * Math.PI / 360) * 10, halfW = halfH * aspect;
      var fr2 = fin.getBoundingClientRect(), fp = clamp((window.innerHeight - fr2.top) / (fr2.height + window.innerHeight));
      for (var q = 0; q < orbit.length; q++){
        var o = orbit[q], ou = o.userData, dir = ou.ring ? -1 : 1;
        var wide = kR > 0.55;
        var rx = wide ? clamp(halfW * (ou.ring ? 0.74 : 0.98), 3.6, 10) : halfW * (ou.ring ? 1.3 : 1.12);
        var ry = wide ? halfH * (ou.ring ? 0.9 : 0.8) : halfH * (ou.ring ? 1.16 : 0.96);
        var ang = ou.a0 + dir * (t * 0.26 + fp * 2.4);
        var zz = (ou.ring ? -6 : -1.5) + Math.sin(ang * 2 + q) * 0.9;
        o.position.set(Math.cos(ang) * rx, Math.sin(ang) * ry, zz);
        var a2 = ang + dir * 0.12;
        tmp.set(Math.cos(a2) * rx, Math.sin(a2) * ry, zz).add(finale.position); o.lookAt(tmp);
        o.rotateZ(-dir * 0.45);
        o.scale.setScalar(ou.s0 * lerp(0.62, 1, kR));
        flap(o, t);
      }
      dropFeathers(feathersF, dt, t);
    }
    U.fogNear.value = scene.fog.near; U.fogFar.value = scene.fog.far;
    for (var c = 0; c < clouds.length; c++){ var cl = clouds[c]; if (!reduce) cl.position.x += cl.userData.drift * dt; cl.quaternion.copy(camera.quaternion); }

    if (tier === 0){ renderer.setRenderTarget(null); renderer.render(scene, camera); }
    else {
      var cu = post.comp.uniforms;
      cu.uBloom.value = bloom; cu.uVig.value = 0.45 * (1 - wo);
      cu.uCA.value = reduce ? 0 : 0.001 + Math.min(Math.abs(vel) * 0.04, 0.008);
      cu.uGrain.value = 0.034 * (1 - wo * 0.6);
      post.render(scene, camera, tier === 2);
    }
  }
  tickers.push(frame);
  if (!texCount) resolveTex();
});

Promise.all([texReady, fontsReady]).then(lista);
if (SNAP) window.__sky = function(){ return SKY; };   // solo para pruebas

/* ============================================================
   UI del viaje: capítulos, barra, nav
   ============================================================ */
(function(){
  var CH = [
    [0,     'El cielo',           'Siempre abierto pa la gente con flow.'],
    [0.06,  'La bandada',         'Ninguna paloma vuela igual. Ninguna prenda se repite.'],
    [0.176, 'Campo de denim',     'Panel mixtos, costura expuesta, error controlado.'],
    [0.365, 'Galería en el aire', 'Cada prenda es una obra. Toca una para verla de cerca.'],
    [0.612, 'Archivo',            'Tasisito (1987–1993). La obra sale a la calle.'],
    [0.706, 'Palabras',           'Proceso lento. Prendas únicamente bajo pedido.'],
    [0.9,   'La luz',             'Fusagasugá ↔ Oslo. Aterrizando en el taller.']
  ];
  var nav = $('#nav'), ui = $('#hero-ui'), title = $('#hero-title'), meta = $('#hero-meta'), hint = $('#hint');
  var cap = $('#cap'), capN = $('#cap-n'), capT = $('#cap-t'), capS = $('#cap-s'), idx = $('#bar-idx'), fill = $('#bar-fill');
  var cur = -1, swapping = false, tm = 0, lastP = -1, lastSolid = null;
  tickers.push(function(){
    var p = S.p, y = window.scrollY;
    var solid = p > 0.9 || y > heroMax + 4;
    if (solid !== lastSolid){ nav.classList.toggle('solid', solid); lastSolid = solid; }
    if (y > heroMax + window.innerHeight) return;
    if (Math.abs(p - lastP) < 0.00005 && cur !== -1) return;
    lastP = p;
    var tOut = sstep(0.03, 0.075, p);
    title.style.opacity = (1 - tOut).toFixed(3);
    title.style.transform = 'translate3d(0,' + (-p * 700).toFixed(1) + 'px,0) scale(' + (1 + p * 9).toFixed(3) + ')';
    title.style.visibility = tOut > 0.999 ? 'hidden' : 'visible';
    meta.style.opacity = (1 - sstep(0.02, 0.06, p)).toFixed(3);
    hint.style.opacity = (1 - sstep(0.004, 0.03, p)).toFixed(3);
    ui.style.opacity = (1 - sstep(0.935, 0.985, p)).toFixed(3);
    fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    var a = 0; for (var i = 0; i < CH.length; i++){ if (p >= CH[i][0]) a = i; }
    var want = p > 0.035 && p < 0.96;
    if (a !== cur){
      if (cur !== -1) S.burst = performance.now();      // ráfaga de plumas al cambiar de capítulo
      cur = a; swapping = true; cap.classList.remove('on'); clearTimeout(tm);
      tm = setTimeout(function(){
        capN.textContent = ('0' + (cur + 1)).slice(-2); capT.textContent = CH[cur][1]; capS.textContent = CH[cur][2];
        idx.textContent = ('0' + (cur + 1)).slice(-2) + ' / 07';
        swapping = false; lastP = -1;
      }, 230);
    }
    if (!swapping) cap.classList.toggle('on', want);
  });
})();

/* ============================================================
   Taller: frase que se enciende palabra por palabra
   ============================================================ */
(function(){
  var st = $('#statement'); if (!st) return;
  var words = st.textContent.trim().split(/\s+/);
  st.setAttribute('aria-label', st.textContent.trim());
  st.textContent = '';
  var spans = words.map(function(w){
    var s = document.createElement('span'); s.className = 'w'; s.textContent = w; s.setAttribute('aria-hidden', 'true');
    if (w.toLowerCase() === 'obra'){
      s.classList.add('ring');
      s.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 200 80" preserveAspectRatio="none" fill="none" aria-hidden="true"><path pathLength="1" d="M14 44C10 20 58 8 104 9s86 12 84 34-46 30-94 28S20 62 14 44c-2-8 6-16 22-21" stroke="currentColor" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>');
    }
    st.appendChild(s); st.appendChild(document.createTextNode(' '));
    return s;
  });
  if (reduce){ spans.forEach(function(s){ s.classList.add('lit'); }); return; }
  var lit = -1;
  tickers.push(function(){
    var r = st.getBoundingClientRect(), vh = window.innerHeight;
    if (r.bottom < -200 || r.top > vh + 200) return;
    var pr = clamp((vh * 0.88 - r.top) / (vh * 0.55 + r.height * 0.5));
    var n = Math.round(pr * spans.length);
    if (n === lit) return; lit = n;
    spans.forEach(function(s, i){ s.classList.toggle('lit', i < n); });
  });
})();

/* ============================================================
   Obra: paseo horizontal (escritorio) / carrusel táctil (móvil)
   ============================================================ */
(function(){
  var obra = $('#obra'), track = $('#obra-track'); if (!obra || !track) return;
  var max = 0, x = 0;
  function layout(){
    if (mqMobile.matches || reduce){ obra.style.height = ''; track.style.transform = ''; max = 0; return; }
    max = Math.max(0, track.scrollWidth - window.innerWidth);
    obra.style.height = (window.innerHeight + max) + 'px';
  }
  layout();
  window.addEventListener('resize', layout);
  window.addEventListener('load', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  tickers.push(function(){
    if (max <= 0){ S.obraV = 0; return; }
    var r = obra.getBoundingClientRect();
    if (r.bottom < -100 || r.top > window.innerHeight + 100){ S.obraV = 0; return; }
    var pr = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
    var x0 = x;
    x += (-pr * max - x) * 0.14;
    if (Math.abs(-pr * max - x) < 0.05) x = -pr * max;
    S.obraV += ((x - x0) - S.obraV) * 0.25;            // velocidad del paseo: mueve la tela
    track.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
  });
})();

/* ============================================================
   Laboratorio: al pasar por una técnica cambia la foto del marco
   ============================================================ */
(function(){
  var list = $('#tec'), prev = $('#lab-preview'); if (!list) return;
  var pimg = prev ? $('img', prev) : null, tm = 0, n = 0;
  function srcFor(k){ var im = $('.card[data-k="' + k + '"] img'); return im ? im.currentSrc || im.src : ''; }
  var items = $$('li', list);
  items.forEach(function(li){
    var k = li.getAttribute('data-k'), th = $('img', li);
    if (th) th.src = srcFor(k);
    if (!pimg) return;
    li.addEventListener('pointerenter', function(){
      var s = srcFor(k); if (!s || pimg.getAttribute('src') === s) return;
      prev.classList.add('sw'); clearTimeout(tm);
      tm = setTimeout(function(){ pimg.src = s; prev.classList.remove('sw'); prev.classList.toggle('alt', (++n) % 2 === 1); }, 200);
    });
  });
  if (pimg && items.length) pimg.src = srcFor(items[0].getAttribute('data-k'));
})();

/* ============================================================
   Galería 3D: tocar una obra para que la cámara vuele hasta ella
   ============================================================ */
(function(){
  var ui = $('#hero-ui'), panel = $('#piece'); if (!panel || !ui) return;
  var pn = $('#piece-n'), pt = $('#piece-t'), pd = $('#piece-d'), cur = $('#cur');
  var open = false, y0 = 0, hov = false, fc = 0;
  function close(){
    if (!open) return; open = false;
    panel.classList.remove('on'); ui.classList.remove('focus');
    if (SKY) SKY.unfocus();
  }
  function show(info){
    pn.textContent = info.n; pt.textContent = info.title; pd.textContent = info.desc;
    if (window.ev) ev('abre_pieza'); panel.classList.add('on'); ui.classList.add('focus'); open = true; y0 = window.scrollY;
  }
  hero.addEventListener('click', function(e){
    if (!SKY || (e.target.closest && e.target.closest('a,button'))) return;
    var info = SKY.focus(e.clientX, e.clientY);
    if (info) show(info); else close();
  });
  $('#piece-close').addEventListener('click', close);
  $('#piece-go').addEventListener('click', function(){ if (window.PEDIR) window.PEDIR(pt.textContent); close(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') close(); });
  window.addEventListener('scroll', function(){ if (open && Math.abs(window.scrollY - y0) > 70) close(); }, { passive: true });
  if (finePointer) tickers.push(function(){
    if (!SKY || !S.moved || (fc++) % 4) return;
    var h = window.scrollY < heroMax && !open && !!SKY.pick(S.cx, S.cy);
    if (h === hov) return; hov = h;
    ui.style.cursor = h ? 'pointer' : '';
    if (cur) cur.classList.toggle('see', h);
  });
})();

/* ============================================================
   PEDIDO: las piezas salen de la sala, así que al agregar una obra también aparece aquí
   ============================================================ */
(function(){
  var form = $('#ficha'); if (!form) return;
  var piezas = $$('.card').map(function(c){ return { t: $('figcaption b', c).textContent, img: $('img', c).getAttribute('src').replace('img/', 'img/t-'), c: c }; });
  var prendas = ['Jean', 'Short', 'Hoodie', 'Chaqueta', 'Bolso'];
  var propia = { 'Hoodie intervenido': 'Hoodie', 'Jorts negros': 'Short', 'Bolso y patchwork': 'Bolso', 'Set de denim': 'Chaqueta' };
  var sel = piezas[0].t, caja = $('#f-piezas'), aviso = $('#f-aviso');
  $('#f-prenda').innerHTML = prendas.map(function(p){ return '<label><input type="radio" name="prenda" value="' + p + '"><span>' + p + '</span></label>'; }).join('');
  function pinta(foco){       // la elegida va primero y grande
    var ord = piezas.filter(function(p){ return p.t === sel; }).concat(piezas.filter(function(p){ return p.t !== sel; }));
    caja.innerHTML = ord.slice(0, 7).map(function(p){ return '<label><input type="radio" name="pieza" value="' + p.t + '"' + (p.t === sel ? ' checked' : '') + '><img src="' + p.img + '" alt="' + p.t + '" loading="lazy"><span></span><b>' + p.t + '</b></label>'; }).join('');
    if (foco) $('input', caja).focus({ preventScroll: true });
  }
  function elige(t, foco){
    sel = t; pinta(foco);
    var pr = propia[t] || 'Jean'; $$('[name=prenda]').forEach(function(r){ r.checked = r.value === pr; }); arma();
  }
  var v = function(id){ return $(id).value.trim(); }, marcado = function(n){ var r = $('[name=' + n + ']:checked', form); return r ? r.value : ''; };
  function texto(){
    return ['Hola, PIYION. Quiero pedir una pieza.', '', 'Parecida a: ' + sel, 'Prenda: ' + marcado('prenda'), marcado('base') + '.',
      v('#f-talla') && 'Talla: ' + v('#f-talla'), v('#f-ciudad') && 'Ciudad: ' + v('#f-ciudad'), v('#f-idea') && 'Mi idea: ' + v('#f-idea')].filter(function(x, i){ return x || i === 1; }).join('\n');
  }
  function arma(){
    $('#cta-mail').href = 'mailto:' + CONFIG.email + '?subject=' + encodeURIComponent('Pedido: parecida a ' + sel) + '&body=' + encodeURIComponent(texto());
    $('#cta-ig').href = CONFIG.instagram;
  }
  form.addEventListener('input', arma);
  form.addEventListener('submit', function(e){ e.preventDefault(); });
  form.addEventListener('change', function(e){ if (e.target.name === 'pieza'){ elige(e.target.value, true); if (window.ev) ev('elige_pieza'); } else arma(); });
  $('#cta-ig').addEventListener('click', function(){
    var ok = function(){ aviso.textContent = 'Tu pedido quedó copiado. Pégalo en el mensaje de Instagram.'; };
    var no = function(){ aviso.textContent = 'No se pudo copiar. Usa el botón de enviar al taller.'; };
    if (navigator.clipboard) navigator.clipboard.writeText(texto()).then(ok, no); else no();
  });
  piezas.forEach(function(p){
    var a = document.createElement('a'); a.className = 'card-pide'; a.href = '#pedido'; a.textContent = 'Pide una similar'; a.setAttribute('data-ev', 'pide_similar'); a.style.display = 'inline-block';
    a.addEventListener('click', function(){ elige(p.t); }); $('figcaption div', p.c).appendChild(a);
  });
  window.PEDIR = function(t){ if (piezas.some(function(p){ return p.t === t; })) elige(t); if (window.ev) ev('pide_similar'); };
  elige(sel);
})();

/* ---------- etiqueta del cielo según la hora ---------- */
(function(){ var el = $('#sky-label'); if (el && S.sky) el.textContent = 'Cielo de Fusagasugá: ' + S.sky; })();

/* ============================================================
   La costura: una puntada que cose la página a medida que bajas
   ============================================================ */
(function(){
  var main = $('#main'), seam = $('#seam'); if (!main || !seam) return;
  var svg = $('svg', seam), path = $('path', seam), needle = $('#needle');
  var lut = [], H = 0, lastY = -1;
  function layout(){
    var W = main.clientWidth; H = main.offsetHeight;
    var wrap = $('.wrap'), pad = wrap ? parseFloat(getComputedStyle(wrap).paddingLeft) || 20 : 20;
    var m = Math.max(8, pad * 0.42), xs = [m, W - m], k = Math.min(170, W * 0.3);
    var tops = ['#obra', '#lab', '#archivo', '#pedido'].map(function(s){ var e = $(s); return e ? e.offsetTop : 0; }).filter(function(v){ return v > k; });
    var side = 0, d = 'M' + xs[0] + ' 0';
    tops.forEach(function(y){
      var a = xs[side], b = xs[1 - side];
      d += ' L' + a + ' ' + (y - k) + ' C' + a + ' ' + (y + k) + ' ' + b + ' ' + (y - k) + ' ' + b + ' ' + (y + k);
      side = 1 - side;
    });
    d += ' L' + xs[side] + ' ' + H;
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    path.setAttribute('d', d);
    lut = [];
    var L = path.getTotalLength(), n = Math.min(1600, Math.ceil(L / 14)), prev = null;
    for (var i = 0; i <= n; i++){
      var pt = path.getPointAtLength(L * i / n);
      var ang = prev ? Math.atan2(pt.x - prev.x, pt.y - prev.y) : 0;
      lut.push([pt.y, pt.x, ang]); prev = pt;
    }
    lastY = -1;
  }
  layout();
  window.addEventListener('resize', layout);
  window.addEventListener('load', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(main);
  if (reduce){ if (needle) needle.style.display = 'none'; return; }
  tickers.push(function(){
    var r = main.getBoundingClientRect(), vh = window.innerHeight;
    if (r.top > vh || r.bottom < 0) return;
    var y = clamp(-r.top + vh * 0.62, 0, H);
    if (Math.abs(y - lastY) < 0.5) return; lastY = y;
    seam.style.clipPath = 'inset(0 0 ' + Math.max(0, H - y).toFixed(1) + 'px 0)';
    var lo = 0, hi = lut.length - 1;
    while (hi - lo > 1){ var mid = (lo + hi) >> 1; if (lut[mid][0] < y) lo = mid; else hi = mid; }
    var a = lut[lo], b = lut[hi] || a, f = b[0] > a[0] ? (y - a[0]) / (b[0] - a[0]) : 0;
    var x = a[1] + (b[1] - a[1]) * clamp(f);
    needle.style.transform = 'translate3d(' + (x - 1.5).toFixed(1) + 'px,' + (y - 46).toFixed(1) + 'px,0) rotate(' + (-b[2]).toFixed(3) + 'rad)';
  });
})();

/* ============================================================
   Cursor + botones magnéticos (solo puntero fino)
   ============================================================ */
(function(){
  if (!finePointer || reduce) return;
  var c = $('#cur'); if (!c) return;
  var x = 0, y = 0;
  tickers.push(function(){
    if (!S.moved) return;
    c.classList.add('on');
    x += (S.cx - x) * 0.22; y += (S.cy - y) * 0.22;
    c.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
  });
  document.addEventListener('pointerover', function(e){
    var hit = e.target.closest && e.target.closest('a,button,.card,.tec li,.piece');
    c.classList.toggle('big', !!hit);
  });
  document.addEventListener('pointerleave', function(){ c.classList.remove('on'); });
  $$('.btn').forEach(function(b){
    b.addEventListener('pointermove', function(e){
      var r = b.getBoundingClientRect();
      b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1) + 'px)';
    });
    b.addEventListener('pointerleave', function(){ b.style.transform = ''; });
  });
})();

/* ============================================================
   GSAP: entrada del título + parallax + marquee con la velocidad del scroll
   ============================================================ */
(function(){
  if (!window.gsap || !window.ScrollTrigger || reduce) return;
  var g = window.gsap; g.registerPlugin(window.ScrollTrigger);
  g.to('.taller-dove', { yPercent: -22, rotate: -5, ease: 'none', scrollTrigger: { trigger: '.taller', start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
  g.to('#archivo-photo img', { yPercent: -7, ease: 'none', scrollTrigger: { trigger: '.archivo', start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
  g.from('.archivo-meta > *', { opacity: 0, y: 30, duration: 0.9, ease: 'power3.out', stagger: 0.09, scrollTrigger: { trigger: '.archivo-meta', start: 'top 78%' } });
  var mt = $('#marquee-track');
  if (mt){
    var skew = g.quickTo(mt, 'skewX', { duration: 0.5, ease: 'power3.out' });
    window.ScrollTrigger.create({ trigger: '.lab', start: 'top bottom', end: 'bottom top',
      onUpdate: function(self){ skew(clamp(self.getVelocity() / -220, -14, 14)); } });
  }
  window.addEventListener('load', function(){ window.ScrollTrigger.refresh(); });
})();

/* ---------- bucle único ---------- */
(function loop(now){ for (var i = 0; i < tickers.length; i++){ try { tickers[i](now); } catch (e) { console.error(e); } } requestAnimationFrame(loop); })(performance.now());

})();

