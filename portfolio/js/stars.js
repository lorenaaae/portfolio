// js/stars.js
(function (global) {
  const canvas = document.getElementById('stars');

  // 页面没有 #stars（比如 about.html）时，导出空对象避免任何调用报错
  if (!canvas) {
    global.Stars = { setOpacity: () => {}, fadeTo: () => () => {} };
    return;
  }

  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, stars = [], rafId = null;

  function resize() {
    W = canvas.width = innerWidth;
    H = canvas.height = innerHeight;
    initStars();
  }

  function initStars() {
    const count = Math.max(120, Math.floor((W * H) / 12000)); // 密度
    stars = new Array(count).fill(0).map(() => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.6 + 0.2,
      a: Math.random() * 0.8 + 0.2,
      tw: Math.random() * 3 + 1.5
    }));
  }

  function frame(ts) {
    ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      const alpha = s.a * (0.65 + 0.35 * Math.sin(ts / 1000 * s.tw + s.x));
      ctx.globalAlpha = Math.min(1, Math.max(0.05, alpha));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(frame);
  }

  addEventListener('resize', resize, { passive: true });
  resize();
  rafId = requestAnimationFrame(frame);

  // —— 透明度：用 CSS 变量，避免直接写样式导致异常 —— //
  function clamp01(v) { v = Number(v); return Number.isFinite(v) ? (v < 0 ? 0 : v > 1 ? 1 : v) : 0; }
  function setVarOpacity(v) {
    const o = clamp01(v);
    try { document.documentElement.style.setProperty('--stars-opacity', String(o)); } catch {}
    try { canvas.style.opacity = String(o); } catch {} // 兼容性同步（失败也不影响）
    return o;
  }
  function fadeTo(target = 0, ms = 800) {
    target = clamp01(target);
    const start = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stars-opacity')) || 1;
    const Hlp = global.Helpers;
    if (!Hlp || typeof Hlp.tween !== 'function') { setVarOpacity(target); return () => {}; }
    return Hlp.tween(ms, (e) => setVarOpacity(start + (target - start) * e));
  }

  global.Stars = { setOpacity: setVarOpacity, fadeTo };
})(window);
