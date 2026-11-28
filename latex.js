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
  {key:'tex_ex_lines', src:'(a+b)^2 = (a+b)(a+b)\n= a^2 + 2ab + b^2'}
];
var SIZES = [['32','tex_size_s'], ['64','tex_size_m'], ['128','tex_size_l'], ['256','tex_size_xl']];
var ALIGNS = [{id:'left', key:'tex_left', bars:[3,3,3]}, {id:'center', key:'tex_center', bars:[3,6,4.5]}, {id:'right', key:'tex_right', bars:[3,9,6]}];
/* three lines of different length, pushed to the left, middle or right */
function alignIcon(x){
  var len = [18, 12, 15];
  return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
    '<path d="M'+x[0]+' 6h'+len[0]+'M'+x[1]+' 12h'+len[1]+'M'+x[2]+' 18h'+len[2]+'"/></svg>';
}
var MAX_SIDE = 8192, MAX_AREA = 16000000;   /* iPhone browsers cannot make a larger canvas than about this */

function saved(){ try{ return sessionStorage.getItem('texSource'); }catch(e){ return null; } }
var first = saved();
var state = {src: first === null ? EXAMPLES[0].src : first, size:'128', align:'center', color:'#000000', bg:'transparent'};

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
    if(s.length >= a.length + b.length && s.slice(0, a.length) === a && s.slice(-b.length) === b){
      var inner = s.slice(a.length, -b.length);
      /* "$a$ and $b$" is two formulas, not one wrapped formula */
      if(inner.indexOf(b) < 0) return inner.trim();
    }
  }
  return s;
}

/* Cuts the input into the lines of the picture. A new line starts at Enter, or at \\, but only outside
   { }, \begin ... \end and \left ... \right, so matrices and other multi-line blocks stay in one piece.
   Returns [{src, line, space}]: line is the line number in the input box, space counts empty lines above. */
function splitLines(input){
  var s = strip(String(input).replace(/\r\n?/g, '\n'));
  var out = [], buf = '', depth = 0, line = 1, startLine = 1, blank = 0, afterSlashes = false;
  function end(bySlashes){
    var code = strip(buf);
    if(code){ out.push({src: code, line: startLine, space: out.length ? blank : 0}); blank = 0; }
    else if(!bySlashes && !afterSlashes) blank++;   /* Enter right after \\ is not an empty line */
    afterSlashes = bySlashes; buf = '';
  }
  for(var i = 0; i < s.length; i++){
    var c = s.charAt(i);
    if(c === '\\'){
      var word = /^[A-Za-z]+/.exec(s.slice(i + 1));
      if(word){
        if(word[0] === 'begin' || word[0] === 'left') depth++;
        else if((word[0] === 'end' || word[0] === 'right') && depth > 0) depth--;
        buf += '\\' + word[0]; i += word[0].length;
      } else if(s.charAt(i + 1) === '\\' && depth === 0){
        i++;
        var gap = /^\*?(\[[^\]\n]*\])?/.exec(s.slice(i + 1)); i += gap[0].length;
        end(true); startLine = line;
      } else { buf += c + s.charAt(i + 1); if(s.charAt(i + 1) === '\n') line++; i++; }
    } else if(c === '&' && depth === 0){
      continue;   /* & only means something inside blocks such as aligned or a matrix; elsewhere it is left out, not reported as an error */
    } else if(c === '%'){                             /* a comment runs to the end of its line */
      var stop = s.indexOf('\n', i); if(stop < 0) stop = s.length;
      if(depth > 0) buf += s.slice(i, stop);
      i = stop - 1;
    } else if(c === '\n'){
      line++;
      if(depth === 0){ end(false); startLine = line; } else buf += c;
    } else {
      if(c === '{') depth++; else if(c === '}' && depth > 0) depth--;
      if(!buf.trim()) startLine = line;
      buf += c;
    }
  }
  end(false);
  return out;
}

function toSvg(src){
  return window.MathJax.tex2svgPromise(src, {display: true}).then(function(box){
    var svg = box.querySelector('svg');
    if(!svg || !svg.getAttribute('viewBox')) throw new Error('unsupported');
    return svg;
  });
}
/* One drawing per line, made in order so that a \newcommand on one line works on the lines below it. */
function toSvgs(lines){
  if(window.MathJax.texReset) window.MathJax.texReset();
  var done = [];
  return lines.reduce(function(chain, l){
    return chain.then(function(){
      return toSvg(l.src).then(function(svg){ done.push({svg: svg, space: l.space}); }, function(err){ if(lines.length > 1 && err) err.line = l.line; throw err; });
    });
  }, Promise.resolve()).then(function(){ return done; });
}

/* Places the lines under each other. All lengths are in thousandths of the text size, as in the viewBox.
   Each line gets at least the height and depth of ordinary text, so short lines are not crowded together. */
function layout(parts, align){
  var rows = parts.map(function(p){
    var vb = p.svg.getAttribute('viewBox').split(/\s+/).map(Number);
    return {svg: p.svg, space: p.space, w: vb[2], h: vb[3], up: -vb[1], down: vb[3] + vb[1]};
  }).filter(function(r){ return r.w > 0 && r.h > 0 && r.svg.querySelector('path, text, rect, line, use'); });   /* a line holding only definitions draws nothing */
  var W = 0, H = 0, base = 0;
  rows.forEach(function(r){ W = Math.max(W, r.w); });
  rows.forEach(function(r, i){
    if(!i) base = r.up;
    else base += Math.max(rows[i - 1].down, 250) + Math.max(r.up, 750) + 300 + r.space * 1000;
    r.x = align === 'left' ? 0 : align === 'right' ? W - r.w : (W - r.w) / 2;
    r.y = base - r.up;
    H = Math.max(H, r.y + r.h);
  });
  return {rows: rows, w: W, h: H};
}

function loadImage(r, w, h, color){
  var copy = r.svg.cloneNode(true);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', w.toFixed(2)); copy.setAttribute('height', h.toFixed(2));
  copy.setAttribute('color', color); copy.removeAttribute('style');
  var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  return new Promise(function(resolve, reject){
    var img = new Image();
    img.onload = function(){ resolve(img); };
    img.onerror = function(){ reject(new Error('image')); };
    img.src = url;
  });
}

function toPng(parts, px, color, bg, align){
  var box = layout(parts, align);
  if(!box.rows.length) return Promise.reject(new Error('nothing'));
  var u = px / 1000, pad = px * 0.25;
  var W = box.w * u + 2 * pad, H = box.h * u + 2 * pad;
  var k = Math.min(1, MAX_SIDE / W, MAX_SIDE / H, Math.sqrt(MAX_AREA / (W * H)));
  var v = u * k;
  return Promise.all(box.rows.map(function(r){ return loadImage(r, r.w * v, r.h * v, color); })).then(function(imgs){
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.floor(W * k)); c.height = Math.max(1, Math.floor(H * k));
    var g = c.getContext('2d');
    if(bg !== 'transparent'){ g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
    box.rows.forEach(function(r, i){ g.drawImage(imgs[i], pad * k + r.x * v, pad * k + r.y * v, r.w * v, r.h * v); });
    return new Promise(function(resolve, reject){
      c.toBlob(function(blob){ if(blob) resolve({blob: blob, w: c.width, h: c.height, scale: k}); else reject(new Error('canvas')); }, 'image/png');
    });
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
    '<label class="tf"><span>'+esc(t('tex_input'))+'</span><textarea id="texSrc" aria-describedby="texHint" rows="5" maxlength="4000" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"></textarea></label>' +
    '<p class="tex-hint" id="texHint">'+esc(t('tex_hint'))+'</p>' +
    '<div class="tf tex-align"><span id="texAlignL">'+esc(t('tex_align'))+'</span><div class="seg" role="group" aria-labelledby="texAlignL">' + ALIGNS.map(function(a){
      return '<button type="button" data-align="'+a.id+'" aria-pressed="'+(a.id === state.align)+'">'+alignIcon(a.bars)+'<span>'+esc(t(a.key))+'</span></button>'; }).join('') + '</div></div>' +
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
  /* while a new picture is being made, the buttons must not hand out the old one */
  function hold(){ down.removeAttribute('href'); down.setAttribute('aria-disabled', 'true'); copyBtn.hidden = true; shareBtn.hidden = true; blob = null; done.textContent = ''; }
  function render(){
    var n = ++seq, lines = splitLines(state.src), px = +state.size, color = state.color, bg = state.bg, align = state.align;
    if(!lines.length){ off(t('tex_empty')); return; }
    if(img.hidden) off(t('tex_loading')); else hold();
    loadMathJax().then(function(){
      if(n !== seq || !src.isConnected) return null;
      return toSvgs(lines).then(function(parts){ return toPng(parts, px, color, bg, align); });
    }).then(function(out){
      if(!out || n !== seq || !src.isConnected) return;
      if(url) URL.revokeObjectURL(url);
      blob = out.blob; url = URL.createObjectURL(blob);
      msg.hidden = true; msg.textContent = ''; done.textContent = '';
      img.src = url; img.alt = lines.map(function(l){ return l.src; }).join('\n'); img.hidden = false;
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
      else if(m === 'nothing') off(t('tex_empty'));
      else off((err && err.line ? t('tex_line', err.line) : '') + t('tex_error', m || ''), true);
    });
  }
  function later(){ clearTimeout(timer); seq++; hold(); timer = setTimeout(render, 350); }
  function keep(){ try{ sessionStorage.setItem('texSource', state.src); }catch(e){} }

  src.addEventListener('input', function(){ state.src = src.value; keep(); later(); });
  $$('[data-ex]', ctx.main).forEach(function(b){
    b.addEventListener('click', function(){ state.src = src.value = EXAMPLES[+b.getAttribute('data-ex')].src; keep(); clearTimeout(timer); render(); });
  });
  $('#texSize').addEventListener('change', function(){ state.size = this.value; render(); });
  $('#texColor').addEventListener('input', function(){ state.color = this.value; later(); });
  var alignBtns = $$('[data-align]', ctx.main);
  alignBtns.forEach(function(b){
    b.addEventListener('click', function(){
      var a = b.getAttribute('data-align'); if(a === state.align) return;
      state.align = a;
      alignBtns.forEach(function(x){ x.setAttribute('aria-pressed', String(x === b)); });
      clearTimeout(timer); render();
    });
  });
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

window.LATEX = {html: html, bind: bind, _test: {strip: strip, splitLines: splitLines}};
})();
