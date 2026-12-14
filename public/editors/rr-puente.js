/*
 * Puente entre RR Imagen / RR Motion y el Content Hub.
 *
 * Santiago, 2026-12-14: «que todo lo que se edite ahí sea muy fácil de volver a
 * llevar al Content Hub y muy fácil de pasar al Drive».
 *
 * Qué hace, sin tocar el código de los editores:
 * 1. Lee de la dirección la pieza que se está editando (?pieza, ?cliente,
 *    ?titulo, ?drive) y muestra una barra flotante con su nombre y la vuelta.
 * 2. Cuando el editor exporta (descarga un archivo), lo detecta y ofrece
 *    subirlo a la pieza como versión nueva o abrir la carpeta del cliente en
 *    Drive. La descarga sigue pasando igual: el archivo queda en el equipo.
 * 3. También se puede soltar o elegir cualquier archivo en la barra.
 *
 * Se carga ANTES del módulo del editor, para registrar los archivos que el
 * editor crea con URL.createObjectURL. No se usa fetch sobre blob:, porque la
 * política de seguridad del hub no lo permite (connect-src 'self').
 */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var pieza = (q.get('pieza') || '').slice(0, 64);
  var cliente = (q.get('cliente') || '').replace(/[^a-z0-9-]/gi, '').slice(0, 60);
  var titulo = (q.get('titulo') || '').slice(0, 120);
  var drive = (q.get('drive') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  var esVideo = /rr-motion/.test(location.pathname);
  var editor = esVideo ? 'RR Motion' : 'RR Imagen';
  var MAX_SUBIDA = 4 * 1024 * 1024; // el servidor recibe hasta ~4,5 MB por petición
  var SUBIBLES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf'];
  var volver = pieza && cliente ? '/' + cliente + '/ideas/' + encodeURIComponent(pieza) : (cliente ? '/' + cliente + '/herramientas' : '/');
  var carpeta = drive ? 'https://drive.google.com/drive/folders/' + drive : '';

  // 1. Registro de lo que el editor exporta.
  var blobs = new Map();
  var crear = URL.createObjectURL;
  URL.createObjectURL = function (obj) {
    var u = crear.call(URL, obj);
    try { if (obj instanceof Blob && obj.size > 0) blobs.set(u, obj); } catch (e) { /* nada */ }
    return u;
  };
  var vistos = new Set();
  function detectar(a) {
    try {
      if (!a || !a.download || !a.href || a.href.indexOf('blob:') !== 0 || vistos.has(a.href)) return;
      var b = blobs.get(a.href);
      if (!b) return;
      vistos.add(a.href);
      var f = new File([b], a.download, { type: b.type || tipoPorNombre(a.download) });
      setTimeout(function () { ofrecer(f); }, 150);
    } catch (e) { /* nada */ }
  }
  var clicOriginal = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { detectar(this); return clicOriginal.apply(this, arguments); };
  document.addEventListener('click', function (e) { var a = e.target && e.target.closest ? e.target.closest('a[download]') : null; detectar(a); }, true);

  function tipoPorNombre(n) {
    var ext = (n.split('.').pop() || '').toLowerCase();
    return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }[ext] || '';
  }

  // 2. La barra.
  var css = '' +
    '.rrp{position:fixed;left:16px;bottom:16px;z-index:2147483000;font:14px/1.4 "Space Grotesk",system-ui,sans-serif;color:#fffff3}' +
    '.rrp *{box-sizing:border-box}' +
    '.rrp-pill{display:flex;align-items:center;gap:.55rem;max-width:min(92vw,420px);padding:.45rem .9rem .45rem .45rem;border:1px solid #ffffff2e;border-radius:999px;background:#140b12f0;color:#fffff3;font:inherit;backdrop-filter:blur(12px);box-shadow:0 14px 40px -12px #000;cursor:pointer;transition:transform .25s cubic-bezier(.22,1,.36,1),border-color .2s}' +
    '.rrp-pill:hover{transform:translateY(-2px);border-color:#be076d}' +
    '.rrp-logo{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;font-weight:800;font-size:12px;background:linear-gradient(135deg,#be076d,#973d8f);color:#fffff3}' +
    '.rrp-pill b{white-space:nowrap}.rrp-pill span.t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fffff3c7}' +
    '.rrp-panel{position:absolute;left:0;bottom:calc(100% + 10px);width:min(92vw,380px);padding:1rem;border:1px solid #ffffff2e;border-radius:18px;background:#140b12f7;backdrop-filter:blur(14px);box-shadow:0 30px 70px -20px #000;transform-origin:bottom left;animation:rrpIn .3s cubic-bezier(.22,1,.36,1) both}' +
    '.rrp-panel[hidden]{display:none}' +
    '@keyframes rrpIn{from{opacity:0;transform:translateY(10px) scale(.97)}}' +
    '.rrp h3{margin:0 0 .15rem;font-size:1.05rem;letter-spacing:-.02em}.rrp p{margin:.2rem 0;color:#fffff3c2;font-size:.85rem}' +
    '.rrp-acc{display:grid;gap:.5rem;margin-top:.8rem}' +
    '.rrp a.rrp-b,.rrp button.rrp-b{display:flex;align-items:center;justify-content:center;gap:.4rem;min-height:42px;padding:.5rem .9rem;border-radius:12px;border:1px solid #ffffff33;background:#ffffff0f;color:#fffff3;font:600 .9rem "Space Grotesk",system-ui,sans-serif;text-decoration:none;cursor:pointer;transition:background .2s,transform .2s}' +
    '.rrp .rrp-b:hover{background:#ffffff1f;transform:translateY(-1px)}' +
    '.rrp .rrp-p{border:0;background:#ded116;color:#070001}.rrp .rrp-p:hover{background:#eadf3a}' +
    '.rrp-drop{display:grid;place-items:center;gap:.2rem;min-height:92px;padding:.8rem;border:1.5px dashed #ffffff47;border-radius:14px;text-align:center;color:#fffff3c7;cursor:pointer;transition:border-color .2s,background .2s}' +
    '.rrp-drop.on,.rrp-drop:hover{border-color:#ded116;background:#ded11612;color:#fffff3}' +
    '.rrp select{width:100%;min-height:38px;padding:.3rem .6rem;border-radius:10px;border:1px solid #ffffff33;background:#1d1219;color:#fffff3;font:inherit}' +
    '.rrp-estado{min-height:1.2em;margin-top:.6rem;font-size:.85rem}.rrp-estado.ok{color:#7be0a8}.rrp-estado.err{color:#ff8fb8}' +
    '.rrp-toast{position:fixed;left:50%;bottom:20px;z-index:2147483001;width:min(94vw,460px);transform:translateX(-50%);padding:1rem;border:1px solid #be076d;border-radius:18px;background:#140b12fa;box-shadow:0 30px 70px -20px #000,0 0 0 4px #be076d22;color:#fffff3;font:14px/1.4 "Space Grotesk",system-ui,sans-serif;animation:rrpT .4s cubic-bezier(.34,1.56,.64,1) both}' +
    '@keyframes rrpT{from{opacity:0;transform:translate(-50%,16px) scale(.96)}}' +
    '.rrp-toast .fila{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.7rem}.rrp-toast .rrp-b{flex:1}' +
    '@media (prefers-reduced-motion:reduce){.rrp-panel,.rrp-toast{animation:none}.rrp-pill,.rrp .rrp-b{transition:none}}';

  function el(tag, attrs, hijos) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (hijos || []).forEach(function (h) { if (h) n.appendChild(h); });
    return n;
  }

  var estado, etapaSel, panel;
  function decir(txt, tipo) { if (!estado) return; estado.textContent = txt; estado.className = 'rrp-estado' + (tipo ? ' ' + tipo : ''); }

  function montar() {
    document.head.appendChild(el('style', { text: css }));
    var raiz = el('div', { class: 'rrp', role: 'region', 'aria-label': 'Content Hub' });
    estado = el('p', { class: 'rrp-estado', 'aria-live': 'polite' });
    etapaSel = el('select', { 'aria-label': 'Dónde queda en la pieza' });
    [['edit_v1', 'Edición v1'], ['edit_v2', 'Edición v2'], ['edit_final', 'Edición final'], ['raw', 'Contenido crudo'], ['reference_brief', 'Referencia']]
      .forEach(function (o) { etapaSel.appendChild(el('option', { value: o[0], text: o[1] })); });
    var entrada = el('input', { type: 'file', accept: esVideo ? 'video/*,image/*' : 'image/*,application/pdf', hidden: '' });
    entrada.addEventListener('change', function () { if (entrada.files && entrada.files[0]) manejar(entrada.files[0]); entrada.value = ''; });
    var drop = el('div', { class: 'rrp-drop', tabindex: '0', role: 'button' }, [
      el('strong', { text: pieza ? 'Suelta aquí lo que exportaste' : 'Abre el editor desde una pieza' }),
      el('span', { text: pieza ? 'o toca para elegir el archivo' : 'así lo que exportes vuelve solo a esa pieza' }),
    ]);
    if (pieza) {
      drop.addEventListener('click', function () { entrada.click(); });
      drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); entrada.click(); } });
      ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.add('on'); }); });
      ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove('on'); }); });
      drop.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) manejar(f); });
    }
    panel = el('div', { class: 'rrp-panel', hidden: '' }, [
      el('h3', { text: pieza ? 'Llevar tu trabajo a la pieza' : editor + ' · Content Hub' }),
      el('p', { text: titulo ? '«' + titulo + '»' : 'Exporta en el editor y aquí decides a dónde va.' }),
      el('div', { class: 'rrp-acc' }, [
        pieza ? etapaSel : null,
        drop,
        entrada,
        carpeta ? el('a', { class: 'rrp-b', href: carpeta, target: '_blank', rel: 'noopener', text: '📁 Abrir la carpeta del cliente en Drive' }) : null,
        el('a', { class: 'rrp-b rrp-p', href: volver, text: pieza ? '↩ Volver a la pieza' : '↩ Volver al Content Hub' }),
      ]),
      estado,
    ]);
    var pill = el('button', { class: 'rrp-pill', type: 'button', 'aria-expanded': 'false' }, [
      el('span', { class: 'rrp-logo', text: 'RR' }),
      el('b', { text: pieza ? 'Editando para' : 'Content Hub' }),
      el('span', { class: 't', text: titulo || editor }),
    ]);
    pill.addEventListener('click', function () { var abrir = panel.hidden; panel.hidden = !abrir; pill.setAttribute('aria-expanded', String(abrir)); });
    raiz.appendChild(panel);
    raiz.appendChild(pill);
    document.body.appendChild(raiz);
  }

  function abrirPanel() { if (panel && panel.hidden) { panel.hidden = false; } }

  var toast;
  function ofrecer(f) {
    if (toast) toast.remove();
    var puedeSubir = pieza && SUBIBLES.indexOf(f.type) !== -1 && f.size <= MAX_SUBIDA;
    var nota = !pieza ? 'Se descargó en tu equipo. Ábrelo desde una pieza la próxima vez para que vuelva solo.'
      : puedeSubir ? 'Se descargó en tu equipo. ¿Lo dejo también como versión nueva de la pieza?'
      : (f.type.indexOf('video/') === 0 || f.size > MAX_SUBIDA) ? 'Se descargó en tu equipo. Los videos y archivos grandes van al Drive del cliente.'
      : 'Se descargó en tu equipo.';
    toast = el('div', { class: 'rrp-toast', role: 'dialog', 'aria-label': 'Exportación lista' }, [
      el('strong', { text: 'Exportaste «' + f.name + '»' }),
      el('p', { text: nota }),
      el('div', { class: 'fila' }, [
        puedeSubir ? el('button', { class: 'rrp-b rrp-p', type: 'button', text: 'Subir a la pieza', onclick: function () { toast.remove(); abrirPanel(); subir(f); } }) : null,
        carpeta ? el('a', { class: 'rrp-b', href: carpeta, target: '_blank', rel: 'noopener', text: '📁 Abrir Drive' }) : null,
        el('button', { class: 'rrp-b', type: 'button', text: 'Ahora no', onclick: function () { toast.remove(); } }),
      ]),
    ]);
    document.body.appendChild(toast);
  }

  function manejar(f) {
    if (f.type.indexOf('video/') === 0 || f.size > MAX_SUBIDA) {
      decir(carpeta ? 'Este archivo es grande: súbelo a la carpeta del cliente en Drive.' : 'Este archivo es grande para subirlo aquí. Guárdalo en el Drive del cliente.', 'err');
      if (carpeta) window.open(carpeta, '_blank', 'noopener');
      return;
    }
    if (SUBIBLES.indexOf(f.type) === -1) { decir('Ese tipo de archivo no se puede subir a la pieza. Usa PNG, JPG, WEBP o PDF.', 'err'); return; }
    subir(f);
  }

  function subir(f) {
    decir('Subiendo «' + f.name + '»…');
    var lector = new FileReader();
    lector.onerror = function () { decir('No se pudo leer el archivo.', 'err'); };
    lector.onload = function () {
      var datos = String(lector.result || '');
      var bytes = datos.slice(datos.indexOf(',') + 1);
      var fecha = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
      fetch('/api/subir', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectSlug: cliente, ideaId: pieza, stage: etapaSel ? etapaSel.value : 'edit_v1', fileName: f.name, mimeType: f.type, versionLabel: editor + ' · ' + fecha, bytes: bytes }),
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (c) { return { ok: r.ok, status: r.status, c: c }; });
      }).then(function (res) {
        if (res.ok) { decir('Listo: quedó en la pieza como versión nueva. Toca «Volver a la pieza» para verla.', 'ok'); return; }
        if (res.status === 401 || res.status === 403) { decir('Entra con tu código en el Content Hub para poder subir. ' + ((res.c && res.c.error) || ''), 'err'); return; }
        decir((res.c && res.c.error) || ('No se pudo subir (' + res.status + ').'), 'err');
      }).catch(function () { decir('Sin conexión con el Content Hub. Intenta de nuevo.', 'err'); });
    };
    lector.readAsDataURL(f);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
