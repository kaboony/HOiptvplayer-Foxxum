/* Mdluex IPTV - add a playlist from your phone by scanning a QR code.
   The TV makes a random channel name and a random 256-bit key and shows them in a QR code that opens
   https://iptv.mdluex.com/add/ on the phone. The phone encrypts the login with ChaCha20 (RFC 8439) and posts it
   through the public ntfy.sh relay; the TV picks it up, decrypts it and fills in the form.
   The key never leaves the QR code (it is in the part of the address after '#', which browsers don't send),
   so the relay only ever sees scrambled bytes. Plain ES5 so it runs on 2018 Samsung and older LG TVs. */
var PhoneLink = (function () {
  'use strict';
  var RELAY = 'https://ntfy.sh/', PAGE = 'http://192.168.1.230:8765/';

  /* ---- ChaCha20 (RFC 8439). The same function is in landing/add/link.js ---- */
  function chacha20(key, nonce, counter, data) {
    function u32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }
    function rotl(v, n) { return ((v << n) | (v >>> (32 - n))) >>> 0; }
    var st = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574], i;
    for (i = 0; i < 8; i++) st.push(u32(key, i * 4));
    st.push(counter >>> 0);
    for (i = 0; i < 3; i++) st.push(u32(nonce, i * 4));
    var out = new Uint8Array(data.length), x = new Array(16), pos = 0;
    function qr(a, b, c, d) {
      x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 16);
      x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 12);
      x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 8);
      x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 7);
    }
    while (pos < data.length) {
      for (i = 0; i < 16; i++) x[i] = st[i];
      for (i = 0; i < 10; i++) {
        qr(0, 4, 8, 12); qr(1, 5, 9, 13); qr(2, 6, 10, 14); qr(3, 7, 11, 15);
        qr(0, 5, 10, 15); qr(1, 6, 11, 12); qr(2, 7, 8, 13); qr(3, 4, 9, 14);
      }
      for (i = 0; i < 64 && pos < data.length; i++, pos++) {
        var w = (x[i >> 2] + st[i >> 2]) >>> 0;
        out[pos] = data[pos] ^ ((w >>> ((i & 3) * 8)) & 255);
      }
      st[12] = (st[12] + 1) >>> 0;
    }
    return out;
  }
  function rand(n) {
    var b = new Uint8Array(n);
    try {
      if (window.crypto && window.crypto.getRandomValues) { window.crypto.getRandomValues(b); return b; }
    } catch (e) {}
    for (var i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
    return b;
  }
  function b64url(b) { var s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var t = atob(s), b = new Uint8Array(t.length);
    for (var i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return b;
  }
  function utf8dec(b) { var s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return decodeURIComponent(escape(s)); }

  /* draw the QR code on a canvas (white border included so phones read it on dark screens) */
  function buildQr(text) {
    try {
      var q0 = qrcode(0, 'M'); q0.addData(text); q0.make(); return q0;
    } catch (e) {
      for (var t = 1; t <= 40; t++) {
        try { var qt = qrcode(t, 'M'); qt.addData(text); qt.make(); return qt; } catch (e2) {}
      }
      throw e;
    }
  }
  function qrCanvas(text, px) {
    var q = buildQr(text);
    var n = q.getModuleCount(), quiet = 3, cell = Math.floor(px / (n + quiet * 2)), size = cell * (n + quiet * 2);
    var c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
    return c;
  }

  function xhr(method, url, body, done) {
    var x = new XMLHttpRequest();
    x.open(method, url, true);
    x.timeout = 15000;
    x.onload = function () { done(x.status >= 200 && x.status < 300 ? x.responseText : null); };
    x.onerror = x.ontimeout = function () { done(null); };
    x.send(body || null);
  }

  /* start(onData, isAlive) -> { url, canvas(px) }. Polls the relay every 3 s for 15 minutes, while isAlive() is true.
     onData gets { name, server, username, password }. */
  function start(onData, isAlive, onExpire) {
    var crypto = window.crypto, subtle = crypto && crypto.subtle;
    if (!subtle || !crypto.getRandomValues) throw new Error('Secure encryption unavailable on this TV');
    var topic = b64url(crypto.getRandomValues(new Uint8Array(32)));
    var key = crypto.getRandomValues(new Uint8Array(32));
    var url = 'https://kaboony.github.io/ho-iptv/#' + topic + '.' + b64url(key);
    var base = 'https://ho-iptv-default-rtdb.europe-west1.firebasedatabase.app/pairings/' + topic + '.json';
    var until = Date.now() + 10 * 60000, token, stopped = false;
    function req(method, endpoint, body) {
      return new Promise(function(resolve,reject) {
        var x = new XMLHttpRequest(); x.open(method,endpoint,true); x.timeout=15000;
        x.setRequestHeader('Content-Type','application/json');
        x.onload=function(){ if(x.status>=200 && x.status<300){try{resolve(JSON.parse(x.responseText));}catch(e){reject(e);}}else reject(new Error('HTTP '+x.status)); };
        x.onerror=x.ontimeout=function(){reject(new Error('Network error'));};
        x.send(body == null ? null : JSON.stringify(body));
      });
    }
    function endpoint(){return base+'?auth='+encodeURIComponent(token);}
    function stop(){if(stopped)return; stopped=true; if(token)req('DELETE',endpoint(),null).catch(function(){});}
    function fail(){stop();if(isAlive()&&onExpire)onExpire();}
    function poll(){
      if(stopped)return;
      if(!isAlive()){stop();return;}
      if(Date.now()>until){fail();return;}
      req('GET',endpoint(),null).then(function(v){
        if(!v||!v.message)return;
        var m=v.message, aad=new Uint8Array(topic.length);
        for(var i=0;i<topic.length;i++)aad[i]=topic.charCodeAt(i);
        return subtle.importKey('raw',key,{name:'AES-GCM'},false,['decrypt']).then(function(k){return subtle.decrypt({name:'AES-GCM',iv:unb64(m.nonce),additionalData:aad},k,unb64(m.cipher));}).then(function(raw){
          var d=JSON.parse(utf8dec(new Uint8Array(raw)));
          if(d.t!==topic||typeof d.server!=='string'||!/^https?:\/\//i.test(d.server)||!isAlive())throw new Error('Invalid pairing');
          stop();onData({type:d.type||'xtream',name:d.name||'',url:d.url||d.server,user:d.user||d.username||'',pass:d.pass||d.password||'',mac:d.mac||'',format:d.format||'m3u8'});
        });
      }).catch(function(){}).then(function(){if(!stopped)setTimeout(poll,2000);});
    }
    req('POST','https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=AIzaSyBoBisv2QfLljJrv0GrdwdZ072r_-K9OV8',{returnSecureToken:true}).then(function(a){
      token=a.idToken;if(!isAlive()){stop();return;}
      return req('PUT',endpoint(),{owner:a.localId,expires:until}).then(poll);
    }).catch(fail);
    return {url:url,canvas:function(px){return qrCanvas(url,px);}};
  }

  return { start: start, chacha20: chacha20, qr: qrCanvas };
})();
