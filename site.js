/* Shared behavior for every page: header, footer, gallery, lightbox, language switch and page content.
   Page content lives in data.js. Interface text lives in i18n.js. */
(function(){
'use strict';
var S = window.SITE, P = S.profile, I = window.I18N;
var NAME_EN = (P.name && P.name.en) || P.name;   /* header and footer always show the English name */
var $ = function(s, r){ return (r||document).querySelector(s); };
var $$ = function(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); };
var esc = function(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
var page = document.body.getAttribute('data-page');
var main = $('#main');

/* ================= Language ================= */
var lang = 'en';
/* The site opens in the visitor's device language. A choice made with the EN / 中文 switch is kept only
   for the current visit (all pages), so the next visit starts from the device language again. */
function detectLang(){
  var q = ''; try{ q = new URLSearchParams(location.search).get('lang') || ''; }catch(e){}
  if(q === 'en' || q === 'zh') return q;
  try{ localStorage.removeItem('lang'); }catch(e){}
  try{ var s = sessionStorage.getItem('lang'); if(s === 'en' || s === 'zh') return s; }catch(e){}
  var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'en'];
  for(var i = 0; i < list.length; i++){ if(/^zh/i.test(list[i])) return 'zh'; if(/^en/i.test(list[i])) return 'en'; }
  return 'en';
}
function L(v){ return (v && typeof v === 'object' && 'en' in v) ? (v[lang] || v.en) : v; }
function t(key){
  var v = I[lang][key]; if(v === undefined) v = I.en[key];
  return typeof v === 'function' ? v.apply(null, Array.prototype.slice.call(arguments, 1)) : v;
}

/* ================= Placeholder art (used until a real src is set) ================= */
function rng(seed){ var s = (seed || 1) >>> 0; return function(){ s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function head(w, h, stops){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
    stops.map(function(s){ return '<stop offset="'+s[0]+'" stop-color="'+s[1]+'"/>'; }).join('') + '</linearGradient></defs><rect width="'+w+'" height="'+h+'" fill="url(#g)"/>';
}
function hillsSVG(seed, w, h, hue){
  var r = rng(seed), svg = head(w, h, [[0,'hsl('+hue+',50%,64%)'],[1,'hsl('+(hue+25)+',60%,88%)']]);
  svg += '<circle cx="'+(w*(.2+r()*.6))+'" cy="'+(h*(.16+r()*.18))+'" r="'+(Math.min(w,h)*.07)+'" fill="hsla(45,90%,93%,.9)"/>';
  for(var l=0; l<4; l++){
    var base = h*(.5+l*.1), amp = h*(.12-l*.016), pts = [], i;
    for(i=0; i<=6; i++) pts.push([w*i/6, base + (r()-.5)*2*amp]);
    var d = 'M0,'+h+' L'+pts[0][0]+','+pts[0][1];
    for(i=1; i<pts.length; i++){ d += ' Q'+pts[i-1][0]+','+pts[i-1][1]+' '+((pts[i-1][0]+pts[i][0])/2)+','+((pts[i-1][1]+pts[i][1])/2); }
    d += ' L'+w+','+pts[6][1]+' L'+w+','+h+' Z';
    svg += '<path d="'+d+'" fill="hsl('+(hue+10*l)+','+(32-l*4)+'%,'+(48-l*10)+'%)"/>';
  }
  return svg + '</svg>';
}
function citySVG(seed, w, h, hue){
  var r = rng(seed), svg = head(w, h, [[0,'hsl('+hue+',45%,16%)'],[.6,'hsl('+(hue+20)+',50%,38%)'],[1,'hsl('+(hue+45)+',65%,68%)']]);
  svg += '<circle cx="'+(w*(.2+r()*.6))+'" cy="'+(h*.2)+'" r="'+(Math.min(w,h)*.05)+'" fill="hsla(50,60%,92%,.9)"/>';
  [[.18,.38,'hsl('+hue+',28%,24%)',false],[.12,.3,'hsl('+hue+',30%,8%)',true]].forEach(function(L){
    for(var x=-10; x<w;){
      var bw = w*(.05+r()*.08), bh = h*(L[0]+r()*L[1]);
      svg += '<rect x="'+x+'" y="'+(h-bh)+'" width="'+bw+'" height="'+bh+'" fill="'+L[2]+'"/>';
      if(L[3]){
        for(var wy=h-bh+bw*.18; wy<h-bw*.2; wy+=bw*.22){
          for(var wx=x+bw*.14; wx<x+bw-bw*.2; wx+=bw*.2){
            if(r() < .32) svg += '<rect x="'+wx+'" y="'+wy+'" width="'+(bw*.08)+'" height="'+(bw*.1)+'" fill="hsla(46,95%,70%,.85)"/>';
          }
        }
      }
      x += bw + w*.004;
    }
  });
  return svg + '</svg>';
}
function boxSVG(seed, w, h, hue){
  var bw = w*.56, bh = h*.42, x = (w-bw)/2 - w*.04, y = h*.36, d = bw*.22;
  var svg = head(w, h, [[0,'hsl('+hue+',22%,88%)'],[1,'hsl('+hue+',22%,72%)']]);
  svg += '<ellipse cx="'+(x+bw/2+d/2)+'" cy="'+(y+bh+h*.02)+'" rx="'+(bw*.62)+'" ry="'+(h*.025)+'" fill="rgba(0,0,0,.18)"/>';
  svg += '<polygon points="'+x+','+y+' '+(x+d)+','+(y-d*.6)+' '+(x+bw+d)+','+(y-d*.6)+' '+(x+bw)+','+y+'" fill="hsl('+hue+',55%,60%)"/>';
  svg += '<polygon points="'+(x+bw)+','+y+' '+(x+bw+d)+','+(y-d*.6)+' '+(x+bw+d)+','+(y+bh-d*.6)+' '+(x+bw)+','+(y+bh)+'" fill="hsl('+hue+',55%,30%)"/>';
  svg += '<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+bh+'" fill="hsl('+hue+',55%,42%)"/>';
  svg += '<rect x="'+x+'" y="'+(y+bh*.4)+'" width="'+bw+'" height="'+(bh*.14)+'" fill="hsla(0,0%,100%,.82)"/>';
  svg += '<circle cx="'+(x+bw/2)+'" cy="'+(y+bh*.2)+'" r="'+(bw*.07)+'" fill="hsla(45,90%,80%,.9)"/>';
  return svg + '</svg>';
}
function bricksSVG(seed, w, h, hue){
  var r = rng(seed), svg = head(w, h, [[0,'hsl('+hue+',18%,92%)'],[1,'hsl('+hue+',18%,76%)']]);
  var W = w*.66, u = W/6, x0 = (w-W)/2, bh = h*.105, y0 = h*.66;
  var rows = [[3,3],[2,3,1],[3,3],[1,3,2]], cols = [hue, hue+55, hue+190, hue+310, hue+120];
  svg += '<ellipse cx="'+(w/2)+'" cy="'+(y0+bh+h*.012)+'" rx="'+(W*.62)+'" ry="'+(h*.022)+'" fill="rgba(0,0,0,.16)"/>';
  rows.forEach(function(row, ri){
    var x = x0, y = y0 - ri*bh;
    row.forEach(function(n){
      var bw = n*u, c = cols[Math.floor(r()*cols.length)];
      svg += '<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+bh+'" fill="hsl('+c+',68%,48%)" stroke="rgba(0,0,0,.28)" stroke-width="1.5"/>';
      for(var k=0; k<n; k++){
        var sx = x + k*u + u*.2;
        svg += '<rect x="'+sx+'" y="'+(y-bh*.2)+'" width="'+(u*.6)+'" height="'+(bh*.22)+'" rx="'+(bh*.06)+'" fill="hsl('+c+',68%,56%)" stroke="rgba(0,0,0,.28)" stroke-width="1.5"/>';
      }
      x += bw;
    });
  });
  return svg + '</svg>';
}
function carSVG(seed, w, h, hue){
  var cx = w*.12, cw = w*.76, base = h*.58, bh = h*.1, rr = bh*.66;
  var svg = head(w, h, [[0,'hsl('+hue+',16%,92%)'],[1,'hsl('+hue+',16%,78%)']]);
  svg += '<rect x="'+(w*.06)+'" y="'+(base+rr)+'" width="'+(w*.88)+'" height="'+(h*.022)+'" fill="hsl('+hue+',14%,34%)"/>';
  svg += '<ellipse cx="'+(w/2)+'" cy="'+(base+rr)+'" rx="'+(cw*.5)+'" ry="'+(h*.012)+'" fill="rgba(0,0,0,.2)"/>';
  var P = function(a,b){ return (cx+cw*a).toFixed(1)+','+(base-bh*b).toFixed(1); };
  svg += '<path d="M'+P(0,0)+' L'+P(0,.9)+' Q'+P(.03,1.05)+' '+P(.14,1.08)+' L'+P(.36,1.1)+' L'+P(.46,2.15)+' L'+P(.7,2.15)+' L'+P(.86,1.14)+' L'+P(.97,1.0)+' L'+P(1,.9)+' L'+P(1,0)+' Z" fill="hsl('+hue+',68%,44%)" stroke="rgba(0,0,0,.3)" stroke-width="1.5"/>';
  svg += '<path d="M'+P(.39,1.2)+' L'+P(.47,2.0)+' L'+P(.58,2.0)+' L'+P(.58,1.2)+' Z M'+P(.61,1.2)+' L'+P(.61,2.0)+' L'+P(.69,2.0)+' L'+P(.8,1.2)+' Z" fill="hsl('+hue+',30%,86%)"/>';
  svg += '<rect x="'+(cx+cw*.02)+'" y="'+(base-bh*.7)+'" width="'+(cw*.05)+'" height="'+(bh*.22)+'" fill="hsl(48,90%,75%)"/>';
  [.22,.78].forEach(function(f){
    var wx = cx + cw*f;
    svg += '<circle cx="'+wx+'" cy="'+base+'" r="'+rr+'" fill="#1b1f21"/><circle cx="'+wx+'" cy="'+base+'" r="'+(rr*.5)+'" fill="hsl('+hue+',10%,72%)"/><circle cx="'+wx+'" cy="'+base+'" r="'+(rr*.14)+'" fill="#1b1f21"/>';
  });
  return svg + '</svg>';
}
function pawAt(cx, cy, s, fill, op, rot){
  var g = '<g transform="rotate('+rot+' '+cx+' '+cy+')" fill="'+fill+'" fill-opacity="'+op+'">';
  g += '<ellipse cx="'+cx+'" cy="'+(cy+s*.1)+'" rx="'+(s*.19)+'" ry="'+(s*.15)+'"/>';
  g += '<circle cx="'+(cx-s*.13)+'" cy="'+(cy+s*.03)+'" r="'+(s*.075)+'"/><circle cx="'+(cx+s*.13)+'" cy="'+(cy+s*.03)+'" r="'+(s*.075)+'"/>';
  [[-.27,-.1,-24],[-.1,-.26,-8],[.1,-.26,8],[.27,-.1,24]].forEach(function(t){
    g += '<ellipse cx="'+(cx+s*t[0])+'" cy="'+(cy+s*t[1])+'" rx="'+(s*.075)+'" ry="'+(s*.105)+'" transform="rotate('+t[2]+' '+(cx+s*t[0])+' '+(cy+s*t[1])+')"/>';
  });
  return g + '</g>';
}
function pawSVG(seed, w, h, hue){
  var r = rng(seed), s = Math.min(w, h), ink = 'hsl('+(hue+8)+',42%,24%)';
  var svg = head(w, h, [[0,'hsl('+hue+',58%,88%)'],[1,'hsl('+(hue+22)+',50%,70%)']]);
  svg += '<ellipse cx="'+(w/2)+'" cy="'+(h*.9)+'" rx="'+(w*.6)+'" ry="'+(h*.16)+'" fill="hsla('+hue+',40%,40%,.18)"/>';
  svg += pawAt(w*(.3+r()*.1), h*(.74+r()*.04), s*.52, ink, .22, -18+r()*10);
  svg += pawAt(w*(.58+r()*.1), h*(.5+r()*.05), s*.78, ink, .9, 10+r()*10);
  return svg + '</svg>';
}
function artURI(a, w, h){
  var f = a.kind === 'city' ? citySVG : a.kind === 'bricks' ? bricksSVG : a.kind === 'car' ? carSVG : a.kind === 'box' ? boxSVG : a.kind === 'paw' ? pawSVG : hillsSVG;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(f(a.seed, w, h, a.hue));
}
function dims(it){ return {w: it.w || 800, h: it.h || 1000}; }
function ytThumb(id){ return 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg'; }
function driveImg(id, px){ return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w' + (px || 900); }
function hasImg(it){ return !!(it.src || it.drive); }
function srcOf(it, px){ var d = dims(it); return it.src || (it.drive ? driveImg(it.drive, px) : (it.video ? ytThumb(it.video) : artURI(it.art, d.w, d.h))); }

/* ================= Header, navigation, footer ================= */
/* The mini tools, in the order of the cards, tabs and menu. One that has its own page names it in `page`;
   the others are parts of tools.html. `beta` adds the Beta label. */
var MINI_TOOLS = [
  {id:'time', name:'time_h', note:'time_card'},
  {id:'units', name:'unit_h', note:'unit_card'},
  {id:'latex', name:'latex_h', note:'latex_card'},
  {id:'transcribe', name:'tr_h', note:'tr_card', page:'Claude_transcribe.html', beta:true}
];
function betaTag(){ return ' <span class="beta">'+esc(t('beta'))+'</span>'; }
/* The phone menu stays short. `phone` in the list below is how many entries it shows under a heading (left out: all).
   When some are left off, "More..." leads to the page with all of them. With 0, only the heading shows.
   Wide screens still show every entry in the drop-down list. */
function subList(n){
  var keep = n.phone === undefined ? n.sub.length : n.phone, cut = !!n.more && keep > 0 && n.sub.length > keep;
  return n.sub.map(function(s, i){ return '<li'+(i >= keep ? ' class="sub-extra"' : '')+'><a href="'+s.href+'">'+esc(s.label)+(s.beta ? betaTag() : '')+'</a></li>'; }).join('') +
    (cut ? '<li class="sub-more"><a href="'+n.more+'" aria-label="'+esc(t('more_albums'))+'">'+esc(t('more'))+'</a></li>' : '');
}
function renderHeader(){
  var h = $('#top'), isOpen = h.classList.contains('open');
  var NAV = [
    {key:'photography', label:t('photography'), href:'photography.html', phone:2,
     sub:S.albums.map(function(a){ return {label:L(a.name), href:'photography.html#'+a.id}; }), more:'photography.html#all'},
    {key:'collections', label:t('collections'), href:'collections.html',
     sub:S.collections.map(function(c){ return {label:L(c.name), href:'collections.html#'+c.id}; })},
    {key:'life', label:t('life'), href:'life.html', phone:0,
     sub:S.life.albums.map(function(a){ return {label:L(a.name), href:'life.html#'+a.id}; }), more:'life.html#all'},
    {key:'tools', label:t('tools'), href:'tools.html', phone:0,
     sub:MINI_TOOLS.map(function(x){ return {label:t(x.name), href:x.page || 'tools.html#'+x.id, beta:x.beta}; })},
    {key:'career', label:t('career'), href:'career.html'},
    {key:'about', label:t('about'), href:'about.html'}
  ];
  h.innerHTML =
    '<div class="top-in"><a class="brand" href="index.html"><img src="logo-small.png" width="420" height="218" alt=""><span>'+esc(NAME_EN)+'</span></a>' +
    themeBtn().replace('class="theme-btn"','class="theme-btn top-theme"') + '<button type="button" class="menu-btn" aria-expanded="'+isOpen+'" aria-controls="nav">'+esc(t('menu'))+'</button>' +
    '<nav class="nav" id="nav" aria-label="'+esc(t('nav_main'))+'"><ul class="nav-list">' + NAV.map(function(n){
      var cur = n.key === page || (n.key === 'tools' && page === 'transcribe') ? ' aria-current="page"' : '';
      if(!n.sub) return '<li class="nav-item"><a class="nav-link" href="'+n.href+'"'+cur+'>'+esc(n.label)+'</a></li>';
      return '<li class="nav-item has-sub'+(cur ? ' cur' : '')+'"><a class="nav-link" href="'+n.href+'"'+cur+'>'+esc(n.label)+'</a>' +
        '<button type="button" class="caret" aria-expanded="false" aria-haspopup="true" aria-label="'+esc(t('open_menu', n.label))+'"></button>' +
        '<ul class="sub'+(n.phone === 0 ? ' sub-none' : '')+'">' + subList(n) + '</ul></li>';
    }).join('') + '</ul>' +
    '<div class="nav-tools"><div class="lang" role="group" aria-label="'+esc(t('lang_group'))+'">' +
      '<button type="button" lang="en" data-lang="en" aria-pressed="'+(lang === 'en')+'" aria-label="English">EN</button>' +
      '<button type="button" lang="zh-Hant-TW" data-lang="zh" aria-pressed="'+(lang === 'zh')+'" aria-label="繁體中文">中文</button>' +
    '</div>' + themeBtn() + '</div></nav></div><div class="progress" id="progress"></div>';
  updateProgress(); setHdr();
}
function setHdr(){ var h = $('#top'); if(h) document.documentElement.style.setProperty('--hdr', h.offsetHeight + 'px'); }
var SUN = '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>';
var MOON = '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.2A8 8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2z"/></svg>';
function themeLabel(){ return t(window.THEME && THEME.get() === 'dark' ? 'theme_to_light' : 'theme_to_dark'); }
function themeBtn(){ var l = esc(themeLabel()); return '<button type="button" class="theme-btn" title="'+l+'" aria-label="'+l+'">'+SUN+MOON+'</button>'; }
function syncThemeBtn(){ var l = themeLabel(); $$('.theme-btn').forEach(function(b){ b.setAttribute('aria-label', l); b.setAttribute('title', l); }); }
if(window.THEME) THEME.onchange(syncThemeBtn);
function closeSubs(except){
  $$('#top .has-sub.open').forEach(function(li){ if(li !== except){ li.classList.remove('open'); $('.caret', li).setAttribute('aria-expanded','false'); } });
}
function updateProgress(){
  var bar = $('#progress'); if(!bar) return;
  var d = document.documentElement.scrollHeight - innerHeight;
  bar.style.transform = 'scaleX(' + (d > 0 ? Math.min(1, scrollY / d) : 0) + ')';
}
function bindHeaderOnce(){
  var h = $('#top');
  h.addEventListener('click', function(e){
    var m = e.target.closest('.menu-btn'), c = e.target.closest('.caret'), g = e.target.closest('[data-lang]'), th = e.target.closest('.theme-btn');
    if(th){ THEME.toggle(); }
    else if(m){ var open = !h.classList.contains('open'); h.classList.toggle('open', open); m.setAttribute('aria-expanded', String(open)); }
    else if(c){ e.stopPropagation(); var li = c.parentNode, o = !li.classList.contains('open'); closeSubs(li); li.classList.remove('dismissed'); li.classList.toggle('open', o); c.setAttribute('aria-expanded', String(o)); }
    else if(g){ setLang(g.getAttribute('data-lang')); }
  });
  document.addEventListener('click', function(e){ if(!e.target.closest('.has-sub')) closeSubs(null); });
  /* Choosing any link in the navigation closes its list (and the phone menu), even when it leads to the page you are already on. */
  h.addEventListener('click', function(e){
    var lk = e.target.closest ? e.target.closest('.nav a') : null; if(!lk) return;
    closeSubs(null);
    var li = lk.closest('.has-sub'); if(li) li.classList.add('dismissed');
    if(h.classList.contains('open')){ h.classList.remove('open'); var mb = $('.menu-btn', h); if(mb) mb.setAttribute('aria-expanded', 'false'); }
    if(lk.blur) lk.blur();
  });
  /* a closed list may open again once the pointer has left it or the keyboard comes back to it */
  document.addEventListener('mouseover', function(e){
    $$('.has-sub.dismissed', h).forEach(function(li){ if(!li.contains(e.target)) li.classList.remove('dismissed'); });
  });
  h.addEventListener('focusin', function(e){
    $$('.has-sub.dismissed', h).forEach(function(li){ li.classList.remove('dismissed'); });
  });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape'){
      closeSubs(null);
      if(document.activeElement && document.activeElement.closest && document.activeElement.closest('.sub')) document.activeElement.blur();
    }
  });
  var tick = false;
  addEventListener('scroll', function(){ if(!tick){ tick = true; requestAnimationFrame(function(){ updateProgress(); tick = false; }); } }, {passive:true});
}
var footRO = null;
function syncFooterLogo(){
  var tx = $('.foot-txt'), logo = $('.foot-logo'); if(!tx || !logo) return;
  function fit(){ var h = Math.round(tx.getBoundingClientRect().height); if(h > 0) logo.style.height = h + 'px'; }
  fit();
  if(footRO){ footRO.disconnect(); footRO = null; }
  if(window.ResizeObserver){ footRO = new ResizeObserver(fit); footRO.observe(tx); }
}
function shopLink(){
  var u = ''; (S.collections || []).forEach(function(c){ if(!u && c.shop && c.shop.url) u = c.shop.url; });
  return u ? '<li><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(t('shop_btn'))+'</a></li>' : '';
}
function renderFooter(){
  $('#foot').innerHTML =
    '<div class="shell foot-in"><div class="foot-id"><img class="foot-logo" src="footer-logo.png" width="560" height="560" alt="" aria-hidden="true">' +
    '<div class="foot-txt"><p class="foot-h display">'+esc(t('foot_h'))+'</p><p class="foot-sub">'+esc(t('foot_sub'))+'</p>' +
    '<a class="btn solid foot-cta" href="contact.html">'+esc(t('contact_btn'))+'</a></div></div>' +
    '<ul class="links">' + shopLink() +
    P.links.map(function(l){ return '<li><a href="'+esc(l.href)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label)+'</a></li>'; }).join('') +
    '</ul></div><div class="shell copy"><p>'+esc(t('foot_rights', NAME_EN))+'</p><p class="legal">'+esc(t('foot_legal', NAME_EN))+'</p><p class="legal">'+esc(t('foot_stats'))+'</p>'+snowBar()+versionHTML()+'</div>';
  syncFooterLogo();
  bindSnow();
}

/* ================= SNOW (seasonal) =================
   Falling snow until the date in data.js (`snow.until`). Visitors can turn it off in the footer, and it is not shown to
   people who asked their device for less motion. The effect itself is in Claude_snow.js, which loads only while it is wanted.
   To remove it for good, follow the list at the top of Claude_snow.js. */
var snowWanted = true; try{ snowWanted = localStorage.getItem('snow') !== 'off'; }catch(e){}
function snowActive(){
  var s = S.snow; if(!s || REDUCED || page === 'transcribe') return false;
  var end = Date.parse(s.until); return !isNaN(end) && Date.now() < end;
}
function snowBar(){
  return snowActive() ? '<p class="legal"><button type="button" class="snow-btn" id="snowBtn" aria-pressed="'+(snowWanted ? 'true' : 'false')+'">'+esc(t(snowWanted ? 'snow_off' : 'snow_on'))+'</button></p>' : '';
}
function snowRun(){
  if(!snowActive()) return;
  if(!snowWanted){ if(window.SNOW) window.SNOW.stop(); return; }
  if(window.SNOW){ window.SNOW.start(); return; }
  var el = document.createElement('script'); el.src = 'Claude_snow.js?v=' + encodeURIComponent(S.version.number);
  el.onload = function(){ if(snowWanted && window.SNOW) window.SNOW.start(); };
  document.head.appendChild(el);
}
function bindSnow(){
  var b = $('#snowBtn'); if(!b) return;
  b.onclick = function(){
    snowWanted = !snowWanted;
    try{ localStorage.setItem('snow', snowWanted ? 'on' : 'off'); }catch(e){}
    b.textContent = t(snowWanted ? 'snow_off' : 'snow_on'); b.setAttribute('aria-pressed', snowWanted ? 'true' : 'false');
    snowRun();
  };
}

/* ================= Lightbox ================= */
var lb = null, lbState = {list:[], i:0, opener:null, auto:false};
function buildLB(){
  var el = document.createElement('div');
  el.className = 'lb'; el.hidden = true; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label', t('lb_viewer'));
  el.innerHTML =
    '<div class="lb-top"><output aria-live="polite"></output><span class="lb-tools"><span class="lb-zoom"><button type="button" class="lb-btn" data-a="zout" aria-label="'+esc(t('zoom_out'))+'">&minus;</button><button type="button" class="lb-btn" data-a="zin" aria-label="'+esc(t('zoom_in'))+'">+</button></span><button type="button" class="lb-btn" data-a="close">'+esc(t('close'))+'</button></span></div>' +
    '<div class="lb-stage"><button type="button" class="lb-btn lb-nav prev" data-a="prev" aria-label="'+esc(t('prev'))+'">&#8249;</button><img alt="" referrerpolicy="no-referrer"><i class="lb-wm" aria-hidden="true" hidden></i><button type="button" class="lb-btn lb-nav next" data-a="next" aria-label="'+esc(t('next'))+'">&#8250;</button></div>' +
    '<div class="lb-cap"></div><div class="lb-strip" role="group" aria-label="'+esc(t('all_images'))+'"></div>';
  document.body.appendChild(el);
  lb = {el:el, img:$('img', el), wm:$('.lb-wm', el), out:$('output', el), cap:$('.lb-cap', el), strip:$('.lb-strip', el), stage:$('.lb-stage', el), zoomBox:$('.lb-zoom', el), noClose:false};
  el.addEventListener('click', function(e){
    var a = e.target.closest('[data-a]'), j = e.target.closest('[data-j]');
    if(a){ var k = a.getAttribute('data-a'); if(k === 'close') closeLB(); else if(k === 'zin') zoomBy(1.6); else if(k === 'zout') zoomBy(1 / 1.6); else step(k === 'next' ? 1 : -1); }
    else if(j){ lbState.i = parseInt(j.getAttribute('data-j'), 10); showLB(); }
    else if(e.target === lb.stage){ if(lb.noClose){ lb.noClose = false; return; } closeLB(); }
  });
  lb.strip.addEventListener('error', function(e){ if(e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
  bindZoom();
}
/* Zoom: wheel or trackpad pinch, two-finger pinch, double click / double tap, + and - buttons or keys; drag to move around when zoomed in.
   While the photo is not zoomed, a horizontal swipe still goes to the next or previous photo. */
var Z = {s:1, x:0, y:0}, ZMAX = 4, zPtr = {}, zTap = {t:0, x:0, y:0}, zDrag = null, zTimer = null;
function zImg(){ return lb && !lb.img.hidden && lb.img.complete && lb.img.naturalWidth; }
function zClamp(){
  var im = lb.img, w = im.offsetWidth * Z.s, h = im.offsetHeight * Z.s;
  var mx = Math.max(0, (w - lb.stage.clientWidth) / 2), my = Math.max(0, (h - lb.stage.clientHeight) / 2);
  Z.x = Math.max(-mx, Math.min(mx, Z.x)); Z.y = Math.max(-my, Math.min(my, Z.y));
  if(Z.s <= 1.001){ Z.s = 1; Z.x = 0; Z.y = 0; }
}
function zApply(anim){
  zClamp();
  var im = lb.img;
  if(anim){ im.classList.add('zanim'); clearTimeout(zTimer); zTimer = setTimeout(function(){ im.classList.remove('zanim'); placeWM(); }, 260); }
  im.style.transform = Z.s === 1 ? '' : 'translate(' + Z.x + 'px,' + Z.y + 'px) scale(' + Z.s + ')';
  lb.stage.classList.toggle('zoomed', Z.s > 1);
  placeWM();
}
function zReset(){ Z.s = 1; Z.x = 0; Z.y = 0; zPtr = {}; zDrag = null; if(lb){ lb.img.classList.remove('zanim'); lb.img.style.transform = ''; lb.stage.classList.remove('zoomed'); } }
function zoomAt(cx, cy, s2, anim){
  if(!zImg()) return;
  s2 = Math.max(1, Math.min(ZMAX, s2));
  var r = lb.stage.getBoundingClientRect(), px = cx - (r.left + r.width / 2), py = cy - (r.top + r.height / 2), k = s2 / Z.s;
  Z.x = px - k * (px - Z.x); Z.y = py - k * (py - Z.y); Z.s = s2;
  zApply(anim);
}
function zoomBy(f){
  var r = lb.stage.getBoundingClientRect();
  zoomAt(r.left + r.width / 2, r.top + r.height / 2, Z.s * f, true);
}
function bindZoom(){
  var st = lb.stage;
  st.addEventListener('wheel', function(e){
    if(!zImg()) return; e.preventDefault();
    var d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(e.clientX, e.clientY, Z.s * Math.exp(-d * (e.ctrlKey ? 0.01 : 0.002)));
  }, {passive:false});
  st.addEventListener('pointerdown', function(e){
    if(e.target.closest('button') || !zImg()) return;
    zPtr[e.pointerId] = {x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY, t:Date.now()};
    var ids = Object.keys(zPtr);
    zDrag = ids.length === 1 ? {moved:false} : {pinch:true, moved:true};
    if(ids.length === 2){ var a = zPtr[ids[0]], b = zPtr[ids[1]]; zDrag.d = Math.hypot(a.x - b.x, a.y - b.y) || 1; }
  });
  document.addEventListener('pointermove', function(e){
    var p = zPtr[e.pointerId]; if(!p || !lb || lb.el.hidden) return;
    var ids = Object.keys(zPtr), dx = e.clientX - p.x, dy = e.clientY - p.y;
    if(ids.length >= 2 && zDrag && zDrag.pinch){
      var a = zPtr[ids[0]], b = zPtr[ids[1]], mx0 = (a.x + b.x) / 2, my0 = (a.y + b.y) / 2;
      p.x = e.clientX; p.y = e.clientY;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      Z.x += mx - mx0; Z.y += my - my0;
      zoomAt(mx, my, Z.s * d / zDrag.d); zDrag.d = d;
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    if(!zDrag) return;
    if(Math.abs(e.clientX - p.x0) + Math.abs(e.clientY - p.y0) > 6) zDrag.moved = true;
    if(Z.s > 1){ Z.x += dx; Z.y += dy; zApply(); }
  });
  function up(e){
    var p = zPtr[e.pointerId]; if(!p) return;
    delete zPtr[e.pointerId];
    if(!lb || lb.el.hidden || !zDrag) { zDrag = null; return; }
    var wasPinch = zDrag.pinch, moved = zDrag.moved, dx = e.clientX - p.x0;
    if(Object.keys(zPtr).length === 0) zDrag = null; else if(wasPinch){ zDrag = {moved:true}; }
    if(wasPinch) return;
    if(moved){
      lb.noClose = true; setTimeout(function(){ if(lb) lb.noClose = false; }, 0);
      if(Z.s === 1 && Math.abs(dx) > 50 && e.type === 'pointerup') step(dx < 0 ? 1 : -1);
      return;
    }
    var now = Date.now();
    if(now - zTap.t < 320 && Math.hypot(e.clientX - zTap.x, e.clientY - zTap.y) < 30){
      zTap.t = 0;
      if(Z.s > 1.01){ Z.s = 1; Z.x = 0; Z.y = 0; zApply(true); } else zoomAt(e.clientX, e.clientY, 2.6, true);
    } else { zTap = {t:now, x:e.clientX, y:e.clientY}; }
  }
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
}
document.addEventListener('keydown', function(e){
  if(!lb || lb.el.hidden) return;
  var zoomed = Z.s > 1;
  if(e.key === 'Escape'){ if(zoomed){ Z.s = 1; zApply(true); } else closeLB(); }
  else if(e.key === '+' || e.key === '='){ zoomBy(1.6); }
  else if(e.key === '-' || e.key === '_'){ zoomBy(1 / 1.6); }
  else if(e.key === '0'){ Z.s = 1; zApply(true); }
  else if(zoomed && e.key.indexOf('Arrow') === 0){
    e.preventDefault(); var m = 80;
    if(e.key === 'ArrowLeft') Z.x += m; else if(e.key === 'ArrowRight') Z.x -= m; else if(e.key === 'ArrowUp') Z.y += m; else Z.y -= m;
    zApply(true);
  }
  else if(e.key === 'ArrowRight'){ step(1); }
  else if(e.key === 'ArrowLeft'){ step(-1); }
  else if(e.key === 'Home'){ lbState.i = 0; showLB(); }
  else if(e.key === 'End'){ lbState.i = lbState.list.length - 1; showLB(); }
  else if(e.key === 'Tab'){
    var f = $$('button', lb.el); if(!f.length) return;
    var first = f[0], last = f[f.length-1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
});
/* The signature watermark sits in the bottom right corner of the photo itself (not of the whole stage). */
function placeWM(){
  if(!lb || !lb.wm) return;
  var im = lb.img;
  var cur = lbState.list[lbState.i];
  if(im.hidden || !im.complete || !im.naturalWidth || (cur && cur.wm)){ lb.wm.hidden = true; return; }
  var r = im.getBoundingClientRect(), s = lb.stage.getBoundingClientRect(), w = Math.max(40, Math.min(110, Math.round(r.width * 0.13)));
  lb.wm.style.width = w + 'px'; lb.wm.style.height = w + 'px';
  lb.wm.style.left = Math.round(r.right - s.left - w - 12) + 'px';
  lb.wm.style.top = Math.round(r.bottom - s.top - w - 10) + 'px';
  lb.wm.hidden = false;
}
addEventListener('resize', placeWM);
function step(d){ var n = lbState.list.length; lbState.i = (lbState.i + d + n) % n; showLB(); }
function clearVideo(){ var f = $('iframe', lb.stage); if(f) f.remove(); }
function showLB(){
  var it = lbState.list[lbState.i], auto = lbState.auto; lbState.auto = false;
  clearVideo(); zReset(); lb.zoomBox.hidden = !!it.video;
  if(it.video){
    lb.img.hidden = true; lb.wm.hidden = true;
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(it.video) + '?rel=0&hl=' + (lang === 'zh' ? 'zh-TW' : 'en') + (auto ? '&autoplay=1' : '');
    f.title = it.title; f.allowFullscreen = true;
    f.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    lb.stage.insertBefore(f, $('.next', lb.stage));
  } else {
    lb.wm.hidden = true; lb.img.hidden = false; lb.img.onload = placeWM; lb.img.src = it.src; lb.img.alt = it.note || it.title; if(lb.img.complete) placeWM();
  }
  lb.out.textContent = (lbState.i + 1) + ' / ' + lbState.list.length;
  lb.cap.innerHTML = esc(it.title) + (it.note ? '<em>' + esc(it.note) + '</em>' : '') + '<span>' + esc(it.meta) + '</span>';
  $$('button', lb.strip).forEach(function(b, k){
    var on = k === lbState.i; b.setAttribute('aria-current', String(on));
    if(on) b.scrollIntoView({inline:'center', block:'nearest'});
  });
}
function openLB(list, i, opener){
  if(!lb) buildLB();
  lbState = {list:list, i:i, opener:opener, auto:true};
  lb.strip.innerHTML = list.map(function(it, k){
    return '<button type="button" data-j="'+k+'" aria-label="'+esc(t('show', it.title))+'" aria-current="false"><img src="'+(it.thumb || it.src)+'" alt="" referrerpolicy="no-referrer"></button>';
  }).join('');
  lb.el.hidden = false; document.body.style.overflow = 'hidden';
  showLB(); $('[data-a="close"]', lb.el).focus();
}
function closeLB(){
  clearVideo(); zReset(); lb.el.hidden = true; document.body.style.overflow = '';
  if(lbState.opener && lbState.opener.focus && document.contains(lbState.opener)) lbState.opener.focus({preventScroll:true});
}
function resetLB(){ if(lb){ lb.el.remove(); lb = null; document.body.style.overflow = ''; } }

/* ================= Tabs that fold into a list on phones =================
   Used by Photography and Mini tools: wide screens show every tab; on phones the "All" tab stays and the others
   sit in a drop-down list behind one button. Each tab is {id, label}. */
function tabsWithList(all, rest, current, listLabel){
  function tab(x){ return '<a class="chip" href="'+(x.href || '#'+x.id)+'" aria-current="'+(x.id === current)+'">'+esc(x.label)+(x.beta ? betaTag() : '')+'</a>'; }
  return tab(all) +
    '<button type="button" class="chip list-btn'+(current === all.id ? '' : ' on')+'" id="listBtn" aria-expanded="false" aria-controls="listMenu">'+esc(listLabel)+'</button>' +
    '<div class="list-menu" id="listMenu">' + rest.map(tab).join('') + '</div>';
}
function listOpen(){ var b = document.getElementById('listBtn'); return !!b && b.getAttribute('aria-expanded') === 'true'; }
function setList(open){ var b = document.getElementById('listBtn'); if(b) b.setAttribute('aria-expanded', String(open)); }
var listBound = false;
function bindTabList(nav){
  nav.classList.add('has-list');
  nav.addEventListener('click', function(e){
    if(e.target.closest('#listBtn')) setList(!listOpen());
    else if(e.target.closest('#listMenu a')) setList(false);   /* also when the entry picked is already open */
  });
  /* keyboard users: moving on past the list closes it */
  nav.addEventListener('focusout', function(e){ if(e.relatedTarget && !nav.contains(e.relatedTarget)) setList(false); });
  if(listBound) return;
  listBound = true;
  /* pointerdown rather than click: iPhones don't send clicks from blank parts of a page */
  document.addEventListener('pointerdown', function(e){ if(listOpen() && !e.target.closest('.has-list')) setList(false); });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && listOpen()){ setList(false); document.getElementById('listBtn').focus(); }
  });
}

/* ================= Pages ================= */
var hashFn = null, clockT = null;
function onHash(fn){ if(hashFn) removeEventListener('hashchange', hashFn); hashFn = fn; if(fn) addEventListener('hashchange', fn); }
function pageHead(title, text){ return '<div class="page-head"><h1 class="display">'+esc(title)+'</h1>'+(text ? '<p>'+esc(text)+'</p>' : '')+'</div>'; }
function roleList(){ return '<ul class="roles" aria-label="'+esc(t('roles_label'))+'">' + P.roles.map(function(r){ return '<li>'+esc(L(r))+'</li>'; }).join('') + '</ul>'; }
function albumNameIn(albums, id){ var a = albums.filter(function(x){ return x.id === id; })[0]; return a ? L(a.name) : ''; }

/* ---- Home: full-screen opening, then the page ---- */
var heroPlayed = false, heroBound = false;
var REDUCED = false; try{ REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
function heroHTML(H){
  var word = lang === 'zh'
    ? '<span class="hero-zh">'+esc(t('hero_word'))+'</span>'
    : '<canvas class="hero-write" aria-hidden="true"></canvas>';
  return '<section class="hero" id="hero" aria-label="'+esc(t('hero_label'))+'">' +
    '<img class="hero-bg" src="'+driveImg(H.drive, 2200)+'" alt="'+esc(t('hero_alt'))+'" style="object-position:'+esc(H.pos || '50% 50%')+'" fetchpriority="high" referrerpolicy="no-referrer">' +
    '<div class="hero-shade"></div>' +
    '<canvas class="hero-sky" aria-hidden="true"></canvas>' +
    '<div class="hero-title" role="img" aria-label="'+esc(t('hero_word'))+'">'+word+'</div>' +
    '<button type="button" class="scroll-cue" aria-label="'+esc(t('hero_scroll'))+'"><span class="chev"></span><span class="chev"></span></button>' +
    '<p class="hero-cap">'+esc(L(H.caption))+'</p></section>';
}
/* Writes the word "Welcome" like a pen: welcome-write.png holds the letter shapes and, for every pixel, the moment the pen reaches it. */
function writeWelcome(cv, instant){
  var img = new Image();
  img.onload = function(){
    try{
      var w = img.naturalWidth, h = img.naturalHeight; cv.width = w; cv.height = h;
      var oc = document.createElement('canvas'); oc.width = w; oc.height = h;
      var ox = oc.getContext('2d'); ox.drawImage(img, 0, 0);
      var src = ox.getImageData(0, 0, w, h).data, n = w * h, A = new Uint8Array(n), T = new Float32Array(n), i;
      for(i = 0; i < n; i++){ A[i] = src[i * 4]; T[i] = (src[i * 4 + 1] * 256 + src[i * 4 + 2]) / 65535; }
      var ctx = cv.getContext('2d'), out = ctx.createImageData(w, h), px = new Uint32Array(out.data.buffer);
      function paint(p){
        for(var j = 0; j < n; j++){
          var a = A[j]; if(!a){ px[j] = 0; continue; }
          var k = (p - T[j]) / 0.02 + 1; k = k <= 0 ? 0 : (k >= 1 ? 1 : k);
          px[j] = (((a * k) | 0) << 24) | 0xFFFFFF;
        }
        ctx.putImageData(out, 0, 0);
      }
      if(instant){ paint(1.05); cv.classList.add('on'); return; }
      var DUR = 3600, DELAY = 700, t0 = 0;
      paint(0); cv.classList.add('on');
      (function step(now){
        if(!document.contains(cv)) return;
        if(!t0) t0 = now + DELAY;
        var u = Math.max(0, Math.min(1, (now - t0) / DUR));
        paint(1.05 * (u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2));
        if(u < 1) requestAnimationFrame(step);
      })(performance.now());
    }catch(e){ cv.parentNode.classList.add('plain'); }
  };
  img.onerror = function(){ cv.parentNode.classList.add('plain'); };
  img.src = 'welcome-write.png';
}
function heroTarget(){ var s = $('#start'); return s ? Math.round(s.getBoundingClientRect().top + scrollY - $('#top').offsetHeight) : 0; }
/* The home page is a stack of screens. On a computer there are three, each as tall as the window under the menu: Welcome,
   "Hi, welcome to my space", and Explore; one scroll moves to the next. Phones and small windows have two: Welcome, then the page.
   heroStops() gives the scroll position of each screen. */
function homeWide(){ return innerWidth >= 961 && innerHeight >= 560; }
function heroStops(){
  var s = $('#start'); if(!s) return [0];
  var h = $('#top').offsetHeight, at = function(el){ return Math.round(el.getBoundingClientRect().top + scrollY - h); };
  var st = [0, at(s)], b = homeWide() && $('.band', s);
  if(b) st.push(at(b));
  return st;
}
function stopAfter(st, y){ for(var i = 0; i < st.length; i++) if(st[i] > y + 1) return st[i]; return st[st.length - 1]; }
function stopBefore(st, y){ for(var i = st.length - 1; i >= 0; i--) if(st[i] < y - 1) return st[i]; return 0; }
var heroBusy = false, heroTimer = 0;
function heroGo(y){
  heroBusy = true; clearTimeout(heroTimer);
  scrollTo({top: y, behavior: REDUCED ? 'auto' : 'smooth'});
  var tries = 0;
  (function wait(){ if(Math.abs(scrollY - y) < 2 || tries++ > 40){ heroTimer = setTimeout(function(){ heroBusy = false; }, 450); } else setTimeout(wait, 50); })();
}
/* Twinkling stars and a shooting star now and then in the dark sky above the skyline (the photo's top part).
   It is a canvas over the photo, paused while the opening screen is scrolled away or the tab is hidden. With reduced motion the stars stay still. */
var SKY_LINE = .185;     /* where the dark sky ends, as a share of the photo's height */
var SKY_STARS = (function(){ var a = [], i, r; for(i = 0; i < 170; i++){ r = Math.random(); a.push({x: Math.random(), y: Math.pow(Math.random(), .85), r: r < .66 ? .5 + Math.random() * .45 : (r < .92 ? 1 + Math.random() * .5 : 1.6 + Math.random() * .5),
  a: .5 + Math.random() * .5, sp: 1 + Math.random() * 2.6, ph: Math.random() * 6.283, c: Math.random() < .22 ? '190,215,255' : (Math.random() < .2 ? '255,232,200' : '255,255,255')}); } return a; })();
function skyFX(hero, H){
  var cv = $('.hero-sky', hero), img = $('.hero-bg', hero); if(!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d'), W = 0, SH = 0, N = 0, meteor = null, nextM = 0, raf = 0, seen = true, t0 = 0;
  var py = parseFloat(String(H.pos || '50% 50%').split(/\s+/)[1]) / 100; if(isNaN(py)) py = .5;
  function layout(){
    var w = hero.clientWidth, h = hero.clientHeight; if(!w || !h) return;
    var ratio = img.naturalWidth ? img.naturalWidth / img.naturalHeight : 1.5;
    var dh = Math.max(h, w / ratio), sky = Math.round(Math.max(0, Math.min(h, (h - dh) * py + dh * SKY_LINE)));
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    W = w; SH = sky; N = Math.max(0, Math.min(SKY_STARS.length, Math.round(w * sky / 2300)));
    cv.style.height = sky + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(sky * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if(REDUCED || !raf) draw(performance.now());
  }
  function newMeteor(now){
    var dir = Math.random() < .5 ? -1 : 1, ang = (10 + Math.random() * 12) * Math.PI / 180, sp = 560 + Math.random() * 260;
    meteor = {x: dir < 0 ? W * (.45 + Math.random() * .5) : W * (.05 + Math.random() * .5), y: SH * (.04 + Math.random() * .3), vx: dir * Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      len: Math.max(90, Math.min(190, W * .12)), born: now, life: 900 + Math.random() * 500};
  }
  function draw(now){
    ctx.clearRect(0, 0, W, SH); if(!SH) return;
    var i, s, x, y, tw, al, edge;
    for(i = 0; i < N; i++){
      s = SKY_STARS[i]; x = s.x * W; y = s.y * SH;
      tw = REDUCED ? .75 : Math.pow(.5 + .5 * Math.sin(now / 1000 * s.sp + s.ph), 1.6);
      edge = s.y > .7 ? Math.max(0, 1 - (s.y - .7) / .3) : 1;
      al = s.a * (.2 + .8 * tw) * edge;
      ctx.fillStyle = 'rgba(' + s.c + ',' + al.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.2832); ctx.fill();
      if(s.r > 1.55 && tw > .35){                       /* the brightest stars get a small cross-shaped glint */
        var g = s.r * 5 * tw; ctx.strokeStyle = 'rgba(' + s.c + ',' + (al * .55).toFixed(3) + ')'; ctx.lineWidth = .7;
        ctx.beginPath(); ctx.moveTo(x - g, y); ctx.lineTo(x + g, y); ctx.moveTo(x, y - g); ctx.lineTo(x, y + g); ctx.stroke();
      }
    }
    if(meteor){
      var k = (now - meteor.born) / meteor.life;
      if(k >= 1){ meteor = null; }
      else {
        var el = (now - meteor.born) / 1000, hx = meteor.x + meteor.vx * el, hy = meteor.y + meteor.vy * el, n = Math.hypot(meteor.vx, meteor.vy);
        var tx = hx - meteor.vx / n * meteor.len, ty = hy - meteor.vy / n * meteor.len;
        var env = Math.min(1, k / .15) * Math.min(1, (1 - k) / .45), low = Math.max(0, Math.min(1, (SH * .92 - hy) / (SH * .3)));
        al = env * low;
        if(al > .01){
          var gr = ctx.createLinearGradient(hx, hy, tx, ty);
          gr.addColorStop(0, 'rgba(255,255,255,' + (.95 * al).toFixed(3) + ')'); gr.addColorStop(.35, 'rgba(190,215,255,' + (.35 * al).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(190,215,255,0)');
          ctx.strokeStyle = gr; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,' + (.9 * al).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(hx, hy, 1.5, 0, 6.2832); ctx.fill();
          ctx.fillStyle = 'rgba(200,220,255,' + (.18 * al).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(hx, hy, 5, 0, 6.2832); ctx.fill();
        }
      }
    }
  }
  function frame(now){
    raf = 0; if(!cv.isConnected) return;
    if(!t0){ t0 = now; nextM = now + 2600; }
    if(!meteor && now >= nextM && SH > 40){ newMeteor(now); nextM = now + 4200 + Math.random() * 5200; }
    draw(now); run();
  }
  function run(){ if(!raf && !REDUCED && seen && !document.hidden && cv.isConnected) raf = requestAnimationFrame(frame); }
  function onSize(){ if(!cv.isConnected){ removeEventListener('resize', onSize); return; } layout(); }
  addEventListener('resize', onSize);
  document.addEventListener('visibilitychange', function(){ if(cv.isConnected) run(); });
  if(window.IntersectionObserver){ var io = new IntersectionObserver(function(e){ if(!cv.isConnected){ io.disconnect(); return; } seen = e[0].isIntersecting; run(); }); io.observe(hero); }
  img.addEventListener('load', layout);
  layout(); run();
}
function initHero(H){
  var hero = $('#hero'), cv = $('.hero-write', hero);
  hero.classList.toggle('played', heroPlayed || REDUCED);
  if(cv) writeWelcome(cv, heroPlayed || REDUCED);
  heroPlayed = true;
  $('.hero-bg', hero).addEventListener('load', function(){ hero.classList.add('lit'); });
  if($('.hero-bg', hero).complete) hero.classList.add('lit');
  skyFX(hero, H);
  $('.scroll-cue', hero).addEventListener('click', function(){ heroGo(heroTarget()); });
  if(heroBound) return; heroBound = true;
  /* One scroll or swipe moves from one screen to the next. Below the last screen the page scrolls freely to the footer. */
  addEventListener('wheel', function(e){
    if(!$('#hero') || e.ctrlKey) return;
    var st = heroStops(), L = st[st.length - 1], y = scrollY, dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    if(heroBusy){ if(y <= L + 2) e.preventDefault(); return; }
    if(dy > 4 && y < L - 1){ e.preventDefault(); heroGo(stopAfter(st, y)); }
    else if(dy < -4){
      if(y > 0 && y <= L + 1){ e.preventDefault(); heroGo(stopBefore(st, y)); }
      else if(y > L && y + dy < L){ e.preventDefault(); heroGo(L); }
    }
  }, {passive:false});
  var y0 = 0;
  addEventListener('touchstart', function(e){ y0 = e.touches[0].clientY; }, {passive:true});
  addEventListener('touchend', function(e){
    if(!$('#hero') || heroBusy) return;
    var st = heroStops(), L = st[st.length - 1], y = scrollY, dy = y0 - e.changedTouches[0].clientY;
    if(Math.abs(dy) < 30) return;
    if(dy > 0 && y < L - 1) heroGo(stopAfter(st, y));
    else if(dy < 0 && y > 0 && y <= L + 1) heroGo(stopBefore(st, y));
  }, {passive:true});
  addEventListener('keydown', function(e){
    if(!$('#hero') || e.altKey || e.ctrlKey || e.metaKey) return;
    var tg = e.target && e.target.tagName; if(tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    var st = heroStops(), L = st[st.length - 1], y = scrollY;
    if((e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) && y < L - 1 && !(tg === 'BUTTON' && e.key === ' ')){ e.preventDefault(); heroGo(stopAfter(st, y)); }
    else if((e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) && y > 0 && y <= L + 1){ e.preventDefault(); heroGo(stopBefore(st, y)); }
  });
}

/* ---- Home ---- */
function renderHome(){
  var photo = HOME.photo, coll = HOME.coll;
  var H = S.hero;
  main.innerHTML = (H ? heroHTML(H) : '') + '<div id="start">' +
  '<div class="shell"><section class="home-hero" aria-label="'+esc(L(P.name))+'">' +
    '<div class="home-copy">' +
      '<h1 class="display"><span class="hello">'+esc(t('hello'))+'</span> <span class="nm"><span class="nm-main">'+esc(L(P.nameHome || P.name))+'</span>'+(lang === 'zh' ? ' <span class="nm-en" lang="en">'+esc(NAME_EN)+'</span>' : '')+'</span></h1>' +
      '<p class="big">'+esc(t('home_big'))+'</p>' + roleList() +
      '<div class="cta"><a class="btn solid" href="photography.html">'+esc(t('cta_photo'))+'</a><a class="btn line" href="about.html">'+esc(t('cta_about'))+'</a></div>' +
    '</div>' +
    '<figure class="film"><img src="Claude_home_portrait.jpg" width="1200" height="1500" alt="'+esc(t('portrait_alt'))+'">' +
      '<div class="ann tl">'+esc(L(P.name))+'\n'+esc(L(P.short))+'</div><div class="ann tr" id="clock"></div>' +
      '<div class="ann bl">'+esc(t('ann_bl'))+'</div><div class="ann br">'+esc(t('ann_br'))+'</div></figure>' +
  '</section></div>' +
  '<section class="band"><div class="shell band-in"><h2>'+esc(t('explore'))+'</h2><div class="explore">' +
    '<a class="ex photo" href="photography.html"><img src="'+srcOf(photo, 1200)+'" alt="" referrerpolicy="no-referrer"><h3>'+esc(t('ex_photo_h'))+'</h3><p>'+esc(t('ex_photo_p'))+'</p></a>' +
    '<a class="ex coll" href="collections.html"><img src="Claude_home_collections.jpg" alt="" width="1600" height="1066"><h3>'+esc(t('collections'))+'</h3><p>'+esc(t('ex_coll_p'))+'</p></a>' +
    '<a class="ex career" href="career.html"><img src="Claude_career_card.jpg" alt="" width="1400" height="1050"><div><h3>'+esc(t('career'))+'</h3><p>'+esc(t('ex_career_p'))+'</p></div></a>' +
    '<a class="ex" href="about.html"><img src="Claude_home_about.jpg" alt="" width="1620" height="1080" style="object-position:62% 40%"><h3>'+esc(t('about'))+'</h3><p>'+esc(t('ex_about_p'))+'</p></a>' +
  '</div></div></section></div>';
  if(H) initHero(H);
  function clock(){
    var el = $('#clock'); if(!el) return;
    var s = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-TW' : 'en-US', {hour:'numeric', minute:'2-digit', timeZone:P.tz}).format(new Date());
    el.textContent = t('ann_local') + '\n' + s;
  }
  clock(); clearInterval(clockT); clockT = setInterval(clock, 20000);
}

/* ---- Grid size button (phones only): wide = one big picture per row, compact = two square 1:1 pictures per row. The choice is remembered. ---- */
function viewCompact(){ try{ return localStorage.getItem('pw_grid') === 'compact'; }catch(e){ return false; } }
function viewBtn(){
  return '<button type="button" class="vbtn" aria-pressed="'+(viewCompact() ? 'true' : 'false')+'" aria-label="'+esc(t('view_compact'))+'" title="'+esc(t('view_compact'))+'">' +
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><rect x="3.5" y="3.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button>';
}
/* Column count, gap and tile height for a grid of width W (cw = column width, lh = height of a normal wide picture). */
function gridSpec(W){
  var compact = W < 600 && viewCompact();
  var gap = compact ? 8 : (W < 600 ? 12 : 16), cols = compact ? 2 : (W < 600 ? 1 : (W < 900 ? 2 : 3));
  var cw = Math.floor((W - (cols - 1) * gap) / cols);
  return {compact: compact, gap: gap, cols: cols, cw: cw, lh: compact ? cw : Math.round(cw * 2 / 3)};
}
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('.vbtn'); if(!b) return;
  var on = !viewCompact(); try{ localStorage.setItem('pw_grid', on ? 'compact' : 'wide'); }catch(x){}
  Array.prototype.forEach.call(document.querySelectorAll('.vbtn'), function(x){ x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  document.dispatchEvent(new Event('pwview'));
});

/* ---- Photography and My life (same gallery, different data) ----
   Every preview in a gallery has the same width: 1 column on phones, 2 on tablets, 3 on desktop.
   Wide photos are shown at 3:2. A tall photo is exactly as high as two wide ones plus the gap between them, so rows line up. Columns all start at the same top edge, and each photo goes
   into the shortest column, so photos keep the order written in data.js. */
function renderGallery(cfg){
  main.innerHTML = '<div class="shell">' + pageHead(t(cfg.h), cfg.p ? t(cfg.p) : '') + (cfg.top || '') +
    '<nav class="chips" id="chips" aria-label="'+esc(t(cfg.aria))+'"></nav><div class="count-row"><p class="count" id="count" aria-live="polite"></p>'+viewBtn()+'</div>' + (cfg.covers ? '<div class="albums" id="albums"></div>' : '') + '<div class="jgrid" id="grid"></div></div>';
  var featBox = $('.yt'); if(featBox) featBox.addEventListener('click', function(e){ var y = e.target.closest('.yt-play'); if(y) playYouTube(y.parentNode); });
  var grid = $('#grid'), items = [], nodes = [], laidW = 0, prevH = null;
  function isTall(p){ return !p.video && p.h > p.w; }
  function layout(){
    var W = grid.clientWidth; if(!W || !nodes.length) return;
    laidW = W;
    var sp = gridSpec(W), g = sp.gap, cols = sp.cols, cw = sp.cw, lh = sp.lh, colH = [], k;
    for(k = 0; k < cols; k++) colH.push(0);
    nodes.forEach(function(n, i){
      var c = 0; for(k = 1; k < cols; k++){ if(colH[k] < colH[c] - 0.5) c = k; }
      var h = (isTall(items[i]) && !sp.compact) ? 2 * lh + g : lh;
      n.style.width = cw + 'px'; n.style.height = h + 'px';
      n.style.left = (c * (cw + g)) + 'px'; n.style.top = colH[c] + 'px';
      colH[c] += h + g;
    });
    grid.style.height = (Math.max.apply(null, colH) - g) + 'px';
  }
  function draw(){
    var h = location.hash.slice(1) || 'all';
    if(h !== 'all' && !cfg.albums.some(function(a){ return a.id === h; })) h = 'all';
    var allTab = {id:'all', label:t(cfg.covers ? 'all_albums' : 'all')};
    var albumTabs = cfg.albums.map(function(a){ return {id:a.id, label:L(a.name)}; });
    $('#chips').innerHTML = cfg.list ? tabsWithList(allTab, albumTabs, h, t(cfg.list)) : [allTab].concat(albumTabs).map(function(a){
      return '<a class="chip" href="#'+a.id+'" aria-current="'+(a.id === h)+'">'+esc(a.label)+'</a>';
    }).join('');
    var overview = !!cfg.covers && h === 'all', ab = $('#albums');
    if(cfg.covers){
      if(prevH !== null && prevH !== h) window.scrollTo(0, 0);
      prevH = h; ab.hidden = !overview; grid.hidden = overview;
    }
    $('.count-row').classList.toggle('no-view', overview);
    if(overview){
      items = []; nodes = []; grid.innerHTML = '';
      $('#count').textContent = t('album_count', cfg.albums.length);
      ab.innerHTML = cfg.albums.map(function(a){
        var inA = cfg.items.filter(function(p){ return p.album === a.id && !p.video; });
        var cv = inA.filter(function(p){ return p.id === a.cover; })[0] || inA.filter(function(p){ return p.w >= p.h; })[0] || inA[0];
        return '<a class="album" href="#'+a.id+'">' + (cv ? '<img src="'+srcOf(cv, 800)+'" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
          '<span class="album-cap"><b>'+esc(L(a.name))+'</b><span>'+esc(t('photo_count', inA.length))+'</span></span></a>';
      }).join('');
      return;
    }
    items = cfg.items.filter(function(p){ return h === 'all' || p.album === h; });
    $('#count').textContent = h === 'all' ? t(cfg.count, items.length) : t(cfg.countIn, items.length, albumNameIn(cfg.albums, h));
    var tmp = document.createElement('div');
    tmp.innerHTML = items.map(function(p, i){
      var vid = !!p.video;
      return '<button type="button" class="tile'+(vid ? ' video' : '')+(p.wm ? ' wmd' : '')+'" data-i="'+i+'" aria-label="'+esc(t(vid ? 'open_video' : 'open_photo', L(p.title)))+'">' +
        '<img src="'+srcOf(p, 800)+'" alt="'+esc(p.caption ? L(p.caption) : L(p.title))+'" loading="lazy" referrerpolicy="no-referrer">' +
        '<span class="cap"><b>'+esc(L(p.title))+'</b><span>'+esc(albumNameIn(cfg.albums, p.album))+'</span></span>' +
        (vid ? '<span class="vbadge" aria-hidden="true"></span>' : (hasImg(p) ? '' : '<span class="ph">'+esc(t('placeholder'))+'</span>')) + '</button>';
    }).join('');
    nodes = Array.prototype.slice.call(tmp.children);
    grid.innerHTML = ''; nodes.forEach(function(n){ grid.appendChild(n); });
    layout();
  }
  grid.addEventListener('error', function(e){ if(e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
  grid.addEventListener('click', function(e){
    var tile = e.target.closest('.tile'); if(!tile) return;
    openLB(items.map(function(p){
      return {src:srcOf(p, 2000), thumb:srcOf(p, 160), video:p.video || '', title:L(p.title), note:p.caption ? L(p.caption) : '',
        wm:!!p.wm, meta:albumNameIn(cfg.albums, p.album) + (p.video ? t('video_meta') : (hasImg(p) ? '' : t('placeholder_meta')))};
    }), parseInt(tile.getAttribute('data-i'), 10), tile);
  });
  if(window.ResizeObserver){
    new ResizeObserver(function(){ if(grid.clientWidth && Math.abs(grid.clientWidth - laidW) > 1) layout(); }).observe(grid);
  } else {
    addEventListener('resize', function(){ if(grid.clientWidth !== laidW) layout(); });
  }
  document.addEventListener('pwview', layout);
  if(cfg.list) bindTabList($('#chips'));
  onHash(draw); draw();
}
function renderPhotography(){ renderGallery({covers:true, list:'album_menu', albums:S.albums, items:S.photos, h:'photo_h', p:'photo_p', aria:'albums_aria', count:'photo_count', countIn:'photo_count_in'}); }
function featHTML(f){
  return '<div class="yt feat"><div class="yt-copy"><h2 class="feat-t">'+esc(L(f.title))+'</h2></div>' +
    '<div class="yt-frame" data-v="'+esc(f.id)+'"><button type="button" class="yt-play" aria-label="'+esc(t('yt_play'))+'">' +
      '<img src="'+ytThumb(f.id)+'" alt="" loading="lazy"><span class="yt-btn" aria-hidden="true"></span></button></div></div>';
}
function renderLife(){ var f = S.life.featured; renderGallery({top:(f && f.id ? featHTML(f) : ''), albums:S.life.albums, items:S.life.items, h:'life_h', aria:'life_aria', count:'life_count', countIn:'life_count_in'}); }

/* ---- Collections ---- */
function youtubeHTML(y, hKey, pKey){
  var ch = y.channel, copy;
  if(ch && ch.id){
    var base = 'https://www.youtube.com/channel/' + encodeURIComponent(ch.id);
    copy = '<div class="yt-copy yt-chan">' +
      '<div class="yt-card"><img class="yt-av" src="icon-192.png" alt="" width="104" height="104"><div class="yt-meta"><b>'+esc(ch.name)+'</b>' +
      '<div class="yt-acts"><a class="btn yt-sub" href="'+base+'?sub_confirmation=1" target="_blank" rel="noopener noreferrer">'+esc(t('yt_sub'))+'</a>' +
      '<a class="btn line" href="'+base+'" target="_blank" rel="noopener noreferrer">'+esc(t('yt_visit'))+'</a></div></div></div></div>';
  } else {
    copy = '<div class="yt-copy"><h3>'+esc(t(hKey || 'yt_h'))+'</h3><p>'+esc(t(pKey || 'yt_p'))+'</p>' +
      '<a class="btn solid" href="'+esc(y.url)+'" target="_blank" rel="noopener noreferrer">'+esc(t('yt_watch'))+'</a></div>';
  }
  return '<div class="yt">' + copy +
    '<div class="yt-frame" data-v="'+esc(y.id)+'"><button type="button" class="yt-play" aria-label="'+esc(t('yt_play'))+'">' +
      '<img src="'+ytThumb(y.id)+'" alt="" loading="lazy"><span class="yt-btn" aria-hidden="true"></span></button></div></div>';
}
function versionHTML(){
  var v = S.version; if(!v || !v.number) return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.date || ''), when = v.date || '';
  if(m){ try{ when = new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(lang === 'zh' ? 'zh-TW' : 'en-US', {year:'numeric', month:lang === 'zh' ? 'long' : 'short', day:'numeric'}); }catch(e){} }
  return '<p class="legal ver">'+esc(t('foot_version', v.number, when))+'</p>';
}
function shopHTML(sh){
  return '<div class="shop"><div><h3>'+esc(L(sh.title))+'</h3><p>'+esc(L(sh.text))+'</p></div>' +
    '<a class="btn solid" href="'+esc(sh.url)+'" target="_blank" rel="noopener noreferrer">'+esc(t('shop_visit'))+'</a></div>';
}
function playYouTube(box){
  var f = document.createElement('iframe');
  f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(box.getAttribute('data-v')) + '?autoplay=1&rel=0&hl=' + (lang === 'zh' ? 'zh-TW' : 'en');
  f.title = t('yt_frame'); f.allowFullscreen = true;
  f.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
  f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  box.innerHTML = ''; box.appendChild(f); f.focus();
}
/* Collection banners: a wide photo with an icon, the name, the word "Collection" and a coloured line on top.
   The words are real text, so they stay sharp and follow the language switch. */
/* white icons with a clear background, as supplied by the site owner: file, width, height */
var BANNER_ICONS = {
  brick: ['Claude_icon_brick.png', 400, 309],
  car: ['Claude_icon_car.png', 640, 149]
};
function bannerImg(c){ return '<img src="'+esc(c.banner.img)+'" alt="" width="1600" height="800">'; }
function bannerText(c, title){
  var b = c.banner, ic = BANNER_ICONS[b.icon];
  return '<img class="banner-icon i-'+b.icon+'" src="'+ic[0]+'" alt="" width="'+ic[1]+'" height="'+ic[2]+'">' +
    title + ' <span class="banner-word">'+esc(t('coll_word'))+'</span><i aria-hidden="true"></i>';
}
/* on the All collections page: a link to the collection */
function bannerCard(c){
  return '<a class="album banner" href="#'+c.id+'" style="--accent:'+c.banner.accent+'">' + bannerImg(c) +
    '<span class="banner-cap">' + bannerText(c, '<b>'+esc(L(c.name))+'</b>') +
    '<span class="banner-count">, '+esc(t('item_count', c.items.length))+'</span></span></a>';
}
/* at the top of a collection's own page: the same banner as its heading */
function bannerHead(c){
  return '<div class="page-banner" style="--accent:'+c.banner.accent+';--crop:'+(c.banner.crop || '50% 50%')+'">' + bannerImg(c) +
    '<div class="banner-cap">' + bannerText(c, '<h2 id="h-'+c.id+'">'+esc(L(c.name))+'</h2>') + '</div></div>';
}
function renderCollections(){
  main.innerHTML = '<div class="shell">' + pageHead(t('coll_h')) +
    '<nav class="chips" id="chips" aria-label="'+esc(t('colls_aria'))+'"></nav><p class="count" id="count" aria-live="polite"></p><div class="albums two" id="collcards"></div><div id="colls"></div><div style="height:48px"></div></div>';
  var lists = {}, prevH = null;
  /* Search and categories (collections with a "filter" list in data.js, e.g. LEGO): each item has a "cat"; the search matches names, set numbers, captions and the hidden tags. */
  var filt = {}, shownItems = {};
  function fstate(c){ return filt[c.id] || (filt[c.id] = {q:'', cat:'all'}); }
  function hay(c, it){
    if(it._hs) return it._hs;
    var cl = (c.filter || []).filter(function(x){ return x.id === it.cat; })[0];
    var parts = [it.title && it.title.en, it.title && it.title.zh, it.meta && it.meta.en, it.meta && it.meta.zh, it.caption && it.caption.en, it.caption && it.caption.zh, it.year, it.tags, cl && cl.name.en, cl && cl.name.zh];
    return (it._hs = parts.join(' ').toLowerCase());
  }
  function visibleItems(c){
    var vis = c.items;
    if(c.filter){
      var st = fstate(c), toks = st.q.toLowerCase().replace(/#/g, ' ').split(/\s+/).filter(Boolean);
      vis = c.items.filter(function(it){
        if(st.cat !== 'all' && (it.cat || 'others') !== st.cat) return false;
        var hs = hay(c, it); return toks.every(function(k){ return hs.indexOf(k) > -1; });
      });
    }
    shownItems[c.id] = vis; return vis;
  }
  /* Item count for one category (or 'all') under the current search words, shown inside the category list. */
  function catCount(c, cat){
    var toks = fstate(c).q.toLowerCase().replace(/#/g, ' ').split(/\s+/).filter(Boolean);
    return c.items.filter(function(it){
      if(cat !== 'all' && (it.cat || 'others') !== cat) return false;
      var hs = hay(c, it); return toks.every(function(k){ return hs.indexOf(k) > -1; });
    }).length;
  }
  function catLabel(c, x){ var n = catCount(c, x.id); return L(x.name) + (lang === 'zh' ? '（' + n + '）' : ' (' + n + ')'); }
  function filterBar(c){
    var st = fstate(c);
    return '<div class="coll-filter" data-c="'+c.id+'"><label class="cf-search"><span class="cf-lbl">'+esc(t('filter_aria'))+'</span><svg class="cf-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<input type="search" class="cf-q" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+esc(t('filter_ph'))+'" value="'+esc(st.q)+'"></label>' +
      '<label class="cf-pick"><span class="cf-lbl">'+esc(t('filter_cats'))+'</span><select class="cf-cat">' +
      [{id:'all', name:{en:t('filter_all'), zh:t('filter_all')}}].concat(c.filter).map(function(x){
        return '<option value="'+x.id+'"'+(st.cat === x.id ? ' selected' : '')+'>'+esc(catLabel(c, x))+'</option>';
      }).join('') + '</select></label>' + (c.land || c.alpha ? '' : viewBtn()) + '</div>';
  }
  function bodyOf(c){
    var vis = visibleItems(c);
    lists[c.id] = vis.map(function(it){ return {src:srcOf(it, 2000), thumb:srcOf(it, 160), wm:!!it.wm, title:L(it.title), note:it.caption ? L(it.caption) : '', meta:(c.id === 'lego' ? [L(c.name), L(it.meta).replace(/^(LEGO(?! House)|樂高(?!之家))\s*/, '')].concat(it.year ? [it.year] : []).join(' \u2022 ') : L(c.name) + (lang === 'zh' ? '，' : ', ') + L(it.meta))}; });
    function tileHTML(it, i, noMeta){
      return '<button type="button" class="tile'+(it.wm ? ' wmd' : '')+''+'" data-c="'+c.id+'" data-i="'+i+'" aria-label="'+esc(t('open_item', L(it.title)))+'">' +
        '<img src="'+srcOf(it, 800)+'" alt="'+esc(it.caption ? L(it.caption) : L(it.title))+'" loading="lazy" referrerpolicy="no-referrer">' +
        '<span class="cap"><b>'+esc(L(it.title))+'</b>'+(noMeta ? '' : '<span>'+esc(L(it.meta))+(it.year ? ' <i class="yr">'+it.year+'</i>' : '')+'</span>')+'</span>' + (hasImg(it) ? '' : '<span class="ph">'+esc(t('placeholder'))+'</span>') + '</button>';
    }
    if(c.filter && !vis.length) return '<p class="cf-none">'+esc(t('filter_none', fstate(c).q))+'</p>';
    var body;
    if(c.alpha){
      /* A to Z index on the left, items grouped under their car brand (the item's brand, e.g. Ferrari). */
      var groups = {}, names = [], labels = {};
      c.items.forEach(function(it, i){
        var k = it.brand ? it.brand.en : it.meta.en;
        if(!groups[k]){ groups[k] = []; labels[k] = it.brand ? (lang === 'zh' && it.brand.zh ? it.brand.zh + ' ' + k : k) : L(it.meta); names.push(k); }
        groups[k].push(tileHTML(it, i, false));
      });
      names.sort(function(a, b){ return a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0; });
      var have = {};
      names.forEach(function(k){ var ch = k.charAt(0).toUpperCase(); have[ch] = true; });
      var az = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(function(ch){
        return '<button type="button" class="az-l" data-l="'+ch+'"'+(have[ch] ? '' : ' disabled')+'>'+ch+'</button>';
      }).join('');
      body = '<div class="az-wrap"><nav class="az" aria-label="'+esc(t('az_aria'))+'"><button type="button" class="az-tab" aria-expanded="false" aria-controls="az-list"><span>A–Z</span></button><div class="az-list" id="az-list">'+az+'</div></nav><div class="az-body">' +
        names.map(function(k){
          return '<div class="brand-grp" data-l="'+esc(k.charAt(0).toUpperCase())+'"><h3 class="brand-h">'+esc(labels[k])+'</h3><div class="grid land mc">'+groups[k].join('')+'</div></div>';
        }).join('') + '</div></div>';
    } else {
      body = c.land ? '<div class="grid land">' + vis.map(function(it, i){ return tileHTML(it, i, false); }).join('') + '</div>'
        : '<div class="jgrid lgrid" data-c="'+c.id+'">' + vis.map(function(it, i){ return tileHTML(it, i, false); }).join('') + '</div>';
    }
    return body;
  }
  function refreshBody(id){
    var c = S.collections.filter(function(x){ return x.id === id; })[0], box = main.querySelector('.coll-body[data-c="'+id+'"]'); if(!c || !box) return;
    box.innerHTML = bodyOf(c);
    var cn = main.querySelector('.coll-count[data-c="'+id+'"]'); if(cn) cn.textContent = t('items_total', visibleItems(c).length);
    if(c.filter) [{id:'all', name:{en:t('filter_all'), zh:t('filter_all')}}].concat(c.filter).forEach(function(x){ var o = main.querySelector('.coll-filter[data-c="'+id+'"] .cf-cat option[value="'+x.id+'"]'); if(o) o.textContent = catLabel(c, x); });
    layoutAll();
  }
  function draw(){
    var h = location.hash.slice(1) || 'all';
    if(h !== 'all' && !S.collections.some(function(c){ return c.id === h; })) h = 'all';
    $('#chips').innerHTML = [{id:'all', name:t('all_collections')}].concat(S.collections).map(function(c){
      return '<a class="chip" href="#'+c.id+'" aria-current="'+(c.id === h)+'">'+esc(L(c.name))+'</a>';
    }).join('');
    var overview = h === 'all', cards = $('#collcards');
    var was = prevH;
    if(prevH !== null && prevH !== h) window.scrollTo(0, 0);
    prevH = h; cards.hidden = !overview; $('#colls').hidden = overview;
    $('#count').hidden = !overview;   /* a single collection shows its own count under its banner */
    if(overview){
      $('#colls').innerHTML = '';
      $('#count').textContent = t('coll_cards_count', S.collections.length);
      cards.classList.toggle('banners', S.collections.every(function(c){ return c.banner; }));
      cards.innerHTML = S.collections.map(function(c){
        if(c.banner) return bannerCard(c);
        var cv = c.items.filter(function(it){ return it.id === c.cover; })[0] || c.items[0];
        return '<a class="album" href="#'+c.id+'">' + (cv ? '<img src="'+srcOf(cv, 1200)+'" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
          '<span class="album-cap"><b>'+esc(L(c.name))+'</b><span>'+esc(t('item_count', c.items.length))+'</span></span></a>';
      }).join('');
      return;
    }
    var shown = S.collections.filter(function(c){ return h === 'all' || c.id === h; });
    $('#count').textContent = '';
    $('#colls').innerHTML = shown.map(function(c){
      var head = c.banner ? bannerHead(c) : '<div class="coll-head"><h2 id="h-'+c.id+'">'+esc(L(c.name))+'</h2><p>'+esc(L(c.blurb))+'</p></div>';
      return '<section class="coll-sec" aria-labelledby="h-'+c.id+'">' + head + (c.youtube ? youtubeHTML(c.youtube) : '') + (c.filter ? '' : '<p class="count coll-count" data-c="'+c.id+'">'+esc(t('items_total', visibleItems(c).length))+'</p>') +
        (c.filter ? filterBar(c) : '') + '<div class="coll-body" data-c="'+c.id+'">' + bodyOf(c) + '</div>' + (c.shop && c.shop.url ? shopHTML(c.shop) : '') + '</section>';
    }).join('');
    layoutAll();
    /* Opening one collection: start with its banner just under the header (the Collections title and chips stay one scroll up). */
    if(h !== 'all' && (was !== h || window.scrollY < 40)){
      var bn = main.querySelector('#colls .coll-sec');
      if(bn){ var hd = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hdr')) || 59; window.scrollTo(0, Math.max(0, bn.getBoundingClientRect().top + window.scrollY - hd - 16)); }
    }
  }
  /* LEGO pictures use the same masonry as Photography: equal-width columns, a tall picture is as high as two wide ones, so there are no gaps. */
  var laidW = {};
  function layoutOne(g){
    var W = g.clientWidth; if(!W) return;
    var id = g.getAttribute('data-c'), items = shownItems[id] || S.collections.filter(function(x){ return x.id === id; })[0].items;
    laidW[id] = W;
    var sp = gridSpec(W), gap = sp.gap, cols = sp.cols, cw = sp.cw, lh = sp.lh, colH = [], k;
    for(k = 0; k < cols; k++) colH.push(0);
    Array.prototype.forEach.call(g.children, function(n, i){
      var it = items[i], col = 0; if(!it) return;
      for(k = 1; k < cols; k++){ if(colH[k] < colH[col] - 0.5) col = k; }
      var h = (it.w && it.h && it.h > it.w && !sp.compact) ? 2 * lh + gap : lh;
      n.style.width = cw + 'px'; n.style.height = h + 'px';
      n.style.left = (col * (cw + gap)) + 'px'; n.style.top = colH[col] + 'px';
      colH[col] += h + gap;
    });
    g.style.height = (Math.max.apply(null, colH) - gap) + 'px';
  }
  function layoutAll(){ Array.prototype.forEach.call(main.querySelectorAll('.lgrid'), layoutOne); }
  document.addEventListener('pwview', layoutAll);
  addEventListener('resize', function(){
    Array.prototype.forEach.call(main.querySelectorAll('.lgrid'), function(g){ if(g.clientWidth !== laidW[g.getAttribute('data-c')]) layoutOne(g); });
  });
  if(window.ResizeObserver){
    var ro = new ResizeObserver(function(){ Array.prototype.forEach.call(main.querySelectorAll('.lgrid'), function(g){ if(g.clientWidth && Math.abs(g.clientWidth - (laidW[g.getAttribute('data-c')] || 0)) > 1) layoutOne(g); }); });
    ro.observe(main);
  }
  $('#colls').addEventListener('input', function(ev){
    var q = ev.target.closest && ev.target.closest('.cf-q'); if(!q) return;
    var id = q.closest('.coll-filter').getAttribute('data-c'), c = S.collections.filter(function(x){ return x.id === id; })[0];
    fstate(c).q = q.value; refreshBody(id);
  });
  $('#colls').addEventListener('change', function(ev){
    var sel = ev.target.closest && ev.target.closest('.cf-cat'); if(!sel) return;
    var id = sel.closest('.coll-filter').getAttribute('data-c'), c = S.collections.filter(function(x){ return x.id === id; })[0];
    fstate(c).cat = sel.value; refreshBody(id);
  });
  $('#colls').addEventListener('error', function(e){ if(e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
  $('#colls').addEventListener('click', function(e){
    var yt = e.target.closest('.yt-play'); if(yt){ playYouTube(yt.parentNode); return; }
    var tile = e.target.closest('.tile'); if(!tile) return;
    openLB(lists[tile.getAttribute('data-c')], parseInt(tile.getAttribute('data-i'), 10), tile);
  });
  /* On small screens the A to Z list is tucked away: tap the tab (or swipe it right) to pull it out. */
  function azSet(open){
    var nav = main.querySelector('.az'); if(!nav) return;
    nav.classList.toggle('open', open);
    var tb = nav.querySelector('.az-tab'); if(tb) tb.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  document.addEventListener('click', function(e){
    var nav = main.querySelector('.az'); if(!nav || !nav.classList.contains('open')) return;
    if(!(e.target.closest && e.target.closest('.az'))) azSet(false);
  });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape') azSet(false); });
  /* a sideways swipe anywhere over the model car photos pulls the list out (right) or tucks it away (left) */
  var swipe = null;
  main.addEventListener('touchstart', function(e){
    var tb = main.querySelector('.az-tab');
    swipe = (tb && getComputedStyle(tb).display !== 'none' && e.touches.length === 1 && e.target.closest && e.target.closest('.az-wrap')) ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null;
  }, {passive:true});
  main.addEventListener('touchmove', function(e){
    if(!swipe) return;
    var dx = e.touches[0].clientX - swipe.x, dy = e.touches[0].clientY - swipe.y;
    if(Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    azSet(dx > 0); swipe = null;
  }, {passive:true});
  main.addEventListener('click', function(e){
    var tb = e.target.closest ? e.target.closest('.az-tab') : null;
    if(tb){ azSet(!tb.closest('.az').classList.contains('open')); return; }
    var b = e.target.closest ? e.target.closest('.az-l') : null;
    if(!b || b.disabled) return;
    azSet(false);
    var g = main.querySelector('.brand-grp[data-l="'+b.getAttribute('data-l')+'"]');
    if(!g) return;
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    g.scrollIntoView({behavior: calm ? 'auto' : 'smooth', block: 'start'});
  });
  onHash(draw); draw();
}

/* ---- Career ---- */
function renderCareer(){
  main.innerHTML = '<div class="shell">' + pageHead(t('career_h')) + '</div>' +
  '<section class="sec"><div class="shell sec-in"><div><h2>'+esc(t('edu_h'))+'</h2></div><div><ul class="tl">' + S.education.map(function(x){
    var name = x.href ? '<a href="'+esc(x.href)+'" target="_blank" rel="noopener noreferrer">'+esc(L(x.title))+'</a>' : esc(L(x.title));
    var sub = L(x.sub), note = L(x.note);
    return '<li><span class="tl-when">'+esc(L(x.when))+'</span><div><div class="tl-t">'+name+'</div>' +
      (sub ? '<p class="tl-s">'+esc(sub)+'</p>' : '') + (note ? '<p class="tl-n">'+esc(note)+'</p>' : '') + '</div></li>';
  }).join('') + '</ul></div></div></section>';
  onHash(null);
}

/* ---- Music on the About me page: a play button, a bar to move around in the song, and the album cover.
   The audio object lives outside the page, so the music keeps playing when the language is switched. ---- */
var moonAudio = null;
function clock(s){ s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
/* The credit the music's license asks for. It is shown at the bottom of the About me page, not inside the player. */
function musicCredit(){
  if(!S.music) return '';
  var site = '<a href="https://www.classicals.de" target="_blank" rel="noopener noreferrer">Classicals.de</a>',
      lic = '<a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0</a>';
  return '<div class="music-credit">'+t('music_credit', site, lic)+'</div>';
}
function musicCard(){
  var m = S.music; if(!m) return '';
  return '<div class="music" id="music" role="group" aria-label="'+esc(t('music_title'))+'">' +
    '<div class="vinyl" role="img" aria-label="'+esc(t('music_cover_alt'))+'"><div class="vinyl-disc"><div class="vinyl-label" style="background-image:url(\''+esc(m.cover)+'\')"></div></div></div>' +
    '<div class="music-meta"><div class="music-t">'+esc(t('music_title'))+'</div><div class="music-by">'+esc(t('music_by'))+'</div></div>' +
    '<div class="music-row"><button type="button" class="music-btn" id="musicBtn" aria-label="'+esc(t('music_play'))+'">' +
      '<svg class="ic-play" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>' +
      '<svg class="ic-pause" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg></button>' +
      '<input class="music-bar" id="musicBar" type="range" min="0" max="'+m.seconds+'" step="1" value="0" aria-label="'+esc(t('music_seek'))+'">' +
      '<span class="music-time"><span id="musicNow">0:00</span> / <span id="musicLen">'+clock(m.seconds)+'</span></span></div>' +
    '<div class="music-msg" id="musicMsg" role="alert"></div></div>';
}
function bindMusic(){
  var m = S.music, card = $('#music'); if(!m || !card) return;
  if(!moonAudio){ moonAudio = new Audio(); moonAudio.preload = 'none'; moonAudio.src = m.src; }
  var a = moonAudio, btn = $('#musicBtn'), bar = $('#musicBar'), now = $('#musicNow'), len = $('#musicLen'), msg = $('#musicMsg');
  function total(){ return isFinite(a.duration) && a.duration > 0 ? a.duration : m.seconds; }
  function paint(){
    var T = total(), c = Math.min(a.currentTime || 0, T);
    card.classList.toggle('on', !a.paused);
    btn.setAttribute('aria-label', t(a.paused ? 'music_play' : 'music_pause'));
    bar.max = Math.round(T); bar.value = Math.round(c); bar.style.setProperty('--p', (T ? c / T * 100 : 0) + '%');
    bar.setAttribute('aria-valuetext', clock(c) + ' / ' + clock(T));
    now.textContent = clock(c); len.textContent = clock(T);
  }
  function fail(){ card.classList.remove('wait'); a.pause(); msg.textContent = t('music_err'); paint(); }
  a.onplay = a.onpause = a.ontimeupdate = a.onloadedmetadata = a.ondurationchange = a.onseeked = paint;
  a.onplaying = function(){ card.classList.remove('wait'); msg.textContent = ''; paint(); };
  a.onwaiting = function(){ card.classList.add('wait'); };
  a.onended = function(){ a.currentTime = 0; paint(); };
  a.onerror = fail;
  btn.onclick = function(){
    if(!a.paused){ a.pause(); return; }
    msg.textContent = ''; card.classList.add('wait');
    if(a.error) a.load();   /* try the file again after a failed load */
    var p = a.play();
    if(p && p.catch) p.catch(function(){ if(!a.paused) return; fail(); });
    if('mediaSession' in navigator && window.MediaMetadata){
      try{
        navigator.mediaSession.metadata = new MediaMetadata({title: t('music_title'), artist: t('music_by'), artwork: [{src: m.cover, sizes: '600x600', type: 'image/svg+xml'}]});
        navigator.mediaSession.setActionHandler('play', function(){ a.play(); });
        navigator.mediaSession.setActionHandler('pause', function(){ a.pause(); });
      }catch(e){}
    }
  };
  bar.oninput = function(){ a.currentTime = +bar.value; paint(); };
  paint();
}

/* ---- About ---- */
function renderAbout(){
  main.innerHTML = '<div class="about-bg" aria-hidden="true"><div class="about-bg-pic"><img src="Claude_about_bg.jpg" width="1300" height="1733" alt=""></div></div>' +
  '<div class="shell about-float"><div class="about-top"><div class="float about-head">' + pageHead(t('about_h')) + '</div>' + musicCard() + '</div>' +
  '<div class="float about-grid"><div><h2 class="display" style="font-size:clamp(1.5rem,2.6vw,2rem);line-height:1.1">'+esc(t('about_hi'))+'</h2></div><div class="about-text">' +
    '<p>'+esc(t('about_p1'))+'</p><p>'+esc(t('about_p2'))+'</p><p>'+esc(t('about_p2b'))+'</p>' + roleList() +
    '<dl class="facts"><div><dt>'+esc(t('f_grew'))+'</dt><dd>'+esc(t('v_grew'))+'</dd></div><div><dt>'+esc(t('f_lives'))+'</dt><dd>'+esc(L(P.location))+'</dd></div>' +
    '<div><dt>'+esc(t('f_study'))+'</dt><dd>'+esc(t('v_study'))+'</dd></div><div><dt>'+esc(t('f_grad'))+'</dt><dd>'+esc(t('v_grad'))+'</dd></div>' +
    '<div><dt>'+esc(t('f_into'))+'</dt><dd>'+esc(t('v_into'))+'</dd></div></dl>' +
    '<div class="about-links"><a class="btn solid" href="photography.html">'+esc(t('about_btn1'))+'</a><a class="btn line" href="collections.html">'+esc(t('about_btn2'))+'</a></div>' + musicCredit() +
  '</div></div></div>';
  bindMusic();
  bindAboutBg();
  onHash(null);
}

/* The photo behind the About me page moves slower than the page: across the whole page it only drifts by the extra height
   it has (a third of the screen), so the text cards and the photo move at different speeds. */
var aboutBgOff = null;
function bindAboutBg(){
  if(aboutBgOff){ aboutBgOff(); aboutBgOff = null; }
  var bg = $('.about-bg'), pic = bg && bg.firstElementChild;
  if(!bg || !pic || REDUCED) return;
  var busy = false;
  function place(){
    busy = false;
    var room = document.documentElement.scrollHeight - window.innerHeight, spare = pic.offsetHeight - bg.clientHeight;
    var p = room > 0 ? Math.min(1, Math.max(0, (window.pageYOffset || 0) / room)) : 0;
    pic.style.transform = 'translate3d(0,' + (-p * spare).toFixed(1) + 'px,0)';
  }
  function ask(){ if(!busy){ busy = true; requestAnimationFrame(place); } }
  window.addEventListener('scroll', ask, {passive:true}); window.addEventListener('resize', ask);
  aboutBgOff = function(){ window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); };
  place();
}

/* ---- Contact ---- */
function renderContact(){
  function field(id, label, control, hint){
    return '<div class="fld"><label for="'+id+'">'+esc(label)+'</label>' + control +
      (hint ? '<p class="fld-hint" id="'+id+'Hint">'+esc(hint)+'</p>' : '') + '<p class="fld-err" id="'+id+'Err" role="alert"></p></div>';
  }
  main.innerHTML = '<div class="shell">' + pageHead(t('contact_h'), t('contact_p')) +
    '<form class="msg" id="msgForm" novalidate>' +
      field('msgName', t('name_label'), '<input type="text" id="msgName" name="name" autocomplete="name" maxlength="80" required aria-describedby="msgNameErr">') +
      field('msgEmail', t('email_label'), '<input type="email" id="msgEmail" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" maxlength="120" required aria-describedby="msgEmailHint msgEmailErr">', t('email_hint')) +
      field('msgText', t('msg_label'), '<textarea id="msgText" name="message" rows="9" maxlength="3000" required aria-describedby="msgTextErr"></textarea>') +
      '<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">' +
      '<div class="msg-row"><button type="submit" class="btn solid" id="msgSend">'+esc(t('send'))+'</button><p class="msg-status" id="msgStatus" role="status" aria-live="polite"></p></div>' +
    '</form></div>';
  var form = $('#msgForm'), nameEl = $('#msgName'), mailEl = $('#msgEmail'), box = $('#msgText'), btn = $('#msgSend'), status = $('#msgStatus');
  var MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function say(text, kind){ status.textContent = text; status.setAttribute('data-kind', kind || ''); }
  function flag(el, text){ el.setAttribute('aria-invalid', text ? 'true' : 'false'); $('#' + el.id + 'Err').textContent = text || ''; return !text; }
  function checkName(){ return flag(nameEl, nameEl.value.trim() ? '' : t('err_name')); }
  function checkMail(){ return flag(mailEl, MAIL.test(mailEl.value.trim()) ? '' : t('err_email')); }
  function checkText(){ return flag(box, box.value.trim() ? '' : t('st_empty')); }
  nameEl.addEventListener('blur', function(){ if(nameEl.value) checkName(); });
  mailEl.addEventListener('blur', function(){ if(mailEl.value) checkMail(); });
  [nameEl, mailEl, box].forEach(function(el){ el.addEventListener('input', function(){ if(el.getAttribute('aria-invalid') === 'true'){ if(el === nameEl) checkName(); else if(el === mailEl) checkMail(); else checkText(); } }); });
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var okName = checkName(), okMail = checkMail(), okText = checkText();
    if(!okName){ nameEl.focus(); return; }
    if(!okMail){ mailEl.focus(); return; }
    if(!okText){ box.focus(); return; }
    if(form.botcheck.checked){ return; }
    var key = (S.contact || {}).accessKey || '';
    if(!key){ say(t('st_noconf'), 'err'); return; }
    var who = nameEl.value.trim(), mail = mailEl.value.trim(), subj = 'New message from ' + who + ' (website)';
    btn.disabled = true; say(t('st_sending'), '');
    var body = {access_key: key, subject: subj, from_name: who, name: who, email: mail, message: box.value.trim()};
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
      body: JSON.stringify(body)
    }).then(function(r){ return r.text().then(function(txt){
      var j = null; try{ j = JSON.parse(txt); }catch(e){}
      return {ok: r.ok && !!j && j.success !== false && j.success !== 'false', code: r.status, msg: (j && j.message) ? String(j.message) : (j ? '' : 'not JSON')};
    }); })
    .then(function(res){
      if(res.ok){ box.value = ''; nameEl.value = ''; mailEl.value = ''; [nameEl, mailEl, box].forEach(function(el){ el.setAttribute('aria-invalid', 'false'); }); say(t('st_ok'), 'ok'); }
      else { if(window.console) console.warn('Contact form:', res); say(t('st_fail') + ' [' + res.code + (res.msg ? ': ' + res.msg.slice(0, 80) : '') + ']', 'err'); }
    }).catch(function(err){ if(window.console) console.warn('Contact form:', err); say(t('st_net') + ' [network: ' + (err && err.name ? err.name : 'error') + ']', 'err'); })
    .then(function(){ btn.disabled = false; });
  });
  onHash(null);
}

/* ---- Tools (the converters are in tools.js, which only tools.html loads) ---- */
function renderTools(){ window.TOOLS.render({main:main, $:$, $$:$$, esc:esc, t:t, lang:lang, pageHead:pageHead, onHash:onHash, tabsWithList:tabsWithList, bindTabList:bindTabList, miniTools:MINI_TOOLS, betaTag:betaTag}); }

/* Speech to text: a mini tool with its own page (its code is in Claude_transcribe.js, which only that page loads).
   It has the same heading and tool tabs as the Mini tools page. */
function renderTranscribe(){
  function item(x){ return {id:x.id, label:t(x.name), beta:x.beta, href:x.page || 'tools.html#'+x.id}; }
  var tabs = tabsWithList({id:'all', label:t('all_tools'), href:'tools.html'}, MINI_TOOLS.map(item), 'transcribe', t('tool_menu'));
  window.TRANSCRIBE.render({main:main, esc:esc, t:t, lang:lang, pageHead:pageHead, tabs:tabs, betaTag:betaTag});
  bindTabList($('#toolChips'));
}

/* ================= Render everything, and switch language ================= */
var pages = {home:renderHome, photography:renderPhotography, collections:renderCollections, life:renderLife, career:renderCareer, about:renderAbout, contact:renderContact, tools:renderTools, transcribe:renderTranscribe};
function renderAll(){
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant-TW' : 'en';
  document.title = t('title_' + page);
  var md = $('meta[name="description"]'); if(md) md.setAttribute('content', t('meta_desc'));
  var skip = $('.skip'); if(skip) skip.textContent = t('skip');
  renderHeader(); renderFooter(); pages[page]();
  snowRun();
}
function setLang(next){
  if(next === lang) return;
  var draft = ['#msgName', '#msgEmail', '#msgText'].map(function(q){ return $(q) ? $(q).value : ''; });
  resetLB(); lang = next;
  try{ sessionStorage.setItem('lang', next); }catch(e){}
  renderAll();
  ['#msgName', '#msgEmail', '#msgText'].forEach(function(q, k){ if(draft[k] && $(q)) $(q).value = draft[k]; });
}


/* ================= Pull down to refresh (installed web app only) =================
   Browsers already refresh on pull-down. An app added to the home screen does not on iPhone, so this adds it there. */
function initPTR(){
  var standalone = false;
  try{ standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; }catch(e){}
  if(!standalone) return;
  document.documentElement.classList.add('standalone');
  var el = document.createElement('div');
  el.className = 'ptr'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<span class="ptr-arrow" aria-hidden="true"></span><span class="ptr-txt"></span>';
  document.body.appendChild(el);
  var txt = $('.ptr-txt', el), startY = null, startX = 0, dist = 0, pulling = false, busy = false, LIMIT = 150, TRIGGER = 80;
  function paint(d, state){
    el.style.setProperty('--pull', d + 'px');
    el.setAttribute('data-state', state);
    txt.textContent = state === 'loading' ? t('ptr_loading') : state === 'ready' ? t('ptr_release') : t('ptr_pull');
  }
  function reset(){ pulling = false; startY = null; dist = 0; el.classList.remove('on'); el.style.setProperty('--pull', '0px'); el.setAttribute('data-state', ''); txt.textContent = ''; }
  function blocked(target){
    if(busy || (lb && !lb.el.hidden)) return true;
    if(target && target.closest && target.closest('textarea, input, iframe, .lb')) return true;
    var drafts = $$('#msgName, #msgEmail, #msgText'); for(var q = 0; q < drafts.length; q++){ if(drafts[q].value.trim()) return true; }
    return false;
  }
  document.addEventListener('touchstart', function(e){
    if(e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)){ startY = null; return; }
    startY = e.touches[0].clientY; startX = e.touches[0].clientX; dist = 0; pulling = false;
  }, {passive:true});
  document.addEventListener('touchmove', function(e){
    if(startY === null) return;
    if(window.scrollY > 0){ reset(); return; }
    var dy = e.touches[0].clientY - startY, dx = Math.abs(e.touches[0].clientX - startX);
    if(!pulling){
      if(dy <= 8) return;
      if(dx > dy){ startY = null; return; }
      pulling = true; el.classList.add('on');
    }
    if(e.cancelable) e.preventDefault();
    dist = Math.min(LIMIT, dy * .5);
    paint(dist, dist >= TRIGGER ? 'ready' : 'pull');
  }, {passive:false});
  function end(){
    if(!pulling){ startY = null; return; }
    if(dist >= TRIGGER){
      busy = true; paint(TRIGGER, 'loading');
      setTimeout(function(){ location.reload(); }, 350);
    } else { reset(); }
  }
  document.addEventListener('touchend', end, {passive:true});
  document.addEventListener('touchcancel', function(){ if(!busy) reset(); }, {passive:true});
}

/* ================= Google Drive sync =================
   A small Google Apps Script (the "sync" web address in data.js) lists the pictures in the album folders in Drive.
   Photos that are in a folder but not in data.js are added automatically (newest first); a photo moved to another
   album folder shows in that album; a photo removed from the folders disappears. Photos already written in data.js
   keep their own title and caption. If the address is empty or unreachable, the site shows data.js as it is. */
var BASE = {photos: S.photos.slice(), life: S.life.items.slice(), lego: null};
var LEGO = null; S.collections.forEach(function(c){ if(c.id === 'lego') LEGO = c; });
if(LEGO) BASE.lego = LEGO.items.slice();
var HOME = {photo: S.photos[0], coll: {items: [S.collections[0].items[0]]}};
var CAMERA = /^(IMG|DSC|DSCN|DJI|PXL|MVIMG|0K9A|_?MG|P\d{3})[-_ ]?\d+/i;
function mergeGroup(base, feed, album, albums, label){
  var inFeed = {}, known = {};
  feed.forEach(function(f){ inFeed[f.id] = f; });
  base.forEach(function(b){ if(b.drive) known[b.drive] = true; if(b.orig) known[b.orig] = true; });
  var added = feed.filter(function(f){ return !known[f.id]; }).sort(function(a, b){ return (b.t || 0) - (a.t || 0); }).map(function(f){
    var nm = String(f.n || '').replace(/\.[A-Za-z0-9]+$/, '').replace(/_/g, ' ').trim(), ttl;
    if(!nm || CAMERA.test(nm)){ var a = albums && albums.filter(function(x){ return x.id === f.a; })[0]; ttl = a ? a.name : (label || {en:'Photo', zh:'照片'}); }
    else ttl = {en: nm, zh: nm};
    var it = {id: 'd' + f.id.slice(-8), drive: f.id, w: f.w || 1600, h: f.h || 1067, title: ttl, caption: ''};
    if(album === 'photo' || album === 'life') it.album = f.a; else it.meta = label || {en:'', zh:''};
    return it;
  });
  var kept = base.filter(function(b){ return !b.drive || b.keep || inFeed[b.orig || b.drive]; }).map(function(b){
    var fi = inFeed[b.orig || b.drive];
    if(b.drive && fi && (album === 'photo' || album === 'life') && fi.a !== b.album){ var c = {}; for(var k in b) c[k] = b[k]; c.album = fi.a; return c; }
    return b;
  });
  return added.concat(kept);
}
function applyFeed(feed){
  if(!feed || !feed.items || !feed.items.length) return;
  var photo = [], life = [], lego = [];
  var skip = (S.sync && S.sync.skip) || [];            /* Drive files kept out of the site on purpose */
  feed.items.forEach(function(f){
    var p = String(f.f || '').split(':'); if(!f.id || skip.indexOf(f.id) > -1) return;
    var o = {id: f.id, n: f.name || f.n, t: f.t ? (typeof f.t === 'number' ? f.t : Date.parse(f.t)) : 0, w: f.w, h: f.h, a: p[1]};
    if(p[0] === 'photo') photo.push(o); else if(p[0] === 'life') life.push(o); else if(p[0] === 'coll' && p[1] === 'lego') lego.push(o);
  });
  S.photos = mergeGroup(BASE.photos, photo, 'photo', S.albums);
  S.life.items = mergeGroup(BASE.life, life, 'life', S.life.albums);
  if(LEGO && BASE.lego) LEGO.items = mergeGroup(BASE.lego, lego, 'coll', null, LEGO.name);
}
function syncDrive(){
  var url = S.sync && S.sync.url; if(!url || !window.fetch) return;
  var cached = ''; try{ cached = localStorage.getItem('driveFeed') || ''; }catch(e){}
  if(cached){ try{ applyFeed(JSON.parse(cached)); }catch(e){} }
  var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function(){ if(ctl) ctl.abort(); }, 12000);
  fetch(url, ctl ? {signal: ctl.signal} : {}).then(function(r){ return r.ok ? r.text() : Promise.reject(); }).then(function(txt){
    clearTimeout(to);
    var feed = JSON.parse(txt); if(!feed || !feed.items || !feed.items.length || txt === cached) return;
    try{ localStorage.setItem('driveFeed', txt); }catch(e){}
    if(lb) return;                    /* a viewer is open: the new photos show on the next page load */
    applyFeed(feed); renderAll();
  }).catch(function(){ clearTimeout(to); });
}

lang = detectLang();
bindHeaderOnce();
addEventListener('resize', setHdr);
syncDrive();
renderAll();
initPTR();
})();
