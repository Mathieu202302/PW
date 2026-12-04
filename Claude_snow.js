/* Snowfall for the holiday season.
   It switches itself off on the date set in data.js (`snow: {until: ...}`), and a visitor can turn it off in the footer.
   TO REMOVE IT FOR GOOD, delete these five things:
     1. this file (Claude_snow.js)
     2. the `snow:` line in data.js
     3. the block marked "SNOW" in site.js, plus the snowBar() call in renderFooter() and the snowRun() call in renderAll()
     4. the snow_on / snow_off strings in i18n.js
     5. the .snow-btn rule in site.css
   Nothing else on the site depends on it. */
(function(){
  var cv = null, ctx = null, flakes = [], raf = 0, W = 0, H = 0, dpr = 1, last = 0, wired = false, nextCheck = 0;

  function rnd(a, b){ return a + Math.random() * (b - a); }
  function dark(){ return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function expired(){
    var s = window.SITE && window.SITE.snow, end = s ? Date.parse(s.until) : NaN;
    return isNaN(end) || Date.now() >= end;
  }
  function flake(top){
    var r = Math.pow(Math.random(), 1.6) * 3.4 + 1.1;           /* mostly small, a few big */
    return {x: rnd(0, W), y: top ? rnd(-20, -4) : rnd(0, H), r: r, vy: 22 + r * 11 + rnd(0, 10), sw: rnd(8, 22), sp: rnd(.5, 1.4), ph: rnd(0, 6.28),
            a: rnd(.55, .95), rot: rnd(0, 6.28), vr: rnd(-.6, .6), star: r > 3.5};
  }
  function size(){
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var want = Math.round(Math.min(130, Math.max(28, W * H / 14000)));
    while(flakes.length < want) flakes.push(flake(false));
    if(flakes.length > want) flakes.length = want;
  }
  function draw(f, night){
    ctx.globalAlpha = f.a;
    if(f.star){
      ctx.strokeStyle = night ? '#FFFFFF' : '#5F82B8'; ctx.lineWidth = night ? 1 : 1.4; ctx.lineCap = 'round';
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.beginPath();
      for(var k = 0; k < 3; k++){
        var an = k * Math.PI / 3, dx = Math.cos(an) * f.r * 1.5, dy = Math.sin(an) * f.r * 1.5;
        ctx.moveTo(-dx, -dy); ctx.lineTo(dx, dy);
      }
      ctx.stroke(); ctx.restore();
      return;
    }
    if(!night){ ctx.fillStyle = 'rgba(85,120,175,.7)'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 1.2, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.2832); ctx.fill();
  }
  function frame(now){
    raf = 0;
    if(!cv) return;
    if(now > nextCheck){ nextCheck = now + 30000; if(expired()){ stop(); return; } }
    var dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    var wind = Math.sin(now / 7000) * 14, night = dark();
    ctx.clearRect(0, 0, W, H);
    for(var i = 0; i < flakes.length; i++){
      var f = flakes[i];
      f.y += f.vy * dt;
      f.x += (Math.sin(now / 1000 * f.sp + f.ph) * f.sw + wind) * dt;
      f.rot += f.vr * dt;
      if(f.y > H + 8){ flakes[i] = f = flake(true); }
      if(f.x < -10) f.x = W + 8; else if(f.x > W + 10) f.x = -8;
      draw(f, night);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  function onVis(){
    if(document.hidden){ if(raf){ cancelAnimationFrame(raf); raf = 0; } }
    else if(cv && !raf){ last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  var rz = 0;
  function onSize(){ if(rz) return; rz = requestAnimationFrame(function(){ rz = 0; if(cv) size(); }); }

  function start(){
    if(cv || expired()) return;
    cv = document.createElement('canvas'); cv.id = 'snowCanvas'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:30;pointer-events:none';
    ctx = cv.getContext('2d'); if(!ctx){ cv = null; return; }
    document.body.appendChild(cv); flakes = []; size();
    if(!wired){ wired = true; window.addEventListener('resize', onSize); document.addEventListener('visibilitychange', onVis); }
    last = performance.now(); nextCheck = last + 30000; onVis();
  }
  function stop(){
    if(raf){ cancelAnimationFrame(raf); raf = 0; }
    if(cv && cv.parentNode) cv.parentNode.removeChild(cv);
    cv = ctx = null; flakes = [];
  }
  window.SNOW = {start: start, stop: stop, running: function(){ return !!cv; }};
})();
