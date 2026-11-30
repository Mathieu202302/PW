/* Speech to text, on the visitor's own device (test page: not linked from the menus yet).
   The page reads the sound, cuts it into pieces of up to 29 seconds at quiet moments, and hands each piece to
   Claude_transcribe_worker.js, which runs the Whisper model. No audio or text is sent anywhere.
   Interface text is in i18n.js. */
(function(){
'use strict';
var self_src = document.currentScript ? document.currentScript.src : '';
var VERSION = (self_src.split('?')[1] || '');
var RATE = 16000;   /* Whisper listens at 16,000 samples per second */
var LANGS = [['en','English'], ['zh','中文'], ['ja','日本語'], ['ko','한국어'], ['es','Español'], ['fr','Français'], ['de','Deutsch']];
var MODELS = [['fast','tr_m_fast'], ['balanced','tr_m_balanced'], ['best','tr_m_best']];
var FLAG = 'transcribeBusy';

/* ================= Helpers with no page access ================= */
/* Loudness (root mean square) of samples a..b. */
function rms(x, a, b){
  var s = 0; for(var i = a; i < b; i++) s += x[i] * x[i];
  return b > a ? Math.sqrt(s / (b - a)) : 0;
}
/* Cuts long audio into pieces of at most `max` seconds. Each cut is made at the quietest 0.3 s found
   between `min` and `max`, so that words are rarely split. The pieces cover the audio exactly once. */
function splitAudio(x, rate, min, max){
  rate = rate || RATE; min = min || 20; max = max || 29;
  var out = [], start = 0, longest = Math.round(max * rate), step = Math.round(0.05 * rate), half = Math.round(0.15 * rate);
  while(x.length - start > longest){
    var best = start + longest - half, low = Infinity;
    for(var c = start + Math.round(min * rate) + half; c <= start + longest - half; c += step){
      var v = rms(x, c - half, c + half);
      if(v <= low){ low = v; best = c; }
    }
    out.push([start, best]); start = best;
  }
  if(x.length > start) out.push([start, x.length]);
  return out;
}
/* True when no tenth of a second is louder than about -56 dB. Such pieces are skipped,
   because Whisper tends to invent words when it is given silence. */
function isSilent(x, a, b){
  var w = RATE / 10;
  for(var i = a; i < b; i += w) if(rms(x, i, Math.min(b, i + w)) > 0.0016) return false;
  return true;
}
/* Turns the times inside one piece into times in the whole recording. */
function place(chunks, from, to){
  var len = to - from, out = [], prev = 0;
  chunks.forEach(function(c, i){
    var text = String(c.text).trim(); if(!text) return;
    var a = typeof c.start === 'number' && isFinite(c.start) ? c.start : prev;
    a = Math.min(Math.max(a, 0), len);
    var next = chunks[i + 1] && typeof chunks[i + 1].start === 'number' ? chunks[i + 1].start : len;
    var b = typeof c.end === 'number' && isFinite(c.end) ? c.end : next;
    b = Math.min(Math.max(b, a), len);
    if(b <= a) b = Math.min(len, a + 0.5);
    prev = b;
    out.push({start: from + a, end: from + b, text: text});
  });
  return out;
}
function stamp(s, comma){
  var ms = Math.max(0, Math.round(s * 1000)), p = function(n, w){ return ('00' + n).slice(-(w || 2)); };
  return p(Math.floor(ms / 3600000)) + ':' + p(Math.floor(ms / 60000) % 60) + ':' + p(Math.floor(ms / 1000) % 60) + (comma ? ',' : '.') + p(ms % 1000, 3);
}
function toSRT(segs){
  return segs.map(function(s, i){ return (i + 1) + '\n' + stamp(s.start, true) + ' --> ' + stamp(s.end, true) + '\n' + s.text + '\n'; }).join('\n');
}
/* One line for each segment. */
function toText(segs){ return segs.map(function(s){ return s.text; }).join('\n'); }
function clock(s){
  s = Math.max(0, Math.round(s));
  var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = function(n){ return ('0' + n).slice(-2); };
  return (h ? h + ':' + p(m) : m) + ':' + p(s % 60);
}
function baseName(name){ return String(name || 'transcript').replace(/\.[^.]{1,5}$/, '').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'transcript'; }

/* ================= Device ================= */
function isMobile(){
  return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 1);
}
function limits(){ return isMobile() ? {seconds: 600, bytes: 200e6} : {seconds: 1800, bytes: 500e6}; }
function supported(){
  return !!(window.Worker && window.WebAssembly && window.OfflineAudioContext && window.crypto && window.crypto.subtle);
}

/* ================= State (kept when the page is redrawn, for example after switching language) ================= */
var state = null, ctx = null, worker = null, loaded = '', gpuFailed = false, job = 0, waiting = null, recorder = null, wake = null;
function initState(lang){
  var crashed = false;
  try{ crashed = sessionStorage.getItem(FLAG) === '1'; sessionStorage.removeItem(FLAG); }catch(e){}
  state = {file: null, name: '', kind: '', recUrl: '', seconds: 0, model: isMobile() ? 'fast' : 'balanced',
    spoken: lang === 'zh' ? 'zh' : 'en', spokenSet: false, cpu: false, status: 'idle', err: '', note: '',
    done: 0, loadedBytes: 0, totalBytes: 0, device: '', fellBack: false, segs: [], text: '', edited: false,
    crashed: crashed, recSeconds: 0, recording: false, asking: false};
}
function busy(){ return state.status === 'reading' || state.status === 'loading' || state.status === 'working'; }

function $(s){ return document.querySelector(s); }

/* ---- worker ---- */
function stopWorker(){ if(worker){ worker.terminate(); worker = null; } loaded = ''; waiting = null; }
function ask(msg, transfer, until){
  return new Promise(function(resolve, reject){
    if(!worker){
      worker = new Worker('Claude_transcribe_worker.js' + (VERSION ? '?' + VERSION : ''));
      worker.onmessage = function(e){
        var m = e.data;
        if(m.type === 'progress'){ state.loadedBytes = m.loaded; state.totalBytes = m.total; paint(); }
        else if(waiting && (m.type === waiting.until || m.type === 'error')){
          var w = waiting; waiting = null;
          if(m.type === 'error') w.reject(m); else w.resolve(m);
        }
      };
      worker.onerror = function(e){
        if(e.preventDefault) e.preventDefault();
        var w = waiting; stopWorker(); if(w) w.reject({code: 'start', detail: String(e.message || '')});
      };
    }
    waiting = {until: until, resolve: resolve, reject: reject};
    worker.postMessage(msg, transfer || []);
  });
}

/* ---- reading the sound ---- */
function mediaSeconds(file){
  return new Promise(function(resolve){
    var a = document.createElement('video'), url = URL.createObjectURL(file), done = function(v){
      clearTimeout(to); a.removeAttribute('src'); URL.revokeObjectURL(url); resolve(v);
    };
    var to = setTimeout(function(){ done(0); }, 4000);
    a.preload = 'metadata'; a.muted = true;
    a.onloadedmetadata = function(){ done(isFinite(a.duration) ? a.duration : 0); };
    a.onerror = function(){ done(0); };
    a.src = url;
  });
}
function decode(file){
  return file.arrayBuffer().then(function(buf){
    var ac = new OfflineAudioContext(1, 1, RATE);   /* decoding through this context also converts to 16,000 per second */
    return new Promise(function(resolve, reject){
      var p = ac.decodeAudioData(buf, resolve, reject);
      if(p && p.catch) p.catch(function(){});
    });
  }).then(function(a){
    var n = a.length, mix = new Float32Array(n), ch = a.numberOfChannels;
    for(var c = 0; c < ch; c++){ var d = a.getChannelData(c); for(var i = 0; i < n; i++) mix[i] += d[i] / ch; }
    return mix;
  }, function(){ throw {code: 'read'}; });
}

/* ---- the whole job ---- */
function keepAwake(){
  if(navigator.wakeLock && !wake) navigator.wakeLock.request('screen').then(function(l){
    if(busy()){ wake = l; l.addEventListener('release', function(){ if(wake === l) wake = null; }); } else l.release();
  }, function(){});
}
function finish(status, err){
  state.status = status; state.err = err || '';
  try{ sessionStorage.removeItem(FLAG); }catch(e){}
  if(wake){ wake.release().catch(function(){}); wake = null; }
  paint();
}
function start(){
  if(!state.file || busy() || state.recording) return;
  if(state.edited && state.text && !window.confirm(ctx.t('tr_replace'))) return;
  var mine = ++job, lim = limits(), file = state.file, opts = {model: state.model, spoken: state.spoken, cpu: state.cpu};
  var alive = function(){ if(mine !== job) throw {code: 'stopped'}; };
  state.status = 'reading'; state.err = ''; state.note = ''; state.segs = []; state.text = ''; state.edited = false;
  state.done = 0; state.loadedBytes = state.totalBytes = 0; state.fellBack = false; state.crashed = false;
  try{ sessionStorage.setItem(FLAG, '1'); }catch(e){}
  keepAwake(); paint();
  if(file.size > lim.bytes) return finish('error', 'big');
  mediaSeconds(file).then(function(s){
    alive();
    if(s > lim.seconds + 1) throw {code: 'long'};
    return decode(file);
  }).then(function(audio){
    alive();
    state.seconds = audio.length / RATE;
    if(state.seconds > lim.seconds + 1) throw {code: 'long'};
    var parts = splitAudio(audio, RATE).filter(function(p){ return !isSilent(audio, p[0], p[1]); });
    if(!parts.length) throw {code: 'silent'};
    function load(){
      var cpu = opts.cpu || gpuFailed, key = [opts.model, cpu, opts.spoken === 'zh'].join('|');
      if(worker && loaded === key) return Promise.resolve();
      stopWorker(); state.loadedBytes = state.totalBytes = 0; state.status = 'loading'; paint();
      return ask({type: 'load', model: opts.model, cpu: cpu, language: opts.spoken}, [], 'ready').then(function(m){
        alive(); loaded = key; state.device = m.device;
      });
    }
    /* If the graphics processor fails, at the start or part of the way, the same piece is tried again on the main processor. */
    function withFallback(step){
      return step().catch(function(e){
        alive();
        if(!e || e.code !== 'gpu' || gpuFailed) throw e;
        if(e.detail && window.console) console.warn('Transcription: graphics processor failed: ' + e.detail);
        gpuFailed = true; state.fellBack = true; stopWorker(); paint();
        return step();
      });
    }
    return parts.reduce(function(chain, p, i){
      return chain.then(function(){
        return withFallback(function(){
          alive();
          return load().then(function(){
            alive(); state.status = 'working'; paint();
            var piece = audio.slice(p[0], p[1]);
            return ask({type: 'run', id: i, audio: piece, language: opts.spoken}, [piece.buffer], 'result');
          });
        }).then(function(m){
          alive();
          state.segs = state.segs.concat(place(m.chunks, p[0] / RATE, p[1] / RATE));
          state.text = toText(state.segs);
          state.done = p[1] / audio.length; paint();
        });
      });
    }, Promise.resolve());
  }).then(function(){
    alive(); state.done = 1;
    if(!state.segs.length) throw {code: 'silent'};
    finish('done');
  }).catch(function(e){
    if(mine !== job) return;
    var code = e && e.code ? e.code : 'run';
    if(e && e.detail && window.console) console.warn('Transcription: ' + code + ': ' + e.detail);
    if(code !== 'read' && code !== 'long' && code !== 'silent') stopWorker();
    finish('error', code);
  });
}
function stop(){
  if(!busy()) return;
  job++; stopWorker(); finish('stopped');
}

/* ---- choosing and recording ---- */
function setFile(file, name, kind){
  if(state.recUrl){ URL.revokeObjectURL(state.recUrl); state.recUrl = ''; }
  state.file = file; state.name = name; state.kind = kind || ''; state.seconds = 0; state.err = ''; state.note = '';
  if(kind === 'rec') state.recUrl = URL.createObjectURL(file);
  if(state.status === 'error') state.status = state.segs.length ? 'stopped' : 'idle';
  paint();
}
function canRecord(){ return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
function record(){
  if(state.recording){ if(recorder) recorder.stop(); return; }
  if(state.asking || busy()) return;
  state.asking = true; state.err = ''; paint();
  navigator.mediaDevices.getUserMedia({audio: true}).then(function(stream){
    var bits = [], rec, tick;
    var off = function(){ stream.getTracks().forEach(function(tr){ tr.stop(); }); };
    try{ rec = new MediaRecorder(stream); }catch(e){ off(); throw e; }
    rec.ondataavailable = function(e){ if(e.data && e.data.size) bits.push(e.data); };
    rec.onstop = function(){
      clearInterval(tick); off(); recorder = null; state.recording = false;
      var type = rec.mimeType || (bits[0] && bits[0].type) || 'audio/webm';
      var ext = /mp4|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm';
      if(bits.length) setFile(new Blob(bits, {type: type}), 'recording.' + ext, 'rec'); else paint();
    };
    recorder = rec; state.asking = false; state.recording = true; state.recSeconds = 0;
    var t0 = Date.now(), max = limits().seconds;
    tick = setInterval(function(){
      state.recSeconds = (Date.now() - t0) / 1000;
      if(state.recSeconds >= max && rec.state === 'recording') rec.stop(); else paint();
    }, 500);
    rec.start(1000); paint();
  }).catch(function(){ state.asking = false; state.err = 'mic'; state.status = 'error'; paint(); });
}

function save(name, text, type){
  var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], {type: type + ';charset=utf-8'}));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
}

/* ================= Drawing ================= */
function mb(n){ return Math.round(n / 1e6); }
function statusText(){
  var t = ctx.t, s = state.status;
  if(state.recording) return t('tr_recording', clock(state.recSeconds), clock(limits().seconds));
  if(state.asking) return t('tr_mic_wait');
  if(s === 'reading') return t('tr_reading');
  if(s === 'loading') return state.totalBytes ? t('tr_downloading', mb(state.loadedBytes), mb(state.totalBytes)) : t('tr_preparing');
  if(s === 'working') return t('tr_working', Math.round(state.done * 100), clock(state.done * state.seconds), clock(state.seconds));
  if(s === 'done') return t(state.device === 'webgpu' ? 'tr_done_gpu' : 'tr_done_cpu');
  if(s === 'stopped') return t('tr_stopped');
  if(s === 'error') return t('tr_err_' + (['read','long','big','silent','download','integrity','start','run','mic'].indexOf(state.err) < 0 ? 'run' : state.err), Math.round(limits().seconds / 60), mb(limits().bytes));
  return state.note ? t(state.note) : '';
}
var lastStatus = '';
function paint(){
  var root = $('#tool-transcribe'); if(!root) return;
  var t = ctx.t, on = busy(), locked = on || state.recording || state.asking;
  $('#trPicked').textContent = state.file ? (state.kind === 'rec' ? t('tr_your_rec', clock(state.recSeconds)) : t('tr_picked', state.name)) : t('tr_none');
  var keep = $('#trKeep'); keep.hidden = !state.recUrl;
  if(state.recUrl){ keep.href = state.recUrl; keep.download = state.name; }
  $('#trFile').disabled = locked;
  $('#trDrop').classList.toggle('off', locked);
  var rb = $('#trRec'); rb.hidden = !canRecord(); rb.disabled = on || state.asking;
  rb.textContent = t(state.recording ? 'tr_rec_stop' : 'tr_rec'); rb.classList.toggle('live', state.recording);
  ['#trLang', '#trModel', '#trCpu'].forEach(function(q){ $(q).disabled = on; });
  var go = $('#trGo'); go.disabled = !state.file || locked; go.hidden = on;
  $('#trStop').hidden = !on;
  var st = $('#trStatus'), msg = statusText();
  st.textContent = msg; st.hidden = !msg; st.setAttribute('data-kind', state.status === 'error' ? 'err' : '');
  /* screen readers hear changes of stage, not every second */
  var stage = state.recording ? 'rec' : state.status + state.err;
  if(stage !== lastStatus){ lastStatus = stage; $('#trSay').textContent = msg; }
  var bar = $('#trBar');
  bar.hidden = !(state.status === 'loading' || state.status === 'working' || state.status === 'reading');
  if(state.status === 'working') bar.value = state.done;
  else if(state.status === 'loading' && state.totalBytes) bar.value = Math.min(1, state.loadedBytes / state.totalBytes);
  else bar.removeAttribute('value');
  var fb = $('#trFell'); fb.hidden = !(state.fellBack && (on || state.status === 'done'));
  $('#trCrash').hidden = !state.crashed;
  var out = $('#trText');
  out.readOnly = on;
  if(out.value !== state.text){
    var atEnd = out.scrollTop + out.clientHeight >= out.scrollHeight - 30;
    out.value = state.text; if(on && atEnd) out.scrollTop = out.scrollHeight;
  }
  out.placeholder = t('tr_out_empty');
  var has = !!state.text.trim();
  $('#trCopy').disabled = !has; $('#trTxt').disabled = !has; $('#trSrt').disabled = !state.segs.length || on;
  $('#trEdited').hidden = !state.edited;
}

function html(c){
  var t = c.t, esc = c.esc;
  function opts(list, sel){ return list.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === sel ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  return '<div class="shell tool-wide">' + c.pageHead(t('tr_h'), t('tr_sub')) +
    '<p class="tr-test">' + esc(t('tr_test')) + ' <a href="tools.html">' + esc(t('tr_back')) + '</a></p>' +
    '<section class="tool tr" id="tool-transcribe" aria-label="' + esc(t('tr_h')) + '">' +
    (supported() ? '' : '<p class="result-note">' + esc(t('tr_unsupported')) + '</p>') +
    '<p class="result-note" id="trCrash" hidden>' + esc(t('tr_crash')) + '</p>' +
    '<div class="tr-grid"><div class="tr-in">' +
      '<label class="tr-drop" id="trDrop"><input type="file" id="trFile" accept="audio/*,video/*,.m4a,.mp3,.wav,.mp4,.mov,.webm,.ogg,.flac,.aac">' +
        '<b>' + esc(t('tr_choose')) + '</b><span>' + esc(t('tr_limit', Math.round(limits().seconds / 60), mb(limits().bytes))) + '</span></label>' +
      '<div class="tr-actions"><button type="button" class="btn line" id="trRec"></button></div>' +
      '<p class="tr-picked" id="trPicked"></p><a class="tr-keep" id="trKeep" hidden>' + esc(t('tr_keep')) + '</a>' +
      '<div class="tr-opts">' +
        '<label class="tf"><span>' + esc(t('tr_lang')) + '</span><select id="trLang">' + opts(LANGS, state.spoken) + '</select></label>' +
        '<label class="tf"><span>' + esc(t('tr_model')) + '</span><select id="trModel">' + opts(MODELS.map(function(m){ return [m[0], t(m[1])]; }), state.model) + '</select></label>' +
      '</div>' +
      '<p class="tex-hint">' + esc(t('tr_model_hint')) + '</p>' +
      '<label class="tr-check"><input type="checkbox" id="trCpu"' + (state.cpu ? ' checked' : '') + '><span>' + esc(t('tr_cpu')) + '</span></label>' +
      '<div class="tr-actions"><button type="button" class="btn solid" id="trGo">' + esc(t('tr_go')) + '</button>' +
        '<button type="button" class="btn line" id="trStop" hidden>' + esc(t('tr_stop')) + '</button></div>' +
      '<progress id="trBar" max="1" hidden></progress>' +
      '<p class="tr-status" id="trStatus" hidden></p><p class="sr-live" id="trSay" role="status" aria-live="polite"></p>' +
      '<p class="tex-hint" id="trFell" hidden>' + esc(t('tr_fell')) + '</p>' +
    '</div><div class="tr-out">' +
      '<label class="tf tr-lab" for="trText"><span>' + esc(t('tr_out')) + '</span></label>' +
      '<textarea id="trText" spellcheck="false"></textarea>' +
      '<div class="tr-actions"><button type="button" class="btn solid" id="trCopy">' + esc(t('tr_copy')) + '</button>' +
        '<button type="button" class="btn line" id="trTxt">' + esc(t('tr_txt')) + '</button>' +
        '<button type="button" class="btn line" id="trSrt">' + esc(t('tr_srt')) + '</button></div>' +
      '<p class="tex-hint" id="trCopied" role="status"></p>' +
      '<p class="tex-hint" id="trEdited" hidden>' + esc(t('tr_edited')) + '</p>' +
    '</div></div>' +
    '<div class="tr-notes"><h2>' + esc(t('tr_privacy_h')) + '</h2><p>' + esc(t('tr_privacy')) + '</p>' +
      '<p>' + esc(t('tr_care')) + '</p>' +
      '<button type="button" class="chip" id="trClear">' + esc(t('tr_clear')) + '</button><p class="tex-hint" id="trCleared" role="status"></p></div>' +
    '</section></div>';
}

var guarded = false;
function render(c){
  ctx = c;
  if(!state) initState(c.lang);
  else if(!state.spokenSet && !state.file && !state.segs.length) state.spoken = c.lang === 'zh' ? 'zh' : 'en';
  c.main.innerHTML = html(c);
  var t = c.t, fileEl = $('#trFile'), drop = $('#trDrop');
  function pick(f){ if(f && !busy() && !state.recording) setFile(f, f.name || 'recording'); }
  fileEl.addEventListener('change', function(){ pick(fileEl.files[0]); fileEl.value = ''; });
  ['dragenter', 'dragover'].forEach(function(n){ drop.addEventListener(n, function(e){ e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function(n){ drop.addEventListener(n, function(e){ e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function(e){ pick(e.dataTransfer && e.dataTransfer.files[0]); });
  $('#trRec').addEventListener('click', record);
  $('#trLang').addEventListener('change', function(e){ state.spoken = e.target.value; state.spokenSet = true; });
  $('#trModel').addEventListener('change', function(e){ state.model = e.target.value; });
  $('#trCpu').addEventListener('change', function(e){ state.cpu = e.target.checked; });
  $('#trGo').addEventListener('click', start);
  $('#trStop').addEventListener('click', stop);
  $('#trText').addEventListener('input', function(e){ state.text = e.target.value; state.edited = true; paint(); });
  $('#trCopy').addEventListener('click', function(){
    var say = $('#trCopied'), no = function(){ $('#trText').select(); say.textContent = t('tr_copy_fail'); };
    if(!navigator.clipboard) return no();
    navigator.clipboard.writeText(state.text).then(function(){ say.textContent = t('tr_copied'); setTimeout(function(){ say.textContent = ''; }, 3000); }, no);
  });
  $('#trTxt').addEventListener('click', function(){ save(baseName(state.name) + '.txt', state.text, 'text/plain'); });
  $('#trSrt').addEventListener('click', function(){ save(baseName(state.name) + '.srt', toSRT(state.segs), 'application/x-subrip'); });
  $('#trClear').addEventListener('click', function(){
    var say = $('#trCleared');
    if(busy()){ say.textContent = t('tr_clear_busy'); return; }
    stopWorker();
    if(!window.caches){ say.textContent = t('tr_cleared'); return; }
    caches.delete('transformers-cache').then(function(){ say.textContent = t('tr_cleared'); }, function(){ say.textContent = t('tr_clear_fail'); });
  });
  if(!guarded){
    guarded = true;
    /* leaving would throw away work in progress */
    addEventListener('beforeunload', function(e){ if(state && (busy() || state.recording)){ e.preventDefault(); e.returnValue = ''; } });
    /* closing or reloading on purpose is not a crash */
    addEventListener('pagehide', function(){ try{ sessionStorage.removeItem(FLAG); }catch(e){} });
    document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible' && busy()) keepAwake(); });
    /* a file dropped beside the box must not replace the page */
    ['dragover', 'drop'].forEach(function(n){ addEventListener(n, function(e){
      if(e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault();
    }); });
  }
  lastStatus = '';
  paint();
}

window.TRANSCRIBE = {render: render, _test: {splitAudio: splitAudio, isSilent: isSilent, place: place, toSRT: toSRT, toText: toText, stamp: stamp, clock: clock, baseName: baseName}};
})();
