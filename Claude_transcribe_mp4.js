/* Takes just the sound out of a .mov, .mp4 or .m4a file, on the visitor's own device (used by Claude_transcribe.js).
   Phone videos are large and almost all of that is picture. This reads the file's index, then only the pieces that
   hold sound, so the whole video is never loaded into memory.
   It handles AAC (what phones record) and uncompressed PCM. For anything else it answers null, and the page
   asks the browser to read the whole file instead. Nothing is sent anywhere. */
(function(){
'use strict';
var FIRST = ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'];
var PCM = ['sowt', 'twos', 'lpcm', 'in24', 'in32', 'fl32', 'fl64'];

function fail(code){ var e = new Error(code); e.code = code; return e; }
function fourcc(v, p){ return String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3)); }
function u64(v, p){ return v.getUint32(p) * 4294967296 + v.getUint32(p + 4); }
function bytes(file, from, to){ return file.slice(from, to).arrayBuffer(); }

/* The boxes ("atoms") that sit between positions a and b. */
function boxes(v, a, b){
  var out = [];
  while(a + 8 <= b){
    var size = v.getUint32(a), head = 8;
    if(size === 1 && a + 16 <= b){ size = u64(v, a + 8); head = 16; }
    else if(size === 0) size = b - a;
    if(size < head || a + size > b) break;
    out.push({type: fourcc(v, a + 4), a: a + head, b: a + size});
    a += size;
  }
  return out;
}
function child(v, box, type){
  if(!box) return null;
  var list = boxes(v, box.a, box.b);
  for(var i = 0; i < list.length; i++) if(list[i].type === type) return list[i];
  return null;
}

/* Walks the top level of the file until it finds the index, which phones usually put at the very end. */
function findIndex(file){
  var pos = 0, steps = 0;
  function next(){
    if(pos + 8 > file.size || ++steps > 200) return Promise.resolve(null);
    return bytes(file, pos, pos + 16).then(function(buf){
      var v = new DataView(buf), size = v.getUint32(0), type = fourcc(v, 4), head = 8;
      if(!pos && FIRST.indexOf(type) < 0) return null;
      if(size === 1 && buf.byteLength >= 16){ size = u64(v, 8); head = 16; }
      else if(size === 0) size = file.size - pos;
      if(size < head) return null;
      if(type === 'moov'){
        if(size > 100e6 || pos + size > file.size) return null;
        return bytes(file, pos + head, pos + size).then(function(m){ return new DataView(m); });
      }
      pos += size;
      return next();
    });
  }
  return next();
}

/* The AAC settings, written inside the "esds" box. Returns what an ADTS header needs, or null. */
function aacSettings(v, box){
  var p = box.a + 4;
  function descriptor(){
    var tag = v.getUint8(p++), len = 0, c, i = 0;
    do{ c = v.getUint8(p++); len = len * 128 + (c & 127); }while(c & 128 && ++i < 4);
    return {tag: tag, len: len};
  }
  if(descriptor().tag !== 3) return null;
  var flags = v.getUint8(p + 2); p += 3;
  if(flags & 128) p += 2;
  if(flags & 64) p += 1 + v.getUint8(p);
  if(flags & 32) p += 2;
  if(descriptor().tag !== 4) return null;
  var kind = v.getUint8(p); p += 13;
  if(kind !== 0x40 && kind !== 0x66 && kind !== 0x67 && kind !== 0x68) return null;
  var d = descriptor(); if(d.tag !== 5 || d.len < 2) return null;
  var start = p, at = 0;
  function bits(n){
    var out = 0;
    while(n--){ if(at >= d.len * 8) throw fail('short'); out = out * 2 + ((v.getUint8(start + (at >> 3)) >> (7 - (at & 7))) & 1); at++; }
    return out;
  }
  function objectType(){ var o = bits(5); return o === 31 ? 32 + bits(6) : o; }
  var type = objectType(), freq = bits(4); if(freq === 15) return null;
  var channels = bits(4);
  if(type === 5 || type === 29){   /* high-efficiency AAC: describe the basic stream, decoders find the rest */
    if(bits(4) === 15) bits(24);
    type = objectType();
  }
  if(type < 1 || type > 4 || channels < 1 || channels > 7) return null;
  return {type: type, freq: freq, channels: channels};
}

/* The first sound description of a track: what kind of sound it is and how it is stored. */
function describe(v, stsd, timescale){
  var e = boxes(v, stsd.a + 8, stsd.b)[0];
  if(!e || e.b - e.a < 28) return null;
  var p = e.a, version = v.getUint16(p + 8), channels = v.getUint16(p + 16), bits = v.getUint16(p + 18),
    rate = v.getUint32(p + 24) / 65536, from = p + 28, flags = 0;
  if(version === 1) from = p + 44;
  else if(version === 2){
    rate = v.getFloat64(p + 32); channels = v.getUint32(p + 40); bits = v.getUint32(p + 48); flags = v.getUint32(p + 52); from = p + 64;
  }
  var extra = {};
  (function look(a, b){
    boxes(v, a, b).forEach(function(x){ if(x.type === 'wave') look(x.a, x.b); else if(!extra[x.type]) extra[x.type] = x; });
  })(from, e.b);
  if(e.type === 'mp4a'){
    var aac = extra.esds ? aacSettings(v, extra.esds) : null;
    return aac ? {aac: aac} : null;
  }
  if(PCM.indexOf(e.type) < 0) return null;
  var f = {channels: channels, rate: Math.round(rate), bits: bits, float: false, little: false, unsigned: false};
  if(e.type === 'sowt') f.little = true;
  else if(e.type === 'lpcm'){
    if(version !== 2) return null;
    f.float = !!(flags & 1); f.little = !(flags & 2); f.unsigned = !f.float && !(flags & 4);
  }else if(e.type !== 'twos'){
    f.bits = e.type === 'in24' ? 24 : e.type === 'fl64' ? 64 : 32;
    f.float = e.type.slice(0, 2) === 'fl';
    f.little = !!extra.enda && v.getUint16(extra.enda.a) === 1;
  }
  if(!(f.rate >= 8000 && f.rate <= 192000)) f.rate = timescale;
  if(!(f.rate >= 8000 && f.rate <= 192000) || f.channels < 1 || f.channels > 16) return null;
  if(f.float ? f.bits !== 32 && f.bits !== 64 : [8, 16, 24, 32].indexOf(f.bits) < 0 || (f.unsigned && f.bits !== 8)) return null;
  return {pcm: f};
}

/* Where each chunk of sound starts, how many samples it holds, and (for AAC) the size of each sample. */
function table(v, stbl){
  var stsz = child(v, stbl, 'stsz'), stsc = child(v, stbl, 'stsc'), stco = child(v, stbl, 'stco'), co64 = child(v, stbl, 'co64');
  if(!stsc || !(stco || co64)) return null;
  var co = stco || co64, n = v.getUint32(co.a + 4), runs = v.getUint32(stsc.a + 4), chunks = [], r = 0, i;
  if(!n || !runs || n > 2e6 || runs > n + 1) return null;
  for(i = 0; i < n; i++){
    while(r + 1 < runs && v.getUint32(stsc.a + 8 + (r + 1) * 12) <= i + 1) r++;
    chunks.push({at: stco ? v.getUint32(co.a + 8 + i * 4) : u64(v, co.a + 8 + i * 8), count: v.getUint32(stsc.a + 8 + r * 12 + 4)});
  }
  return {chunks: chunks, stsz: stsz};
}

/* Reads the chunks in order, a few dozen at a time. use(data, chunk number) is called for each one. */
function readChunks(file, chunks, use){
  var i = 0;
  function batch(){
    if(i >= chunks.length) return Promise.resolve();
    var first = i, some = chunks.slice(i, i + 48); i += some.length;
    return Promise.all(some.map(function(c){ return bytes(file, c.at, c.at + c.length); })).then(function(list){
      list.forEach(function(buf, k){ use(new Uint8Array(buf), first + k); });
      return batch();
    });
  }
  return batch();
}
function inside(file, chunks){ return chunks.every(function(c){ return c.at + c.length <= file.size; }); }

/* AAC: puts a small ADTS header before every sample, which makes a plain .aac stream that browsers can read. */
function toADTS(file, v, t, s, maxBytes){
  if(!t.stsz) return null;
  var same = v.getUint32(t.stsz.a + 4), count = v.getUint32(t.stsz.a + 8), sizes = [], total = 0, k = 0;
  if(!count || count > 5e6) return null;
  t.chunks.forEach(function(c){
    c.first = k; c.length = 0;
    for(var j = 0; j < c.count && k < count; j++, k++){
      var size = same || v.getUint32(t.stsz.a + 12 + k * 4);
      if(size < 1 || size > 8184) throw fail('odd');
      sizes.push(size); c.length += size;
    }
    c.count = k - c.first; total += c.length;
  });
  if(k !== count || !inside(file, t.chunks)) return null;
  if(total + count * 7 > maxBytes) return Promise.reject(fail('big'));
  var out = new Uint8Array(total + count * 7), w = 0;
  return readChunks(file, t.chunks, function(data, n){
    var c = t.chunks[n], p = 0;
    for(var j = 0; j < c.count; j++){
      var size = sizes[c.first + j], len = size + 7;
      out[w] = 0xFF; out[w + 1] = 0xF1;
      out[w + 2] = ((s.type - 1) << 6) | (s.freq << 2) | (s.channels >> 2);
      out[w + 3] = ((s.channels & 3) << 6) | (len >> 11);
      out[w + 4] = (len >> 3) & 255;
      out[w + 5] = ((len & 7) << 5) | 31;
      out[w + 6] = 0xFC;
      out.set(data.subarray(p, p + size), w + 7);
      p += size; w += len;
    }
  }).then(function(){ return out.buffer; });
}

/* Uncompressed sound: mixes it down to one channel and writes a 16-bit .wav. */
function toWAV(file, t, f, maxBytes){
  var width = f.bits / 8, frame = width * f.channels, frames = 0;
  t.chunks.forEach(function(c){ c.length = c.count * frame; frames += c.count; });
  if(!frames || !inside(file, t.chunks)) return null;
  if(44 + frames * 2 > maxBytes) return Promise.reject(fail('big'));
  var out = new ArrayBuffer(44 + frames * 2), o = new DataView(out), w = 44;
  [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']].forEach(function(x){ for(var i = 0; i < 4; i++) o.setUint8(x[0] + i, x[1].charCodeAt(i)); });
  o.setUint32(4, 36 + frames * 2, true); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 1, true);
  o.setUint32(24, f.rate, true); o.setUint32(28, f.rate * 2, true); o.setUint16(32, 2, true); o.setUint16(34, 16, true);
  o.setUint32(40, frames * 2, true);
  var le = f.little;
  var value = f.float ? (f.bits === 32 ? function(d, p){ return d.getFloat32(p, le); } : function(d, p){ return d.getFloat64(p, le); })
    : f.bits === 8 ? (f.unsigned ? function(d, p){ return (d.getUint8(p) - 128) / 128; } : function(d, p){ return d.getInt8(p) / 128; })
    : f.bits === 16 ? function(d, p){ return d.getInt16(p, le) / 32768; }
    : f.bits === 24 ? function(d, p){ var hi = le ? p + 2 : p; return (d.getInt8(hi) * 65536 + d.getUint8(p + 1) * 256 + d.getUint8(le ? p : p + 2)) / 8388608; }
    : function(d, p){ return d.getInt32(p, le) / 2147483648; };
  return readChunks(file, t.chunks, function(data){
    var d = new DataView(data.buffer, data.byteOffset, data.byteLength);
    for(var p = 0; p + frame <= d.byteLength; p += frame){
      var sum = 0;
      for(var c = 0; c < f.channels; c++) sum += value(d, p + c * width);
      var s = sum / f.channels;
      s = s > 1 ? 1 : s < -1 ? -1 : s || 0;
      o.setInt16(w, Math.round(s * 32767), true); w += 2;
    }
  }).then(function(){ return out; });
}

function parse(file, v, maxSeconds, maxBytes){
  var top = boxes(v, 0, v.byteLength), movieScale = 0, tracks = [], pictures = 0;
  top.forEach(function(x){
    if(x.type === 'mvhd') movieScale = v.getUint32(x.a + (v.getUint8(x.a) === 1 ? 20 : 12));
    if(x.type !== 'trak') return;
    var mdia = child(v, x, 'mdia'), hdlr = child(v, mdia, 'hdlr');
    if(!hdlr) return;
    var kind = fourcc(v, hdlr.a + 8);
    if(kind === 'vide') pictures++;
    if(kind === 'soun') tracks.push({trak: x, mdia: mdia});
  });
  if(!tracks.length){ if(pictures) throw fail('noaudio'); return null; }
  for(var i = 0; i < tracks.length; i++){   /* the first sound track this can read (some phones add a second, special one) */
    var mdia = tracks[i].mdia, mdhd = child(v, mdia, 'mdhd'), stbl = child(v, child(v, mdia, 'minf'), 'stbl'), stsd = child(v, stbl, 'stsd');
    if(!mdhd || !stsd) continue;
    var long = v.getUint8(mdhd.a) === 1, scale = v.getUint32(mdhd.a + (long ? 20 : 12)),
      seconds = scale ? (long ? u64(v, mdhd.a + 24) : v.getUint32(mdhd.a + 16)) / scale : 0;
    var kindOf = describe(v, stsd, scale), t = kindOf && table(v, stbl);
    if(!t) continue;
    if(seconds > maxSeconds + 1) throw fail('long');
    /* sound that starts later than the picture */
    var delay = 0, elst = child(v, child(v, tracks[i].trak, 'edts'), 'elst');
    if(elst && movieScale && v.getUint32(elst.a + 4)){
      var wide = v.getUint8(elst.a) === 1, at = elst.a + 8;
      var empty = wide ? v.getUint32(at + 8) === 0xFFFFFFFF : v.getInt32(at + 4) === -1;
      if(empty) delay = (wide ? u64(v, at) : v.getUint32(at)) / movieScale;
    }
    var made = kindOf.aac ? toADTS(file, v, t, kindOf.aac, maxBytes) : toWAV(file, t, kindOf.pcm, maxBytes);
    if(!made) continue;
    return made.then(function(data){ return {data: data, format: kindOf.aac ? 'aac' : 'wav', seconds: seconds, delay: delay}; });
  }
  return null;
}

/* Resolves with {data, format, seconds, delay}, or null when the browser should read the whole file itself.
   Rejects with code "noaudio" (a video without sound), "long" or "big". */
window.TRANSCRIBE_MP4 = {extract: function(file, maxSeconds, maxBytes){
  return findIndex(file).then(function(v){
    return v ? parse(file, v, maxSeconds, maxBytes) : null;
  }).catch(function(e){
    if(e && (e.code === 'noaudio' || e.code === 'long' || e.code === 'big')) throw e;
    if(window.console) console.warn('Transcription: could not take the sound out of this file: ' + (e && e.message));
    return null;
  });
}};
})();
