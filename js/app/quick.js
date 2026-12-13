/* HOiptvplayer — Quick menu: one panel that opens from any screen and reaches every common action, including Settings. */
'use strict';

function quickShow(title, entries, start) {
    state.quick = { title: title, entries: entries, i: start || 0 };
    if (state.chOpen) closeChanList();
    if (state.gOpen) closeGuide();
    renderQuick();
    $('quick').classList.remove('hidden');
    armQuick();
}

function armQuick() {
    clearTimeout(state.quickTimer);
    state.quickTimer = setTimeout(closeQuick, 15000);
}

function closeQuick() {
    clearTimeout(state.quickTimer);
    state.quick = null;
    var q = $('quick');
    if (q) q.classList.add('hidden');
    // Buffer / engine changed in Playback settings: apply them however the menu closed (BACK, timeout, OK).
    if (state.quickDirty) {
        state.quickDirty = false;
        try { reapplyStream(); } catch (e) { }
    }
}

function renderQuick() {
    var q = state.quick;
    if (!q) return;
    $('quick-title').textContent = t(q.title);
    var html = '';
    q.entries.forEach(function (e, i) {
        html += '<li class="' + (i === q.i ? 'cursor' : '') + '"><span class="qi">' + (e.ic || '•') + '</span><span class="qt">' + esc(typeof e.label === 'function' ? e.label() : t(e.label)) + '</span>' + (e.stay ? '<span class="qa">◀▶</span>' : '') + '</li>';
    });
    $('quick-ul').innerHTML = html;
    var ul=$('quick-ul'), row=ul.children[q.i]; if(row){if(row.offsetTop<ul.scrollTop)ul.scrollTop=row.offsetTop;else if(row.offsetTop+row.offsetHeight>ul.scrollTop+ul.clientHeight)ul.scrollTop=row.offsetTop+row.offsetHeight-ul.clientHeight;}
}

function onQuickKey(k) {
    var q = state.quick;
    if (!q) return;
    armQuick();
    var n = q.entries.length;
    switch (k) {
        case KEY.UP: q.i = (q.i - 1 + n) % n; renderQuick(); break;
        case KEY.DOWN: q.i = (q.i + 1) % n; renderQuick(); break;
        case KEY.LEFT: case KEY.RIGHT:
            if (q.entries[q.i].stay) { q.entries[q.i].fn(k === KEY.LEFT ? -1 : 1); renderQuick(); }
            else if (k === KEY.LEFT) closeQuick();
            break;
        case KEY.ENTER:
            var e = q.entries[q.i];
            if (e.stay) { e.fn(1); renderQuick(); break; }
            var title = q.title;
            closeQuick();
            e.fn(1);
            break;
        case KEY.BACK: case KEY.BACK_ALT: case KEY.STOP: case KEY.INFO: closeQuick(); break;
        case KEY.EXIT: exitApp(); break;
    }
}

function setDef(key) {
    var defs = settingDefs();
    for (var i = 0; i < defs.length; i++) if (defs[i].k === key) return defs[i];
    return null;
}

function setLabel(d) {
    var cv = settingValue(d);
    var label = '';
    d.o.forEach(function (o) { if (o[0] === cv) label = d.raw ? o[1] : t(o[1], { n: o[0] }); });
    return label;
}

// Entry that cycles a setting in place (◀ ▶ or OK) and shows the current value.
function cycleEntry(key, ic, after) {
    return {
        ic: ic, stay: true,
        label: function () { var d = setDef(key); return t(d.n) + ':  ' + (d.t === 'toggle' ? t(settingValue(d) ? 'On' : 'Off') : setLabel(d)); },
        fn: function (delta) {
            var d = setDef(key);
            var cv = settingValue(d);
            if (d.t === 'toggle') { applySetting(d.k, !cv); if (after) after(d); return; }
            var idx = 0;
            d.o.forEach(function (o, i) { if (o[0] === cv) idx = i; });
            idx = (idx + delta + d.o.length) % d.o.length;
            applySetting(d.k, d.o[idx][0]);
            if (after) after(d);
        }
    };
}

function reapplyStream() {
    if (state.screen !== 'player' || !state.list.length) return;
    try { savePos(); } catch (e) { }
    var it = curItem();
    var at = isVod(it) ? Player.position() : 0;
    tune(state.idx, true);
    if (isVod(it) && at > 0) state.resumeAt = at;
}

function openAllSettings() {
    if (state.screen === 'player') closePlayer();
    stopBg();
    openSettings();
}

function openPlayerSettings() {
    var it = curItem();
    var live = !isVod(it);
    var entries = [
        cycleEntry('aspect', '▭', function (d) { Player.setAspect(S.get('aspect')); }),
        cycleEntry('buffer', '⏱', function () { state.quickDirty = true; }),
        cycleEntry('engine', '⚙', function () { state.quickDirty = true; }),
        cycleEntry('infoTimeout', 'ℹ'),
        cycleEntry('retryLimit', '↻')
    ];
    if (!live) entries.push(cycleEntry('seekStep', '⇉'));
    entries = entries.concat([
        cycleEntry('keepAwake', '☀'),
        cycleEntry('diag', '⌗')
    ]);
    entries.push(cycleEntry('smartMemory','▤'));
    entries.push({ic:'⌗',label:function(){return Player.smartDiagnostic();},fn:function(){toast(Player.smartDiagnostic());}});
    entries.push({ic:'↻',label:function(){return trl('مسح ذاكرة هذا المحتوى','Forget this content');},fn:function(){Player.forgetSmart();toast(trl('تم المسح','Cleared'));}});
    entries.push({ ic: '←', label: 'Back', fn: function () { if (state.quickDirty) { state.quickDirty = false; reapplyStream(); } openQuick(); } });
    quickShow('Playback settings', entries, 0);
}

function playerQuickEntries() {
    var it = curItem();
    var live = !isVod(it);
    var e = [{ic:'⚙',label:function(){return trl('اختيار المشغل','Choose player')+' · '+hoRC3EngineLabel(Player.engine());},fn:hoRC3OpenEngine},
        {ic:'↻',label:function(){return trl('إصلاح الصوت','Fix audio');},fn:hoRC3Repair},
        {ic:'✓',label:function(){return trl('تأكيد الصوت وحفظ المشغل','Confirm audio and save player');},fn:hoRC3Confirm}];
    if (live) e.push({ ic: '☰', label: 'Channel list', fn: function () { openChanList(); } });
    e.push({ ic: 'ℹ', label: 'Info', fn: function () { showInfo(); } });
    e.push({ ic: '★', label: function () { return t(state.favorites[curItem().key] ? 'Remove from favorites' : 'Add to favorites'); }, fn: function () { toggleFav(curItem()); } });
    if (live) e.push({ ic: '⇄', label: 'Last channel', fn: function () { lastChannel(); } });
    if (live && state.source && state.source.type === 'xtream') e.push({ ic: '▤', label: 'Program guide', fn: function () { openGuide(); } });
    e.push({ ic: '♫', label: 'Audio / Subtitles', fn: function () { openTracks(); } });

    e.push(cycleEntry('aspect', '▭', function () { Player.setAspect(S.get('aspect')); }));
    if (!live) {
        var SPEEDS = [0.75, 1, 1.25, 1.5, 2];
        e.push({
            ic: '⏩', stay: true,
            label: function () { return trl('سرعة التشغيل', 'Playback speed') + ':  ' + state.playSpeed + 'x'; },
            fn: function (d) {
                var i = SPEEDS.indexOf(state.playSpeed);
                if (i < 0) i = 1;
                var nv = SPEEDS[(i + (d < 0 ? -1 : 1) + SPEEDS.length) % SPEEDS.length];
                if (Player.setSpeed(nv)) state.playSpeed = nv;
                else toast(trl('السرعة غير متاحة في مشغّل Samsung AVPlay — غيّر المشغّل إلى HTML5 من الإعدادات', 'Speed is not available on Samsung AVPlay. Switch Player engine to HTML5 in Settings'), true);
            }
        });
        if (Player.tracks('TEXT').length) {
            e.push({
                ic: '⇆', stay: true,
                label: function () { var s = Math.round(state.subDelay / 10) / 100; return trl('تأخير الترجمة', 'Subtitle delay') + ':  ' + (s > 0 ? '+' : '') + s + 's'; },
                fn: function (d) {
                    var nv = Math.max(-15000, Math.min(15000, state.subDelay + (d < 0 ? -250 : 250)));
                    if (Player.setSubDelay(nv)) state.subDelay = nv;
                    else toast(trl('تعذّر ضبط تزامن الترجمة', 'Could not adjust subtitle sync'), true);
                }
            });
            var SIZES = [0, 30, 42, 56];
            var SNAMES = [['افتراضي', 'Default'], ['صغير', 'Small'], ['متوسط', 'Medium'], ['كبير', 'Large']];
            e.push({
                ic: 'A', stay: true,
                label: function () { var i = SIZES.indexOf(readJSON(SUBSIZE_KEY, 0) || 0); if (i < 0) i = 0; return trl('حجم الترجمة', 'Subtitle size') + ':  ' + trl(SNAMES[i][0], SNAMES[i][1]); },
                fn: function (d) {
                    var i = SIZES.indexOf(readJSON(SUBSIZE_KEY, 0) || 0);
                    if (i < 0) i = 0;
                    i = (i + (d < 0 ? -1 : 1) + SIZES.length) % SIZES.length;
                    writeJSON(SUBSIZE_KEY, SIZES[i]);
                    if (!Player.setSubSize(SIZES[i])) toast(trl('حجم الترجمة يعمل مع مشغّل HTML5 فقط', 'Subtitle size works with the HTML5 engine only'), true);
                }
            });
        }
    }
    e.push({
        ic: '☾', stay: true,
        label: function () { return t('Sleep timer') + ':  ' + (state.sleepMin ? t('{n} min', { n: state.sleepMin }) : t('Off')); },
        fn: function (d) {
            var i = SLEEP_STEPS.indexOf(state.sleepMin);
            setSleep(SLEEP_STEPS[(i + (d < 0 ? -1 : 1) + SLEEP_STEPS.length) % SLEEP_STEPS.length]);
        }
    });
    e.push({ ic: '⚙', label: 'Playback settings', fn: function () { openPlayerSettings(); } });
    e.push({ ic: '⚒', label: 'All settings', fn: function () { openAllSettings(); } });
    return e;
}

function browseQuickEntries() {
    var ctx = state.ctx;
    var e = [];
    e.push({ ic: '⚒', label: 'Settings', fn: function () { openAllSettings(); } });
    e.push({ ic: '☰', label: 'Sources menu', fn: function () { openManage(state.source); } });
    e.push({ ic: '⌕', label: 'Search', fn: function () { if (ctx) $('search').focus(); } });
    if(ctx && ctx.kind==='live'){e.push({ic:'↕',label:I18n.isRtl()?'إخفاء / نقل':'Hide / Move',fn:function(){if(ctx.query){setQuery('');renderBrowse();}else if(ctx.focus==='groups'||(ctx.groups[ctx.gi]&&ctx.groups[ctx.gi].restore))toggleHideGroup();else startMoveFav();}});}
    var cur = ctx && visibleList(ctx)[ctx.ci];
    if (cur && ctx.focus === 'items') {
        e.push({ ic: '★', label: function () { return t(state.favorites[cur.key] ? 'Remove from favorites' : 'Add to favorites'); }, fn: function () { toggleFav(cur); } });
    }
    if (ctx && ctx.kind !== 'favs' && ctx.kind !== 'cont') e.push({ ic: '↻', label: 'Refresh', fn: function () { loadCtx(ctx, true); } });
    e.push({ ic: '⌂', label: 'Main menu', fn: function () { goHub(); } });
    return e;
}

function openQuick() {
    if (state.quick) { closeQuick(); return; }
    var sc = state.screen;
    if (sc === 'player') { if (state.list.length) quickShow('Quick menu', playerQuickEntries(), 0); return; }
    if (sc === 'browse' && state.ctx) { quickShow('Quick menu', browseQuickEntries(), 0); return; }
    if (sc === 'hub' || sc === 'home') openSettings();
}

function hoRC3EngineLabel(name){return ({avplay:'Samsung AVPlay',native:'HTML5',hls:'Hls.js',mpegts:'mpegts.js',dash:'dash.js'})[name]||'—';}
function hoRC3BeforeSwitch(){clearTimeout(state.retryTimer);state.quiet=false;state.retries=0;state.wdPos=-1;state.wdMoved=false;state.wdAt=Date.now();state.paused=false;setPauseUI(false,true);}
function hoRC3OpenEngine(){
 var item=curItem(), choices=Player.availableEngines(), current=Player.engine();
 if(!choices.length){toast(trl('انتظر بدء الاتصال','Wait for stream connection'));return;}
 clearTimeout(state.infoTimer);
 showModal({title:trl('اختيار المشغل','Choose player'),name:Player.smartDiagnostic(),sidebar:true,initialIndex:Math.max(0,choices.indexOf(current)),opts:choices.map(function(n){return [(n===current?'● ':'')+hoRC3EngineLabel(n),''];}),onPick:function(i){if(state.screen!=='player'||curItem()!==item)return;if(choices[i]!==Player.engine())hoRC3BeforeSwitch();var n=Player.chooseEngine(choices[i]);toast(n?hoRC3EngineLabel(n):trl('المشغل غير متاح','Engine unavailable'));showInfo();}});
}
function hoRC3Repair(){var tracks=Player.tracks('AUDIO'),current=tracks.filter(function(x){return x.selected;})[0];var id=state.streamToken; if(state.hoRC3RepairToken!==id){state.hoRC3RepairToken=id;state.hoRC3TriedTracks={};}var tried=state.hoRC3TriedTracks;var key=Player.engine()+':';if(current)tried[key+current.index]=true;var alt=tracks.filter(function(x){return !tried[key+x.index]&&!x.selected;})[0];if(alt){tried[key+alt.index]=true;if(Player.selectTrack('AUDIO',alt.index)){Player.forgetSmart(true);toast(trl('تمت تجربة مسار صوتي آخر','Trying another audio track'));return;}}hoRC3BeforeSwitch();var n=Player.switchEngine();toast(n?hoRC3EngineLabel(n):trl('لا يوجد بديل متاح','No alternative available'),!n);showInfo();}
function hoRC3Confirm(){toast(state.healthy&&Player.confirmSmart()?trl('تم حفظ المشغل بعد تأكيد الصوت','Audible player saved'):trl('التشغيل غير جاهز أو الذاكرة معطلة','Playback not ready or memory disabled'));}
