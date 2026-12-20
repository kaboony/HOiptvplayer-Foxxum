/* HOiptvplayer — Startup: load sources, splash and init(). */
'use strict';

function loadSources(list) {
    // A built-in entry may have been edited into a personal subscription.
    var base = location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
    list = list.filter(function (src) {
        if (src.type !== 'm3u') return true;
        if (src.id === 'foxxum-demo-010') return src.url !== base + 'demo.m3u';
        if (src.id === 'foxxum-demo-021') return src.url !== base + 'engine-test.m3u';
        return true;
    });
    try {
        if (false && !localStorage.getItem('ho2.migrated')) {
            var old = JSON.parse(localStorage.getItem('mdx_playlists') || '[]');
            if (!list.length && Array.isArray(old)) {
                list = old.filter(function(p){return p && !p.demo && p.server;}).map(function(p){
                    return {id:String(p.id),type:p.type === 'stalker' ? 'stalker' : 'xtream',name:p.name || 'IPTV',url:p.server,user:p.username || '',pass:p.password || '',mac:p.mac || p.username || '',format:'m3u8'};
                });
                if (list.length) { writeJSON(SOURCES_KEY,list); var active=JSON.parse(localStorage.getItem('mdx_active') || 'null'); if(active) localStorage.setItem(LAST_KEY,String(active)); }
            }
            localStorage.setItem('ho2.migrated','1');
        }
    } catch(e) {}
    if (!list.length && CFG.DEFAULT_PLAYLIST_URL) {
        list = [{ id: 'default', type: 'm3u', name: 'Default playlist', url: CFG.DEFAULT_PLAYLIST_URL, user: '', pass: '', format: 'm3u8', mac: '' }];
        writeJSON(SOURCES_KEY, list);
    }
    return list;
}

function hideSplash() {
    var sp = $('splash');
    if (!sp || sp.classList.contains('out')) return;
    sp.classList.add('out');
    document.documentElement.classList.remove('ho226-startup');
    setTimeout(function () { sp.parentNode && sp.parentNode.removeChild(sp); }, 600);
}

function init(sources) {
    purgeLegacy();
    startBgTimers();
    state.sources = loadSources(sources);
    state.hidden = readJSON(HID_KEY, {}) || {};
    state.favorites = readJSON(FAV_KEY, {});
    state.pos = readJSON(POS_KEY, {});
    state.hist = readJSON(HIST_KEY, {});
    state.recent = readJSON(RECENT_KEY, {}) || {};
    state.watched = readJSON(WATCH_KEY, {}) || {};
    state.pin = (readJSON(PIN_KEY, {}) || {}).h || '';
    state.locked = readJSON(LOCK_KEY, {}) || {};
    restoreMirrors();

    hoRC2Identity();
    applyAppearance();
    $('ho-splash-version').textContent = 'V ' + CFG.VERSION;
    if (!S.get('animations') || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) { var g=$('ho-metal'); if(g){var a=g.querySelector('animateTransform');if(a)a.parentNode.removeChild(a);} }
    Player.init({ buffering: handleBuffering, error: handleError, ended: onEnded, stall: handleStall, progress: handleProgress });
    Player.setAspect(S.get('aspect'));
    Player.setProfile(S.get('buffer'));
    Player.setEngine(S.get('engine'));
    Store.purgeExpired();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    try {
        if (window.webapis && window.webapis.network && window.webapis.network.addNetworkStateChangeListener) {
            window.webapis.network.addNetworkStateChangeListener(function (val) {
                if (val === window.webapis.network.NetworkState.GATEWAY_CONNECTED) {
                    onOnline();
                } else if (val === window.webapis.network.NetworkState.GATEWAY_DISCONNECTED) {
                    onOffline();
                }
            });
        }
    } catch (eNet) { }
    document.addEventListener('visibilitychange', onVisibility);
    $('info-logo').onerror = function () {
        if (this.getAttribute('src') !== PH_LOGO) this.setAttribute('src', PH_LOGO);
    };
    registerKeys();
    // Foxxum: no phone relay or LAN scanning.

    $('search').setAttribute('readonly','readonly'); $('search').onclick=hoBrowsePad; $('search').addEventListener('input', function () {
        if (state.screen === 'browse' && state.ctx) setQuery(this.value);
    });
    document.addEventListener('keydown', onKey);

    var lastId = null;
    try { lastId = localStorage.getItem(LAST_KEY); } catch (e) { }
    var last = state.sources.filter(function (s) { return s.id === lastId; })[0];

    if (S.get('autoOpenLast') && last) {
        openSource(last);

    } else {
        showScreen('home');
        renderHome();
    }
    state.ho227Started=true;
    ho227FinishStartup();
}


function ho227FinishStartup() {
    var ended=false;
    function finish(){if(ended)return;ended=true;hideSplash();
        if(!S.get("identityChosen")){setTimeout(hoRC2ChooseIdentity,610);return;}
        offerFirstPlaylist();
    }
    window.ho227StartSplash(finish);
}


var savedSources = readJSON(SOURCES_KEY, null);
if (Array.isArray(savedSources)) {
    init(savedSources);
} else {
    Store.get(HOBrand.mirror(SOURCES_KEY)).then(function (sources) {
        if (Array.isArray(sources)) writeLocal(SOURCES_KEY, sources);
        init(Array.isArray(sources) ? sources : []);
    });
}
