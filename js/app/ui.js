/* HOiptvplayer — Shared UI: toast, loading, screens, key hints, clock, appearance. */
'use strict';

function toast(msg, isErr) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.toggle('err', !!isErr);
    el.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.add('hidden'); }, isErr ? 6500 : 2800);
}

function showLoading(on, text) {
    var sub = $('loading-sub');
    if (text) $('loading-text').textContent = t(text);
    clearInterval(state.loadTick);
    state.loadTick = null;
    if (on) {
        if (!state.loadingOn) state.loadSince = Date.now();
        state.loadingOn = true;
        sub.textContent = '';
        sub.classList.add('hidden');
        state.loadTick = setInterval(function () {
            var ms = Date.now() - state.loadSince;
            if (ms >= CFG.LOADING_SLOW_MS) {
                sub.textContent = t('Still working… press BACK to cancel') + '  (' + Math.floor(ms / 1000) + ')';
                sub.classList.remove('hidden');
            }
        }, 1000);
    } else {
        state.loadingOn = false;
        sub.classList.add('hidden');
    }
    $('loading').classList.toggle('hidden', !on);
}

function exitApp() {
    try { tizen.application.getCurrentApplication().exit(); } catch (e) { window.close(); }
}

function screenSaver(on) {
    try {
        var ac = window.webapis && window.webapis.appcommon;
        if (ac && ac.setScreenSaver) {
            ac.setScreenSaver(on ? ac.AppCommonScreenSaverState.SCREEN_SAVER_ON : ac.AppCommonScreenSaverState.SCREEN_SAVER_OFF, function () { }, function () { });
        }
    } catch (e) { }

    try {
        if (window.tizen && window.tizen.power) {
            if (!on) {
                window.tizen.power.request('SCREEN', 'SCREEN_NORMAL');
            } else {
                window.tizen.power.release('SCREEN');
            }
        }
    } catch (e2) { }
}

function reveal(box, el, top) {
    if (!box || !el) return;
    if (top) { box.scrollTop = 0; return; }
    var br=box.getBoundingClientRect(), er=el.getBoundingClientRect();
    var a=er.top-br.top-box.clientTop+box.scrollTop;
    var b=a+er.height;
    var pad2 = 28;
    if (a - pad2 < box.scrollTop) box.scrollTop = Math.max(0, a - pad2);
    else if (b + pad2 > box.scrollTop + box.clientHeight) box.scrollTop = b + pad2 - box.clientHeight;
}

function setCursor(listEl, idx) {
    var kids=listEl.children, next=kids[idx]||null, prev=listEl._ho225Cursor;
    if(prev&&prev.parentNode===listEl){if(prev!==next)prev.classList.remove('cursor');}
    else {var old=listEl.querySelectorAll('.cursor');for(var i=0;i<old.length;i++)if(old[i]!==next)old[i].classList.remove('cursor');}
    if(next&&!next.classList.contains('cursor'))next.classList.add('cursor');listEl._ho225Cursor=next;
}
function renderHints() {
    var footers = document.querySelectorAll('.hints');
    for (var i = 0; i < footers.length; i++) {
        var list = HINTS[footers[i].getAttribute('data-h')] || [];
        if(footers[i].getAttribute('data-h')==='settings')list=[['▲▼',hoL('تنقل','Navigate')],['◀▶',hoL('تبديل القائمة','Switch pane')],['OK',hoL('اختيار / تغيير','Select / Change')],['↩','Back']];
        var html = '';
        list.forEach(function (h) {
            var chip = h[0];
            if (footers[i].getAttribute('data-h') === 'player' && I18n.isRtl()) {
                if (chip === '◀') chip = '▶'; else if (chip === '▶') chip = '◀';
            }
            var c = (chip === 'r' || chip === 'g' || chip === 'y' || chip === 'b')
                ? '<span class="k c ' + chip + '"></span>'
                : '<span class="k">' + chip + '</span>';
            html += '<span class="h">' + c + '<span>' + esc(t(h[1], { n: S.get('seekStep') })) + '</span></span>';
        });
        footers[i].innerHTML = html;
    }
}

// Hold low-priority downloads only while the player is starting/buffering, not for the whole playback.
function syncBusy(screen) {
    try {
        var sc = screen || state.screen;
        if (window.Net && Net.setBusy) Net.setBusy((sc === 'player' && !state.healthy) || (sc === 'browse' && !!state.bg && !!state.bg.buf));
    } catch (e) { }
}

function showScreen(name) {
    try { if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur(); } catch (e) { }
    hideModal();
    try { closeAcct(); } catch (ea) { }
    try { closeQuick(); } catch (eq) { }
    if (name === 'home') state.unlocked = {};
    if ((name === 'home' || name === 'hub') && state.screen !== name) { state.spots = {};  }
    if (name === 'settings' && state.screen !== 'settings') state.prev = state.screen;
    state.screen = name;
    if(name!=='hub' && $('hub')) $('hub').classList.remove('ho224-frame-ready');
    document.documentElement.classList.toggle('ho222-audio',name==='ho-audio');
    syncBusy(name);
    ['home', 'form', 'hub', 'browse', 'settings', 'ho-audio'].forEach(function (id) {
        var el = $(id);
        var on = id === name;
        el.classList.toggle('hidden', !on);
        if (on) {
            if (S.get('animations')) {
                el.classList.add('enter');
            } else {
                el.classList.remove('enter');
            }
        } else {
            el.classList.remove('enter');
        }
    });
    $('player-ui').classList.toggle('hidden', name !== 'player');
    renderBg();
    document.documentElement.classList.toggle('playing', name === 'player');
    syncBgVideo();
    if (name !== 'player') { hideInfo(); closeChanList(); rcHide(); }
    if (name !== 'form') Net.cancel('test');
    showLoading(false);
}

var CK_DAYS = {
    ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
};
var CK_MONTHS = {
    ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};

function clockData() {
    var mode = S.get('clock');
    if (mode === 'off') return null;
    var d = new Date();
    var rtl = I18n.isRtl();
    var L = rtl ? 'ar' : 'en';
    var h = d.getHours();
    var ap = '';
    if (mode === '12') {
        ap = h >= 12 ? (rtl ? 'م' : 'PM') : (rtl ? 'ص' : 'AM');
        h = h % 12 || 12;
    }
    return {
        h: mode === '12' ? String(h) : pad(h),
        m: pad(d.getMinutes()),
        ap: ap,
        date: CK_DAYS[L][d.getDay()] + (rtl ? ' ' : ', ') + d.getDate() + ' ' + CK_MONTHS[L][d.getMonth()]
    };
}

function clockString() {
    var c = clockData();
    return c ? c.h + ':' + c.m + c.ap + c.date : '';
}

function renderClock() {
    var c = clockData();
    state.clockText = clockString();
    var html = c
        ? '<span class="ck-t"><b>' + c.h + '</b><i>:</i><b>' + c.m + '</b></span><span class="ck-s">' + (c.ap ? '<em>' + c.ap + '</em>' : '') + '<span class="ck-d">' + esc(c.date) + '</span></span>'
        : '';
    var els = document.querySelectorAll('.clock');
    for (var i = 0; i < els.length; i++) {
        if (els[i]._h !== html) { els[i]._h = html; els[i].innerHTML = html; }
        els[i].classList.toggle('hidden', !c);
    }
}

function applyOverlay() {
    var a = Number(S.get('overlayAlpha'));
    if (!(a >= 30 && a <= 100)) a = 80;
    document.documentElement.style.setProperty('--ov', String(a / 100));
}

var VIDEO_THEMES = {};

function syncBgVideo() {
    // The static SVG scene remains mounted; CSS stops motion for playback/noanim.
    var bg = $('bg'); if (!bg) return;
    var v=bg.querySelector('video'); if(v){try{v.pause();v.removeAttribute('src');v.load();}catch(e){}v.parentNode.removeChild(v);}
}


function applyAppearance() {
    var root = document.documentElement;
    var th = S.get('theme');
    root.setAttribute('data-identity',S.get('identity') === 'modern' ? 'modern' : 'classic');
    if (!THEME_META[th] || (S.get('identity') === 'modern') !== (th.indexOf('modern-') === 0)) { th = S.get('identity') === 'modern' ? 'modern-gold' : 'midnightgold'; S.set('theme', th); }
    root.setAttribute('data-theme', th);
    applyOverlay();
    root.classList.remove('bgfail');
    var pre = new Image();
    pre.onerror = function () { if (S.get('theme') === th) root.classList.add('bgfail'); };
    if (th.indexOf('modern-') !== 0) pre.src = 'images/themes/' + th + '.jpg';
    root.classList.toggle('noanim', !S.get('animations'));
    root.classList.toggle('ho223-glass', S.get('glassEffect') !== false);
    syncBgVideo();
    var lg = S.get('lang');
    if (state.lastLang !== lg) {
        state.lastLang = lg;
        I18n.setLang(lg);
        I18n.apply();
        renderHints();
        renderClock();
    }
}

function registerKeys() {
    var tv = window.tizen && window.tizen.tvinputdevice;
    if (tv) {
        ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaRewind', 'MediaFastForward',
         'ChannelUp', 'ChannelDown', 'ColorF0Red', 'ColorF1Green',
         'ColorF2Yellow', 'ColorF3Blue', 'Info', 'MediaTrackPrevious', 'MediaTrackNext',
         'Menu', 'Tools', 'Guide', 'ChannelList',
         '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (k) {
            try { tv.registerKey(k); } catch (e) { }
        });
    }

    // Tizen 5.5+ hardware key event support (e.g. Back key)
    try {
        window.addEventListener('tizenhwkey', function (e) {
            if (e && (e.keyName === 'back' || e.keyName === 'Back')) {
                if (e.preventDefault) e.preventDefault();
                if (typeof onKey === 'function') {
                    onKey({ keyCode: KEY.BACK, repeat: false, _hw: true, preventDefault: function () { } });
                }
            }
        });
    } catch (e2) { }
}
