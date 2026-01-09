// js/main.js —— 首页/关于页初始化 + “立即进入 Intro 并跳转”封装 + 全屏点击推进
// ==== 颜色 tween：把 CSS 变量 --c1/--c2/--c3 丝滑插值到目标色 ====
// 用 performance.now()，不依赖 Date.now()（沙箱/节流更稳）
(function(){
  if (window.__tweenVarsGradient) return; // 防重复注册

  function parseColor(c){
    c = String(c).trim();
    // #RGB / #RRGGBB
    if (c[0] === '#'){
      const s = c.slice(1);
      if (s.length === 3) {
        return s.split('').map(x => parseInt(x + x, 16));
      } else {
        return [0,1,2].map(i => parseInt(s.slice(i*2, i*2+2), 16));
      }
    }
    // rgb(a)()
    const m = c.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (m) return [ +m[1], +m[2], +m[3] ];
    // fallback：默认白
    return [255,255,255];
  }

  function toHex([r,g,b]){
    const h = (n)=> Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2,'0');
    return `#${h(r)}${h(g)}${h(b)}`;
  }

  function lerp(a,b,t){ return a + (b - a) * t; }

  window.__tweenVarsGradient = function(fromColors, toColors, duration = 900, onDone){
    const root = document.documentElement;
    const F = fromColors.map(parseColor);
    const T = toColors.map(parseColor);
    const t0 = performance.now();

    function frame(now){
      const p = Math.min(1, (now - t0) / duration);
      const mix = (i)=> [
        lerp(F[i][0], T[i][0], p),
        lerp(F[i][1], T[i][1], p),
        lerp(F[i][2], T[i][2], p),
      ];
      const c1 = toHex(mix(0)), c2 = toHex(mix(1)), c3 = toHex(mix(2));
      root.style.setProperty('--c1', c1);
      root.style.setProperty('--c2', c2);
      root.style.setProperty('--c3', c3);

      if (p < 1) requestAnimationFrame(frame);
      else if (typeof onDone === 'function') onDone();
    }
    requestAnimationFrame(frame);
  };
})();

(() => {
  /* ========= 粉色流动背景：可复用的小引擎 =========
    用法：const handle = makeBlobsLayer(bgEl, { base:'#EDC1D1', blob:'#D07087' });
          handle.updatePalette({ base:'#xxxxxx', blob:'#yyyyyy' }); // 以后可平滑换色
          handle.destroy(); // 关闭/切页时清理
  */
// 统一的“椭圆软团背景”小引擎（复用或创建一个 <canvas class="...">）
  // 可同时用在两层：{className:'blobs-layer'} 与 {className:'blobs'}
// === 椭圆软团背景引擎（单 <canvas class="blobs-layer">）===
// - 更柔和边缘：每个椭圆用径向渐变画，边缘自然过渡
  // - recolorSmooth(palette, ms)：在 ms 毫秒内把颜色丝滑过渡到新调色板
  // 统一的“椭圆软团背景”引擎（纯色椭圆 + 模糊滤镜版）
// ===== 椭圆流动背景（两层画布 + 椭圆径向渐变 + 柔焦面纱）=====
// 只负责在纯色背景上画“纯色椭圆”，并在首次得到真实尺寸时打散到全画布
  function makeBlobsLayer(container, opts = {}) {
    // 画布（复用）
    let cvs = container.querySelector('canvas.blobs-layer');
    if (!cvs) {
      cvs = document.createElement('canvas');
      cvs.className = 'blobs-layer';
      container.appendChild(cvs);
    }
    const ctx = cvs.getContext('2d');

    // 尺寸+DPR
    const DPR = Math.min(2, opts.dpi || window.devicePixelRatio || 1);
    let W = 1, H = 1, gotRealSize = false;

    const fit = () => {
      const r = container.getBoundingClientRect();
      W = Math.max(1, r.width  | 0);
      H = Math.max(1, r.height | 0);
      cvs.width  = (W * DPR) | 0;
      cvs.height = (H * DPR) | 0;
      cvs.style.width  = W + 'px';
      cvs.style.height = H + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

      // 第一次拿到“正常尺寸”时，把所有椭圆随机分布到整张画布
      if (!gotRealSize && W > 30 && H > 30) {
        scatterAll();
        gotRealSize = true;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(container);

    // 参数（保留你传入的 pal，只用纯色椭圆）
    let colorList = (opts.colors && opts.colors.length ? opts.colors : ['#D07087']);
    const COUNT  = Math.max(8,  opts.count  ?? 28);
    const sMin   = (opts.size?.[0] ?? 160);
    const sMax   = (opts.size?.[1] ?? 380);
    const vMin   = (opts.speed?.[0] ?? 0.08);
    const vMax   = (opts.speed?.[1] ?? 0.26);
    const wobble = opts.wobble ?? 0.007;

    const rnd  = (a,b)=> a + Math.random()*(b-a);
    const pick = arr => arr[(Math.random()*arr.length)|0];
    const TAU  = Math.PI * 2;

    // 初始化一批 blob（坐标稍后会打散）
    const blobs = Array.from({length: COUNT}, () => {
      const rx  = rnd(sMin, sMax);
      const ry  = rnd(sMin*0.6, sMax*0.9);
      const ang = Math.random()*TAU;
      const spd = rnd(vMin, vMax);
      return {
        x: 0, y: 0,
        rx, ry,
        rot: Math.random()*TAU,
        vx: Math.cos(ang)*spd,
        vy: Math.sin(ang)*spd,
        hue: pick(colorList),
        a: Math.random()*TAU,
        k: rnd(0.92, 1.08)
      };
    });

    function scatterAll() {
      // 随机把所有椭圆分布到整张画布，并打散运动方向
      for (const b of blobs) {
        b.x = rnd(0, W);
        b.y = rnd(0, H);
        const ang = Math.random()*TAU, spd = rnd(vMin, vMax);
        b.vx = Math.cos(ang)*spd;
        b.vy = Math.sin(ang)*spd;
      }
    }

    // 动画：不改混合模式、不叠加高光；只清空再画纯色椭圆
    let raf = 0, run = true, t = 0;
    function step(){
      if (!run) return;
      t += 1;

      ctx.clearRect(0,0,W,H);             // 透明画布，底色交给 CSS 设置
      ctx.globalCompositeOperation = 'source-over';

      for (const b of blobs){
        // 漂移 + 微扰
        b.x += b.vx; b.y += b.vy;
        b.vx += (Math.random()-0.5)*0.002;
        b.vy += (Math.random()-0.5)*0.002;

        // 出界环绕
        const R = Math.max(b.rx, b.ry);
        if (b.x < -R) b.x = W + R;
        if (b.x > W + R) b.x = -R;
        if (b.y < -R) b.y = H + R;
        if (b.y > H + R) b.y = -R;

        // 呼吸形变（保持纯色）
        const s  = 1 + Math.sin(t*wobble + b.a)*0.08;
        const rx = b.rx * s;
        const ry = b.ry * (2 - s) * b.k;

        ctx.fillStyle = b.hue;            // 纯色
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, rx, ry, b.rot, 0, TAU);
        ctx.fill();
      }
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);

    // 控制器
    return {
      recolor(next){                       // 只换椭圆颜色
        if (!next || !next.length) return;
        colorList = next.slice();
        for (const b of blobs) b.hue = pick(colorList);
      },
      resize: fit,
      scatter: scatterAll,                 // 手动打散
      stop(){ run = false; cancelAnimationFrame(raf); ro.disconnect(); },
      canvas: cvs
    };
  }

  function initCursorTrail(){
    // 如果系统要求减少动效，直接退出（你也可以注释掉以强制开启）
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // 创建或复用容器
    let layer = document.getElementById('cursor-trail');
    if (!layer){
      layer = document.createElement('div');
      layer.id = 'cursor-trail';
      document.body.appendChild(layer);
    }

    // 粒子池（复用提升性能）
    const POOL = 140;      // 越大越密
    const DURATION = 800;  // 每个粒子动画时长 ms
    const SPREAD = 14;     // 围绕鼠标的散射半径
    const EMIT_MAX = 3;    // 每帧最多发几个
    const particles = [];
    let head = 0;

    for (let i=0; i<POOL; i++){
      const sp = document.createElement('span');
      sp.className = 'sparkle';
      layer.appendChild(sp);
      particles.push(sp);
    }

    const path = [];      // 记录最近坐标做插值
    const PATH_MAX = 6;
    let ticking = false;
    let lastX = -9999, lastY = -9999;

    function spawn(x, y, strength = 1){
      const n = Math.max(1, Math.min(EMIT_MAX, Math.round(strength * EMIT_MAX)));
      for (let i=0; i<n; i++){
        const sp = particles[head]; head = (head + 1) % POOL;

        // 随机偏移 / 旋转 / 大小
        const ang = Math.random() * Math.PI * 2;
        const r   = Math.random() * SPREAD;
        const dx  = Math.cos(ang) * r;
        const dy  = Math.sin(ang) * r;
        const rot = (Math.random() * 60 - 30).toFixed(1); // -30°~30°
        const sz  = (Math.random() * 6 + 6).toFixed(1);   // 6~12px

        sp.style.setProperty('--dx', dx.toFixed(1) + 'px');
        sp.style.setProperty('--dy', dy.toFixed(1) + 'px');
        sp.style.setProperty('--rot', rot + 'deg');
        sp.style.setProperty('--s',   sz + 'px');

        sp.style.left = x + 'px';
        sp.style.top  = y + 'px';

        // 重置动画时间线
        sp.style.animation = 'none';
        // 强制重排（仅这一行用来重置）
        // eslint-disable-next-line no-unused-expressions
        sp.offsetHeight;
        sp.style.animation = `sparkle-pop ${DURATION}ms ease-out both`;
      }
    }

    function raf(){
      ticking = false;
      for (let i=1; i<path.length; i++){
        const a = path[i-1], b = path[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const steps = Math.max(1, Math.min(6, Math.round(dist / 14)));
        for (let s=0; s<steps; s++){
          const t = s / steps;
          spawn(a.x + dx * t, a.y + dy * t, dist / 18);
        }
      }
      path.length = 0;
    }

    function onMove(x, y){
      lastX = x; lastY = y;
      path.push({ x, y });
      if (path.length > PATH_MAX) path.shift();
      if (!ticking){ ticking = true; requestAnimationFrame(raf); }
    }

    // 监听指针移动
    window.addEventListener('pointermove', (e)=> onMove(e.clientX, e.clientY), { passive:true });
    window.addEventListener('touchmove', (e)=> {
      const t = e.touches && e.touches[0]; if (!t) return;
      onMove(t.clientX, t.clientY);
    }, { passive:true });

    // 离开页面防止“回来的时候一下吐出来一串”
    window.addEventListener('mouseleave', () => { path.length = 0; }, { passive:true });

    // ✅ 给你一个保险：初始化时点一粒，证明层真的在
    spawn(window.innerWidth/2, window.innerHeight/2, 1.2);
  }

  // DOM 就绪后调用一次（保证 layer 挂到了 body）
  document.addEventListener('DOMContentLoaded', () => {
    try { initCursorTrail(); } catch (e) { console.warn('cursor trail init fail', e); }
  });

  // 防重复初始化（脚本被多次引入时只跑一次）
  if (window.__PORTFOLIO_MAIN_INIT__) return;
  window.__PORTFOLIO_MAIN_INIT__ = true;

  document.addEventListener('DOMContentLoaded', () => {
    const isIndex = !!document.getElementById('home'); // index.html
    const isAbout = !!document.getElementById('about') || /about\.html(\?|#|$)/.test(location.pathname); // about.html
    if (isIndex) initIndexPage();
    if (isAbout) initAboutPage();
  });

  /* -------------------------------- 首页：夜 -> 白（3s） -> 穿云上滑并跳转（2.5s） -------------------------------- */
  function initIndexPage() {
    const body     = document.body;
    const title    = document.getElementById('title');
    const enterBtn = document.getElementById('enter-btn');  // “探索”
    const nextBtn  = document.getElementById('next-btn');   // “进入正式介绍”（建议 <a id="next-btn" href="about.html">）

    // 有些布局把 #intro 透明铺满，默认禁用点击，激活时再接收
    const introSection = document.getElementById('intro');
    if (introSection) introSection.style.pointerEvents = 'none';

    // 调色板与时长
    const P = {
      night: ['#010512', '#07122a', '#000814'],
      day:   ['#a0b9d3', '#cde5f8', '#fcd2b6'],
      intro: ['#f3d9c6', '#98adc1', '#a0b9d2']
    };
    const DUR = { nightToDay: 3000, dayToIntro: 2500 };

    // —— 状态（放闭包内，避免“无法重新声明块级变量”）——
    let phase = 0;            // 0=夜, 1=白（白->Intro 由触发器负责）
    let animating = false;    // 背景正在补间
    let cancelTween = null;   // 当前背景补间的取消器

    // 背景工具
    setGradient(P.night); // 初始化夜色
    function setGradient(cols) {
      const root = document.documentElement;
      root.style.setProperty('--c1', cols[0]);
      root.style.setProperty('--c2', cols[1]);
      root.style.setProperty('--c3', cols[2]);
    }
    function tweenGradient(from, to, ms, done) {
      // 依赖 helpers.js 的 Helpers.tween / Helpers.lerpColorHsl；若缺失则直接跳到终态
      const H = window.Helpers;
      if (!H || typeof H.tween !== 'function' || typeof H.lerpColorHsl !== 'function') {
        setGradient(to); if (typeof done === 'function') done(); return () => {};
      }
      let canceled = false;
      const canceller = H.tween(ms, (e) => {
        if (canceled) return;
        setGradient([
          H.lerpColorHsl(from[0], to[0], e),
          H.lerpColorHsl(from[1], to[1], e),
          H.lerpColorHsl(from[2], to[2], e),
        ]);
      }, () => {
        if (!canceled && typeof done === 'function') done();
      });
      return () => { canceled = true; try { typeof canceller === 'function' && canceller(); } catch {} };
    }

    // 白天 -> Intro：叠层上滑（2.5s）
    function slideDayToIntro(forward = true, done) {
      const stack = document.getElementById('bg-stack');
      if (!stack) { if (done) done(); return; }
      stack.classList.add('active');
      stack.style.transform = forward ? 'translateY(0)' : 'translateY(-100vh)';
      body.classList.add('intro-animating');
      requestAnimationFrame(() => {
        stack.style.transform = forward ? 'translateY(-100vh)' : 'translateY(0)';
      });
      setTimeout(() => {
        body.classList.remove('intro-animating');
        stack.classList.remove('active');
        stack.style.transform = 'translateY(0)';
        if (done) done();
      }, DUR.dayToIntro);
    }

    // —— 夜 <-> 白：3s 渐变；云在夜->白“渐显”；星空容错淡入淡出 —— //
    function goToPhase(target) {
      target = Math.max(0, Math.min(1, target));
      if (target === phase && !animating) return;

      // 取消未完成的背景补间
      if (typeof cancelTween === 'function') { try { cancelTween(); } catch {} cancelTween = null; }
      animating = true;

      // 当前三段色作为 from
      const cs = getComputedStyle(document.documentElement);
      const from = [
        cs.getPropertyValue('--c1').trim(),
        cs.getPropertyValue('--c2').trim(),
        cs.getPropertyValue('--c3').trim()
      ];
      const to = (target === 0) ? P.night : P.day;

      // 切 daytime（夜->白触发 #clouds 的 opacity: 3s 渐显；并清理 intro 态）
      if (target === 1) {
        body.classList.add('daytime');
        body.classList.remove('intro-phase', 'intro-animating');
      } else {
        body.classList.remove('daytime', 'intro-phase', 'intro-animating');
      }

      // 星空：夜可见，白天淡出（容错）
      try {
        if (window.Stars && typeof Stars.fadeTo === 'function') {
          if (target === 0) Stars.fadeTo(1, 800); else Stars.fadeTo(0, 800);
        }
      } catch {}

      // 标题/按钮：白天隐藏
      if (title)    title.style.opacity    = (target === 1 ? '0' : '1');
      if (enterBtn) enterBtn.style.opacity = (target === 1 ? '0' : '1');

      // 背景颜色 3s 渐变
      cancelTween = tweenGradient(from, to, DUR.nightToDay, () => {
        phase = target;
        animating = false;
        cancelTween = null;
      });
    }

    // —— 关键：封装“立即进入 Intro 并跳转”的触发器（白天阶段可随时调用） —— //
    const nextHref = nextBtn?.getAttribute('href') || nextBtn?.dataset.href || 'about.html';
    function triggerIntro() {
      // 若仍在夜->白补间，先取消并稳定到白天终态
      if (animating && typeof cancelTween === 'function') { try { cancelTween(); } catch {} cancelTween = null; }
      animating = false;

      // 强制白天终态（保证云存在，便于上滑）
      setGradient(P.day);
      body.classList.add('daytime');

      // 太阳/文字原地淡出（由 .intro-phase 控制），星空淡出
      body.classList.add('intro-phase');
      try { if (window.Stars && typeof Stars.fadeTo === 'function') Stars.fadeTo(0, 600); } catch {}

      // 播放 2.5s 叠层上滑（云同步关键帧上滑），完毕后跳转
      slideDayToIntro(true, () => { location.href = nextHref; });
    }

    /* ---------------- 事件绑定 ---------------- */

    // 首页“探索”：夜 -> 白
    enterBtn?.addEventListener('click', () => goToPhase(1));

    // “进入正式介绍”：白天时拦截，先播 2.5s 再跳；夜晚误点则先进白天
    if (nextBtn) {
      nextBtn.addEventListener('click', (e) => {
        if (phase === 1) { e.preventDefault(); triggerIntro(); }
        else if (phase === 0) { e.preventDefault(); goToPhase(1); }
      });
    }

    // 全屏点击推进：夜 -> 白；白 -> 直接穿云并跳转
    document.addEventListener('click', (e) => {
      const id = (e.target && e.target.id) || '';
      // 避免和按钮重复触发
      if (id === 'enter-btn' || id === 'next-btn') return;
      if (animating) return; // 正在补间时避免重复
      if (phase === 0) goToPhase(1);
      else if (phase === 1) triggerIntro();
    }, { passive: true });

    // （可选）滚动/触控推进或回退夜/白
    let wheelLock = false;
    addEventListener('wheel', (e) => {
      if (wheelLock || animating) return;
      wheelLock = true;
      if (e.deltaY > 10) goToPhase(phase + 1);
      else if (e.deltaY < -10) goToPhase(phase - 1);
      setTimeout(() => wheelLock = false, 600);
    }, { passive: true });

    let touchY = null;
    addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
    addEventListener('touchend', (e) => {
      if (touchY == null || animating) return;
      const dy = e.changedTouches[0].clientY - touchY;
      if (dy < -40) goToPhase(phase + 1);
      else if (dy > 40) goToPhase(phase - 1);
      touchY = null;
    }, { passive: true });
  }

  /* -------------------------------- about.html：自我介绍主界面 + 子界面 -------------------------------- */
  function initAboutPage() {

    let justRevealed = false;  // 新增：用于首击防抖

  // 直接设为 Intro 配色
    const root = document.documentElement;
    root.style.setProperty('--c1', '#f3d9c6');
    root.style.setProperty('--c2', '#98adc1');
    root.style.setProperty('--c3', '#a0b9d2');

    // 让 body 挂上 about 背景的作用域类（使用上面的 CSS）
    //document.body.classList.add('about-mode');

    // 目标“卡页纯蓝”常量
    const CARDS_BLUE = '#b9d7ea';

  // 结构
    const aboutMain  = document.getElementById('about');
    const header     = document.getElementById('about-header');   // 头像+文案
    const cardsWrap  = document.getElementById('intro-cards');    // 圆弧三卡容器
    const cards      = cardsWrap ? Array.from(cardsWrap.querySelectorAll('.arc-card')) : [];

  // 子页面弹层
    const subpage  = document.getElementById('intro-subpage');
    const subTitle = subpage?.querySelector('.subpage-title');
    const subBody  = subpage?.querySelector('.subpage-body');
    const exitBtn  = subpage?.querySelector('.exit-btn');
    const subBg    = subpage?.querySelector('.subpage-bg');

  // ---------- ① 首次点击：头像/文字淡出，三卡渐显 ----------
    let revealed = false;
    function applySlots() {
      if (!cards.length) return;
      cards.forEach(c => c.classList.remove('slot-left', 'slot-center', 'slot-right'));
      // 初始排列：左-中-右
      if (cards[0]) cards[0].classList.add('slot-left');
      if (cards[1]) cards[1].classList.add('slot-center');
      if (cards[2]) cards[2].classList.add('slot-right');
    }
    function revealCards() {
      if (revealed) return;
      revealed = true;

      //const root = document.documentElement;

      // ① 头像/文案先淡出
      header?.classList.add('hide');

      // ② 等 120ms 再开始背景丝滑过渡，更自然
      //setTimeout(() => {
        // tweenGradient 是你项目里已有的插值工具（helpers.js）；这里直接用它
        //tweenGradient(from, to, 900, () => {
          // 收尾：确保变量就是纯蓝（防止后续计算偏差）
          //root.style.setProperty('--c1', CARDS_BLUE);
          //root.style.setProperty('--c2', CARDS_BLUE);
          //root.style.setProperty('--c3', CARDS_BLUE);
        //});
      //}, 120);

      if (cardsWrap) {
        cardsWrap.classList.remove('hidden');
        requestAnimationFrame(() => {
          applySlots();                 // 先赋槽位
          cardsWrap.classList.add('show'); // 再淡入容器
        });
      }
      const root = document.documentElement;
      const cs = getComputedStyle(root);
      const from = [
        cs.getPropertyValue('--c1').trim(),
        cs.getPropertyValue('--c2').trim(),
        cs.getPropertyValue('--c3').trim()
      ];
      const to = [CARDS_BLUE, CARDS_BLUE, CARDS_BLUE];

      // 如果 helpers.js 有 tweenGradient 就用它；否则走简易 CSS 过渡
// 稍微延后 120ms，错峰于三卡淡入，观感更顺
      setTimeout(() => {
        window.__tweenVarsGradient(from, to, 900, () => {
          // 收尾强制落位，避免浮点残差
          root.style.setProperty('--c1', to[0]);
          root.style.setProperty('--c2', to[1]);
          root.style.setProperty('--c3', to[2]);
        });
      }, 120);

      // —— 背面→正面：触屏和键盘可用 —— //
      if (cards && cards.length){
        cards.forEach(card => {
          // 触屏：轻触即揭示 1.2s（不阻止点击和旋转）
          card.addEventListener('touchstart', () => {
            card.classList.add('reveal');
            clearTimeout(card.__revealTimer);
            card.__revealTimer = setTimeout(() => card.classList.remove('reveal'), 1200);
          }, { passive: true });

          // 键盘：聚焦时揭示，失焦还原
          card.addEventListener('focus', () => card.classList.add('reveal'));
          card.addEventListener('blur',  () => card.classList.remove('reveal'));
        });
      }
        // ★ 防止同一次点击/抖动立即触发跳转
      justRevealed = true;
      setTimeout(() => { justRevealed = false; }, 450);  // 450ms 够用
    }
    const NIGHT = ['#0b1230', '#000b1f', '#000814']; // 夜空三段色
    let toWorksAnimating = false;

    function goToWorks(){
      if (toWorksAnimating) return;
      const cardsWrap = document.getElementById('intro-cards');
      const subpage = document.getElementById('intro-subpage');
      if (!cardsWrap || subpage?.classList.contains('active')) return;

      toWorksAnimating = true;

      // 1) 三卡顺时针下旋离场
      //cardsWrap.classList.add('leaving');
      // ① 三卡沿同一圆弧顺时针离场（900ms）
      spinOutArc(cardsWrap);

      // 2) 背景从当前色 → 夜空（丝滑）
      const root = document.documentElement;
      const cs = getComputedStyle(root);
      const from = [
        cs.getPropertyValue('--c1').trim(),
        cs.getPropertyValue('--c2').trim(),
        cs.getPropertyValue('--c3').trim()
      ];
      window.__tweenVarsGradient(from, NIGHT, 1100, () => {
        root.style.setProperty('--c1', NIGHT[0]);
        root.style.setProperty('--c2', NIGHT[1]);
        root.style.setProperty('--c3', NIGHT[2]);
      });

      // 3) 星星淡入（有 Stars 模块就用；没有就跳过，不会报错）
      try{
        if (window.Stars && typeof Stars.fadeTo === 'function'){
          Stars.fadeTo(1, 800);
        }
      }catch(e){}

      // 4) 动画结束后跳转
      setTimeout(()=>{ window.location.href = 'works.html'; }, 1200);
    }
    // 三卡沿同一圆弧、同速顺时针离场（含渐隐）
    function spinOutArc(cardsWrap, onDone){
      const left   = cardsWrap.querySelector('.arc-card.slot-left');
      const center = cardsWrap.querySelector('.arc-card.slot-center');
      const right  = cardsWrap.querySelector('.arc-card.slot-right');
      if(!left && !center && !right){ onDone && onDone(); return; }

      // 动画期间禁用点击
      cardsWrap.style.pointerEvents = 'none';

      // 读取圆弧参数（与你 CSS 中 :root 的 --arc-x / --arc-y 保持一致）
      const rs = getComputedStyle(document.documentElement);
      const ax = parseFloat(rs.getPropertyValue('--arc-x'));
      const ay = parseFloat(rs.getPropertyValue('--arc-y'));
      const arcX = isNaN(ax) ? 220 : ax;
      const arcY = isNaN(ay) ?  40 : ay;

      // 圆心 (0, v)，半径 r；三点：(-arcX, arcY), (0,0), (+arcX, arcY)
      const v  = (arcX*arcX + arcY*arcY) / (2*arcY);
      const r  = Math.abs(v);

      // 起始角
      const thetaC = -Math.PI/2;
      const thetaL = Math.atan2(arcY - v, -arcX);
      const thetaR = Math.atan2(arcY - v,  arcX);

      // 目标角度增量（越大飞得越远）
      const delta  = 1.15;    // ≈66°
      const dur    = 900;     // ms

      const t0 = performance.now();

      // 位移动画：easeInOutCubic；透明度：easeOutQuad（更柔和）
      const easeMove = t => (t<0.5) ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2;
      const easeFade = t => 1 - (1 - t)*(1 - t);  // easeOutQuad

      function setCard(el, theta0, rot0, s){
        if (!el) return;
        const theta = theta0 + s*delta;
        const x = r * Math.cos(theta);
        const y = v + r * Math.sin(theta);
        const rotZ  = rot0 + s*(60 - rot0);   // -30/0/30 → 60°
        const scale = 1 - 0.08*s;

        // 位移/旋转/缩放（沿弧滑出）
        el.style.transform =
          `translate(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px)) rotate(${rotZ.toFixed(1)}deg) scale(${scale.toFixed(3)})`;

        // 透明度：由 1 → 0 的平滑淡出（稍后期加速）
        const fadeS = easeFade(s);
        el.style.opacity = (1 - fadeS).toFixed(3);

        // 可选：极轻模糊，做“消隐”感觉（不需要可删掉下一行）
        el.style.filter = `blur(${(1.2 * s).toFixed(2)}px)`;

        el.style.willChange = 'transform, opacity, filter';
      }

      function step(now){
        const t = Math.min(1, (now - t0)/dur);
        const s = easeMove(t);
        setCard(left,   thetaL, -30, s);
        setCard(center, thetaC,   0, s);
        setCard(right,  thetaR,  30, s);
        if (t < 1) requestAnimationFrame(step);
        else {
          // 收尾清理
          [left, center, right].forEach(el => { if (el){ el.style.willChange=''; el.style.filter=''; }});
          onDone && onDone();
        }
      }
      requestAnimationFrame(step);
    }


  // 点击空白进入三卡
    aboutMain?.addEventListener('click', (e) => {
      if (subpage?.classList.contains('active')) return; // 子界面开着就不触发
      revealCards();
    }, { passive: true });

  // ---------- ② 三卡圆弧排布与旋转 ----------
  // 用数组维护顺序，槽位类只作为表现；所有判断基于类，避免索引不同步
    let order = [0, 1, 2]; // 对应 cards 的索引
    let rotating = false;

    function paintByOrder() {
      if (!cards.length) return;
      cards.forEach(c => c.classList.remove('slot-left', 'slot-center', 'slot-right'));
      if (cards[order[0]]) cards[order[0]].classList.add('slot-left');
      if (cards[order[1]]) cards[order[1]].classList.add('slot-center');
      if (cards[order[2]]) cards[order[2]].classList.add('slot-right');
    }
    function rotateCW() { // 左->中，中->右，右->左
      order = [order[2], order[0], order[1]];
      paintByOrder();
    }
    function rotateCCW() { // 右->中，中->左，左->右
      order = [order[1], order[2], order[0]];
      paintByOrder();
    }

    function onHover(cardEl) {
      if (rotating || !cards.length) return;
      if (cardEl.classList.contains('slot-left'))  { rotating = true; rotateCW();  setTimeout(() => rotating = false, 500); }
      if (cardEl.classList.contains('slot-right')) { rotating = true; rotateCCW(); setTimeout(() => rotating = false, 500); }
    }

  // 点击卡片：中间卡直接开；左右卡旋到中间后自动开
    function onClickCard(cardEl) {
      const key = cardEl.getAttribute('data-key');
      if (!key) return;

    // 已在中间：直接打开
      if (cardEl.classList.contains('slot-center')) {
        openSub(key);
        return;
      }

    // 左/右：先旋转，再打开
      if (rotating) return;
      rotating = true;
      const done = () => {
        rotating = false;
        if (cardEl.classList.contains('slot-center')) openSub(key);
      };
      if (cardEl.classList.contains('slot-left'))  rotateCW();
      else if (cardEl.classList.contains('slot-right')) rotateCCW();
      setTimeout(done, 520); // 与 .arc-card 的 transform .5s 对齐
    }

  // —— 事件委托：mouseover/点击都委托到容器，命中 .arc-card —— //
    if (cardsWrap) {
    // 悬停用 mouseover（mouseenter 不冒泡，委托不到）
      cardsWrap.addEventListener('mouseover', (e) => {
        const card = e.target.closest('.arc-card');
        if (!card || !cardsWrap.contains(card)) return;
        onHover(card);
      });

      cardsWrap.addEventListener('touchstart', (e) => {
        const card = e.target.closest('.arc-card');
        if (!card || !cardsWrap.contains(card)) return;
        onHover(card);
      }, { passive: true });

      cardsWrap.addEventListener('click', (e) => {
        const card = e.target.closest('.arc-card');
        if (!card || !cardsWrap.contains(card)) return;
        e.stopPropagation(); // 避免冒泡到 aboutMain
        onClickCard(card);
      });
    }

  // ---------- ③ 子页面弹层：打开/关闭 ----------
    function openSub(key){
      if (!subpage) return;

    // —— 填标题与背景 —— //
      let title = "", bg = "";
      if (key === "exp") {
        title = "个人经历";
        bg = "assets/img/experience.png";
        if (subBody) {
          subBody.innerHTML = `
            <div class="glass-grid">
              <div class="gcard gcard-hero">
                <img src="assets/img/exp-hero.jpg" alt="个人经历主视觉"
                     style="width:100%;height:100%;object-fit:cover;border-radius:14px;">
              </div>
              <div class="gcard gcard-side">
                <div class="g-title">中国传媒大学 · 数字媒体艺术（网络与智能设计方向）大二</div>
                <div class="g-sub">致力于探索艺术与技术的交汇，关注 AIGC 与算法美学。</div>
                <ul class="g-list" style="margin-top:8px;">
                  <li>目前就读于 <b>中国传媒大学数字媒体艺术专业（网络与智能设计方向）大二</b>。</li>
                  <li>持续探索 AIGC 视觉生成、交互、产品设计与创意叙事。</li>
                </ul>
                <div style="margin-top:8px;">
                  <span class="g-chip">AIGC</span>
                  <span class="g-chip">算法美学</span>
                  <span class="g-chip">交互艺术</span>
                  <span class="g-chip">智能产品</span>
                  <span class="g-chip">影像叙事</span>
                </div>
              </div>
              <div class="gcard gcard-half">
                <div class="g-title">校内实践</div>
                <ul class="g-list">
                  <li><b>学生会外联部</b> —— 负责活动策划统筹与商家洽谈，推动多场校内大型活动落地，锻炼了项目执行与沟通协调能力。</li>
                  <li><b>学生影像中心</b> —— 负责学院宣传视频与摄影作品的拍摄制作，积累了影像叙事、构图与后期调色经验。</li>
                </ul>
                <div class="thumbs">
                  <img src="assets/img/exp-outreach.png" alt="外联活动占位">
                  <img src="assets/img/exp-film.jpg" alt="影像中心占位">
                </div>
              </div>
              <div class="gcard gcard-half">
                <div class="g-title">创作方向与兴趣</div>
                <div class="g-sub">日常创作涵盖摄影、视频与交互艺术；持续关注 AIGC、算法美学等前沿方向。</div>
                <p class="g-list" style="margin-top:6px;">
                  我热爱摄影、旅行与滑雪，喜欢通过镜头捕捉人与自然的节奏与情绪，
                  并将这些体验延伸为更具温度与想象力的视觉表达。
                </p>
                <div style="margin-top:6px;">
                  <span class="g-chip">摄影</span>
                  <span class="g-chip">旅行</span>
                  <span class="g-chip">滑雪</span>
                </div>
                <div class="thumbs">
                  <img src="assets/img/exp-photo.jpg" alt="摄影作品占位">
                  <img src="assets/img/exp-ski.jpg" alt="滑雪照片占位">
                </div>
              </div>
            </div>
          `;
        }
      }

      if (key === "honor") {
        title = "荣誉获得";
        bg = "assets/img/honorscover.png";
        if (subBody) {
          subBody.innerHTML = `
            <div class="honors-grid">

              <!-- 左：纵向 Hero -->
              <section class="gcard h-hero">
                <div class="h-hero-media">
                  <img src="assets/img/honors-hero.jpg" alt="荣誉与获奖主视觉" />
                </div>
                <div class="h-hero-body">
                  <div class="h-overline">Awards & Selections</div>
                  <div class="h-title">荣誉与获奖经历</div>
                  <div class="h-badges">
                    <span class="h-badge">🏆 东升杯·二等奖</span>
                    <span class="h-badge">🎬 电影节入选</span>
                  </div>
                  <p class="h-note">在叙事性设计、交互体验与影像美术方面的综合探索。</p>
                </div>
              </section>

              <!-- 右上：东升杯（游戏） -->
              <section class="gcard h-game">
                <div class="h-card-head">
                  <div class="h-headline">第十二届东升杯国际创业大赛 — 二等奖</div>
                  <div class="h-subline">项目：<b>《完蛋，我又做梦了》</b> · 游戏策划案</div>
                </div>

                <div class="h-meta h-meta--two">
                  <div class="h-meta-item">
                    <span class="h-meta-label">个人职责</span>
                    <span class="h-meta-value">剧情与交互系统策划、UI 界面视觉设计</span>
                  </div>
                  <div class="h-meta-item">
                    <span class="h-meta-label">项目亮点</span>
                    <span class="h-meta-value">
                      以<strong>梦境叙事</strong>为核心，融合情感交互与视觉，探索<strong>叙事性设计</strong>与<strong>传统文化</strong>的创新结合。
                    </span>
                  </div>
                </div>

                <div class="h-media-row">
                  <img src="assets/img/honor-game-1.png" alt="游戏UI占位" class="js-open-media" data-type="image" data-src="assets/img/honor-game-1.jpg"/>
                  <img src="assets/img/honor-game-2.jpg" alt="交互草图占位" class="js-open-media" data-type="image" data-src="assets/img/honor-game-2.jpg"/>
                </div>
              </section>

              <!-- 左下：短片《归舟》 · 电影节入选（上半保持，改下半布局） -->
              <section class="gcard h-card h-film">
                <!-- 上半：保持不变 -->
                <div class="h-card-head">
                  <div class="h-headline">短片《归舟》 | 入选多个国际电影节</div>
                </div>

                <div class="h-chips">
                  <span class="g-chip">第六届国际中学生电影展</span>
                  <span class="g-chip">LIFT-OFF Filmmaker Sessions（英国）</span>
                  <span class="g-chip">第二届 SHISW 翠麟短片奖</span>
                  <span class="g-chip">Edo State IFF（尼日利亚）</span>
                  <span class="g-chip">McGuffin Film Festival（俄罗斯）</span>
                  <span class="g-chip">International Folklore FF（印度）</span>
                </div>

                <!-- 下半：新的左右两栏 -->
                <div class="film-bottom">
                  <!-- 左：文字，上=职责，下=亮点 -->
                  <div class="film-left">
                    <div class="h-meta-item">
                      <span class="h-meta-label">个人职责</span>
                      <span class="h-meta-value">美术指导、分镜绘制</span>
                    </div>
                    <div class="h-meta-item">
                      <span class="h-meta-label">项目亮点</span>
                      <span class="h-meta-value">
                        负责整体视觉与场景、服化道，绘制分镜把控画面构图；
                        以<strong>东方叙事美学</strong>与<strong>诗性影像</strong>获得评委肯定。
                      </span>
                    </div>
                  </div>

                  <!-- 右：两张剧照上下堆叠 -->
                  <div class="film-right">
                    <img src="assets/img/honor-film-1.jpg" alt="分镜稿占位"
                        class="js-open-media" data-type="image" data-src="assets/img/honor-film-1.jpg">
                    <!--<img src="assets/img/honor-film-2.jpg" alt="画面风格占位"
                        class="js-open-media" data-type="image" data-src="assets/img/honor-film-2.jpg">-->
                  </div>
                </div>
              </section>


              <!-- 右下：独立视频入口卡（平衡布局） -->
              <section class="gcard h-video">
                <div class="h-card-head">
                  <div class="h-headline">《归舟》 · 短片正片</div>
                  <div class="h-subline">此处为作品静帧，详情可于作品页面观看</div>
                </div>
                <a class="h-video-thumb js-open-media"
                  data-type="video"
                  data-src="./assets/video/demo.mp4"
                  aria-label="播放《归舟》短片">
                  <img src="assets/img/honor-film.jpg" alt="归舟短片封面"/>
                </a>
              </section>

              <!-- 底部缩略条 -->
              <!-- <section class="gcard h-strip">
                <img src="assets/img/honor-strip-1.jpg" alt="花絮1" class="js-open-media" data-type="image" data-src="assets/img/honor-strip-1.jpg"/>
                <img src="assets/img/honor-strip-2.jpg" alt="花絮2" class="js-open-media" data-type="image" data-src="assets/img/honor-strip-2.jpg"/>
                <img src="assets/img/honor-strip-3.jpg" alt="花絮3" class="js-open-media" data-type="image" data-src="assets/img/honor-strip-3.jpg"/>
              </section> -->

            </div>
          `;
        }
      }


      if (key === "skills") {
        title = "职业技能";
        bg = "assets/img/职业技能封面.png";  // 可换你想要的背景
        if (subBody) {
          subBody.innerHTML = `
            <div class="skills-grid">
              <!-- 🎨 视觉设计与三维建模｜强磨砂 + 白雾 + 噪点 -->
              <section class="gcard sk-card sk-frost sk-noise sk-mask-white">
                <div class="sk-head"><span class="sk-emoji">🎨</span><h4>视觉设计与三维建模</h4></div>
                <ul class="sk-list">
                  <li>具备 C4D 与 Blender 的基础建模与场景搭建能力，能完成角色、物体与环境建模。</li>
                  <li>熟练使用 Adobe Photoshop 进行视觉优化、图像合成；熟练使用 Lightroom 进行图片调色。</li>
                  <li>掌握 TouchDesigner 的实时视觉交互设计，具备动态视觉表达与装置艺术开发经验。</li>
                  <li>Unreal Engine 正在学习中… <span class="sk-pill sk-learning">学习中</span></li>
                </ul>
                <div class="sk-tags">
                  <span class="g-chip">C4D</span><span class="g-chip">Blender</span>
                  <span class="g-chip">Photoshop</span><span class="g-chip">Lightroom</span>
                  <span class="g-chip">TouchDesigner</span><span class="g-chip">Unreal</span>
                </div>
              </section>

              <!-- 💻 前端与编程能力｜清透 + 灰雾蒙版（不再黑底） -->
              <section class="gcard sk-card sk-clear sk-mask-gray">
                <div class="sk-head"><span class="sk-emoji">💻</span><h4>前端与编程能力</h4></div>
                <ul class="sk-list">
                  <li>具备一定的 JavaScript、CSS 与 HTML 编写及网页美化能力，可独立完成交互式网页原型设计。</li>
                  <li>具备基础 Python 编程能力，能够进行简单的数据处理、自动化任务与Flask基础框架搭建。</li>
                </ul>
                <div class="sk-tags">
                  <span class="g-chip">HTML</span><span class="g-chip">CSS</span>
                  <span class="g-chip">JavaScript</span><span class="g-chip">Python</span>
                </div>
              </section>

              <!-- 🎮 游戏策划与交互创作｜左雾右清 + 封面 -->
              <section class="gcard sk-card sk-split sk-game-cover sk-noise">
                <!-- ★ 新增：底层封面图，路径按你的文件名填写 -->
                <img class="sk-cover" src="assets/img/gameskillcard-cover.jpg" alt="" loading="lazy" />
                <div class="sk-head"><span class="sk-emoji">🎮</span><h4>游戏策划与交互创作</h4></div>
                <ul class="sk-list">
                  <li>使用 RPG Maker 制作过像素叙事类游戏，熟悉剧情逻辑设计与关卡节奏规划。</li>
                  <li>具备游戏系统策划与交互叙事能力，能独立完成从构思到可玩原型的策划过程。</li>
                  <li>Unity 正在学习中… <span class="sk-pill sk-learning">学习中</span></li>
                </ul>
                <div class="sk-tags">
                  <span class="g-chip">RPG Maker</span><span class="g-chip">交互叙事</span>
                  <span class="g-chip">关卡设计</span><span class="g-chip">Unity</span>
                </div>
              </section>

              <!-- 🤖 AIGC 创意生产与视频生成｜轻雾 + 噪点 -->
              <section class="gcard sk-card sk-frost-light sk-noise sk-mask-white">
                <div class="sk-head"><span class="sk-emoji">🤖</span><h4>AIGC 创意生产与视频生成</h4></div>
                <ul class="sk-list">
                  <li>善于运用 AI 辅助创作工具（如 Midjourney、Runway 等）进行视觉概念设计与内容生成。</li>
                  <li>熟练使用 AI 视频生成平台（如 即梦、LibuLubu、海螺视频 等），掌握从脚本、素材生成到成片剪辑的完整 AI 短片制作流程。</li>
                  <li>运用 Coze 平台进行 app/小程序 产品的全流程设计、开发。</li>
                </ul>
                <div class="sk-tags">
                  <span class="g-chip">Midjourney</span><span class="g-chip">Runway</span>
                  <span class="g-chip">即梦</span><span class="g-chip">LibuLubu</span>
                  <span class="g-chip">海螺视频</span><span class="g-chip">Coze</span>
                </div>
              </section>

              <!-- 🎬 视频剪辑与后期制作｜整行 · 黑底完全不透明 -->
              <section class="gcard sk-card sk-wide sk-dark-opaque">
                <div class="sk-head"><span class="sk-emoji">🎬</span><h4>视频剪辑与后期制作</h4></div>
                <ul class="sk-list inv">
                  <li>熟练使用 剪映 进行视频剪辑与调色，能独立完成宣传短片、视觉展示视频的后期制作。</li>
                </ul>
                <div class="sk-tags inv">
                  <span class="g-chip">剪映</span><span class="g-chip">DaVince</span><span class="g-chip">PR</span><span class="g-chip">AE</span>
                </div>
              </section>
            </div>
          `;
        }
      }


      if (subTitle) subTitle.textContent = title;
      if (subBg){
        subBg.style.backgroundImage = `url('${bg}')`;
        subBg.style.backgroundSize = 'cover';
        subBg.style.backgroundPosition = 'center';
      }

    // —— 确保弹层必显示（先预激活，再淡入）—— //
      subpage.classList.remove('active', 'preactive');

    // 兜底显示（即使类名被别的地方覆盖也能看到）
      subpage.style.display = 'block';
      subpage.style.opacity = '0';
      subpage.style.pointerEvents = 'none';

    // 标准类名过渡
      subpage.classList.add('preactive');
      void subpage.offsetWidth;              // 强制重排
      subpage.classList.add('active');

    // 去掉兜底内联样式，交给类名控制
      requestAnimationFrame(() => {
        subpage.style.removeProperty('display');
        subpage.style.removeProperty('opacity');
        subpage.style.removeProperty('pointer-events');
      });
    }

    function closeSub(){
      subpage?.classList.remove("active", "preactive");
    }

    exitBtn?.addEventListener("click", closeSub);
    subpage?.addEventListener("click", (e)=> { if (e.target === subpage) closeSub(); });
    document.addEventListener("keydown", (e)=> { if (e.key === "Escape") closeSub(); });
    



    aboutMain?.addEventListener('click', (e)=>{
      if (subpage?.classList.contains('active')) return; // 子页开着不响应
      const hitCard = e.target.closest('.arc-card');

      // 第一次点背景：只 reveal，不跳
      if (!revealed){ revealCards(); return; }

      // 刚刚 reveal 的那一下：忽略这次点击，避免“连点即跳”
      if (justRevealed) return;

      // 第二次点到“空白区域”（不是卡片）：才跳 works
      if (!hitCard){ goToWorks(); }
    }, { passive:true });


  }
  /* ============ works.html 页面初始化 ============ */
  function initWorksPage(){
    
    const worksRoot = document.getElementById('works');
    if (!worksRoot) return; // 只在 works.html 执行

    // 夜色渐入 + 星星显示
    try { if (window.Stars && typeof Stars.fadeTo === 'function') Stars.fadeTo(1, 800); } catch(e){}

    const deck = document.getElementById('works-deck');
    const cards = deck ? Array.from(deck.querySelectorAll('.wcard')) : [];
    const subpage = document.getElementById('work-subpage');
    const bg = subpage?.querySelector('.work-bg');
    const grid = subpage?.querySelector('.proj-grid');
    const wTitle = subpage?.querySelector('.work-title');
    const wSub   = subpage?.querySelector('.work-sub');
    const closeBtn = subpage?.querySelector('.work-exit');

    // 子界面顺序（可改顺序）
    const ORDER = ['aigc','proc','viz','webx'];
    let currentKey = null;
    const nextKey = (k) => ORDER[(ORDER.indexOf(k) + 1) % ORDER.length];



    // 轻量拖拽滑动（桌面也能拖）
    if (deck){
      let down=false, sx=0, sl=0;
      deck.addEventListener('pointerdown', e=>{ down=true; sx=e.clientX; sl=deck.scrollLeft; deck.setPointerCapture(e.pointerId); });
      deck.addEventListener('pointermove', e=>{ if(!down) return; deck.scrollLeft = sl - (e.clientX - sx); });
      ['pointerup','pointercancel','mouseleave'].forEach(ev=> deck.addEventListener(ev,()=>{down=false;}));
      // 鼠标滚轮横滑
      deck.addEventListener('wheel', (e)=>{ if(Math.abs(e.deltaX)<Math.abs(e.deltaY)){ deck.scrollLeft += e.deltaY; e.preventDefault(); } }, {passive:false});
    }


    // === Works：四卡悬停丝滑滑动（左两张→向右挤；右两张→向左挤；移出还原；左盖右） ===
    // === Works：四卡悬停丝滑滑动（水平；三卡向两侧挤压；同向间距压缩；左盖右） ===
    // === Works：四卡悬停丝滑滑动（外壳移动：纯水平；同向压缩；左盖右） ===
    (function wireWorksHoverSlideWithShell(){
      const deck = document.getElementById('works-deck');
      if (!deck) return;

      // 1) 给每张卡包一个“运动外壳”
      const rawCards = Array.from(deck.querySelectorAll('.wcard'));
      if (rawCards.length !== 4) return;

      rawCards.forEach(card => {
        if (!card.parentElement.classList.contains('wcard-mover')) {
          const shell = document.createElement('div');
          shell.className = 'wcard-mover';
          deck.insertBefore(shell, card);   // 放在卡片原位置
          shell.appendChild(card);          // 卡片进壳
        }
      });

      const shells = Array.from(deck.querySelectorAll('.wcard-mover')); // 运动元素
      const cards  = shells.map(sh => sh.querySelector('.wcard'));      // 视觉元素

      // 2) 轨道启用 + 层级：左 > 右
      deck.classList.add('deck-rail');
      shells.forEach((sh, i) => sh.style.setProperty('--z', String(shells.length - i)));

      // 3) 尺寸测量 + 参数
      let cardW = 0, cardH = 0, GAP = 24, SPREAD = 0, PACK = 0;
      function measure(){
        const r0 = cards[0].getBoundingClientRect();
        cardW = r0.width  || 260;
        cardH = r0.height || 180;

        const dr = deck.getBoundingClientRect();
        const lefts = shells.map(sh => sh.getBoundingClientRect().left - dr.left);
        const gaps  = [lefts[1]-lefts[0]-cardW, lefts[2]-lefts[1]-cardW, lefts[3]-lefts[2]-cardW];
        const avgGap = gaps.reduce((a,b)=>a+b,0) / gaps.length;

        GAP    = Math.max(16, Math.min(48, Math.round(avgGap)));
        SPREAD = Math.max(30, Math.min(140, Math.round(cardW * 0.58))); // 主外推距离
        PACK   = Math.max( 8, Math.min(36,  Math.round(GAP   * 0.42))); // 同向压缩

        deck.style.minHeight = `${cardH}px`;
        reset();
      }

      function isExiting(){ 
        return deck.classList.contains('is-exiting'); 
      }
      function reset(){
        if (isExiting()) return;              // 退场中，别把位移清零
        shells.forEach(sh => {
          sh.style.setProperty('--dx','0px');
          sh.style.setProperty('--dy','0px');
        });
        cards.forEach(c => c.classList.remove('is-focus','is-dim'));
      }

      // 4) 悬停任意 i：左侧都向左、右侧都向右；同向相邻按 PACK 压缩
      function onHover(i){
        shells.forEach(sh => {
          sh.style.setProperty('--dx','0px');
          sh.style.setProperty('--dy','0px');     // ← 新增：先清零
        });
        // 左侧（j<i）
        for (let j = 0; j < i; j++){
          const rank = (i - 1 - j);                 // 离焦点越远 rank 越大 → 再靠外一点
          const d = -(SPREAD + PACK * rank);
          shells[j].style.setProperty('--dx', `${d}px`);
        }
        // 右侧（j>i）
        for (let j = i + 1; j < shells.length; j++){
          const rank = (j - (i + 1));
          const d =  (SPREAD + PACK * rank);
          shells[j].style.setProperty('--dx', `${d}px`);
        }
        // 让被悬停的那张卡片轻微上浮（仅竖直方向）
        shells[i].style.setProperty('--dy', `-12px`);  // ← 想更明显可 -14 / -16

        // 视觉强调
        cards.forEach((c, idx) => {
          c.classList.toggle('is-focus', idx === i);
          c.classList.toggle('is-dim',   idx !== i);
        });
      }

      window.addEventListener('resize', measure, { passive: true });
      measure();

      // 5) 悬停/键盘焦点：事件绑定在内层 .wcard，但位移写到外壳
      cards.forEach((el, i) => {
        el.addEventListener('mouseenter', () => onHover(i));
        el.addEventListener('focus',      () => onHover(i));
      });
      deck.addEventListener('mouseleave', reset, { passive: true });

      // 触屏：触摸视作悬停
      deck.addEventListener('touchstart', (e) => {
        const card = e.target.closest('.wcard');
        if (!card) return;
        const i = cards.indexOf(card);
        if (i >= 0) onHover(i);
      }, { passive: true });
    })();
    // ===== 退场动画：点击 works 背景 → 卡牌左右滑出并淡出，标题隐去，月球淡入 =====

    // 例：点击 works 背景退场
    // 点击背景时，让 0/1 向左、2/3 向右，沿“同一水平轨道”丝滑退场
    function exitCardsAlongRail() {
      const deck = document.getElementById('works-deck');
      if (!deck) return;

      // 优先用外壳（更安全），没有外壳就直接用 .wcard
      const nodes = deck.querySelectorAll('.wcard-mover');
      const movers = nodes.length ? nodes : deck.querySelectorAll('.wcard');
      if (movers.length < 4) return;

      // 标题渐隐（可选）
      const title = document.querySelector('#works .works-title');
      if (title) title.classList.add('fadeout');

      // 进入退场：第一阶段——只滑动
      deck.classList.add('exiting', 'exiting-moving');
      // ② 同步触发月亮上升（不要延迟，和滑动一起开始）
      // ② 同步：月亮开始从底部升起（点击时才显示）
      requestAnimationFrame(() => {
        works.classList.add('moon-rising');
      });
      // 计算足够滑出屏幕的距离（同一水平轨道）
      const off = Math.max(window.innerWidth, deck.clientWidth) * 0.9;

      // 0/1 向左，2/3 向右；清零可能存在的 --dy，保证水平轨道
      movers.forEach((el, i) => {
        const dx = (i < 2 ? -off : +off);
        el.style.setProperty('--dx', dx + 'px');
        el.style.setProperty('--dy', '0px');
      });

      // 第二阶段——延时再淡出（避免你看到“没滑就没了”）
      setTimeout(() => {
        deck.classList.add('exiting-fade');
      }, 800); // 先滑 700ms 再开始淡
    }

    // 点击作品展示页“背景”才退场（点卡片/子页不触发）
    // 点击作品展示页“背景”才退场（点卡片/子页不触发）
    (function bindExitOnBackgroundClick(){
      const worksRoot = document.getElementById('works');
      if (!worksRoot) return;

      worksRoot.addEventListener('click', (e) => {
        // A) 子界面开着：不退场
        const sub = document.getElementById('work-subpage');
        if (sub && sub.classList.contains('active')) return;

        // 命中卡片 / 外壳 / 子页面：忽略
        if (e.target.closest('.wcard, .wcard-mover, .work-subpage')) return;

        // 只允许一次，防抖 + 防二次触发
        if (worksRoot.classList.contains('exiting')) return;
        worksRoot.classList.add('exiting');

        exitCardsAlongRail();
      }, { passive: true });
    })();



    // 触发：点击作品展示页背景才退场（点到卡片/子界面则不触发）
  

    // 点击作品展示页“背景”（不是卡片/子界面）→ 沿既有水平轨道退场

    if (worksRoot) {
      worksRoot.addEventListener('click', (e) => {
        // 命中卡片或子界面则忽略
        if (e.target.closest('.wcard, .wcard-mover, .work-subpage')) return;
        // 执行退场动画（rail 同步）
        exitAlongRail();
      });
    }



    // 打开子界面
    // 打开子界面（自给自足，不依赖外部变量）

    function openWork(key){
      // 每次调用都“现取”节点，避免闭包引用旧节点
      const subpage  = document.getElementById('work-subpage');
      if (!subpage) { console.warn('[openWork] work-subpage not found'); return; }
      const bg     = subpage.querySelector('.work-bg');
      const wTitle = subpage.querySelector('.work-title');
      const wSub   = subpage.querySelector('.work-sub');
      const grid   = subpage.querySelector('.proj-grid');
      const exit   = subpage.querySelector('.work-exit');

      // 记录当前 key（用于“点背景切到下一个子界面”）
      subpage.dataset.currentKey = key;
        // —— 主题色 —— //
        // —— 每个子界面配色：底色(0) + 椭圆主色(1) —— //
      // 你已有：
      const palettes = {
        aigc: ['#EDC1D1', '#D07087'],
        proc: ['#BACCDA', '#2586B9'],
        viz : ['#FFE1B8', '#D17A00'],
        webx: ['#CFE7DA', '#2E8B57']
      };
      const pal = palettes[key] || ['#0d0f14','#6aa3ff'];

      // 设置底色（带过渡更丝滑）
      if (bg){
        bg.style.transition = 'background-color .45s ease';
        bg.style.backgroundColor = pal[0];
      }


      // ↓↓↓ 只改这块：把 blob 变“少 & 小”，并散开
      const tune = { count: 7, size: [90, 200], speed: [0.06, 0.16], wobble: 0.006 };

      const makeLayer = (color) => {
        const ctl = makeBlobsLayer(bg, {
          colors:[color], count:tune.count, size:tune.size, speed:tune.speed, wobble:tune.wobble
        });
        // 初始透明，让它从 0 → 1 交叉
        const c = ctl.canvas;
        c.style.opacity = '0';
        c.style.transition = 'opacity .9s ease';
        // 放一帧再进入
        requestAnimationFrame(()=> c.style.opacity = '0.78');  // 你可改成 .7~.85
        return ctl;
      };

      // 椭圆引擎：只改第二个颜色（深色）
      if (!bg._blobsCtl){
        bg._blobsCtl = makeBlobsLayer(bg, {
          colors: [pal[1]],
          count: 10,            // 少量点缀
          size:  [90, 240],
          speed: [0.10, 0.26],
          wobble: 0.008
        });
      }else{
        bg._blobsCtl.recolor([pal[1]]);
        bg._blobsCtl.resize();
      }


      if (wTitle){
        wTitle.textContent = ({
          aigc:'AIGC 视觉生成实验',
          proc:'数字艺术与视觉程序化创作',
          viz :'视觉设计与影像作品',
          webx:'智能产品与 Web 交互'
        })[key] || '作品分组';
      }

      if (grid){
        // 把 .proj-grid 改造成滚动容器 + 放入纵向栈
        if (key === 'aigc'){
        if (wSub){
          wSub.textContent = 'AIGC短片、分镜头、角色设计、交互设计等视觉创意生成实验展示';
        }
          grid.innerHTML = `
            <div class="proj-stack">

              <!-- ① 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/film1.mp4" autoplay muted loop playsinline></video>
                </div>
              </section>

              <!-- ③ 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/film2.mov" preload="none" controls></video>
                </div>
              </section>

              <!-- ② 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/Shots-01.jpg" alt="${key} 01">
                </div>
                <div class="body">
                  <h3>AI动画短片分镜头脚本展示</h3>
                  <p>这是一部以童趣绘本风格呈现的短片，讲述一个机器人醒来后发现自己的“使用说明书”是空白的故事。它不知道自己被制造出来的用途，于是走进城市，通过模仿他人、询问世界来寻找答案。最终，机器人意识到说明书并不会来自外界，而是需要由自己书写。</p>
                  <p>制作流程</p>
                  <p>1.	剧本与镜头设计：明确每一幕的情绪变化和视觉重点；</p>
                  <p>2.	角色与世界观视觉设定：测试机器人形象与整体画风，形成稳定的视觉风格参考；</p>
                  <p>3.	分镜画面生成与素材整理：AI 生成关键分镜画面作为视觉素材，并进行微调与统一处理。</p>
                  <p>4.	动画设计与声音总体氛围设计：简单动画效果强化节奏与情绪，声音塑造整体氛围塑造</p>
                   

                  
                </div>
              </section>

              <!-- ④ 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/Shots-02.jpg" alt="${key} 02">
                </div>
                <div class="body">
                  <h3>AI短片分镜头脚本</h3>
                  <p>影片发生于废墟末世的故事，讲述了一个关于未来、人机关系、环保与爱的故事。</p>
                  <p>   </p>
                  <p>制作流程</p>
                  <p>1. 主题头脑风暴</p>
                  <p>2. 世界观与背景设定</p>
                  <p>3. 角色设定与细化</p>
                  <p>4. 镜头与场景雏形</p>
                </div>
              </section>

              <!-- ⑤ 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/film3.mp4" preload="none" controls></video>
                </div>
              </section>

              <!-- ④ 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/Shots-03.jpg" alt="${key} 03">
                </div>
                <div class="body">
                  <h3>Αντικατάσταση · 科幻实验短片制作流</h3>
                  <p>《Αντικατάσταση（替换）》是一部关于“被取代”的短片。
在一个看似正常运转的世界中，人们逐渐发现，身边的一切正在被悄然替换：身体部件、甚至思考和意识，都被更高效、更稳定的“替代品”所覆盖。主角起初只是旁观者，直到某一天，他意识到被替换的对象，正是自己。</p>
                  <p>    </p>
                  <p>短片尽量冷静而疏离，通过忒修斯之船的古希腊隐喻到人的身体、意识走向空白，描绘技术、系统与人之间的边界如何被不断侵蚀。“替换”不再是突发事件，而成为一种温和却不可逆的过程。我们并不试图给出答案，而是抛出疑问：当一切都可以被替换，人还剩下什么不可复制的部分？</p>
                </div>
              </section>

              <!-- ④ 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/Shots-04.jpg" alt="${key} 04">
                </div>
                <div class="body">
                  <h3>AI人物设计</h3>
                  <p>形象：25-26岁中国女性，有面部棱角的鹅蛋脸，眼神温柔而坚定，长卷发</p>
                  <p>性格：有力量，独立干练，有生活情调和审美，关注细节，不将就</p>
                  <p>画风：2D韩漫画风，细腻色阶</p>
                </div>
              </section>
              
              <!-- ④ 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/Shots-05.png" alt="${key} 05">
                </div>
                <div class="body">
                  <h3>AI人物设计</h3>
                  <p>形象：25-26岁西方男性，有棱角的方形脸，眼神深邃，严肃中带着出挑的穿搭，短发大背头</p>
                  <p>性格：有个性而不跳脱，幽默风趣，在细节上坚持自我</p>
                  <p>形象参考：《老友记》钱德勒</p>
                  <p>画风：3D键建模感写实向画风，细腻色阶</p>
                </div>
              </section>

              <!-- ⑥ 纯文本白底 -->
              <section class="panel text">
                <div class="body">
                  <h3>创作总结</h3>
                  <p>在本阶段的 AI 视觉艺术创作中，我逐渐将 AI 从“工具”转化为真正的创作协作者。</p>
                  <p>通过在图像、动画与影像生成中的实践，我学会用更明确的视觉语言与结构化提示词引导 AI 输出稳定风格与连贯叙事，而不是依赖随机结果。相比传统创作流程，AI 显著提升了我在概念探索、风格测试和视觉迭代上的效率，使我能够把更多精力放在叙事、情绪和整体表达上。</p>
                  <p>在创作过程中，最大的难点在于 AI 输出结果的不稳定性与风格不统一，尤其是在角色一致性和叙事连贯性上容易失控。为此，我通过拆分创作流程、建立固定的风格与角色提示词，多轮对比筛选结果，首先进行角色设计以及形象输出。同时，也需要不断在“技术可行性”和“艺术表达”之间取舍。</p>
                  <p>能力上，我逐步建立了从概念设定、角色与世界观设计，到分镜生成与视觉统一的完整工作流，也更加清晰地认识到人类判断在审美取舍与主题表达中的不可替代性。未来，我希望继续深入探索 AI 与影像叙事、交互设计和智能产品的结合，尝试将 AI 视觉生成应用于更具社会议题和情感深度的创作中，推动技术与艺术之间更成熟、更有温度的融合。</p>
                </div>
              </section>

              <!-- ③ 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/aivi1.mp4" preload="none" controls></video>
                </div>
              </section>

              <!-- ③ 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/aivi2.mp4" preload="none" controls></video>
                </div>
              </section>
            </div>
          `;
        } else if (key === 'proc'){
          // —— 这里只注入 3 个视频面板（TouchDesigner ×2 + Processing ×1）——
          if (wSub){
            wSub.textContent = 'TouchDesigner、AE动画、Processing交互作品。';
          }
          grid.innerHTML = `
            <div class="proj-stack">
              <!-- TouchDesigner 01 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/td-01.mp4" autoplay muted loop playsinline></video>
                </div>
                <div class="body">
                  <h3>TouchDesigner｜音画交互 01</h3>
                  <p>OSC/音频频段驱动图形参数，节奏响应与色相偏移。</p>
                </div>
              </section>

              <!-- TouchDesigner 02 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/ae-01.mp4" preload="none" controls playsinline></video>
                </div>
                <div class="body">
                  <h3>TouchDesigner｜音画交互 02</h3>
                  <p>粒子系统 + GLSL 后期，镜头景深与辉光。</p>
                </div>
              </section>

              <!-- Processing -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/proc-01.mov" preload="none" controls playsinline></video>
                </div>
                <div class="body">
                  <h3>Processing｜动态生成</h3>
                  <p>Perlin 噪声驱动形态生长，调色板渐变过渡。</p>
                </div>
              </section>
            </div>
          `;
        } // —— 第三组：视觉设计与影像作品（4 块：视频×2 + 图文×2）——
        else if (key === 'viz'){
          if (wSub){
            wSub.textContent = '摄影、影像作品和Unity游戏 / 微博皮肤ui设计。';
          }
          grid.innerHTML = `
            <div class="proj-stack">

              <!-- ① 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/viz-01.mp4" autoplay muted loop playsinline></video>
                </div>
                <div class="v-name">作品名 A — 影像短片</div>
              </section>

              <!-- ② 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/ui.png" alt="viz 01" onerror="this.style.display='none'">
                </div>
                <div class="body">
                  <h3>《Lighthouse》游戏UI设计</h3>
                  <p>《Lighthouse》是一款以灯塔为核心场景的“找不同 + 射击”玩法游戏，整体 UI 设计围绕“光”与“阴影”展开，强调视觉引导与沉浸式体验。</p>
                  <p>界面采用灯塔塔台的主观视角作为基础构图，前景设置灯塔操控台，玩家以第一人称视角操控光束与炮台，在观察与射击的过程中增强代入感与交互真实感。
                  在色彩设计上，运用明显的冷暖对比：冷调的海洋环境与灯塔温暖的光束形成视觉冲突，营造出紧张而神秘的整体氛围。
                  为了控制画面所有元素画风一致性，我们在nijijourney上进行自训练模型进行游戏素材的更高效生成；在此过程中对于AI模型训练有更深刻的理解和经验。</p>
                  <p>细节层面，血量条、炮弹与炮筒等元素均进行了独立造型设计，使功能性元素同时具备鲜明的视觉识别度。</p>
                </div>
              </section>

              <!-- ③ 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/demo.mp4" preload="none" controls playsinline></video>
                </div>
                <div class="v-name">作品名 B — MV/片头包装</div>
              </section>

              <!-- ④ 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/design.png" alt="viz 02" onerror="this.style.display='none'">
                </div>
                <div class="body">
                  <h3>微博稀缺装扮产品设计</h3>
                  <p>作品名为《Nana的森林漫游》，IP为一只叫Nana的小兔子。</p>
                  <p>在项目实践中，我完成了从整体视觉风格、场景背景到功能 icon 的完整设计流程。在装扮产品的设计过程中，我逐步理解了用户在使用过程中的情绪变化与心理预期，并将其转化为装扮解锁节奏、视觉反馈与交互细节的设计策略。</p>
                  <p>此项目中，我进行了从背景到icon的全套设计，于装扮产品设计中理解产品使用过程中的用户心理、UI设计与交互基础</p>
                  <p>同时，该项目让我系统性地掌握了 UI 设计的基础逻辑与交互原则，学会在美术表现与功能可用性之间取得平衡，也进一步提升了我从 IP 设定到产品化落地的综合设计能力。</p>
                </div>
              </section>

            </div>
          `;
        }
        // —— 第四组：Web 交互与小产品（2 块：视频×2，视频下方有小标题）——
        else if (key === 'webx'){
          if (wSub){
            wSub.textContent = '智能产品设计、Web交互动效展示与游戏交互展示。';
          }
          grid.innerHTML = `
            <div class="proj-stack">
              
            <!-- ① 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/penny.mp4" autoplay muted loop playsinline></video>
                </div>
                <div class="v-name">“微交互集合” — WebGL/GSAP 动效</div>
              </section>

              <!-- ② 图文块 -->
              <section class="panel figure">
                <div class="media">
                  <img src="assets/img/process.png" alt="viz 01" onerror="this.style.display='none'">
                </div>
                <div class="body">
                  <h3>智能产品Pennywise制作流</h3>
                  <p>这是一款基于Coze制作的智能记账产品，项目围绕真实用户痛点“记账门槛高、持续性差、数据难以转化为行动建议”问题展开。前期分析用户画像与使用场景，明确目标人群为有记账意愿但缺乏耐心与财务专业知识的大学生等年轻用户，并据此提出“低操作负担 + AI主动分析”的核心价值主张。</p>
                  <p>结合商业模式画布，设计了以基础功能免费、进阶分析与个性化建议订阅制为核心的变现路径，同时预留与金融服务平台合作的可能性。
                  产品设计阶段，完成功能拆解与MVP定义，聚焦“快速记录—自动分类—情绪标记—智能反馈”核心流程，通过原型设计明确交互逻辑与信息结构。在落地过程中，借助Coze等AI工具完成对话逻辑构建、规则设计与产品初步实现，实现从概念到可运行产品的快速转化。</p>
                </div>
              </section>

              <!-- ① 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/webx-01.mov" preload="none" controls playsinline></video>
                </div>
                <div class="v-name">“微交互集合” — WebGL/GSAP 动效</div>
              </section>

              <!-- ② 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/webx-02.mp4" preload="none" controls playsinline></video>
                </div>
                <div class="v-name">“小程序原型” — 列表/详情/过场动效</div>
              </section>

              <!-- ⑥ 纯文本白底 -->
              <section class="panel text">
                <div class="body">
                  <h3>智能产品与页面交互总结</h3>
                  <p>于智能产品设计中，我构建了从用户洞察到产品落地的全渠道专业能力，运用设计思维挖掘用户潜在痛点，把其精准转化为可执行的设计方案；在页面交互维度，洞察用户行为与认知心理学，致力于将用户心理预期转化为精细的交互动效与即时的视觉反馈设计策略，主动深化对于前端开发技术的学习和了解，保证设计方案在兼顾美观的同时，具备高度的技术性与系统稳定性。通过实践，我提升了在复杂系统中功能逻辑关联与用户体验优化的能力。</p>
                  <p>同时，在产品商业路演中，能够站在全局视角，重新梳理产品定位、核心卖点与应用场景，并以路演逻辑整合产品价值、技术可行性与商业前景。这进一步提升了在综合设计与商业推广中的跨部门沟通、公众表达、商业叙述展示能力。</p>
                  <p>我明白AI时代的设计重点已从复杂的“界面布局”转向“提示提示工程”与“意识识别反馈”。基于对前端技术及用户心理的理解，我能够更加敏锐地捕捉AI在自然语言交互与多模态反馈中的体验断层，从而构建“人性化”与“确定性”的智能产品。</p>
                  </div>
              </section>
              
              <!-- ② 视频块 -->
              <section class="panel video">
                <div class="media">
                  <video src="assets/video/rpg.mp4" preload="none" controls playsinline></video>
                </div>
                <div class="v-name">“小程序原型” — 列表/详情/过场动效</div>
              </section>

            </div>
          `;
        }

      }
      // 显示弹层
      subpage.classList.add('active');
      requestAnimationFrame(()=>{ bg?._blobsCtl?.resize(); bg?._blobsCtl?.scatter(); });

      currentKey = key;
      subpage.dataset.currentKey = key;

      // 只绑定一次，点击“非内容区”就切到下一个
      if (!subpage._bindCycle){
        subpage._bindCycle = true;
        subpage.addEventListener('click', (e) => {
          // 落在内容区就不切换
          if (e.target.closest('.work-content')) return;
          openWork(nextKey(currentKey));
        });
      }

      // 面板进入视口淡入（root 用 viewport）
      (function revealOnIntersect(){
        const panels = subpage.querySelectorAll('.panel');
        if (!panels.length) return;
        const io = new IntersectionObserver((es)=>{
          es.forEach(e => e.isIntersecting && e.target.classList.add('is-in'));
        }, { root: null, threshold: .15 });
        panels.forEach(p => io.observe(p));
      })();



      // 关闭（左上角按钮）
      const closeWork = () => subpage.classList.remove('active');
      if (exit){ exit.onclick = closeWork; }

      // Lightbox（点媒体放大）
      const lb = document.getElementById('lightbox');
      const lbSlot = lb?.querySelector('.lb-slot');
      const lbExit = lb?.querySelector('.lb-exit');
      function openLB(node){
        if (!lb || !lbSlot) return;
        lbSlot.innerHTML = '';
        const clone = node.cloneNode(true);
        if (clone.tagName === 'VIDEO') clone.setAttribute('controls','');
        lbSlot.appendChild(clone);
        lb.classList.add('active');
      }
      function closeLB(){ if(lb) lb.classList.remove('active'); if(lbSlot) lbSlot.innerHTML = ''; }
      if (lbExit) lbExit.onclick = closeLB;
      subpage.onclick = (e)=>{
        const media = e.target.closest('.p-media video, .p-media img');
        if (media) openLB(media);
      };
      // 代理点击媒体进入 Lightbox
      subpage.addEventListener('click', (e)=>{
        const media = e.target.closest('.proj-media img, .proj-media video');
        if (media) openLB(media);
      }, { once:true });
    }

    // —— 点击打开子界面：用 pointer 事件避免被 setPointerCapture 吞掉 click —— //
    if (deck) {
      let dragging = false;
      let moved = false;
      let startX = 0;
      let downTarget = null;

      deck.addEventListener('pointerdown', (e) => {
        dragging = true;
        moved = false;
        startX = e.clientX;
        downTarget = e.target;            // 记住按下时命中的元素
      });

      deck.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        if (Math.abs(e.clientX - startX) > 6) moved = true; // 超过 6px 视作拖动
      });

      deck.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;

        // 仅当不是拖拽，才当“点击卡片”
        if (!moved) {
          // 兼容：用抬起的 target 与按下时的 target 双重兜底找 .wcard
          const card = (e.target.closest && e.target.closest('.wcard'))
                    || (downTarget && downTarget.closest && downTarget.closest('.wcard'));
          if (!card) return;

          // 若卡片外层包了 <a>，阻止默认跳转，用弹层代替
          const a = (e.target.closest && e.target.closest('a')) || (downTarget && downTarget.closest && downTarget.closest('a'));
          if (a) e.preventDefault();
          // ✅ 关键：阻止这一击继续冒泡到“背景点击退场”的监听
          e.stopImmediatePropagation();
          e.stopPropagation();

          openWork(card.dataset.key);
        }
      });

      // 兼容：有些浏览器在 pointercancel 时不触发 click
      deck.addEventListener('pointercancel', () => { dragging = false; });
    }


    // 首屏进场：标题/卡片顺序浮现
    //requestAnimationFrame(()=>{
      //cards.forEach((c,i)=>{
        //c.style.opacity='0'; c.style.transform+=' translateZ(-40px)';
        //setTimeout(()=>{
          //c.style.transition='transform .6s cubic-bezier(.2,.8,.2,1), opacity .6s ease';
          //c.style.opacity='1'; c.style.transform=c.style.transform.replace(' translateZ(-40px)','');
        //}, 120 + i*90);
      //});
    //});
  }

  /* DOM Loaded：按页面选择初始化（不影响其它页） */
  document.addEventListener('DOMContentLoaded', () => {
    const inWorks =
      !!document.getElementById('works') ||
      document.body.classList.contains('works-mode');

    if (inWorks) {
      console.log('[works] initWorksPage()');
      initWorksPage();
    } else {
      console.log('[works] skip (not works page)');
    }
  });


})();

