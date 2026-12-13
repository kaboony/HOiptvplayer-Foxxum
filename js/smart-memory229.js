/* HO 2.2.9: local, bounded engine preferences. No plaintext stream URLs in storage. */
var HOSmart229 = (function () {
    'use strict';
    var KEY = 'ho.smart229.v1', MAX = 600, TTL = 30 * 86400000;
    var engines = ['avplay','native','hls','mpegts','dash'];
    var rows = {};
    try { rows = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { rows = {}; }
    if (typeof rows !== 'object' || Array.isArray(rows)) rows = {};
    function hash(s) {
        s = String(s || ''); var a = 2166136261, b = 5381;
        for (var i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b, 33) ^ s.charCodeAt(i); }
        return (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16);
    }
    function key(id, url) { return 'k-' + hash(id || url); }
    function get(k, fmt) {
        var r = rows[k];
        return r && r.format === fmt && engines.indexOf(r.engine) >= 0 && Date.now() - r.at < TTL ? r : null;
    }
    function save() {
        var ks = Object.keys(rows).filter(function(k){var r=rows[k]; if (!r || Date.now()-r.at >= TTL) {delete rows[k]; return false;} return true;});
        ks.sort(function(a,b){return rows[b].at-rows[a].at;});
        ks.slice(MAX).forEach(function(k){delete rows[k];});
        try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch(e) {}
    }
    function put(k, fmt, engine, confirmed, track) {
        if (!k || engines.indexOf(engine) < 0) return;
        var old = get(k,fmt);
        if (old && old.confirmed && !confirmed) return;
        rows[k] = {format:fmt,engine:engine,confirmed:!!confirmed,track:confirmed && track != null ? track : null,at:Date.now()}; save();
    }
    function migrate(k, legacy, fmt) { var r=get(k,legacy); if(r){r.format=fmt;save();} }
    function forgetEngine(k,engine) { if(rows[k]&&rows[k].engine===engine)forget(k); }
    function forget(k) { if (k && rows[k]) { delete rows[k]; save(); } }
    function clear() { rows = {}; try { localStorage.removeItem(KEY); } catch(e) {} }
    function codec(s) {
        s = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g,'');
        if (/^MP4A40/.test(s)) return 'AAC'; if (/^DTS/.test(s)) return 'DTS'; if (/^EC3/.test(s)) return 'E-AC3';
        return ({AAC:'AAC',MP4A:'AAC',HEAAC:'HE-AAC',AC3:'AC3',EAC3:'E-AC3',EC3:'E-AC3',AC4:'AC4',TRUEHD:'TrueHD',OPUS:'OPUS',VORBIS:'Vorbis',MPEG:'MPEG',MP3:'MPEG',MP2:'MPEG',PCM:'PCM',ADPCM:'ADPCM',WMA:'WMA'})[s] || '';
    }
    function trackInfo(row, system) {
        var info = row.extra_info || {}; try { if(typeof info==='string') info=JSON.parse(info); } catch(e) {info={};} info=info||{};
        var c = codec(info.fourCC || info.fourcc || info.codec || info.codec_type), support = null;
        try { if(c && c!=='DTS' && system && typeof system.isSupportedAudioCodec==='function') {var v=system.isSupportedAudioCodec(c.toLowerCase()); if(typeof v==='boolean') support=v;} } catch(e) {}
        return {index:row.index,codec:c,supported:support,lang:String(info.language || info.track_lang || '').slice(0,24)};
    }
    return {key:key,hash:hash,get:get,put:put,migrate:migrate,forgetEngine:forgetEngine,forget:forget,clear:clear,trackInfo:trackInfo};
})();
