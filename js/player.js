var Player = (function () {
    'use strict';

    var av = (window.webapis && window.webapis.avplay) ? window.webapis.avplay : null;
    var video = document.getElementById('html-video');
    var root = document.documentElement;
    var h = { buffering: function () {}, error: function () {}, ended: function () {}, stall: function () {}, progress: function () {} };

    var current = null;
    var currentLive = true;
    var aspect = 'fit';
    var profile = 'balanced';
    var pref = 'html5', manualTrial = false, ceInst = null, mseInst = null;
    var bump = 0;
    var stallTimer = null;
    var seekTimer = null;
    var softTimer = null;
    var seekTarget = null;
    var lastSeek = null;
    var verifyTimer = null;
    var playing = false;
    var rebuf = [];
    var bufOn = false;
    var lastT = 0;
    var nativeTimer = null, vodFailedTok = -1;
    var livePoll = null, liveLast = 0, liveAt = 0, liveStarted = false;
    function stopLivePoll() { clearInterval(livePoll); livePoll = null; }
    function watchNativeLive(tok) {
        stopLivePoll(); liveLast = 0; liveAt = Date.now(); liveStarted = false;
        livePoll = setInterval(function () {
            if (tok !== engineTok || !current || engineName !== 'native' || !currentLive) { stopLivePoll(); return; }
            if (video.ended) { stopLivePoll(); return; }
            var now = Date.now(), pos = Number(video.currentTime) || 0;
            if (document.hidden || video.seeking || (liveStarted && video.paused)) { liveAt = now; liveLast = pos; return; }
            if (Math.abs(pos-liveLast) > .05) {
                liveLast=pos; liveAt=now; liveStarted=true;
                if (!playing || bufOn) bufEnd();
                return;
            }
            var elapsed=now-liveAt;
            if (liveStarted && elapsed > 4000 && !bufOn) { bufOn=true; h.buffering(true); }
            var limit=liveStarted ? Math.max(25000,stallMs()) : Math.max(30000,connectMs());
            if (elapsed > limit) { stopLivePoll(); fail('timeout','native live no progress',tok); }
        },1000);
    }
    var tm = { t0: 0, resolve: 0, prep: 0, first: 0 };
    var pendingResolve = 0;
    function noteResolve(ms) { pendingResolve = Math.max(0, ms | 0); }
    function secs(ms) { return (ms / 1000).toFixed(1) + 's'; }
    function timingTxt() {
        if (!tm.t0) return '';
        var o = [];
        if (tm.resolve) o.push('resolve ' + secs(tm.resolve));
        if (tm.prep) o.push('open ' + secs(tm.prep - tm.t0));
        o.push(tm.first ? 'first frame ' + secs(tm.first - tm.t0) : 'waiting ' + secs(Date.now() - tm.t0));
        return o.join(' · ');
    }

    var session = 0;
    var engineTok = 0;
    var engineName = null;
    var chain = [];
    var chainIdx = 0;
    var soft = 0;
    var mediaFix = 0;
    var pendingStart = 0;
    var startPos = 0;
    var curUa = '';
    var det = null;
    var hlsInst = null;
    var dashInst = null;
    var tsInst = null;
    var libs = {};
    var previewMode = false;
    var meas = { kbps: 0, at: 0, busy: false };
    var measX = null;
    var hlsBound = [];
    var dashBound = [];
    var tsBound = [];
    var vh = {};
    var vBound = false;
    var smartKey = '', smartFmt = '', smartTimer = null, smartChecked = false, smartStatus = '', smartSaved = false;
    function memoGet() { var r = HOSmart229.get(smartKey, smartFmt); return r && r.engine; }
    function smartEnabled() { return !experimental(engineName) && !previewMode && (!window.Settings || Settings.get('smartMemory') !== false); }
    function readAvAudio() {
        try {
            var all = av.getTotalTrackInfo().filter(function(x){return x.type==='AUDIO';});
            var cur = av.getCurrentStreamInfo().filter(function(x){return x.type==='AUDIO';})[0];
            var sys = window.webapis && window.webapis.systeminfo;
            return {known:true,all:all.map(function(x){return HOSmart229.trackInfo(x,sys);}), selected:cur ? HOSmart229.trackInfo(cur,sys) : null};
        } catch(e) { return {known:false,all:[],selected:null}; }
    }
    function currentAudio() {
        if (engineName === 'avplay') return readAvAudio().selected;
        var rows = ctl.tracks('AUDIO');
        for(var i=0;i<rows.length;i++) if(rows[i].selected) return rows[i];
        return null;
    }
    function smartDiagnostic() {
        var t = currentAudio();
        return (engineName || '-') + ' | audio: ' + (t ? (t.codec || t.lang || '#'+t.index) + (t.supported===false?' (unsupported)':t.supported===true?' (supported)':' (unverified)') : 'unknown') + (smartStatus ? ' | '+smartStatus : '');
    }
    function smartPosition() {
        try { return engineName==='avplay' ? av.getCurrentTime() : (video.currentTime || 0)*1000; } catch(e) {return 0;}
    }
    function smartSchedule() {
        if (experimental(engineName) || previewMode || smartSaved || smartTimer || !current) return;
        var tok=engineTok, prev=smartPosition();
        smartTimer=setTimeout(function(){
            smartTimer=null;
            if(tok!==engineTok || !current || !playing || bufOn || smartSaved) return;
            if(smartPosition()-prev<500) return;
            if(engineName==='avplay' && !smartChecked && pref==='auto') {
                smartChecked=true;
                var info=readAvAudio(), cur=info.selected, saved=smartEnabled() && HOSmart229.get(smartKey,smartFmt);
                var next=null;
                if(saved && saved.confirmed && saved.engine===engineName && saved.track!==null) {
                    next=info.all.filter(function(x){return x.index===saved.track && x.supported!==false;})[0];
                }
                if(!next && (!cur || cur.supported===false)) {var candidates=info.all.filter(function(x){return (!cur || x.index!==cur.index) && x.supported!==false;});next=candidates.filter(function(x){return x.supported===true;})[0]||candidates[0];}
                if(next && (!cur || cur.index!==next.index)) {
                    try { av.setSelectTrack('AUDIO',next.index); smartStatus='audio track changed'; smartSchedule(); return; } catch(e) {}
                }
                if((cur && cur.supported===false) || (info.known && !cur && !info.all.length)) {
                    smartStatus='unsupported audio';
                    if(smartEnabled()) HOSmart229.forgetEngine(smartKey,engineName);
                    if(switchEngine(true)) {smartStatus='audio fallback';return;}
                    return;
                }
            }
            if(engineName!=='avplay' && pref==='auto' && !smartChecked) {
                smartChecked=true;
                var r=smartEnabled() && HOSmart229.get(smartKey,smartFmt);
                if(r && r.confirmed && r.engine===engineName && r.track!==null) {
                    var ts=ctl.tracks('AUDIO');
                    for(var j=0;j<ts.length;j++) if(ts[j].index===r.track && !ts[j].selected) {ctl.selectTrack('AUDIO',r.track); break;}
                }
            }
            var track=currentAudio();
            if(track && track.supported===false) {
                if(smartEnabled()) HOSmart229.forgetEngine(smartKey,engineName);
                if(engineName==='avplay' && pref==='auto' && switchEngine(true)) {smartStatus='audio fallback';return;}
                return;
            }
            // Stable progress is provisional; explicit audible confirmation is stronger.
            if(smartEnabled()) HOSmart229.put(smartKey,smartFmt,engineName,false,null);
            smartSaved=true;
            smartStatus='stable playback saved (audio unverified)';
        },2500);
    }
    function confirmSmart() {
        if (!current || !engineName || !playing || bufOn || previewMode || !smartEnabled()) return false;
        var tr=currentAudio(); HOSmart229.put(smartKey,smartFmt,engineName,true,tr ? tr.index : null); clearTimeout(smartTimer);smartTimer=null;smartChecked=true;smartSaved=true; smartStatus='user confirmed'; return true;
    }
    function forgetSmart(recheck) { HOSmart229.forget(smartKey); smartSaved=!recheck; smartStatus='memory cleared'; clearTimeout(smartTimer);smartTimer=null;if(recheck)smartSchedule(); }

    function measure() {
        if (meas.busy || !current || !/^https?:/i.test(current)) return;
        if (tm.t0 && Date.now() - tm.t0 < 4000) return;
        // A second connection to a live stream can exceed a provider's connection limit and drop playback.
        // Never open a second live connection, even in diagnostics.
        if (engineName === "native" || experimental(engineName) || currentLive) return;
        if (Date.now() - meas.at < 15000) return;
        meas.busy = true;
        var t0 = Date.now();
        var loaded = 0;
        var fin = false;
        var x = new XMLHttpRequest();
        measX = x;
        function done() {
            if (fin) return;
            fin = true;
            meas.busy = false;
            if (measX === x) measX = null;
            meas.at = Date.now();
            var dt = (Date.now() - t0) / 1000;
            if (loaded > 30000 && dt > 0.05) meas.kbps = Math.round(loaded * 8 / 1000 / dt);
            try { x.abort(); } catch (e) { }
        }
        try {
            x.open('GET', current, true);
            x.setRequestHeader('Range', 'bytes=0-262143');
            x.responseType = 'arraybuffer';
            x.timeout = 6000;
            x.onprogress = function (e) { loaded = e.loaded || loaded; if (loaded >= 262144) done(); };
            x.onload = function () { loaded = (x.response && x.response.byteLength) || loaded; done(); };
            x.onerror = done;
            x.ontimeout = done;
            x.send();
        } catch (e2) { meas.busy = false; measX = null; }
    }

    function speed() {
        var kbps = 0;
        try {
            if (engineName === 'hls' && hlsInst && hlsInst.bandwidthEstimate) kbps = Math.round(hlsInst.bandwidthEstimate / 1000);
            else if (engineName === 'mpegts' && tsInst && tsInst.statisticsInfo && tsInst.statisticsInfo.speed) kbps = Math.round(tsInst.statisticsInfo.speed * 8);
        } catch (e) { }
        if (!kbps) {
            measure();
            if (Date.now() - meas.at < 60000) kbps = meas.kbps;
        }
        return kbps;
    }
    var checkTimer = null;

    var HAS_MSE = !!(window.MediaSource || window.WebKitMediaSource);
    var NATIVE_HLS = false;
    try { NATIVE_HLS = !!video.canPlayType('application/vnd.apple.mpegurl'); } catch (e) { }

    var AV_MODES = { fit: 'PLAYER_DISPLAY_MODE_LETTER_BOX', wide: 'PLAYER_DISPLAY_MODE_FULL_SCREEN', fill: 'PLAYER_DISPLAY_MODE_FULL_SCREEN', zoom: 'PLAYER_DISPLAY_MODE_CROPPED_FULL' };
    var CSS_FIT = { fit: 'contain', wide: 'contain', fill: 'fill', zoom: 'cover' };
    var WIDE_AR = 16 / 9;
    var ORDER = ['fast', 'balanced', 'stable'];

    var PROFILES = {
        fast: { live: [2, 8], vod: [3, 6], start: 'LOWEST', sync: 3, tsMax: 8, tsMin: 1, mb: [1, 3], stash: [192 * 1024, 2 * 1024 * 1024], chase: true },
        balanced: { live: [4, 15], vod: [4, 15], start: 'AVERAGE', sync: 3, tsMax: 15, tsMin: 2, mb: [4, 10], stash: [384 * 1024, 4 * 1024 * 1024], chase: false },
        stable: { live: [12, 45], vod: [10, 60], start: 'AVERAGE', sync: 5, tsMax: 30, tsMin: 4, mb: [16, 48], stash: [1024 * 1024, 8 * 1024 * 1024], chase: false },
        // Weak network: big resume buffer, lowest starting quality, and much more patience before a stall is treated as an error.
        weak: { live: [15, 60], vod: [15, 90], start: 'LOWEST', sync: 6, tsMax: 40, tsMin: 6, mb: [8, 40], stash: [1536 * 1024, 8 * 1024 * 1024], chase: false, low: true, slow: true }
    };

    var EXT = {
        m3u8: 'hls', m3u: 'hls',
        ts: 'ts', mts: 'ts', m2ts: 'ts', mpegts: 'ts',
        flv: 'flv',
        mp4: 'mp4', m4v: 'mp4', mov: 'mp4', '3gp': 'mp4',
        webm: 'webm', mkv: 'mkv', avi: 'avi', wmv: 'wmv', mpg: 'mpeg', mpeg: 'mpeg', ogv: 'webm',
        mp3: 'audio', aac: 'audio', m4a: 'audio', ogg: 'audio', oga: 'audio', opus: 'audio', wav: 'audio', flac: 'audio', weba: 'audio',
        mpd: 'dash', ism: 'mss',
        vob: 'mpeg', asf: 'wmv', f4v: 'mp4', divx: 'avi'
    };

    var MSG = {
        network: 'Stream connection failed',
        media: 'Media decoding error',
        unsupported: 'Unsupported stream format',
        timeout: 'Stream timed out'
    };

    function cfg(k, d) { return (window.CONFIG && window.CONFIG[k] !== undefined) ? window.CONFIG[k] : d; }

    function effName() {
        if (profile === 'weak') return 'weak';
        var i = Math.min(ORDER.length - 1, ORDER.indexOf(profile) + bump);
        return ORDER[Math.max(0, i)];
    }

    function effective() { return PROFILES[effName()]; }

    function backoffDelay(n) {
        var base = cfg('RETRY_BASE_MS', 500);
        var max = cfg('RETRY_MAX_MS', 20000);
        var j = cfg('RETRY_JITTER', 0.3);
        var d = Math.min(max, base * Math.pow(2, Math.max(0, n - 1)));
        return Math.round(d * (1 - j + Math.random() * 2 * j));
    }

    function mkErr(kind, raw) {
        var e = new Error(MSG[kind] || MSG.media);
        e.kind = kind;
        e.fatal = kind === 'unsupported';
        e.raw = raw;
        return e;
    }

    function detect(url) {
        var out = { proto: 'http', type: 'unknown' };
        var m = /^([a-z][a-z0-9+.-]*):\/\//i.exec(url || '');
        var scheme = m ? m[1].toLowerCase() : 'http';
        out.proto = (scheme === 'https') ? 'http' : scheme;
        if (out.proto !== 'http') {
            out.type = out.proto;
            return out;
        }
        var clean = String(url).split('#')[0];
        var qi = clean.indexOf('?');
        var path = qi >= 0 ? clean.slice(0, qi) : clean;
        var query = qi >= 0 ? clean.slice(qi + 1) : '';
        var em = /\.([a-z0-9]{2,5})$/i.exec(path.replace(/\/+$/, ''));
        if (em && EXT[em[1].toLowerCase()]) { out.type = EXT[em[1].toLowerCase()]; return out; }
        var qm = /(?:^|&)(?:extension|ext|format|output|container)=([a-z0-9]+)/i.exec(query);
        if (qm && EXT[qm[1].toLowerCase()]) { out.type = EXT[qm[1].toLowerCase()]; return out; }
        if (/\.m3u8(?:[\/?&]|$)/i.test(clean) || /\/hls\//i.test(path)) { out.type = 'hls'; return out; }
        if (/\.ism(?:l)?\/manifest/i.test(path)) { out.type = 'mss'; return out; }
        return out;
    }

    function typeFromMime(m) {
        m = String(m || '').toLowerCase();
        if (!m) return '';
        if (/mpegurl/.test(m)) return 'hls';
        if (/mp2t|mpeg-?ts/.test(m)) return 'ts';
        if (/x-flv/.test(m)) return 'flv';
        if (/dash\+xml/.test(m)) return 'dash';
        if (/vnd\.ms-sstr/.test(m)) return 'mss';
        if (/matroska/.test(m)) return 'mkv';
        if (/webm/.test(m)) return 'webm';
        if (/mp4/.test(m)) return 'mp4';
        if (/^audio\//.test(m)) return 'audio';
        return '';
    }

    function experimental(n) { return n === 'ce' || n === 'mse'; }
    function buildChain(d, live) {
        if (d.proto !== 'http') return [];
        var a=['native'];
        if (previewMode || d.type === 'audio') return a;
        a.push('ce');
        if ((!live && (d.type === 'mp4' || d.type === 'unknown')) || d.type === 'hls') a.push('mse');
        var first = pref === 'ce' || pref === 'mse' ? pref : 'native';
        if (first === 'mse' && a.indexOf(first)<0) a.push(first);
        return [first].concat(a.filter(function(x){return x!==first;}));
    }

    function loadLib(name) {
        if (libs[name]) return libs[name];
        var g = name === 'hls' ? 'Hls' : (name === 'dash' ? 'dashjs' : 'mpegts');
        if (window[g]) return (libs[name] = Promise.resolve(window[g]));
        var urls = ((window.CONFIG && window.CONFIG.LIBS) || {})[name] || [];
        var p = new Promise(function (resolve, reject) {
            var i = 0;
            (function next() {
                if (i >= urls.length) { reject(new Error('Library unavailable')); return; }
                var s = document.createElement('script');
                var done = false;
                var timer = setTimeout(function () { fin(false); }, cfg('LIB_TIMEOUT_MS', 10000));
                function fin(ok) {
                    if (done) return;
                    done = true;
                    clearTimeout(timer);
                    if (ok && window[g]) { resolve(window[g]); return; }
                    try { if (s.parentNode) s.parentNode.removeChild(s); } catch (e) { }
                    i++;
                    next();
                }
                s.onload = function () { fin(true); };
                s.onerror = function () { fin(false); };
                s.async = true;
                s.src = urls[i];
                document.head.appendChild(s);
            })();
        });
        libs[name] = p;
        p.then(null, function () { if (libs[name] === p) delete libs[name]; });
        return p;
    }

    var rect = null;
    function rectArgs() {
        return rect ? [Math.round(rect.x), Math.round(rect.y), Math.round(rect.w), Math.round(rect.h)] : [0, 0, 1920, 1080];
    }
    function avAspect() {
        try {
            var cur = av.getCurrentStreamInfo() || [];
            for (var i = 0; i < cur.length; i++) {
                if (cur[i].type !== 'VIDEO') continue;
                var o = JSON.parse(cur[i].extra_info || '{}') || {};
                var w = 0, h = 0;
                Object.keys(o).forEach(function (k) {
                    var lk = k.toLowerCase();
                    if (lk === 'width') w = parseInt(o[k], 10) || 0;
                    if (lk === 'height') h = parseInt(o[k], 10) || 0;
                });
                if (w && h) return w / h;
            }
        } catch (e) { }
        return 0;
    }
    function avMode() {
        if (aspect !== 'wide') return AV_MODES[aspect];
        var ar = avAspect();
        var a = rectArgs();
        var cr = a[3] ? a[2] / a[3] : WIDE_AR;
        return ar && ar < cr - 0.05 ? AV_MODES.fill : AV_MODES.fit;
    }
    function applyRect() {
        if (!av || engineName !== 'avplay') return;
        var a = rectArgs();
        try { if (av.getState() === 'NONE') return; } catch (e0) { return; }
        var m = avMode();
        try { av.setDisplayMethod(m); } catch (e1) { }
        try { av.setDisplayRect(a[0], a[1], a[2], a[3]); } catch (e2) { }
        try { av.setDisplayMethod(m); } catch (e3) { }
    }
    function setRect(r) {
        rect = r || null;
        applyRect();
    }

    var aspectTimer = null;
    function applyAspect() {
        if (av && engineName === 'avplay') {
            applyRect();
            clearTimeout(aspectTimer);
            aspectTimer = setTimeout(applyRect, 300);
        }
        video.style.objectFit = CSS_FIT[aspect];
        var ar = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 0;
        var cr = video.clientWidth && video.clientHeight ? video.clientWidth / video.clientHeight : WIDE_AR;
        var sx = aspect === 'wide' && ar ? Math.min(2, Math.max(1, cr / ar)) : 1;
        video.style.transform = sx > 1.005 ? 'scaleX(' + sx.toFixed(3) + ')' : '';
    }

    function setAspect(mode) {
        aspect = AV_MODES[mode] ? mode : 'fit';
        applyAspect();
    }

    function hlsBufOpts(p, live, preview) {
        var maxLen = preview ? 12 : (live ? Math.max(10, p.live[1] * 2) : Math.max(30, p.vod[1] * 2));
        return {
            maxBufferLength: maxLen,
            maxMaxBufferLength: preview ? 30 : (live ? Math.max(60, Math.round(maxLen * 1.5)) : Math.max(240, maxLen * 2)),
            backBufferLength: preview ? 8 : (live ? 15 : 20)
        };
    }

    function applyHlsProfile() {
        if (!hlsInst) return;
        try {
            var p = effective();
            var b = hlsBufOpts(p, currentLive, previewMode);
            var c = hlsInst.config;
            c.capLevelToPlayerSize = previewMode;
            if (!previewMode) hlsInst.autoLevelCapping = -1;
            c.maxBufferLength = b.maxBufferLength;
            c.maxMaxBufferLength = b.maxMaxBufferLength;
            c.backBufferLength = b.backBufferLength;
            c.liveSyncDurationCount = p.sync;
            c.highBufferWatchdogPeriod = p.slow ? 4 : 2;
            c.nudgeMaxRetry = p.slow ? 6 : 3;
        } catch (e) { }
    }

    function setProfile(name) {
        profile = PROFILES[name] ? name : 'balanced';
        bump = 0;
        rebuf = [];
        applyHlsProfile();
    }

    function setPreview(v) {
        var was = previewMode;
        previewMode = !!v;
        if (was && !previewMode && hlsInst) applyHlsProfile();
    }

    var avoid = '';
    var failedEng = {};
    var probeJob = null;
    // Temporarily push one engine to the back of the chain (used after repeated failures on a live channel).
    function avoidEngine(name) {
        avoid = String(name || '');
        if (!avoid) return false;
        return true;
    }

    function setEngine(name) {
        pref = ['html5','ce','mse','auto'].indexOf(name)>=0 ? name : 'html5';
    }

    function disarm() {
        clearTimeout(stallTimer);
        stallTimer = null;
    }

    function arm(ms) {
        disarm();
        if (engineName === "ce" || (engineName === "native" && currentLive)) return;
        var token = current, et=engineTok;
        stallTimer = setTimeout(function () {
            if (!current || current !== token || et!==engineTok) return;
            if (engineName === 'mse') { fail('timeout','MSE playback timeout',et); return; }
            if (engineName === 'avplay' && !playing && otherEngine(true)) { fail('unsupported', 'avplay timeout', engineTok); return; }
            h.stall(mkErr('timeout'));
        }, ms);
    }

    function stallMs() {
        var base = currentLive ? cfg('STALL_LIVE_MS', 9000) : cfg('STALL_VOD_MS', 20000);
        return effective().slow ? base * 3 : base;
    }

    function connectMs() {
        var base = cfg('CONNECT_TIMEOUT_MS', 15000);
        return effective().slow ? base * 2 : base;
    }

    function noteRebuffer() {
        if (!playing) return;
        var now = Date.now();
        rebuf.push(now);
        while (rebuf.length && now - rebuf[0] > 90000) rebuf.shift();
        if (rebuf.length >= 3 && bump < 2) {
            bump++;
            rebuf = [];
        }
    }

    function otherEngine(strict) {
        if (strict && (pref !== 'auto' || manualTrial)) return '';
        var i;
        for (i = 0; i < chain.length; i++) {
            if (chain[i] !== engineName && chain[i] !== avoid && !failedEng[chain[i]]) return chain[i];
        }
        if (strict) return '';
        for (i = 0; i < chain.length; i++) { if (chain[i] !== engineName) return chain[i]; }
        return '';
    }

    function chooseEngine(name) { return switchEngine(false, name); }
    function availableEngines() { return current && !previewMode ? chain.slice() : []; }
    function switchEngine(auto, requested) {
        var alt = requested || otherEngine(!!auto);
        if (requested && (chain.indexOf(requested)<0 || probeJob)) return '';
        if (requested && requested===engineName && playing) return requested;
        if (!current || !alt) return '';
        var pos = 0;
        try { pos = !currentLive ? position() : 0; } catch (e) { }
        if (!auto && smartEnabled()) HOSmart229.forgetEngine(smartKey,engineName);
        if (engineName && engineName!==alt) failedEng[engineName] = true;
        if (requested) {failedEng={}; avoid=''; manualTrial=true;}
        clearTimeout(checkTimer);
        teardown();
        chainIdx = chain.indexOf(alt);
        startPos = pos;
        startEngine();
        return alt;
    }

    function bufStart() { bufOn = true; noteRebuffer(); arm(stallMs()); h.buffering(true); }
    function scheduleCheck() {
        var nativeVod = engineName === 'native' && !currentLive && detect(current).type !== 'audio';
        if (!previewMode && !nativeVod) return;
        clearTimeout(checkTimer);
        var tok = engineTok;
        checkTimer = setTimeout(function () {
            if (tok !== engineTok || !current) return;
            var i = ctl.streamInfo();
            if (i.w > 0) return;
            if (otherEngine(true)) switchEngine(true);
        }, 3000);
    }

    function bufEnd() { if (!tm.first && tm.t0) tm.first = Date.now(); bufOn = false; clearTimeout(nativeTimer); playing = true; smartSchedule(); soft = 0; mediaFix = 0; disarm(); applyAspect(); scheduleCheck(); h.buffering(false); }

    function classifyAv(e) {
        var s = String((e && (e.name || e.message)) || e || '');
        if (/NOT_SUPPORTED|INVALID_URI|UNSUPPORTED|FILE_TYPE|CODEC|DRM|NotSupported/i.test(s)) return 'unsupported';
        if (/CONNECTION|NETWORK|TIMEOUT|NO_SUCH_FILE|SERVER|HTTP/i.test(s)) return 'network';
        return 'media';
    }

    function hOn(inst, evt, fn) { inst.on(evt, fn); hlsBound.push([evt, fn]); }
    function tOn(inst, evt, fn) { inst.on(evt, fn); tsBound.push([evt, fn]); }

    function bindVideo() {
        if (vBound) return;
        vBound = true;
        Object.keys(vh).forEach(function (k) { video[k] = vh[k]; });
    }

    function unbindVideo() {
        vBound = false;
        Object.keys(vh).forEach(function (k) { video[k] = null; });
    }

    function abortMeasure() {
        if (measX) { try { measX.onprogress = measX.onload = measX.onerror = measX.ontimeout = null; measX.abort(); } catch (e) { } }
        measX = null;
        meas.busy = false;
    }

    function teardown() {
        stopLivePoll();
        ++engineTok; clearTimeout(smartTimer); smartTimer=null;
        clearTimeout(checkTimer); clearTimeout(seekTimer); clearTimeout(verifyTimer); clearTimeout(aspectTimer); seekTarget=null;
        disarm();
        clearTimeout(nativeTimer);
        bufOn = false;
        lastT = 0;
        clearTimeout(softTimer);
        softTimer = null;
        playing=false;
        unbindVideo();
        if (ceInst) { ceInst.stop(); ceInst=null; }
        if (mseInst) { mseInst.stop(); mseInst=null; }
        if (hlsInst) {
            var hi = hlsInst;
            hlsInst = null;
            hlsBound.forEach(function (b) { try { hi.off(b[0], b[1]); } catch (e0) { } });
            hlsBound = [];
            try { hi.stopLoad(); } catch (e) { }
            try { hi.detachMedia(); } catch (e7) { }
            try { hi.destroy(); } catch (e8) { }
        }
        if (dashInst) {
            var di = dashInst;
            dashInst = null;
            dashBound.forEach(function (b) { try { di.off(b[0], b[1]); } catch (e0) { } });
            dashBound = [];
            try { di.reset(); } catch (e9) { }
        }
        if (tsInst) {
            var ti = tsInst;
            tsInst = null;
            tsBound.forEach(function (b) { try { ti.off(b[0], b[1]); } catch (e0) { } });
            tsBound = [];
            try { ti.pause(); } catch (e1) { }
            try { ti.unload(); } catch (e2) { }
            try { ti.detachMediaElement(); } catch (e3) { }
            try { ti.destroy(); } catch (e4) { }
        }
        if (av) {
            try {
                var s = av.getState();
                if (s === 'PLAYING' || s === 'PAUSED') av.stop();
                if (s !== 'NONE') av.close();
            } catch (e5) { }
        }
        if (video.getAttribute('src') !== null || video.src) {
            try {
                video.pause();
                video.removeAttribute('src');
                video.load();
                video.currentTime = 0;
            } catch (e6) { }
        }
        try { video.style.transform = ''; } catch (e7) { }
    }

    function fail(kind, raw, tok) {
        if (tok !== undefined && tok !== engineTok) return;
        if (!current) return;
        if (experimental(engineName) || (!currentLive && engineName === "native")) { if (vodFailedTok === engineTok) return; vodFailedTok = engineTok; clearTimeout(nativeTimer); }
        playing=false; stopLivePoll(); clearTimeout(smartTimer); smartTimer=null;
        disarm();
        clearTimeout(softTimer);
        if (kind === 'unsupported') {
            if (smartEnabled()) HOSmart229.forgetEngine(smartKey,engineName);
            if (switchEngine(true)) return;
        }
        var error=mkErr(kind,raw); if(experimental(engineName)){error.fatal=true;error.trial=engineName;error.detail=String(raw||'').replace(/[^A-Za-z0-9 /().:-]/g,'').slice(0,90);if(/https?:/i.test(error.detail))error.detail='';}
        h.error(error);
    }

    function soften(kind, raw, tok, retry) {
        if (tok !== engineTok || !current) return;
        if (soft >= cfg('SOFT_RETRIES', 3)) { fail(kind, raw, tok); return; }
        soft++;
        h.buffering(true);
        arm(stallMs() + backoffDelay(soft));
        clearTimeout(softTimer);
        softTimer = setTimeout(function () {
            if (tok !== engineTok || !current) return;
            try { retry(); } catch (e) { fail(kind, e, tok); }
        }, backoffDelay(soft));
    }

    // Applies a buffering size to AVPlay, halving the value until the TV accepts it.
    function setBuf(opt, unit, val, floor) {
        var x = Math.floor(val);
        while (x >= floor) {
            try { av.setBufferingParam(opt, unit, x); return x; } catch (e) { x = Math.floor(x / 2); }
        }
        return 0;
    }

    var bufInfo = '';

    function tuneBuffer() {
        var p = effective();
        var hls = det && det.type === 'hls';
        var MB = 1024 * 1024;
        var play, resume, unit;
        if (hls) {
            // Adaptive streaming: AVPlay understands seconds.
            var v = currentLive ? p.live : p.vod;
            play = setBuf('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', v[0], 1);
            resume = setBuf('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', v[1], 1);
            unit = 's';
        } else {
            // Plain TS / MP4 over HTTP: seconds are ignored, so size the buffer in bytes.
            play = setBuf('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_BYTE', p.mb[0] * MB, 256 * 1024);
            resume = setBuf('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_BYTE', p.mb[1] * MB, 256 * 1024);
            unit = 'B';
        }
        function fmt(n) { return unit === 's' ? n + 's' : (n / MB).toFixed(1) + 'MB'; }
        bufInfo = 'buf ' + effName() + ' ' + (play ? fmt(play) : 'rejected') + '/' + (resume ? fmt(resume) : 'rejected');
        if (hls) {
            try { av.setStreamingProperty('ADAPTIVE_INFO', 'STARTBITRATE=' + ((previewMode || p.low) ? 'LOWEST' : (!currentLive ? 'HIGHEST' : p.start))); } catch (e) { }
        }
    }

    function avPrepareFail(e,tok) {
        var kind=classifyAv(e);
        fail(kind==='media' && otherEngine(true) ? 'unsupported' : kind,e,tok);
    }

    function startAv(tok) {
        var url = current;
        var start = startPos;
        try {
            av.open(url);
            av.setListener({
                onbufferingstart:function(){if(tok===engineTok) bufStart();},
                onbufferingprogress:function(p){if(tok===engineTok) h.progress(p);},
                onbufferingcomplete:function(){if(tok===engineTok) bufEnd();},
                oncurrentplaytime:function(){if(tok===engineTok && playing && !bufOn) smartSchedule();},
                onerror:function(e){if(tok===engineTok) fail(classifyAv(e),e,tok);},
                onstreamcompleted:function(){if(tok===engineTok){disarm();h.ended();}}
            });
            if (curUa) { try { av.setStreamingProperty('USER_AGENT', curUa); } catch (eu) { } }
            tuneBuffer();
            var ra = rectArgs();
            av.setDisplayRect(ra[0], ra[1], ra[2], ra[3]);
            av.setDisplayMethod(avMode());
            av.prepareAsync(function () {
                if (tok !== engineTok) return;
                if (!tm.prep) tm.prep = Date.now();
                disarm();
                applyRect();
                if (start > 0) {
                    av.seekTo(start, function () { if(tok===engineTok) av.play(); }, function () { if(tok===engineTok) av.play(); });
                } else {
                    av.play();
                }
                playing = true;
                smartSchedule();
                setTimeout(function () { if (tok === engineTok) applyRect(); }, 350);
                setTimeout(function () { if (tok === engineTok) applyRect(); }, 1500);
            }, function (e) {
                avPrepareFail(e,tok);
            });
        } catch (e) {
            avPrepareFail(e,tok);
        }
    }

    function startCE(tok) {
        try {
            ceInst=FoxCE.create(current,det.type,{
                playing:function(){if(tok===engineTok){if(pendingStart>0){ceInst.seek(pendingStart);pendingStart=0;}bufEnd();}},
                waiting:function(){if(tok===engineTok)bufStart();},
                ended:function(){if(tok===engineTok){disarm();h.ended();}},
                error:function(kind,code){if(tok===engineTok)fail(kind,code,tok);}
            });
            ceInst.start();
        } catch(e){fail('unsupported','CE object unavailable',tok);}
    }
    function startMSE(tok) {
        if(det.type!=='mp4'&&det.type!=='hls'&&det.type!=='unknown'){fail('unsupported','MSE requires fragmented MP4',tok);return;}
        if(currentLive&&det.type!=='hls'){fail('unsupported','MSE live TS not supported',tok);return;}
        pendingStart=0; // sequential experimental loader starts at zero; seek only in buffered media
        try{mseInst=FoxMSE.create(video,current,det.type,{error:function(kind,code){if(tok===engineTok)fail(kind,code,tok);}});mseInst.start();}
        catch(e){fail('unsupported','MSE initialization failed',tok);}
    }
    function startNative(tok) {
        applyAspect();
        video.src = current;
        try { video.load(); } catch(e) {}
        clearTimeout(nativeTimer);
        if (!currentLive) {
            nativeTimer = setTimeout(function () {
                if (tok !== engineTok || !current || playing) return;
                if (video.readyState >= 2) return;
                fail('timeout', 'native VOD load timeout', tok);
            }, 45000);
        }
        if (currentLive) watchNativeLive(tok);
        var p = video.play();
        if (p && p.catch) {
            p.catch(function (e) {
                if (tok !== engineTok || !e) return;
                if (e.name === 'NotSupportedError') fail('unsupported', e, tok);
                else if (e.name !== 'AbortError' && e.name !== 'NotAllowedError') fail('media', e, tok);
            });
        }
    }

    function startHls(tok) {
        loadLib('hls').then(function (Hls) {
            if (tok !== engineTok) return;
            if (!Hls || !Hls.isSupported()) { fail('unsupported', 'hls unsupported', tok); return; }
            var p = effective();
            var live = currentLive;
            var connect = connectMs();
            var hbuf = hlsBufOpts(p, live, previewMode);
            var inst = new Hls({
                enableWorker: true,
                lowLatencyMode: false,
                progressive: false,
                capLevelToPlayerSize: previewMode,
                startLevel: (previewMode || p.low || effName() === 'fast') ? 0 : -1,
                abrEwmaDefaultEstimate: p.low ? 500000 : 1500000,
                maxBufferSize: live ? 40 * 1000 * 1000 : 80 * 1000 * 1000,
                startFragPrefetch: !live && !previewMode,
                maxBufferHole: 0.5,
                highBufferWatchdogPeriod: p.slow ? 4 : 2,
                nudgeMaxRetry: p.slow ? 6 : 3,
                liveSyncDurationCount: p.sync,
                maxBufferLength: hbuf.maxBufferLength,
                maxMaxBufferLength: hbuf.maxMaxBufferLength,
                backBufferLength: hbuf.backBufferLength,
                manifestLoadingTimeOut: connect,
                manifestLoadingMaxRetry: 2,
                manifestLoadingRetryDelay: 500,
                manifestLoadingMaxRetryTimeout: 8000,
                levelLoadingTimeOut: connect,
                levelLoadingMaxRetry: 3,
                levelLoadingRetryDelay: 500,
                levelLoadingMaxRetryTimeout: 8000,
                fragLoadingTimeOut: 20000,
                fragLoadingMaxRetry: 4,
                fragLoadingRetryDelay: 500,
                fragLoadingMaxRetryTimeout: 8000
            });
            hlsInst = inst;
            hOn(inst, Hls.Events.MANIFEST_PARSED, function (ev, data) {
                if (tok !== engineTok) return;
                var pr = video.play();
                if (pr && pr.catch) pr.catch(function () { });
            });
            hOn(inst, Hls.Events.ERROR, function (ev, data) {
                if (tok !== engineTok || !data || !data.fatal) return;
                var details = String(data.details || '');
                if (/manifestParsingError|manifestIncompatibleCodecsError|levelEmptyError/i.test(details)) {
                    fail('unsupported', data, tok);
                    return;
                }
                if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
                    var code = data.response && data.response.code;
                    if (code === 404 || code === 403 || code === 401) { fail('network', data, tok); return; }
                    soften('network', data, tok, function () { inst.startLoad(); });
                } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                    mediaFix++;
                    if (mediaFix === 1) soften('media', data, tok, function () { inst.recoverMediaError(); });
                    else if (mediaFix === 2) soften('media', data, tok, function () { inst.swapAudioCodec(); inst.recoverMediaError(); });
                    else fail('media', data, tok);
                } else {
                    fail('media', data, tok);
                }
            });
            inst.attachMedia(video);
            inst.loadSource(current);
        }).then(null, function (e) {
            fail('unsupported', e, tok);
        });
    }

    function dOn(inst, evt, fn) { inst.on(evt, fn); dashBound.push([evt, fn]); }

    function startDash(tok) {
        loadLib('dash').then(function (dashjs) {
            if (tok !== engineTok) return;
            if (!dashjs || !dashjs.MediaPlayer) { fail('unsupported', 'dash unsupported', tok); return; }
            var ev = dashjs.MediaPlayer.events;
            var inst = dashjs.MediaPlayer().create();
            dashInst = inst;
            var p = effective();
            var bufSec = currentLive ? p.live[1] : p.vod[1];
            inst.updateSettings({
                streaming: {
                    buffer: {
                        fastSwitchEnabled: true,
                        stableBufferTime: Math.max(8, bufSec),
                        bufferTimeAtTopQuality: Math.max(15, bufSec * 2),
                        bufferTimeAtTopQualityLongForm: Math.max(30, bufSec * 2)
                    },
                    retryAttempts: { MPD: 3, MediaSegment: 4, InitializationSegment: 3, BitstreamSwitchingSegment: 3, IndexSegment: 3 },
                    retryIntervals: { MPD: 800, MediaSegment: 800, InitializationSegment: 800, BitstreamSwitchingSegment: 800, IndexSegment: 800 }
                }
            });
            dOn(inst, ev.STREAM_INITIALIZED, function () {
                if (tok !== engineTok) return;
                var pr = video.play();
                if (pr && pr.catch) pr.catch(function () { });
            });
            var started = false;
            dOn(inst, ev.STREAM_INITIALIZED, function () { started = true; });
            dOn(inst, ev.ERROR, function (e) {
                if (tok !== engineTok) return;
                var raw = e && e.error;
                if (!started) { fail('unsupported', raw, tok); return; }
                var dlCodes = [25, 26, 27, 28];
                if (raw && dlCodes.indexOf(raw.code) >= 0) {
                    soften('network', raw, tok, function () { inst.attachSource(current); });
                } else {
                    fail('media', raw, tok);
                }
            });
            inst.initialize(video, current, false);
        }).then(null, function (e) {
            fail('unsupported', e, tok);
        });
    }

    function startTs(tok) {
        loadLib('mpegts').then(function (lib) {
            if (tok !== engineTok) return;
            var ok = false;
            try { ok = !!(lib && lib.getFeatureList && lib.getFeatureList().mseLivePlayback); } catch (e) { }
            if (!ok) { fail('unsupported', 'mpegts unsupported', tok); return; }
            var p = effective();
            var live = currentLive;
            var inst = lib.createPlayer({
                type: det && det.type === 'flv' ? 'flv' : 'mpegts',
                isLive: live,
                url: current
            }, {
                enableWorker: true,
                enableStashBuffer: true,
                stashInitialSize: p.stash[live ? 0 : 1],
                autoCleanupSourceBuffer: true,
                autoCleanupMaxBackwardDuration: live ? 20 : 30,
                autoCleanupMinBackwardDuration: live ? 10 : 15,
                liveBufferLatencyChasing: !!p.chase,
                liveBufferLatencyMaxLatency: p.tsMax,
                liveBufferLatencyMinRemain: p.tsMin,
                lazyLoad: false
            });
            tsInst = inst;
            tOn(inst, lib.Events.ERROR, function (type, detail, info) {
                if (tok !== engineTok) return;
                var d = String(detail || '');
                if (type === lib.ErrorTypes.NETWORK_ERROR) {
                    var code = info && info.code;
                    if (code === 404 || code === 403 || code === 401) { fail('network', info, tok); return; }
                    soften('network', info, tok, function () { inst.unload(); inst.load(); inst.play(); });
                } else if (type === lib.ErrorTypes.MEDIA_ERROR) {
                    if (/Unsupported|Unrecommended/i.test(d)) { fail('unsupported', info, tok); return; }
                    mediaFix++;
                    if (mediaFix <= 2) soften('media', info, tok, function () { inst.unload(); inst.load(); inst.play(); });
                    else fail('media', info, tok);
                } else {
                    fail('media', info, tok);
                }
            });
            inst.attachMediaElement(video);
            inst.load();
            var pr = inst.play();
            if (pr && pr.catch) pr.catch(function () { });
        }).then(null, function (e) {
            fail('unsupported', e, tok);
        });
    }

    function startEngine() {
        var tok = ++engineTok;
        var name = chain[chainIdx];
        engineName = name;
        smartChecked=false; smartSaved=false; smartStatus="";
        mediaFix = 0;
        soft = 0;
        playing = false;
        pendingStart = name === 'avplay' ? 0 : startPos;
        if ((name === 'native' || name === 'mse') && video.parentNode) {
            // Match the successful diagnostic: a fresh media element on each tune/retry.
            unbindVideo(); var fresh=video.cloneNode(false);fresh.removeAttribute('src');fresh.preload='auto';
            video.parentNode.replaceChild(fresh,video);video=fresh;
        }
        root.classList.toggle('vid', name !== 'avplay' && name !== 'ce');
        if (name !== 'avplay' && name !== 'ce') { video.muted=false; video.volume=1; bindVideo(); applyAspect(); }
        h.buffering(true);
        arm(currentLive ? connectMs() : Math.max(connectMs(), 45000));
        if (name === 'avplay') startAv(tok);
        else if (name === 'native') startNative(tok);
        else if (name === 'ce') startCE(tok);
        else if (name === 'mse') startMSE(tok);
        else if (name === 'hls') startHls(tok);
        else if (name === 'mpegts') startTs(tok);
        else if (name === 'dash') startDash(tok);
        else fail('unsupported', 'no engine', tok);
    }

    function init(opts) {
        h.buffering = opts.buffering || h.buffering;
        h.error = opts.error || h.error;
        h.ended = opts.ended || h.ended;
        h.stall = opts.stall || h.stall;
        h.progress = opts.progress || h.progress;
        h.notice = opts.notice || h.notice;

        video.preload = 'auto';
        vh.onwaiting = function () { if (engineName !== 'avplay' && current && !(engineName === 'native' && currentLive)) bufStart(); };
        vh.onstalled = function () { if (engineName !== 'avplay' && current && video.readyState < 3 && !(engineName === 'native' && currentLive)) bufStart(); };
        vh.onplaying = function () { if (engineName !== 'avplay' && current && !(engineName === 'native' && currentLive)) bufEnd(); };
        vh.oncanplay = function () {
            if (engineName === 'avplay' || (engineName === 'native' && currentLive)) return;
            // Native VOD: only playing/timeupdate establishes actual playback.
            if (engineName === 'native') return;
            disarm();
            if (bufOn && !video.paused && current) bufEnd();
        };
        vh.ontimeupdate = function () {
            if (engineName === 'avplay' || !current) return;
            var t = video.currentTime || 0;
            if (engineName === 'native' && currentLive) { if (!video.paused && Math.abs(t-lastT)>.02) { liveAt=Date.now(); liveLast=t; liveStarted=true; if (!playing || bufOn) bufEnd(); } }
            else if (bufOn && !video.paused && t - lastT > 0.25 && video.readyState >= 3) bufEnd();
            lastT = t;
            if (!video.paused && !bufOn) smartSchedule();
        };
        vh.onseeked = function () {
            if (engineName !== 'avplay' && current && bufOn && !video.paused && video.readyState >= 3) bufEnd();
        };
        vh.onloadedmetadata = function () {
            if (engineName !== 'avplay') {
                applyAspect();
                if (pendingStart > 0) {
                    try { video.currentTime = pendingStart / 1000; } catch (e) { }
                    pendingStart = 0;
                }
            }
        };
        vh.onerror = function () {
            if ((engineName !== 'native' && engineName !== 'mse') || !current) return;
            var c = video.error && video.error.code;
            if(engineName==='mse'){fail('unsupported','MSE HTML5 error '+(c||0),engineTok);return;}
            fail(c === 4 ? 'unsupported' : (c === 2 ? 'network' : 'media'), c, engineTok);
        };
        vh.onended = function () { if (engineName !== 'avplay' && current) { disarm(); h.ended(); } };
        vh.onprogress = function () {
            if (engineName === 'avplay') return;
            try {
                var b = video.buffered;
                if (b.length && video.duration && isFinite(video.duration)) h.progress(Math.min(100, Math.round(b.end(b.length - 1) / video.duration * 100)));
            } catch (e) { }
        };

        /* Experimental engines are local adapters; do not fetch external player libraries. */
    }

    function stop() {
        current = null;
        smartKey=""; smartFmt="";
        if (probeJob) { try { probeJob.abort(); } catch (eP) { } probeJob = null; }
        session++;
        engineTok++;
        playing = false;
        seekTarget = null;
        pendingStart = 0;
        startPos = 0;
        clearTimeout(seekTimer);
        clearTimeout(checkTimer);
        clearTimeout(verifyTimer);
        lastSeek = null;
        meas.kbps = 0; meas.at = 0;
        abortMeasure();
        clearTimeout(softTimer);
        softTimer = null;
        rebuf = [];
        disarm();
        teardown();
        engineName = null;
        root.classList.remove('vid');
    }

    function play(url, opts) {
        opts = opts || {};
        stop();
        var sess = session;
        var chk = window.Validate ? Validate.streamUrl(url) : { ok: true, value: url };
        currentLive = opts.live !== false;
        previewMode = !!opts.preview;
        startPos = opts.start || 0;
        var uaPref = (window.Settings && Settings.get('userAgent')) || 'default';
        var uaMap = { default: 'VLC/3.0.20 LibVLC/3.0.20', tivimate: 'TiviMate/4.7.0 (Android TV)', smarters: 'IPTVSmartersPro/3.1.5.1 (Linux; Android)', apple: 'AppleCoreMedia/1.0.0.20K535 (Apple TV; tvOS/16.5)' };
        var chosenUa = opts.ua || uaMap[uaPref] || cfg('DEFAULT_UA', '');
        curUa = String(chosenUa).replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 300);
        if (!chk.ok) {
            current = String(url || '');
            setTimeout(function () { if (sess === session) { current = null; h.error(mkErr('unsupported', chk.error)); } }, 0);
            return;
        }
        failedEng = {}; manualTrial=false;
        if (previewMode) avoid = '';
        tm = { t0: Date.now(), resolve: pendingResolve, prep: 0, first: 0 };
        pendingResolve = 0;
        current = chk.value;
        det = detect(current);
        smartKey = HOSmart229.key(opts.smartId, current);
        smartFmt = det.type;
        if(smartEnabled()) HOSmart229.migrate(smartKey,det.type+":"+HOSmart229.hash(current.split("#")[0]),smartFmt);
        chain = buildChain(det, currentLive);
        chainIdx = 0;
        soft = 0;
        mediaFix = 0;
        arm(currentLive ? connectMs() : Math.max(connectMs(), 45000));

        if (!chain.length) {
            setTimeout(function () { if (sess === session) { current = null; h.error(mkErr('unsupported', det.proto)); } }, 0);
            return;
        }

        if (false && det.proto === 'http' && det.type === 'unknown' && !(memoGet() && chain[0]===memoGet()) && chain[0] !== 'avplay' && window.Net && Net.probe) {
            probeJob = Net.probe(current);
            probeJob.then(function (info) {
                if (sess !== session) return;
                probeJob = null;
                if (info) {
                    var t = typeFromMime(info.type);
                    if (t) { det.type = t; chain = buildChain(det, currentLive); }
                }
                startEngine();
            }).catch(function () {
                if (sess !== session) return;
                probeJob = null;
                startEngine();
            });
        } else {
            startEngine();
        }
    }

    // Back to automatic quality on AVPlay: the track can't be un-selected, so re-prepare the same stream.
    function reselectAuto() {
        if (!current) return false;
        var pos = 0;
        try { pos = !currentLive ? ctl.position() : 0; } catch (e) { }
        clearTimeout(checkTimer);
        teardown();
        if (pos > 0) startPos = pos;
        startEngine();
        return true;
    }

    function release() {
        stop();
        avoid = '';
        rect = null;
        bump = 0;
        det = null;
        chain = [];
        chainIdx = 0;
        curUa = '';
        if (av) { try { if (av.getState() !== 'NONE') av.close(); } catch (e) { } }
        try { video.style.objectFit = CSS_FIT[aspect]; } catch (e2) { }
    }

    function engine() { return engineName; }

    function diag() {
        var o = [];
        try {
            if (engineName === 'ce' && ceInst) o.push('CE state='+ceInst.state());
            else if (engineName && engineName !== 'avplay') {
                var b = video.buffered;
                o.push('rs=' + video.readyState + ' ns=' + video.networkState + ' buf=' + (b.length ? b.end(b.length - 1).toFixed(0) + 's' : '0'));
                if (video.error) o.push('err=' + video.error.code);
            }
            o.push('chain=' + chain.join('>') + '#' + chainIdx);
            if (engineName === 'avplay' && bufInfo) o.push(bufInfo);
            o.push('kbps=' + meas.kbps);
            var tt = timingTxt();
            if (tt) o.push(tt);
        } catch (e) { }
        return o.join('  ');
    }

    var ctl = PlayerCtlBridge({
        av: av, get video() { return video; },
        isAv: function () { return engineName === 'avplay' && av; }, engineName: function () { return engineName; }, disarm: disarm,
        getSeekTarget: function () { return seekTarget; }, setSeekTarget: function (v) { seekTarget = v; },
        getSeekTimer: function () { return seekTimer; }, setSeekTimer: function (v) { seekTimer = v; },
        getLastSeek: function () { return lastSeek; }, setLastSeek: function (v) { lastSeek = v; },
        getVerifyTimer: function () { return verifyTimer; }, setVerifyTimer: function (v) { verifyTimer = v; },
        getEngineTok: function () { return engineTok; },
        getCurrent: function () { return current; },
        hlsInst: function () { return hlsInst; },
        dashInst: function () { return dashInst; },
        reselectAuto: function () { return reselectAuto(); }
    });

    function position(){return engineName==='ce'?(ceInst?ceInst.position():0):ctl.position();}
    function duration(){return engineName==='ce'?(ceInst?ceInst.duration():0):ctl.duration();}
    function toggle(){return engineName==='ce'?(ceInst?ceInst.toggle():false):ctl.toggle();}
    function seek(ms){if(engineName==='ce')return !!(ceInst&&ceInst.seek(ms));if(engineName==='mse')return !!(mseInst&&mseInst.seek(ms));return ctl.seek(ms);}
    function info(){if(engineName==='ce')return {engine:'CE-HTML',w:0,h:0,kbps:0};if(engineName==='mse'){var i=ctl.streamInfo();i.engine='MSE fMP4';return i;}return ctl.streamInfo();}
    return {
        diag: diag, noteResolve: noteResolve, setPreview: setPreview, init: init, play: play, stop: stop, release: release,
        position: position, speed: speed, setAspect: setAspect, setRect: setRect, setProfile: setProfile,
        setEngine: setEngine, avoidEngine: avoidEngine, detect: detect, backoffDelay: backoffDelay, engine: engine,
        switchEngine: function () { return switchEngine(false); }, otherEngine: otherEngine, chooseEngine:chooseEngine, availableEngines:availableEngines,
        smartDiagnostic:smartDiagnostic, confirmSmart:confirmSmart, forgetSmart:forgetSmart,
        setSpeed: function(v){return engineName!=='ce'&&ctl.setSpeed(v);}, setSubDelay: function(v){return engineName!=='ce'&&ctl.setSubDelay(v);}, setSubSize: function(v){return engineName!=='ce'&&ctl.setSubSize(v);},
        toggle: toggle, seek: seek, recentSeek: ctl.recentSeek, duration: duration,
        tracks: ctl.tracks, selectTrack: function(type,index){var ok=ctl.selectTrack(type,index);if(ok && type==='AUDIO') {smartChecked=true;smartStatus='manual audio track';}return ok;}, qualities: ctl.qualities, selectQuality: ctl.selectQuality, streamInfo: info
    };
})();

