/* Modo cliente y medición, igual para todas las propuestas. Se copia con herramientas/poner-cliente.py, no se edita en cada sitio.
   ?v=cliente  el enlace que se le manda al cliente     ?v=bashi  las visitas propias     ?v=no  borra la marca
   Datos en la etiqueta: data-marca, data-clarity (solo si la página no lo carga ya), data-idioma="en", data-sobre="#carrito", data-panel="panel/" */
(function () {
  'use strict';
  var yo = document.currentScript, D = yo ? yo.dataset : {}, d = document, h = d.documentElement, en = D.idioma === 'en';
  window.clarity = window.clarity || function () { (clarity.q = clarity.q || []).push(arguments); };
  var vivo = !/^(localhost|127\.|\[::1)/.test(location.hostname);
  if (D.clarity && vivo) { var t = d.createElement('script'); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + D.clarity; d.head.appendChild(t); }
  var una = {}, ev = window.ev = window.ev || function (n, rep) { if (!rep) { if (una[n]) return; una[n] = 1; } clarity('event', n); };

  var q = '', n = 1;
  try {
    var v = new URLSearchParams(location.search).get('v');
    if (v === 'cliente' || v === 'bashi') localStorage.setItem('bashi_v', v);
    if (v === 'no') localStorage.removeItem('bashi_v');
    q = localStorage.getItem('bashi_v') || '';
    if (!sessionStorage.getItem('bashi_s')) { sessionStorage.setItem('bashi_s', 1); n = +(localStorage.getItem('bashi_n') || 0) + 1; localStorage.setItem('bashi_n', n); if (n > 1) ev('vuelve'); }
    else n = +(localStorage.getItem('bashi_n') || 1);
  } catch (e) { q = /[?&]v=cliente/.test(location.search) ? 'cliente' : /[?&]v=bashi/.test(location.search) ? 'bashi' : ''; }
  window.__quien = q;
  clarity('set', 'visitante', q || 'publico'); clarity('set', 'visita_numero', String(n));
  if (q === 'cliente') { ev('cliente_visita'); clarity('upgrade', 'cliente'); }

  addEventListener('error', function (e) { if (e.message) ev('error_js'); });
  addEventListener('unhandledrejection', function () { ev('error_js'); });
  addEventListener('load', function () { setTimeout(function () { if (/\b(sin-gl|no-gl|no-webgl)\b/.test(h.className)) { ev('sin_webgl'); clarity('set', 'webgl', 'no'); } }, 1500); });
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a,button,[data-ev]'); if (!a) return;
    if (a.dataset.ev) ev(a.dataset.ev);
    if (!a.closest('.opina') && /wa\.me|api\.whatsapp/.test(a.href || '')) ev('clic_whatsapp');
  }, true);

  var seg = 0, caja, vista = 0;
  setInterval(function () { if (d.visibilityState !== 'visible') return; seg += 5; if (seg === 30 || seg === 120 || seg === 300) ev('tiempo_' + seg + 's'); if (seg >= 40) pregunta(); acomoda(); }, 5000);
  addEventListener('scroll', function () { var p = (scrollY + innerHeight) / h.scrollHeight; if (p > .5) { ev('scroll_50'); pregunta(); } if (p > .9) ev('scroll_90'); }, { passive: true });

  /* la pregunta solo sale con ?v=cliente, a media página o a los 40 segundos, una vez por visita */
  function pregunta() {
    if (vista || q !== 'cliente' || !d.body || h.hasAttribute('data-panel') || self !== top) return; vista = 1;
    try { if (sessionStorage.getItem('bashi_op')) return; } catch (e) {}
    var m = D.marca || d.title, wa = function (x) { return 'https://wa.me/573245026518?text=' + encodeURIComponent(x); };
    caja = d.createElement('aside'); caja.className = 'opina'; caja.setAttribute('aria-label', en ? 'Your opinion' : 'Tu opinión sobre la propuesta');
    caja.innerHTML = '<p></p><div><a target="_blank" rel="noopener" data-ev="cliente_me_gusta"></a><a target="_blank" rel="noopener" data-ev="cliente_cambios"></a></div><button type="button">×</button>';
    caja.querySelector('p').textContent = en ? 'What do you think of the site?' : '¿Cómo te parece la página?';
    var a = caja.querySelectorAll('a');
    a[0].textContent = en ? 'I like it' : 'Me gusta'; a[0].href = wa(en ? 'I saw the ' + m + ' site and I like it. What is next?' : 'Vi la página de ' + m + ' y me gustó. ¿Cómo seguimos?');
    a[1].textContent = en ? 'I would change something' : 'Le cambiaría algo'; a[1].href = wa(en ? 'I saw the ' + m + ' site and I would change this: ' : 'Vi la página de ' + m + ' y le cambiaría esto: ');
    if (D.panel) { var l = d.createElement('a'); l.className = 'op-panel'; l.href = D.panel; l.dataset.ev = 'cliente_abre_panel'; l.textContent = en ? 'See how you would edit it' : 'Mira cómo cambias tú los precios'; caja.insertBefore(l, caja.lastChild); }
    var x = caja.lastChild; x.setAttribute('aria-label', en ? 'Close' : 'Cerrar');
    var cierra = function () { caja.classList.remove('ve'); try { sessionStorage.setItem('bashi_op', 1); } catch (e) {} };
    x.onclick = function () { ev('cliente_cierra'); cierra(); };
    a[0].addEventListener('click', cierra); a[1].addEventListener('click', cierra);
    d.body.appendChild(caja); acomoda();
    requestAnimationFrame(function () { requestAnimationFrame(function () { caja.classList.add('ve'); ev('cliente_ve_pregunta'); }); });
  }
  /* si hay una barra fija abajo (carrito, botón), la pregunta se para encima */
  function acomoda() {
    if (!caja || !D.sobre) return; var alto = 0;
    d.querySelectorAll(D.sobre).forEach(function (e) { var r = e.getBoundingClientRect(); if (r.height && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden') alto = Math.max(alto, innerHeight - r.top); });
    caja.style.bottom = (alto ? alto + 10 : 12) + 'px';
  }
  addEventListener('click', function () { setTimeout(acomoda, 60); });

  var css = d.createElement('style');
  css.textContent = '.opina{position:fixed;z-index:95;left:12px;right:12px;bottom:12px;max-width:var(--op-ancho,480px);margin-inline:auto;padding:18px 20px;box-sizing:border-box;background:var(--op-fondo,#fff);color:var(--op-tinta,#111);border:var(--op-borde,0);border-radius:var(--op-radio,0);box-shadow:var(--op-sombra,0 16px 44px rgba(0,0,0,.28));transform:translateY(calc(100% + 40px));visibility:hidden;transition:transform .6s cubic-bezier(.2,.8,.2,1),visibility 0s .6s,bottom .3s}.opina.ve{transform:none;visibility:visible;transition:transform .6s cubic-bezier(.2,.8,.2,1),bottom .3s}.opina p{margin:0 0 14px;padding-right:36px;font:var(--op-letra,600 22px/1.1 inherit);color:inherit;max-width:none;opacity:1}.opina div{display:flex;flex-wrap:wrap;gap:8px}.opina div a{padding:13px 18px;font-weight:700;font-size:15px;line-height:1.1;text-decoration:none;border:1.5px solid currentColor;border-radius:var(--op-boton,0);color:inherit}.opina div a:first-child{background:var(--op-acento,#111);border-color:var(--op-acento,#111);color:var(--op-acento-tinta,#fff)}.opina .op-panel{display:inline-block;margin-top:14px;font-size:15px;color:inherit;text-decoration:underline;text-underline-offset:3px}.opina>button{position:absolute;right:6px;top:6px;width:44px;height:44px;border:0;background:none;color:inherit;font-size:22px;cursor:pointer}@media(prefers-reduced-motion:reduce){.opina{transition:none!important}}';
  (d.head || h).insertBefore(css, d.head ? d.head.firstChild : null);
})();
