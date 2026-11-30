/* Runs the Whisper speech model away from the page, so the page stays responsive.
   Everything happens on the visitor's own device: the audio arrives from the page, the text goes back to it.
   The only network requests are downloads (the software from jsDelivr, the speech model from Hugging Face);
   nothing is ever uploaded. Each software file is checked against a fixed fingerprint before it is used. */
'use strict';

var CDN = 'https://cdn.jsdelivr.net/npm/';
var ORT = CDN + 'onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/';
var FILES = {
  lib: [CDN + '@huggingface/transformers@4.3.2/dist/transformers.min.js', 'sha384-xFDNfwR3J/vPYzGjMr1VSM8LHIcA+ii2Ha4x+6WAuISKpT9I0dxgF/mVQW+I0kSd'],
  chinese: [CDN + 'opencc-js@1.4.2/dist/esm/cn2t.js', 'sha384-8q4dG3mvIIZfw5Som9PmKYnEIXE5j9HvjZl3SVMf89Z+NTUK2TQ5uuSA3AZv0CEW'],
  /* the engine: one build for current browsers, one for Safari older than 26 without a usable graphics processor */
  mjs: [ORT + 'ort-wasm-simd-threaded.asyncify.mjs', 'sha384-ik7L7J2uXfXmGuWHh3yOUDPpUslz/dJjcvZgdX5hcItLjxlkEpUF7mpCcATr3Dg8'],
  wasm: [ORT + 'ort-wasm-simd-threaded.asyncify.wasm', 'sha384-JuzrCV6BUmTUbsgNhgU94qo0vZ4l3w0VqgQAKPm0La2hXL9kmv8P9pGenfsWJY9c'],
  mjsOld: [ORT + 'ort-wasm-simd-threaded.mjs', 'sha384-rwgdUeIyqfd2lxMuhdqXYPnZiluDqSM5liz/q+ulIt4vYtB52NCoTVWBkm1KFOeN'],
  wasmOld: [ORT + 'ort-wasm-simd-threaded.wasm', 'sha384-LrOPe1yNsLVzhsriuQfxO06RWx/XakR0S8uiOMx7HVJP6N/IEaR1EAgJMFeTanif']
};
var MODELS = {fast: 'onnx-community/whisper-tiny', balanced: 'onnx-community/whisper-base', best: 'onnx-community/whisper-small'};
/* full-precision listening part and a compact writing part. "model" is the listening part again: version 4.3.2
   of the library uses that name when it adds up the download size, and would otherwise count a file it never loads. */
var DTYPE = {model: 'fp32', encoder_model: 'fp32', decoder_model_merged: 'q4'};

var lib = null, pipe = null, device = null, want = null, toTaiwan = null;

function fail(code, error){ var e = new Error(String(error && error.message || error || code)); e.code = code; return e; }

function checked(file){
  return fetch(file[0], {referrerPolicy: 'no-referrer'}).then(function(r){
    if(!r.ok) throw fail('download', 'HTTP ' + r.status);
    return r.arrayBuffer();
  }, function(e){ throw fail('download', e); }).then(function(buf){
    return crypto.subtle.digest('SHA-384', buf).then(function(sum){
      if('sha384-' + btoa(String.fromCharCode.apply(null, new Uint8Array(sum))) !== file[1]) throw fail('integrity');
      return buf;
    });
  });
}
function importChecked(buf){
  var url = URL.createObjectURL(new Blob([buf], {type: 'text/javascript'}));
  return import(url).catch(function(e){ throw fail('start', e); });
}
function moduleURL(buf){ return URL.createObjectURL(new Blob([buf], {type: 'text/javascript'})); }

function graphics(){
  if(!self.navigator.gpu) return Promise.resolve(false);
  return self.navigator.gpu.requestAdapter().then(function(a){ return !!a; }, function(){ return false; });
}
function oldSafari(){
  var ua = self.navigator.userAgent, m = /Version\/(\d+)[\d.]* .*Safari/.exec(ua);
  return !!m && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android/.test(ua) && +m[1] < 26;
}

function loadLib(hasGpu){
  if(lib) return Promise.resolve(lib);
  var old = oldSafari() && !hasGpu;
  return Promise.all([checked(FILES.lib), checked(old ? FILES.mjsOld : FILES.mjs), checked(old ? FILES.wasmOld : FILES.wasm)]).then(function(f){
    return importChecked(f[0]).then(function(m){
      m.env.allowLocalModels = false;
      m.env.useWasmCache = false;   /* the engine files below are already downloaded and checked */
      var wasm = m.env.backends.onnx.wasm;
      wasm.wasmBinary = f[2];
      wasm.wasmPaths = {mjs: moduleURL(f[1]), wasm: (old ? FILES.wasmOld : FILES.wasm)[0]};
      wasm.numThreads = 1;
      lib = m;
      return m;
    });
  });
}

function loadChinese(){
  if(toTaiwan) return Promise.resolve();
  return checked(FILES.chinese).then(importChecked).then(function(m){
    toTaiwan = m.Converter({from: 'cn', to: 'twp'});   /* Traditional Chinese with Taiwan wording */
  });
}

function build(dev){
  return lib.pipeline('automatic-speech-recognition', MODELS[want.model], {
    device: dev, dtype: DTYPE,
    progress_callback: function(i){
      if(i.status === 'progress_total') self.postMessage({type: 'progress', loaded: i.loaded, total: i.total});
    }
  }).then(function(p){ pipe = p; device = dev; });
}

/* Uses the graphics processor when there is one, unless turned off. If it fails, the page starts a new worker
   on the main processor: after one failure this version of the library cannot start again in the same worker. */
function load(msg){
  want = msg;
  return graphics().then(function(has){
    var dev = has && !msg.cpu ? 'webgpu' : 'wasm';
    return loadLib(has).then(function(){ return msg.language === 'zh' ? loadChinese() : null; }).then(function(){
      return build(dev).catch(function(e){ throw fail(isNetwork(e) ? 'download' : dev === 'webgpu' ? 'gpu' : 'start', e); });
    });
  }).then(function(){ self.postMessage({type: 'ready', device: device}); });
}
function isNetwork(e){ return /failed to fetch|networkerror|network error|HTTP \d|Could not locate|Unauthorized|Load failed/i.test(String(e && e.message || e)); }

function run(msg){
  return pipe(msg.audio, {language: msg.language, task: 'transcribe', return_timestamps: true}).catch(function(e){
    throw fail(device === 'webgpu' ? 'gpu' : 'run', e);
  }).then(function(out){
    var chunks = out.chunks && out.chunks.length ? out.chunks : [{timestamp: [0, null], text: out.text}];
    self.postMessage({type: 'result', id: msg.id, chunks: chunks.map(function(c){
      var text = String(c.text);
      return {start: c.timestamp[0], end: c.timestamp[1], text: msg.language === 'zh' && toTaiwan ? toTaiwan(text) : text};
    })});
  });
}

var queue = Promise.resolve();
self.onmessage = function(e){
  var msg = e.data;
  queue = queue.then(function(){ return msg.type === 'load' ? load(msg) : run(msg); }).catch(function(err){
    self.postMessage({type: 'error', code: err.code || 'run', detail: String(err.message || err).slice(0, 300)});
  });
};
