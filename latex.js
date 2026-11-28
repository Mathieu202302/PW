/* LaTeX to PNG tool (part of the Tools page). MathJax turns the formula into vector shapes (SVG), which are
   drawn onto a canvas and saved as a PNG, all in the visitor's browser. MathJax is downloaded only when this
   tool is opened; the integrity value makes the browser refuse the file if it is ever changed.
   Interface text is in i18n.js. */
(function(){
'use strict';
var MJ_URL = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg-full.js';
var MJ_HASH = 'sha384-4kE/rQ11E8xT9QgrCBTyvenkuPfQo8rXYQvJZuMgxyPOoUfpatjQPlgdv6V5yhUK';
var EXAMPLES = [
  {key:'tex_ex_quad', src:'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'},
  {key:'tex_ex_int', src:'\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}'},
  {key:'tex_ex_matrix', src:'A = \\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}'},
  {key:'tex_ex_lines', src:'\\begin{aligned}\n(a+b)^2 &= (a+b)(a+b) \\\\\n        &= a^2 + 2ab + b^2\n\\end{aligned}'}
];
var SIZES = [['32','tex_size_s'], ['64','tex_size_m'], ['128','tex_size_l'], ['256','tex_size_xl']];
var MAX_SIDE = 8192, MAX_AREA = 16000000;   /* iPhone browsers cannot make a larger canvas than about this */

function saved(){ try{ return sessionStorage.getItem('texSource'); }catch(e){ return null; } }
var first = saved();
var state = {src: first === null ? EXAMPLES[0].src : first, size:'128', color:'#000000', bg:'transparent'};

var loading = null;
function loadMathJax(){
  if(loading) return loading;
  loading = new Promise(function(resolve, reject){
    window.MathJax = {
      /* no 'require', 'autoload' or 'html': nothing else is downloaded and a formula cannot add links.
         Without 'noundefined' a misspelled command is reported instead of being drawn in red. */
      tex: {packages: {'[-]': ['require', 'autoload', 'noundefined', 'html']}, formatError: function(jax, err){ throw err; }},
      svg: {fontCache: 'none'},
      options: {enableMenu: false},
      startup: {typeset: false}
    };
    var s = document.createElement('script');
    s.src = MJ_URL; s.integrity = MJ_HASH; s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer';
    s.onload = function(){ window.MathJax.startup.promise.then(resolve, reject); };
    s.onerror = function(){ s.remove(); loading = null; reject(new Error('load')); };
    document.head.appendChild(s);
  });
  return loading;
}

/* People often paste a formula with its $ signs or \[ \] around it. */
function strip(s){
  s = String(s).trim();
  var pairs = [['$$','$$'], ['\\[','\\]'], ['\\(','\\)'], ['$','$']];
  for(var i = 0; i < pairs.length; i++){
    var a = pairs[i][0], b = pairs[i][1];
    if(s.length >= a.length + b.length && s.slice(0, a.length) === a && s.slice(-b.length) === b) return s.slice(a.length, -b.length).trim();
  }
  return s;
}

function toSvg(src){
  var MJ = window.MathJax;
  if(MJ.texReset) MJ.texReset();
  return MJ.tex2svgPromise(src, {display: true}).then(function(box){
    var svg = box.querySelector('svg');
    if(!svg || !svg.getAttribute('viewBox')) throw new Error('unsupported');
    return svg;
  });
}

/* The viewBox is measured in thousandths of the text size. */
function toPng(svg, px, color, bg){
  var vb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  var w = vb[2] / 1000 * px, h = vb[3] / 1000 * px, pad = px * 0.25;
  var W = w + 2 * pad, H = h + 2 * pad;
  var k = Math.min(1, MAX_SIDE / W, MAX_SIDE / H, Math.sqrt(MAX_AREA / (W * H)));
  var copy = svg.cloneNode(true);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', (w * k).toFixed(2)); copy.setAttribute('height', (h * k).toFixed(2));
  copy.setAttribute('color', color); copy.removeAttribute('style');
  var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  return new Promise(function(resolve, reject){
    var img = new Image();
    img.onload = function(){
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.floor(W * k)); c.height = Math.max(1, Math.floor(H * k));
      var g = c.getContext('2d');
      if(bg !== 'transparent'){ g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, pad * k, pad * k, w * k, h * k);
      c.toBlob(function(blob){ if(blob) resolve({blob: blob, w: c.width, h: c.height, scale: k}); else reject(new Error('canvas')); }, 'image/png');
    };
    img.onerror = function(){ reject(new Error('image')); };
    img.src = url;
  });
}

function isLight(hex){
  var n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255) > 150;
}

function html(ctx){
  var esc = ctx.esc, t = ctx.t;
  function opt(v, label, sel){ return '<option value="'+v+'"'+(v === sel ? ' selected' : '')+'>'+esc(label)+'</option>'; }
  return '<section class="tool" id="tool-latex" aria-labelledby="texH"><h2 id="texH">'+esc(t('latex_h'))+'</h2><p class="tool-p">'+esc(t('latex_p'))+'</p>' +
    '<label class="tf"><span>'+esc(t('tex_input'))+'</span><textarea id="texSrc" rows="5" maxlength="4000" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"></textarea></label>' +
    '<div class="chips tex-ex" role="group" aria-label="'+esc(t('tex_examples'))+'">' + EXAMPLES.map(function(x, i){ return '<button type="button" class="chip" data-ex="'+i+'">'+esc(t(x.key))+'</button>'; }).join('') + '</div>' +
    '<div class="tex-opts">' +
      '<label class="tf"><span>'+esc(t('tex_size'))+'</span><select id="texSize">' + SIZES.map(function(s){ return opt(s[0], t(s[1]), state.size); }).join('') + '</select></label>' +
      '<label class="tf"><span>'+esc(t('tex_color'))+'</span><input type="color" id="texColor" value="'+esc(state.color)+'"></label>' +
      '<label class="tf"><span>'+esc(t('tex_bg'))+'</span><select id="texBg">' + opt('transparent', t('tex_bg_none'), state.bg) + opt('#ffffff', t('tex_bg_white'), state.bg) + opt('#000000', t('tex_bg_black'), state.bg) + '</select></label>' +
    '</div>' +
    '<div class="tex-preview" id="texPreview"><img id="texImg" alt="" hidden><p id="texMsg" role="status"></p></div>' +
    '<p class="result-sub" id="texInfo"></p>' +
    '<div class="tex-acts"><a class="btn solid" id="texDown" download="equation.png">'+esc(t('tex_download'))+'</a>' +
      '<button type="button" class="btn line" id="texCopy" hidden>'+esc(t('tex_copy'))+'</button>' +
      '<button type="button" class="btn line" id="texShare" hidden>'+esc(t('tex_share'))+'</button></div>' +
    '<p class="result-sub" id="texDone" role="status"></p>' +
    '<p class="tex-foot">'+esc(t('tex_foot'))+'</p></section>';
}

/* Sets up the tool's controls. Returns a function to call each time the tool is shown. */
function bind(ctx){
  var $ = ctx.$, $$ = ctx.$$, t = ctx.t;
  var src = $('#texSrc'), img = $('#texImg'), msg = $('#texMsg'), info = $('#texInfo'), done = $('#texDone'), box = $('#texPreview');
  var down = $('#texDown'), copyBtn = $('#texCopy'), shareBtn = $('#texShare');
  var seq = 0, timer = null, url = '', blob = null, started = false;
  src.value = state.src;
  var canCopy = !!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
  var touch = false; try{ touch = matchMedia('(pointer: coarse)').matches; }catch(e){}
  function shareFile(){ try{ return new File([blob], 'equation.png', {type:'image/png'}); }catch(e){ return null; } }

  /* Buttons only work while the picture on screen matches what has been typed. */
  function off(text, bad){
    blob = null; if(url){ URL.revokeObjectURL(url); url = ''; }
    img.hidden = true; img.removeAttribute('src');
    msg.textContent = text; msg.hidden = !text; msg.className = bad ? 'bad' : '';
    box.classList.remove('dark', 'has');
    info.textContent = ''; done.textContent = '';
    down.removeAttribute('href'); down.setAttribute('aria-disabled', 'true');
    copyBtn.hidden = true; shareBtn.hidden = true;
  }
  function render(){
    var n = ++seq, code = strip(state.src), px = +state.size, color = state.color, bg = state.bg;
    if(!code){ off(t('tex_empty')); return; }
    if(!blob) off(t('tex_loading'));
    loadMathJax().then(function(){
      if(n !== seq || !src.isConnected) return null;
      return toSvg(code).then(function(svg){ return toPng(svg, px, color, bg); });
    }).then(function(out){
      if(!out || n !== seq || !src.isConnected) return;
      if(url) URL.revokeObjectURL(url);
      blob = out.blob; url = URL.createObjectURL(blob);
      msg.hidden = true; msg.textContent = ''; done.textContent = '';
      img.src = url; img.alt = code; img.hidden = false;
      /* on screen the formula is shown at a comfortable reading size, whatever the export size is */
      img.style.width = Math.round(out.w * Math.min(1, 28 / (px * out.scale))) + 'px';
      box.classList.add('has');
      box.classList.toggle('dark', bg === '#000000' || (bg === 'transparent' && isLight(color)));
      info.textContent = out.w + ' × ' + out.h + ' px' + (out.scale < 1 ? t('tex_shrunk') : '');
      down.href = url; down.removeAttribute('aria-disabled');
      copyBtn.hidden = !canCopy;
      var f = shareFile(); shareBtn.hidden = !(touch && f && navigator.canShare && navigator.canShare({files:[f]}));
    }).catch(function(err){
      if(n !== seq || !src.isConnected) return;
      var m = err && err.message;
      if(m === 'load') off(t('tex_offline'), true);
      else if(m === 'unsupported') off(t('tex_unsupported'), true);
      else if(m === 'canvas' || m === 'image') off(t('tex_failed'), true);
      else off(t('tex_error', m || ''), true);
    });
  }
  function later(){ clearTimeout(timer); seq++; down.removeAttribute('href'); down.setAttribute('aria-disabled', 'true'); copyBtn.hidden = true; shareBtn.hidden = true; timer = setTimeout(render, 350); }
  function keep(){ try{ sessionStorage.setItem('texSource', state.src); }catch(e){} }

  src.addEventListener('input', function(){ state.src = src.value; keep(); later(); });
  $$('[data-ex]', ctx.main).forEach(function(b){
    b.addEventListener('click', function(){ state.src = src.value = EXAMPLES[+b.getAttribute('data-ex')].src; keep(); clearTimeout(timer); render(); });
  });
  $('#texSize').addEventListener('change', function(){ state.size = this.value; render(); });
  $('#texColor').addEventListener('input', function(){ state.color = this.value; later(); });
  $('#texBg').addEventListener('change', function(){ state.bg = this.value; render(); });
  copyBtn.addEventListener('click', function(){
    if(!blob) return;
    navigator.clipboard.write([new window.ClipboardItem({'image/png': blob})]).then(function(){ done.textContent = t('tex_copied'); }, function(){ done.textContent = t('tex_copy_fail'); });
  });
  shareBtn.addEventListener('click', function(){
    var f = blob && shareFile(); if(f) navigator.share({files:[f]}).catch(function(){});
  });
  off('');
  return function(){ if(!started){ started = true; render(); } };
}

window.LATEX = {html: html, bind: bind, _test: {strip: strip}};
})();
