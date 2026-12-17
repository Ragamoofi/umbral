/* UMBRAL — ambiente: motas de luz que suben lentamente. Decorativo; respeta reduced-motion y pausa si la pestaña no se ve. */
(function () {
  'use strict';
  var c = document.createElement('canvas'); c.id = 'amb'; c.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(c, document.body.firstChild);
  var x = c.getContext('2d'), W, H, dpr, motes = [], N = 46, raf = 0;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function color() { return (getComputedStyle(document.body).getPropertyValue('--gold2') || '#ffd98a').trim(); }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function mote(init) {
    return { x: Math.random() * W, y: init ? Math.random() * H : H + 10, r: .5 + Math.random() * 1.4, v: .08 + Math.random() * .22, d: Math.random() * 6.28, a: .15 + Math.random() * .45 };
  }
  function frame(t) {
    x.clearRect(0, 0, W, H); x.fillStyle = col;
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.y -= m.v; m.x += Math.sin(t / 2500 + m.d) * .18;
      if (m.y < -10) motes[i] = m = mote(false);
      x.globalAlpha = m.a * (.6 + .4 * Math.sin(t / 900 + m.d));
      x.beginPath(); x.arc(m.x, m.y, m.r, 0, 6.283); x.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  var col = color();
  resize(); for (var i = 0; i < N; i++) motes.push(mote(true));
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (document.hidden) cancelAnimationFrame(raf); else if (!still) raf = requestAnimationFrame(frame); });
  if (still) { frame(0); cancelAnimationFrame(raf); } else raf = requestAnimationFrame(frame);
})();
