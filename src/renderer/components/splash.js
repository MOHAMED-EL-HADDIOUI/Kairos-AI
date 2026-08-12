(function () {
  'use strict';

  const MIN_MS = 2000;
  const started = performance.now();
  let done = false;

  function hide() {
    if (done) return;
    done = true;
    const el = document.getElementById('splash-screen');
    if (!el) return;
    const wait = Math.max(0, MIN_MS - (performance.now() - started));
    setTimeout(() => {
      el.classList.add('splash-leaving');
      setTimeout(() => el.remove(), 800);
    }, wait);
  }

  function injectParticles() {
    const screen = document.getElementById('splash-screen');
    if (!screen) return;
    const palette = ['', '', '', ' p2', ' p3', ' p2'];
    for (let i = 0; i < 6; i++) {
      const dot = document.createElement('span');
      dot.className = 'sp-particle' + palette[i % palette.length];
      dot.style.left = (8 + Math.random() * 84).toFixed(1) + '%';
      dot.style.top = (30 + Math.random() * 55).toFixed(1) + '%';
      dot.style.setProperty('--sp-drift', (Math.random() * 90 - 45).toFixed(1) + 'px');
      dot.style.animationDuration = (2.6 + Math.random() * 2.4).toFixed(2) + 's';
      dot.style.animationDelay = (Math.random() * 1.6).toFixed(2) + 's';
      screen.appendChild(dot);
    }
  }

  injectParticles();

  // Safety net: never leave the splash up if the app fails to report ready.
  window.addEventListener('load', () => {
    setTimeout(hide, 1200);
  });

  window.KairosSplash = { hide };
})();