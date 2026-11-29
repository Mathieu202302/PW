/* Tools page: TW-US time converter with live clocks, unit converter, and LaTeX to PNG (in latex.js). Everything is worked out in the visitor's
   browser; nothing typed here is sent anywhere. Interface text is in i18n.js. */
(function(){
'use strict';

/* ================= Time ================= */
/* at: latitude and longitude (east is positive) of the city whose sunrise and sunset colour that zone's clock dial.
   They are the cities in the zone names, for example Taipei for Taiwan and Los Angeles for US Pacific. */
var ZONES = [
  {id:'Asia/Taipei', key:'tz_taipei', at:[25.033, 121.565]},
  {id:'America/Los_Angeles', key:'tz_pacific', at:[34.052, -118.244]},
  {id:'America/Denver', key:'tz_mountain', at:[39.739, -104.990]},
  {id:'America/Phoenix', key:'tz_arizona', at:[33.448, -112.074]},
  {id:'America/Chicago', key:'tz_central', at:[41.878, -87.630]},
  {id:'America/New_York', key:'tz_eastern', at:[40.713, -74.006]},
  {id:'America/Anchorage', key:'tz_alaska', at:[61.218, -149.900]},
  {id:'Pacific/Honolulu', key:'tz_hawaii', at:[21.307, -157.858]}
];
var fmtCache = {};
function partsFmt(tz){
  return fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit'}));
}
/* The clock reading in a time zone at a moment, written as if it were UTC (milliseconds). */
function wallAt(ms, tz){
  var p = {}; partsFmt(tz).formatToParts(new Date(ms)).forEach(function(x){ p[x.type] = +x.value; });
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
}
function offsetMin(ms, tz){ var s = Math.floor(ms / 1000) * 1000; return Math.round((wallAt(s, tz) - s) / 60000); }
/* The moment(s) at which a zone's clock shows the given reading. Normally one. None when the clocks jump
   forward over it (kind 'gap'); two when they are set back and it happens twice (kind 'twice'). */
function instantsFor(wall, tz){
  var offs = [offsetMin(wall - 864e5, tz), offsetMin(wall, tz), offsetMin(wall + 864e5, tz)], found = [];
  offs.forEach(function(o){
    var ms = wall - o * 60000;
    if(offsetMin(ms, tz) === o && found.indexOf(ms) < 0) found.push(ms);
  });
  found.sort(function(a,b){ return a - b; });
  if(found.length) return {kind: found.length > 1 ? 'twice' : 'ok', list: found};
  /* skipped reading: move it forward by the size of the jump */
  return {kind:'gap', list:[wall - Math.min.apply(null, offs) * 60000]};
}

/* How high the middle of the sun is above the horizon, in degrees, at a moment and place (NOAA solar equations). */
function sunHeight(ms, lat, lon){
  var rad = Math.PI / 180, sin = function(d){ return Math.sin(d * rad); }, cos = function(d){ return Math.cos(d * rad); };
  var T = (ms / 864e5 + 2440587.5 - 2451545) / 36525;
  var L = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360;
  var M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  var e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  var C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  var node = 125.04 - 1934.136 * T;
  var along = L + C - 0.00569 - 0.00478 * sin(node);
  var tilt = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - 0.001813 * T))) / 60) / 60 + 0.00256 * cos(node);
  var decl = Math.asin(sin(tilt) * sin(along)) / rad;
  var y = Math.pow(Math.tan(tilt / 2 * rad), 2);
  var eqTime = 4 / rad * (y * sin(2 * L) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L) - 0.5 * y * y * sin(4 * L) - 1.25 * e * e * sin(2 * M));   /* minutes */
  var utcMin = ((ms % 864e5) + 864e5) % 864e5 / 6e4;
  var hourAngle = (utcMin + eqTime + 4 * lon) / 4 - 180;
  return Math.asin(Math.max(-1, Math.min(1, sin(lat) * sin(decl) + cos(lat) * cos(decl) * cos(hourAngle)))) / rad;
}
/* Sunrise and sunset are when the sun's top edge crosses the horizon; allowing for the air bending light,
   the middle of the sun is then 0.833 degrees below it. */
function isDaytime(ms, tz){
  var at = ZONES.filter(function(z){ return z.id === tz; })[0].at;
  return sunHeight(ms, at[0], at[1]) > -0.833;
}

/* ================= Units ================= */
/* f is the size of one unit in the group's base unit. Temperature is handled separately. */
var UNITS = [
  {id:'length', from:'cm', to:'in', units:{mm:0.001, cm:0.01, m:1, km:1000, in:0.0254, ft:0.3048, yd:0.9144, mi:1609.344}},
  {id:'weight', from:'kg', to:'lb', units:{g:0.001, kg:1, oz:0.028349523125, lb:0.45359237, tael:0.0375, catty:0.6}},
  {id:'temp', from:'c', to:'f', units:{c:1, f:1, k:1}},
  {id:'volume', from:'ml', to:'floz', units:{ml:0.001, l:1, tsp:0.00492892159375, tbsp:0.01478676478125, floz:0.0295735295625, cup:0.2365882365, pt:0.473176473, qt:0.946352946, gal:3.785411784}},
  {id:'area', from:'ping', to:'sqft', units:{sqm:1, sqft:0.09290304, ping:400/121, acre:4046.8564224, ha:10000}},
  {id:'speed', from:'kmh', to:'mph', units:{ms:1, kmh:1/3.6, mph:0.44704, kn:1852/3600}}
];
function group(id){ return UNITS.filter(function(g){ return g.id === id; })[0]; }
function convert(gid, from, to, v){
  if(gid === 'temp'){
    var c = from === 'c' ? v : from === 'f' ? (v - 32) * 5 / 9 : v - 273.15;
    return to === 'c' ? c : to === 'f' ? c * 9 / 5 + 32 : c + 273.15;
  }
  var u = group(gid).units;
  return v * u[from] / u[to];
}
/* Up to 7 significant digits, without trailing zeros. */
function tidy(n){
  if(!isFinite(n)) return '';
  if(Math.abs(n) < 1e-9) return '0';
  var a = Math.abs(n);
  if(a >= 1e12 || a < 1e-6) return n.toExponential(6).replace(/\.?0+e/, 'e');
  return String(a >= 1e7 ? Math.round(n) : Number(n.toPrecision(7)));
}
/* Accepts "1,234.5", full-width digits typed with a Chinese keyboard, and a leading minus sign. */
function parseNum(s){
  s = String(s).replace(/[０-９．－]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[−]/g, '-').replace(/[,\s]/g, '');
  return /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN;
}

/* ---- live clocks ---- */
/* Hand positions in degrees clockwise from 12, for a clock reading as returned by wallAt. */
function handAngles(wall){
  var d = new Date(wall), h = d.getUTCHours(), m = d.getUTCMinutes(), s = d.getUTCSeconds();
  return {h: (h % 12) * 30 + m / 2 + s / 120, m: m * 6 + s / 10, s: s * 6};
}
function dial(id){
  var s = '<svg viewBox="0 0 200 200" role="img" focusable="false" data-sky="day"><circle class="face" cx="100" cy="100" r="97"/>';
  /* repaints the signature in white for the black dial. An SVG filter is used because iPhone browsers ignore CSS filters inside drawings. */
  s += '<filter id="ink'+id+'" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0.95  0 0 0 0 0.96  0 0 0 0 0.96  0 0 0 1 0"/></filter>';
  for(var i = 0; i < 60; i++) s += '<path class="tick'+(i % 5 ? '' : ' major')+'" d="M100 9v'+(i % 5 ? 4 : 9)+'" transform="rotate('+(i * 6)+' 100 100)"/>';
  for(var n = 1; n <= 12; n++){
    var a = n * Math.PI / 6;
    s += '<text x="'+(100 + 68 * Math.sin(a)).toFixed(1)+'" y="'+(100 - 68 * Math.cos(a)).toFixed(1)+'">'+n+'</text>';
  }
  /* the 馬修 signature, placed under 12 like a maker's name; drawn before the hands so they pass over it */
  s += '<image class="maker" href="logo-small.png" x="84" y="55.3" width="32" height="16.6"/>';
  return s + '<path class="hand hour" data-hand="h" d="M100 108V55"/><path class="hand minute" data-hand="m" d="M100 111V30"/>' +
    '<path class="hand second" data-hand="s" d="M100 118V24"/><circle class="pin" cx="100" cy="100" r="5"/></svg>';
}
function clockBox(id){
  return '<div class="clock" id="clock'+id+'"><p class="clock-place"></p>' + dial(id) + '<p class="clock-digi"></p><p class="clock-date"></p></div>';
}

/* ================= Cover pictures =================
   Drawn here as SVG (3:2), so the cards need no extra picture files. The lower part stays quiet for the card's caption. */
function svg(bg1, bg2, body){
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="'+bg1+'"/><stop offset="1" stop-color="'+bg2+'"/></linearGradient></defs><rect width="600" height="400" fill="url(#g)"/>' + body + '</svg>');
}
function clockArt(cx, cy, r, face, ink, hourDeg){
  var s = '<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+face+'"/>';
  for(var i = 0; i < 12; i++) s += '<path d="M'+cx+' '+(cy - r + 9)+'v'+(i % 3 ? 7 : 14)+'" stroke="'+ink+'" stroke-width="'+(i % 3 ? 2.5 : 4)+'" stroke-linecap="round" transform="rotate('+(i * 30)+' '+cx+' '+cy+')"/>';
  s += '<path d="M'+cx+' '+cy+'v'+(-r * .5)+'" stroke="'+ink+'" stroke-width="8" stroke-linecap="round" transform="rotate('+hourDeg+' '+cx+' '+cy+')"/>';
  s += '<path d="M'+cx+' '+cy+'v'+(-r * .72)+'" stroke="'+ink+'" stroke-width="5" stroke-linecap="round" transform="rotate(84 '+cx+' '+cy+')"/>';
  return s + '<circle cx="'+cx+'" cy="'+cy+'" r="7" fill="#F0B429"/>';
}
function timeCover(){
  /* a daytime clock and a night-time clock, 16 hours apart (10:14 and 2:14) */
  return svg('#0B6A68', '#071A24', clockArt(190, 160, 100, '#F4EFE2', '#121618', 307) + clockArt(410, 160, 100, '#13222E', '#E7EDEC', 67) +
    '<path d="M268 52q32-24 64 0" fill="none" stroke="#F0B429" stroke-width="5" stroke-linecap="round"/><path d="M320 38l13 15-19 5" fill="none" stroke="#F0B429" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>');
}
function unitCover(){
  var s = '<g transform="rotate(-8 300 170)"><rect x="60" y="92" width="480" height="92" rx="8" fill="#F0B429"/>';
  for(var i = 0; i <= 46; i++) s += '<path d="M'+(70 + i * 10)+' 92v'+(i % 10 === 0 ? 40 : i % 5 === 0 ? 28 : 17)+'" stroke="#121618" stroke-width="'+(i % 10 === 0 ? 3.5 : 2)+'"/>';
  s += '</g><g transform="rotate(-8 300 170)"><rect x="104" y="200" width="392" height="56" rx="8" fill="#E9EDEC"/>';
  for(var k = 0; k <= 24; k++) s += '<path d="M'+(120 + k * 15)+' 256v'+(k % 8 === 0 ? -26 : k % 4 === 0 ? -18 : -11)+'" stroke="#0B6A68" stroke-width="'+(k % 8 === 0 ? 3.5 : 2)+'"/>';
  return svg('#2C3A41', '#0E1315', s + '</g>');
}
function latexCover(){
  return svg('#3A2A4F', '#100C1A', '<rect x="96" y="62" width="408" height="196" rx="14" fill="#F4EFE2"/>' +
    '<g fill="#121618" font-family="Georgia,Times New Roman,serif" text-anchor="middle"><text x="300" y="178" font-size="62"><tspan font-style="italic">e</tspan><tspan font-size="36" dy="-26" font-style="italic">i\u03c0</tspan><tspan dy="26"> + 1 = 0</tspan></text></g>' +
    '<g fill="none" stroke="#F0B429" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M122 104V86h18"/><path d="M478 216v18h-18"/></g>');
}
var TOOL_LIST = [
  {id:'time', name:'time_h', note:'time_card', cover:timeCover},
  {id:'units', name:'unit_h', note:'unit_card', cover:unitCover},
  {id:'latex', name:'latex_h', note:'latex_card', cover:latexCover}
];

/* ================= Page ================= */
/* Kept outside render() so entries survive a language switch. */
var state = null;
function pad(n){ return (n < 10 ? '0' : '') + n; }
function visitorZone(){
  var z = ''; try{ z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; }catch(e){}
  return ZONES.some(function(x){ return x.id === z; }) ? z : 'America/Los_Angeles';
}
function setNow(){
  var d = new Date(wallAt(Date.now(), state.from));
  state.date = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  state.time = pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
}
function initState(){
  var home = visitorZone();
  state = {from: home, to: home === 'Asia/Taipei' ? 'America/Los_Angeles' : 'Asia/Taipei', live: true, date:'', time:'',
           group:'length', pick:{}, a:'1', b:'', last:'a'};
  UNITS.forEach(function(g){ state.pick[g.id] = [g.from, g.to]; });
  setNow();
}

var timer = null, clockTimer = null, menuBound = false;
function menuOpen(){ var b = document.getElementById('toolMenuBtn'); return !!b && b.getAttribute('aria-expanded') === 'true'; }
function setMenu(open){ var b = document.getElementById('toolMenuBtn'); if(b) b.setAttribute('aria-expanded', String(open)); }
function render(ctx){
  var $ = ctx.$, $$ = ctx.$$, esc = ctx.esc, t = ctx.t, lang = ctx.lang;
  if(!state) initState();
  var locale = lang === 'zh' ? 'zh-TW' : 'en-US';
  function opts(list, sel){ return list.map(function(o){ return '<option value="'+o[0]+'"'+(o[0] === sel ? ' selected' : '')+'>'+esc(o[1])+'</option>'; }).join(''); }
  var zoneOpts = ZONES.map(function(z){ return [z.id, t(z.key)]; });

  ctx.main.innerHTML = '<div class="shell">' + ctx.pageHead(t('tools_h')) +
    '<nav class="chips" id="toolChips" aria-label="'+esc(t('tools_aria'))+'"></nav><p class="count" id="toolCount" aria-live="polite"></p>' +
    '<div class="albums" id="toolCards">' + TOOL_LIST.map(function(x){
      return '<a class="album" href="#'+x.id+'"><img src="'+x.cover()+'" alt=""><span class="album-cap"><b>'+esc(t(x.name))+'</b><span>'+esc(t(x.note))+'</span></span></a>';
    }).join('') + '</div>' +
    '<div class="tools" id="toolViews">' +
    '<section class="tool" id="tool-time" aria-labelledby="timeH"><h2 id="timeH">'+esc(t('time_h'))+'</h2>' +
      /* on wide screens these two blocks sit side by side: clocks on the left, converter on the right */
      '<div class="time-grid"><div class="time-now">' +
      '<p class="result-zone clocks-h" id="clocksH">'+esc(t('clock_h'))+'</p>' +
      '<div class="clocks" role="group" aria-labelledby="clocksH">' + clockBox('A') + clockBox('B') + '</div>' +
      '</div><div class="time-conv">' +
      '<p class="tool-p">'+esc(t('time_p'))+'</p>' +
      '<div class="tool-row">' +
        '<label class="tf"><span>'+esc(t('time_from'))+'</span><select id="tzFrom">'+opts(zoneOpts, state.from)+'</select></label>' +
        '<button type="button" class="swap" id="tzSwap" aria-label="'+esc(t('swap'))+'" title="'+esc(t('swap'))+'">⇄</button>' +
        '<label class="tf"><span>'+esc(t('time_to'))+'</span><select id="tzTo">'+opts(zoneOpts, state.to)+'</select></label>' +
      '</div>' +
      '<div class="tool-when">' +
        '<label class="tf"><span>'+esc(t('time_date'))+'</span><input type="date" id="tzDate" min="1980-01-01" max="2099-12-31"></label>' +
        '<label class="tf"><span>'+esc(t('time_time'))+'</span><input type="time" id="tzTime"></label>' +
        '<button type="button" class="btn line" id="tzNow">'+esc(t('time_now'))+'</button>' +
      '</div>' +
      '<div class="result" aria-live="polite"><p class="result-zone" id="tzOutZone"></p><p class="result-big" id="tzOut"></p><p class="result-sub" id="tzOutDate"></p><p class="result-sub" id="tzDiff"></p><p class="result-note" id="tzNote" hidden></p></div>' +
      '</div></div>' +
    '</section>' +
    '<section class="tool" id="tool-units" aria-labelledby="unitH"><h2 id="unitH">'+esc(t('unit_h'))+'</h2><p class="tool-p">'+esc(t('unit_p'))+'</p>' +
      '<div class="chips" role="group" aria-label="'+esc(t('unit_type'))+'">' + UNITS.map(function(g){
        return '<button type="button" class="chip" data-group="'+g.id+'" aria-pressed="false">'+esc(t('ug_'+g.id))+'</button>'; }).join('') + '</div>' +
      '<div class="conv"><div class="conv-side"><input type="text" id="unitA" inputmode="decimal" autocomplete="off" aria-label="'+esc(t('unit_value_a'))+'"><select id="unitSelA" aria-label="'+esc(t('unit_unit_a'))+'"></select></div>' +
        '<button type="button" class="swap" id="unitSwap" aria-label="'+esc(t('swap'))+'" title="'+esc(t('swap'))+'">⇄</button>' +
        '<div class="conv-side"><input type="text" id="unitB" inputmode="decimal" autocomplete="off" aria-label="'+esc(t('unit_value_b'))+'"><select id="unitSelB" aria-label="'+esc(t('unit_unit_b'))+'"></select></div></div>' +
      '<div class="conv-foot"><button type="button" class="chip" id="unitSign">'+esc(t('unit_sign'))+'</button><p class="result-sub" id="unitEq" aria-live="polite"></p></div>' +
      '<p class="result-note" id="unitNote" hidden></p>' +
    '</section>' + window.LATEX.html(ctx) + '</div></div>';
  var showLatex = window.LATEX.bind(ctx);

  /* ---- time converter ---- */
  var dEl = $('#tzDate'), tEl = $('#tzTime'), fromEl = $('#tzFrom'), toEl = $('#tzTo');
  function zoneName(id){ return t(ZONES.filter(function(z){ return z.id === id; })[0].key); }
  function clockText(ms, tz){ return new Intl.DateTimeFormat(locale, {timeZone:tz, hour:'numeric', minute:'2-digit', hour12:true}).format(new Date(ms)); }
  function dateText(ms, tz){ return new Intl.DateTimeFormat(locale, {timeZone:tz, weekday:'short', year:'numeric', month:'short', day:'numeric'}).format(new Date(ms)); }
  /* The two clocks show the current time in the places chosen under From and To. */
  var digiFmt = {};
  function paintClock(el, tz, now){
    /* "(LA, SD)" stays together: if the name needs two lines, the break comes before the bracket */
    el.querySelector('.clock-place').innerHTML = esc(zoneName(tz)).replace(/\s?[(（].*$/, function(x){ return (x.charAt(0) === ' ' ? ' ' : '<wbr>') + '<span>' + x.trim() + '</span>'; });
    /* white dial from sunrise to sunset, black dial from sunset to sunrise */
    var day = isDaytime(now, tz), face = el.querySelector('svg');
    face.setAttribute('data-sky', day ? 'day' : 'night');
    var maker = face.querySelector('.maker');
    if(day) maker.removeAttribute('filter'); else maker.setAttribute('filter', 'url(#ink' + el.id.slice(5) + ')');
    face.setAttribute('aria-label', t(day ? 'clock_day' : 'clock_night'));
    var ang = handAngles(wallAt(now, tz));
    ['h', 'm', 's'].forEach(function(k){ el.querySelector('[data-hand='+k+']').setAttribute('transform', 'rotate(' + ang[k].toFixed(2) + ' 100 100)'); });
    var f = digiFmt[tz] || (digiFmt[tz] = new Intl.DateTimeFormat(locale, {timeZone:tz, hour:'numeric', minute:'2-digit', second:'2-digit', hour12:true}));
    /* AM / PM is set in smaller type so the time fits on narrow phones */
    el.querySelector('.clock-digi').innerHTML = f.formatToParts(new Date(now)).map(function(p){
      return p.type === 'dayPeriod' ? '<small>' + esc(p.value) + '</small>' : esc(p.value);
    }).join('');
    el.querySelector('.clock-date').textContent = new Intl.DateTimeFormat(locale, {timeZone:tz, weekday:'short', month:'short', day:'numeric'}).format(new Date(now));
  }
  var boxA = $('#clockA'), boxB = $('#clockB');
  function paintClocks(){ var now = Date.now(); paintClock(boxA, state.from, now); paintClock(boxB, state.to, now); }
  /* each step is timed to land just after the next full second, so both clocks change together and do not drift */
  function tick(){
    if(!boxA.isConnected) return;
    paintClocks();
    clockTimer = setTimeout(tick, 1005 - Date.now() % 1000);
  }
  function showTime(){
    dEl.value = state.date; tEl.value = state.time;
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(state.date), n = /^(\d\d):(\d\d)/.exec(state.time);
    var note = $('#tzNote');
    $('#tzOutZone').textContent = zoneName(state.to);
    if(!m || !n || +m[1] < 1980 || +m[1] > 2099){
      $('#tzOut').textContent = '--'; $('#tzOutDate').textContent = t('time_missing'); $('#tzDiff').textContent = ''; note.hidden = true; return;
    }
    var wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +n[1], +n[2]), r = instantsFor(wall, state.from), ms = r.list[0];
    $('#tzOut').textContent = clockText(ms, state.to);
    var days = Math.round((Math.floor(wallAt(ms, state.to) / 864e5)) - Math.floor(wallAt(ms, state.from) / 864e5));
    $('#tzOutDate').textContent = dateText(ms, state.to) + (days > 0 ? t('time_next') : days < 0 ? t('time_prev') : '');
    var diff = (offsetMin(ms, state.to) - offsetMin(ms, state.from)) / 60;
    $('#tzDiff').textContent = diff === 0 ? t('time_same') : t(diff > 0 ? 'time_ahead' : 'time_behind', zoneName(state.to), Math.abs(diff), zoneName(state.from));
    note.hidden = r.kind === 'ok';
    if(r.kind === 'gap') note.textContent = t('time_gap', clockText(ms, state.from));
    if(r.kind === 'twice') note.textContent = t('time_twice', clockText(r.list[1], state.to));
  }
  function manual(){ state.live = false; state.date = dEl.value; state.time = tEl.value; showTime(); }
  dEl.addEventListener('input', manual); tEl.addEventListener('input', manual);
  function zonesChanged(){ if(state.live) setNow(); showTime(); paintClocks(); }
  fromEl.addEventListener('change', function(){ state.from = fromEl.value; zonesChanged(); });
  toEl.addEventListener('change', function(){ state.to = toEl.value; zonesChanged(); });
  $('#tzSwap').addEventListener('click', function(){
    var x = state.from; state.from = state.to; state.to = x; fromEl.value = state.from; toEl.value = state.to; zonesChanged();
  });
  $('#tzNow').addEventListener('click', function(){ state.live = true; setNow(); showTime(); });
  if(state.live) setNow();
  showTime();
  clearTimeout(clockTimer);
  tick();
  clearInterval(timer);
  timer = setInterval(function(){
    if(!dEl.isConnected){ clearInterval(timer); return; }
    if(!state.live || document.activeElement === dEl || document.activeElement === tEl) return;
    var before = state.date + state.time; setNow(); if(state.date + state.time !== before) showTime();
  }, 1000);

  /* ---- unit converter ---- */
  var aEl = $('#unitA'), bEl = $('#unitB'), sa = $('#unitSelA'), sb = $('#unitSelB');
  function uName(id){ return t('u_' + id); }
  function calc(){
    var g = state.group, p = state.pick[g], src = state.last, v = parseNum(src === 'a' ? state.a : state.b);
    var out = isNaN(v) ? '' : tidy(src === 'a' ? convert(g, p[0], p[1], v) : convert(g, p[1], p[0], v));
    if(src === 'a') state.b = out; else state.a = out;
    if(src === 'a'){ bEl.value = out; if(aEl.value !== state.a) aEl.value = state.a; }
    else { aEl.value = out; if(bEl.value !== state.b) bEl.value = state.b; }
    var typed = (src === 'a' ? state.a : state.b).trim(), note = $('#unitNote'), msg = '';
    if(isNaN(v) && typed && typed !== '-' && typed !== '.') msg = t('unit_bad');
    else if(g === 'temp' && !isNaN(v) && convert(g, p[src === 'a' ? 0 : 1], 'k', v) < -1e-9) msg = t('unit_zero');
    note.textContent = msg; note.hidden = !msg;
    $('#unitEq').textContent = (isNaN(v) || !state.a || !state.b) ? '' : state.a + ' ' + uName(p[0]) + ' = ' + state.b + ' ' + uName(p[1]);
  }
  function showGroup(){
    var g = group(state.group), p = state.pick[g.id];
    var list = Object.keys(g.units).map(function(k){ return [k, uName(k)]; });
    sa.innerHTML = opts(list, p[0]); sb.innerHTML = opts(list, p[1]);
    $$('[data-group]', ctx.main).forEach(function(c){ c.setAttribute('aria-pressed', String(c.getAttribute('data-group') === g.id)); });
    $('#unitSign').hidden = g.id !== 'temp';   /* the iPhone number pad has no minus key */
    aEl.value = state.a; bEl.value = state.b; calc();
  }
  $$('[data-group]', ctx.main).forEach(function(c){
    c.addEventListener('click', function(){
      var id = c.getAttribute('data-group'); if(id === state.group) return;
      state.group = id; state.a = '1'; state.b = ''; state.last = 'a'; showGroup();
    });
  });
  aEl.addEventListener('input', function(){ state.a = aEl.value; state.last = 'a'; calc(); });
  bEl.addEventListener('input', function(){ state.b = bEl.value; state.last = 'b'; calc(); });
  /* changing a unit keeps the number that was typed and works out the other side again */
  sa.addEventListener('change', function(){ state.pick[state.group][0] = sa.value; calc(); });
  sb.addEventListener('change', function(){ state.pick[state.group][1] = sb.value; calc(); });
  $('#unitSwap').addEventListener('click', function(){
    var p = state.pick[state.group], x = p[0]; p[0] = p[1]; p[1] = x;
    sa.value = p[0]; sb.value = p[1]; calc();
  });
  $('#unitSign').addEventListener('click', function(){
    var k = state.last, s = String(state[k]).trim();
    state[k] = s.charAt(0) === '-' ? s.slice(1) : '-' + s;
    (k === 'a' ? aEl : bEl).value = state[k]; calc();
  });
  showGroup();

  /* ---- the "Tool list" menu on phones ---- */
  var nav = $('#toolChips');
  nav.addEventListener('click', function(e){
    if(e.target.closest('#toolMenuBtn')) setMenu(!menuOpen());
    else if(e.target.closest('#toolMenu a')) setMenu(false);   /* also when the tool picked is already open */
  });
  /* keyboard users: moving on past the menu closes it */
  nav.addEventListener('focusout', function(e){ if(e.relatedTarget && !nav.contains(e.relatedTarget)) setMenu(false); });
  if(!menuBound){
    menuBound = true;
    /* pointerdown rather than click: iPhones don't send clicks from blank parts of a page */
    document.addEventListener('pointerdown', function(e){ if(menuOpen() && !e.target.closest('#toolChips')) setMenu(false); });
    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && menuOpen()){ setMenu(false); document.getElementById('toolMenuBtn').focus(); }
    });
  }

  /* tools.html shows the cards; tools.html#time and tools.html#units each show one tool (also how the menu links work) */
  var prev = null;
  function draw(){
    var h = location.hash.slice(1);
    if(!TOOL_LIST.some(function(x){ return x.id === h; })) h = 'all';
    function tab(x){ return '<a class="chip" href="#'+x.id+'" aria-current="'+(x.id === h)+'">'+esc(t(x.name))+'</a>'; }
    /* wide screens show every tool as a tab; on phones the tool tabs fold into the "Tool list" menu */
    $('#toolChips').innerHTML = tab({id:'all', name:'all_tools'}) +
      '<button type="button" class="chip tool-menu-btn'+(h === 'all' ? '' : ' on')+'" id="toolMenuBtn" aria-expanded="false" aria-controls="toolMenu">'+esc(t('tool_menu'))+'</button>' +
      '<div class="tool-menu" id="toolMenu">' + TOOL_LIST.map(tab).join('') + '</div>';
    var overview = h === 'all';
    $('.shell', ctx.main).classList.toggle('tool-wide', h === 'time' || h === 'latex');   /* these two use the full width on wide screens */
    $('#toolCards').hidden = !overview; $('#toolViews').hidden = overview;
    TOOL_LIST.forEach(function(x){ $('#tool-' + x.id).hidden = x.id !== h; });
    $('#toolCount').hidden = !overview;
    $('#toolCount').textContent = overview ? t('tool_count', TOOL_LIST.length) : '';
    if(h === 'latex') showLatex();   /* the formula renderer is only downloaded when this tool is opened */
    if(prev !== null && prev !== h) window.scrollTo(0, 0);
    prev = h;
  }
  ctx.onHash(draw);
  draw();
}

window.TOOLS = {render: render, _test: {instantsFor: instantsFor, offsetMin: offsetMin, wallAt: wallAt, convert: convert, tidy: tidy, parseNum: parseNum, handAngles: handAngles, isDaytime: isDaytime, UNITS: UNITS}};
})();
