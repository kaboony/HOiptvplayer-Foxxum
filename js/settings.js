var Settings = (function () {
    'use strict';

    var KEY = HOBrand.prefix + 'settings';

    function detectLang() {
        try {
            var l = String(navigator.language || navigator.userLanguage || (navigator.languages && navigator.languages[0]) || 'en').toLowerCase();
            if (l.indexOf('ar') === 0) return 'ar';
        } catch (e) { }
        return 'en';
    }

    var DEFAULTS = {
        lang: 'en',
        theme: 'midnightgold',
        identity: 'classic',
        identityChosen: true,
        modernTheme: 'modern-gold',
        saverHome: true, saverQuran: true, saverRadio: true, saverBrightness: 35, saverClock: '12',
        overlayAlpha: 80,
        clock: '24',
        animations: true,
        motionLevel: "low", cardAlpha: 65, pageAlpha: 35,
        glassEffect: true,
        liveGrid: false,
        idleSaverMinutes: 1,
        aspect: 'fit',
        resume: true,
        autoNext: true,
        seekStep: 30,
        infoTimeout: 6,
        retryLimit: 5,
        buffer: 'balanced',
        engine: 'html5', foxEngineBeta: true,
        smartMemory: true,
        parental: false,
        lockCats: true,
        keepAwake: true,
        diag: false,
        miniPlayer: false,
        sort: 'default',
        autoOpenLast: true,
        resumeAsk: true,
        bgRefresh: false,
        cacheHours: 12,
        userAgent: 'default',
        tmdbKey: '',
        foxExternalArt: false
    };
    var data = {};

    function load() {
        var saved = {};
        try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
        data = {};
        Object.keys(DEFAULTS).forEach(function (k) {
            data[k] = saved[k] !== undefined ? saved[k] : DEFAULTS[k];
            if (!saved.identityChosen && k === "idleSaverMinutes") data[k] = 1;
        });
        if (!saved.foxEngineBeta) data.engine='html5';
    }

    function normalizeEngine(){if(['html5','auto','ce'].indexOf(data.engine)<0)data.engine='html5';}
    function save() {
        try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { }
    }

    function get(k) { return k === "miniPlayer" ? false : data[k === "theme" && data.identity === "modern" ? "modernTheme" : k]; }

    function set(k, v) {
        data[k === "theme" && data.identity === "modern" ? "modernTheme" : k] = v;
        normalizeEngine(); save();
    }

    function reset() {
        data = {};
        Object.keys(DEFAULTS).forEach(function (k) { data[k] = DEFAULTS[k]; });
        save();
    }

    load(); normalizeEngine();
    // Settings that are safe to put in a backup file (no keys or lock state).
    var PRIVATE = { tmdbKey: 1, parental: 1 };

    function exportable() {
        var o = {};
        Object.keys(DEFAULTS).forEach(function (k) { if (!PRIVATE[k]) o[k] = data[k]; });
        return o;
    }

    function setMany(obj) {
        if (!obj || typeof obj !== 'object') return;
        Object.keys(obj).forEach(function (k) {
            if (PRIVATE[k] || DEFAULTS[k] === undefined || typeof obj[k] !== typeof DEFAULTS[k]) return;
            data[k] = obj[k];
        });
        normalizeEngine(); save();
    }

    return { get: get, set: set, reset: reset, exportable: exportable, setMany: setMany };
})();
