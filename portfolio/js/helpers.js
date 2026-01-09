(function (global) {
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function now() {
    try {
      if (typeof performance !== 'undefined' && performance.now) return performance.now();
      if (typeof Date !== 'undefined' && Date.now) return Date.now();
      return new Date().getTime();
    } catch { return 0; }
  }
  function easeInOutCubic(t){ return t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2; }

  // hex <-> hsl
  function hexToRgb(hex){
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return m ? { r:parseInt(m[1],16), g:parseInt(m[2],16), b:parseInt(m[3],16) } : {r:0,g:0,b:0};
  }
  function rgbToHsl(r,g,b){
    r/=255; g/=255; b/=255;
    const max=Math.max(r,g,b), min=Math.min(r,g,b);
    let h,s,l=(max+min)/2;
    if(max===min){ h=s=0; }
    else{
      const d=max-min;
      s = l>0.5 ? d/(2-max-min) : d/(max+min);
      switch(max){ case r:h=(g-b)/d+(g<b?6:0);break; case g:h=(b-r)/d+2;break; default:h=(r-g)/d+4; }
      h/=6;
    }
    return {h:h*360,s:s*100,l:l*100};
  }
  function hslToRgb(h,s,l){
    h/=360; s/=100; l/=100;
    function f(p,q,t){ if(t<0)t+=1; if(t>1)t-=1; if(t<1/6)return p+(q-p)*6*t; if(t<1/2)return q; if(t<2/3)return p+(q-p)*(2/3-t)*6; return p; }
    let r,g,b; if(s===0){ r=g=b=l; } else { const q=l<.5? l*(1+s) : l+s-l*s; const p=2*l-q; r=f(p,q,h+1/3); g=f(p,q,h); b=f(p,q,h-1/3); }
    return { r:Math.round(r*255), g:Math.round(g*255), b:Math.round(b*255) };
  }
  function rgbToHex(r,g,b){ const h=v=>('0'+v.toString(16)).slice(-2); return '#'+h(r)+h(g)+h(b); }
  function lerpHue(h1,h2,t){ let d=(h2-h1+360)%360; if(d>180) d-=360; return (h1+d*t+360)%360; }
  function lerpColorHsl(hex1, hex2, t){
    const a = rgbToHsl(...Object.values(hexToRgb(hex1)));
    const b = rgbToHsl(...Object.values(hexToRgb(hex2)));
    const h = lerpHue(a.h,b.h,t), s = lerp(a.s,b.s,t), l = lerp(a.l,b.l,t);
    const {r,g,b:bb} = hslToRgb(h,s,l);
    return rgbToHex(r,g,bb);
  }

  function tween(duration, update, done, easing=easeInOutCubic){
    const t0 = now(); let raf=null;
    function frame(){
      const t = Math.max(0, Math.min(1, (now()-t0)/duration));
      update(easing(t), t);
      if (t < 1) raf = requestAnimationFrame(frame); else if (done) done();
    }
    raf = requestAnimationFrame(frame);
    return () => raf && cancelAnimationFrame(raf);
  }

  // 小自检
  try {
    console.assert(/^#[0-9a-f]{6}$/i.test(lerpColorHsl('#000000','#ffffff',0.5)));
    console.log('[TEST] helpers.js OK');
  } catch (e) { console.warn('[TEST] helpers.js FAIL', e); }

  global.Helpers = { clamp, lerp, now, easeInOutCubic, lerpColorHsl, tween };
})(window);
