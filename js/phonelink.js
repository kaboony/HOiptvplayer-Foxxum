/* HOiptvplayer Connect. The one-time AES key travels only in the QR fragment. */
var PhoneLink = (function () {
    'use strict';
    var page = 'https://kaboony.github.io/ho-iptv/';
    var database = 'https://ho-iptv-default-rtdb.europe-west1.firebasedatabase.app/pairings/';
    var signup = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=AIzaSyBoBisv2QfLljJrv0GrdwdZ072r_-K9OV8';

    function bytes(text) {
        var data = new Uint8Array(text.length);
        for (var i = 0; i < text.length; i++) data[i] = text.charCodeAt(i);
        return data;
    }
    function binary(data) {
        var s = '';
        for (var i = 0; i < data.length; i++) s += String.fromCharCode(data[i]);
        return s;
    }
    function encode(data) {
        return btoa(binary(data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function decode(s) {
        return bytes(atob(s.replace(/-/g, '+').replace(/_/g, '/')));
    }
    function request(method, url, data) {
        return new Promise(function (resolve, reject) {
            var xhr = new XMLHttpRequest();
            xhr.open(method, url, true);
            xhr.timeout = 15000;
            if (data) xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.onerror = xhr.ontimeout = function () { reject(0); };
            xhr.onload = function () {
                if (xhr.status < 200 || xhr.status >= 300) { reject(xhr.status); return; }
                try { resolve(JSON.parse(xhr.responseText || 'null')); } catch (e) { reject(e); }
            };
            xhr.send(data ? JSON.stringify(data) : null);
        });
    }

    function start(ready, receive, failure) {
        var crypto = window.crypto;
        if (!crypto || !crypto.subtle || !crypto.getRandomValues) throw new Error('Web Crypto unavailable');
        var topic = encode(crypto.getRandomValues(new Uint8Array(32)));
        var secret = crypto.getRandomValues(new Uint8Array(32));
        var endpoint, key, timer, expiry, expires, created = false, stopped = false;
        function clean() {
            if (!created) return;
            created = false;
            request('DELETE', endpoint).catch(function () {});
        }
        function stop() {
            stopped = true;
            clearTimeout(timer);
            clearTimeout(expiry);
            clean();
        }
        function fail(reason) {
            if (stopped) return;
            stop();
            failure(reason);
        }
        function poll() {
            if (stopped) return;
            if (Date.now() >= expires) { fail('expired'); return; }
            request('GET', endpoint).then(function (record) {
                if (stopped) return;
                if (!record) { fail('expired'); return; }
                var message = record.message;
                if (!message) { timer = setTimeout(poll, 2000); return; }
                if (typeof message.cipher !== 'string' || message.cipher.length > 32768) throw new Error();
                var params = {name:'AES-GCM', iv:decode(message.nonce), additionalData:bytes(topic)};
                return crypto.subtle.decrypt(params, key, decode(message.cipher)).then(function (raw) {
                    if (stopped) return;
                    var d = JSON.parse(decodeURIComponent(escape(binary(new Uint8Array(raw)))));
                    if (d.t !== topic || Date.now() >= expires) throw new Error();
                    stop();
                    receive(d);
                });
            }).catch(function (err) {
                if (stopped) return;
                if (err === 0 || err >= 500) timer = setTimeout(poll, 3000);
                else fail('invalid');
            });
        }
        crypto.subtle.importKey('raw', secret, {name:'AES-GCM'}, false, ['decrypt']).then(function (k) {
            if (stopped) return;
            key = k;
            return request('POST', signup, {returnSecureToken:true}).then(function (auth) {
                if (stopped) return;
                if (!auth.idToken || !auth.localId) throw new Error();
                endpoint = database + topic + '.json?auth=' + encodeURIComponent(auth.idToken);
                expires = Date.now() + 600000;
                return request('PUT', endpoint, {owner:auth.localId, expires:expires}).then(function () {
                    created = true;
                    if (stopped) { clean(); return; }
                    expiry = setTimeout(function () { fail('expired'); }, Math.max(0, expires - Date.now()));
                    ready(page + '#' + topic + '.' + encode(secret));
                    poll();
                });
            });
        }).catch(function () { fail('unavailable'); });
        return stop;
    }
    return {start:start, page:page};
})();
