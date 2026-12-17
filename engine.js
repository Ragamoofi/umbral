/* UMBRAL — motor del juego.
   La respuesta se normaliza y pasa por PBKDF2-SHA256 (salt por sello). Los primeros 128 bits la verifican;
   los siguientes 48 bits forman la URL del sello siguiente. */
(function () {
  'use strict';

  function norm(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();
  }
  function hexToBytes(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  function bytesToHex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

  function derive(answer, saltHex, iter) {
    var subtle = window.crypto && window.crypto.subtle;
    if (!subtle) return Promise.reject(new Error('nosubtle'));
    return subtle.importKey('raw', new TextEncoder().encode(norm(answer)), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(saltHex), iterations: iter }, k, 256); })
      .then(bytesToHex);
  }

  // ---------- Progreso ----------
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('umbral:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('umbral:' + k, JSON.stringify(v)); } catch (e) {} }
  };

  var body = document.body, d = body.dataset;
  if (!d.chk) return; // página sin cerradura (inicio / final)

  var level = +d.n, total = +d.total, here = location.pathname.split('/').pop();
  var trail = store.get('trail', []);
  if (!trail.some(function (t) { return t.n === level; })) trail.push({ n: level, url: here });
  store.set('trail', trail);
  var started = store.get('t:' + level, null);
  if (!started) { started = Date.now(); store.set('t:' + level, started); }
  var attempts = store.get('a:' + level, 0);

  // ---------- Interfaz ----------
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  var hud = el('div', 'hud', '<a href="../index.html" class="brand">UMBRAL</a><span>Sello ' + level + ' de ' + total + '</span>');
  var pips = el('div', 'pips');
  var TRAMO_START = { 7: 1, 13: 1, 20: 1 }; // separadores visuales entre tramos
  for (var i = 1; i <= total; i++) pips.appendChild(el('i', (i < level ? 'done' : i === level ? 'now' : '') + (TRAMO_START[i] ? ' sep' : '')));
  hud.appendChild(pips);
  body.appendChild(hud);

  var lock = el('form', 'lock');
  lock.setAttribute('autocomplete', 'off');
  lock.innerHTML =
    '<button type="button" class="btn-hint" title="Pistas">?</button>' +
    '<input type="text" name="r" placeholder="Tu respuesta…" aria-label="Respuesta" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="120">' +
    '<button type="submit" class="btn-go">Abrir</button>' +
    '<div class="msg" role="status"></div>';
  body.appendChild(lock);

  var panel = el('aside', 'panel');
  panel.innerHTML = '<h3>Murmullos</h3><p class="sub">No son respuestas. Solo una voz lejana, y tarda en llegar.</p><ol class="hints"></ol>' +
    '<h3>Tu mapa</h3><div class="map"></div><button type="button" class="copy">Copiar enlace de este sello</button><button type="button" class="close">Cerrar</button>';
  body.appendChild(panel);

  var input = lock.querySelector('input'), msg = lock.querySelector('.msg'), go = lock.querySelector('.btn-go');

  // Pistas (base64 en data-hints) con desbloqueo temporal
  var hints = [];
  try { hints = JSON.parse(decodeURIComponent(escape(atob(d.hints || 'W10=')))); } catch (e) {}
  var waits = [300, 900]; // 5 y 15 min: las pistas son murmullos, no atajos
  var ol = panel.querySelector('.hints');
  function renderHints() {
    ol.innerHTML = '';
    var elapsed = (Date.now() - started) / 1000;
    hints.forEach(function (h, i) {
      var left = Math.ceil((waits[i] || 300) - elapsed);
      var li = el('li', left > 0 ? 'locked' : '');
      li.textContent = left > 0 ? 'Murmullo ' + (i + 1) + ' · llegará en ' + (left > 60 ? Math.ceil(left / 60) + ' min' : left + ' s') : 'Murmullo ' + (i + 1) + '. ' + h;
      ol.appendChild(li);
    });
  }
  renderHints(); setInterval(renderHints, 1000);

  var mp = panel.querySelector('.map');
  for (var n = 1; n <= total; n++) {
    var seen = trail.filter(function (t) { return t.n === n; })[0], tier = n > 12 ? ' t3' : n > 6 ? ' t2' : '';
    var cell = seen ? el('a', n === level ? 'cur' : '', String(n)) : el('span', tier.trim(), String(n));
    if (seen) cell.href = seen.url;
    mp.appendChild(cell);
  }

  lock.querySelector('.btn-hint').onclick = function () { panel.classList.toggle('open'); };
  panel.querySelector('.close').onclick = function () { panel.classList.remove('open'); };
  panel.querySelector('.copy').onclick = function () {
    var b = this, u = location.href.split('#')[0];
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = '¡Copiado!'; }, function () { b.textContent = u; });
  };

  function say(t, cls) { msg.textContent = t; msg.className = 'msg show ' + (cls || ''); }

  var busy = false;
  lock.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (busy) return;
    var v = input.value;
    if (!norm(v)) { say('La cerradura espera algo…'); return; }
    busy = true; go.disabled = true; say('La cerradura piensa…');
    derive(v, d.salt, +d.iter).then(function (hex) {
      busy = false; go.disabled = false;
      var right = hex.slice(0, 32) === d.chk;
      var wait = store.get('cool:' + level, 0) - Date.now();
      if (!right && wait > 0) { say('La cerradura descansa… ' + Math.ceil(wait / 1000) + ' s', 'bad'); return; } // la respuesta correcta nunca se castiga
      if (right) {
        body.classList.add('opened');
        say('El sello cede.', 'ok');
        body.appendChild(el('div', 'flash'));
        store.set('max', Math.max(store.get('max', 0), level));
        var next = hex.slice(32, 44) + '.html';
        setTimeout(function () { location.href = next; }, 1500);
      } else {
        attempts++; store.set('a:' + level, attempts);
        if (attempts % 5 === 0) store.set('cool:' + level, Date.now() + 20000); // cada 5 fallos, 20 s de espera
        lock.classList.remove('shake'); void lock.offsetWidth; lock.classList.add('shake');
        var frases = ['No. La cerradura no se mueve.', 'Cerca… o quizá no.', 'Ese no es el camino.', 'Silencio. Prueba otra cosa.'];
        say(frases[attempts % frases.length] + ' (intentos: ' + attempts + ')', 'bad');
        input.select();
      }
    }, function () {
      busy = false; go.disabled = false;
      say('Este navegador no puede abrir la cerradura. Usa https o localhost.', 'bad');
    });
  });

  setTimeout(function () { input.focus({ preventScroll: true }); }, 50);
})();
