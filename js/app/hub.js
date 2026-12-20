/* HOiptvplayer — Source hub (Live / Movies / Series / Favorites) and source switcher. */
'use strict';

function openSource(src, authorized) {
    var last = state.source ? state.source.id : localStorage.getItem(LAST_KEY);
    if (!authorized && last && last !== src.id && S.get("parental")) { guardPin(function(){openSource(src,true);}); return; }
    if (state.bg && state.bg.srcId !== src.id) stopBg();
    if(!state.source||state.source.id!==src.id)state.unlocked={};
    state.source = src;
    state.favorites = readJSON(FAV_KEY, {});
    state.pos = readJSON(POS_KEY, {});
    state.hist = readJSON(HIST_KEY, {});
    state.recent = readJSON(RECENT_KEY, {}) || {};
    state.hidden = readJSON(HID_KEY, {}) || {};
    migrateFavs(src);
    state.ctx = null;
    state.stack = [];
    state.hi = 0;
    try { localStorage.setItem(LAST_KEY, src.id); } catch (e) { }
    if (src.type === 'stalker') Stalker.login(src).catch(function () { });
    showScreen('hub');
    renderHub();
    warm(src);
}

function renderHub() {
    var s = state.source;
    $('hub-title').textContent = s ? s.name : hoL('لا يوجد مصدر','No source');
    $('hub-type').textContent = s ? TYPE_LABEL[s.type] : ''; 
    hubAccount(s);
    var counts = s ? readJSON(COUNT_KEY + s.id, {}) : {};
    var html = '';
    var pk = Icons.resolve('', S.get('theme'));
    HUB.forEach(function (k) {
        var m = KIND_META[k];
        var n = k === 'favs' ? favItems(s).length : k === 'cont' ? histItems(s).length : counts[k];
        var art = k === 'settings' ? '<div class="art svgart"><svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5"><circle cx="50" cy="50" r="18"/><path d="M50 10v15M50 75v15M10 50h15M75 50h15M22 22l11 11M67 67l11 11M22 78l11-11M67 33l11-11"/><circle cx="50" cy="50" r="32"/></svg></div>' : k === 'sources' ? '<div class="art svgart"><svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><rect x="12" y="10" width="76" height="21" rx="5"/><rect x="12" y="40" width="76" height="21" rx="5"/><rect x="12" y="70" width="76" height="21" rx="5"/><path d="M24 20h4m15 0h32M24 50h4m15 0h32M24 80h4m15 0h32"/></svg></div>' : k === "youtube" ? '<div class="art svgart">'+ho226YoutubeIcon()+'</div>' : (/^(live|vod|series|quran|radio)$/.test(k)) ? '<div class="art svgart">' + Icons.category(k) + '</div>' : pk === 'classic'
            ? '<img class="art" src="images/tiles/' + S.get('theme') + '-' + (k === 'cont' ? 'vod' : k) + '.png" onerror="this.onerror=null;this.src=\'' + m.art + '\'" alt="">'
            : '<div class="art svgart">' + Icons.svg(pk, k) + '</div>';
        html += '<li class="tile t-' + k + '">' + art + '<div>' +
            '<div class="tname">' + esc(k==='sources'?(S.get('identity')==='modern'?hoL('قائمة المصادر','Source Menu'):hoL('قائمة المصادر','Source Menu')):k==='settings'?hoL('الإعدادات','Settings'):t(m.title)) + '</div>' +
            '<div class="tcount">' + esc(k==='settings'?hoL('تخصيص التطبيق','Customize app'):k==='sources'?ho227Updated(s):k==='quran'?hoL('تلاوة ومصحف','Recite & Read'):k==='radio'?hoL('إذاعات مباشرة','Live Radio'):k==='youtube'?hoL('فيديو','Video'):n===undefined?t('Press OK to load'):countLabel(k,n)) + '</div></div></li>';
    });
    $('hub').classList.remove('ho224-frame-ready');
    $('hub-list').innerHTML = html;
    state.hi=clamp(state.hi,0,HUB.length-1);setCursor($('hub-list'), state.hi);
    hubSwitchCursor();
}

function hubAccount(s) {
    var el = $('hub-exp');
    if (!el) return;
    el.textContent = '';
    if (!s || s.type !== 'xtream') return;
    Xtream.login(s).then(function (info) {
        if (state.screen !== 'hub' || !state.source || state.source.id !== s.id) return;
        var ui = (info && info.user_info) || {};
        var parts = [];
        if (/^\d+$/.test(String(ui.exp_date || ''))) parts.push(t('Expires') + ' ' + pad2date(ui.exp_date));
        var max = parseInt(ui.max_connections, 10);
        if (max > 0) parts.push(t('Connections') + ' ' + (parseInt(ui.active_cons, 10) || 0) + '/' + max);
        el.textContent = parts.join('  ·  ');
    }, function () { });
}

function hubSwitchCursor(){ho224MoveHubFrame();}

function daysLeft(sec) {
    return Math.ceil((parseInt(sec, 10) * 1000 - Date.now()) / 86400000);
}

function acctRows(src, info) {
    var rows = [];
    var counts = readJSON(COUNT_KEY + src.id, {});
    rows.push([t('Type'), TYPE_NAME[src.type], '']);
    rows.push([t('Server'), hostOf(src), '']);
    if (info) {
        var ui = info.user_info || {};
        var si = info.server_info || {};
        var st = String(ui.status || '');
        var okSt = st === 'Active';
        rows.push([t('Status'), st ? t(st) : '-', okSt ? 'ok' : 'bad']);
        if (/^\d+$/.test(String(ui.exp_date || '')) && parseInt(ui.exp_date, 10) > 0) {
            var d = daysLeft(ui.exp_date);
            var left = d < 0 ? t('Expired') : d === 0 ? t('Expires today') : t('{n} days left', { n: d });
            rows.push([t('Expires'), pad2date(ui.exp_date) + '   ·   ' + left, d < 0 ? 'bad' : d <= 14 ? 'warn' : 'ok']);
        } else {
            rows.push([t('Expires'), t('Unlimited'), 'ok']);
        }
        if (/^\d+$/.test(String(ui.created_at || ''))) rows.push([t('Created'), pad2date(ui.created_at), '']);
        rows.push([t('Trial'), String(ui.is_trial) === '1' ? t('Yes') : t('No'), '']);
        var max = parseInt(ui.max_connections, 10);
        var act = parseInt(ui.active_cons, 10) || 0;
        if (max > 0) rows.push([t('Connections'), act + ' / ' + max, act >= max ? 'warn' : '']);
        if (ui.username) rows.push([t('Username'), '••••••', '']);
        if (si.timezone) rows.push([t('Time zone'), String(si.timezone), '']);
    }
    var lib = [];
    KINDS.forEach(function (k) { if (counts[k] !== undefined) lib.push(countLabel(k, counts[k])); });
    if (lib.length) rows.push([t('Library'), lib.join('   ·   '), '']);
    return rows;
}

function paintAcct(src, rows, msg) {
    $('acct-title').textContent = t('Account info');
    $('acct-sub').textContent = src.name;
    var html = '';
    if (msg) html = '<li class="msg">' + esc(msg) + '</li>';
    else rows.forEach(function (r) {
        html += '<li><span class="ak">' + esc(r[0]) + '</span><span class="av2 ' + r[2] + '">' + esc(r[1]) + '</span></li>';
    });
    $('acct-list').innerHTML = html;
    $('acct-hint').textContent = t('Press OK or BACK to close');
    $('acct').classList.remove('hidden');
}

function openAccount(src) {
    src = src || state.source;
    if (!src) return;
    state.acct = true;
    var tok = state.acctTok = (state.acctTok || 0) + 1;
    if (src.type !== 'xtream') { paintAcct(src, acctRows(src, null)); return; }
    paintAcct(src, null, t('Loading…'));
    Xtream.account(src).then(function (info) {
        if (state.acct && state.acctTok === tok) paintAcct(src, acctRows(src, info));
    }, function (err) {
        if (state.acct && state.acctTok === tok) paintAcct(src, null, errText(err));
    });
}

function closeAcct() {
    state.acct = false;
    state.acctTok = (state.acctTok || 0) + 1;
    var el = $('acct');
    if (el) el.classList.add('hidden');
}

function openManage(src) {
    src=src||state.source||null;
    if(state.screen==='hub'){state.hi=HUB.indexOf('sources');setCursor($('hub-list'),state.hi);hubSwitchCursor();}
    var acts=[];
    function add(label,fn){acts.push([label,fn]);}
    add(t('Settings'),function(){openSettings();});
    add(t('Switch source'),function(){if(state.sources.length)openSwitcher();else openForm(null);});
    add(hoL('تحديث القائمة','Refresh List'),function(){ho227Refresh(src);});
    add(t('Account info'),function(){if(src)openAccount(src);else toast(t('No source selected'));});
    add(t('Add source'),function(){openForm(null);});
    add(t('Add from phone'), function () { openForm(null); openQr(); });
    add(hoL('إضافة مصدر تجريبي','Add demo source'),function(){var base=location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');var d={id:'foxxum-demo-010',type:'m3u',name:'HO Playback Demo',url:base+'demo.m3u',format:'ts',user:'',pass:''};if(!state.sources.some(function(x){return x.id===d.id;})){state.sources.push(d);writeJSON(SOURCES_KEY,state.sources);}openSource(d);});
    add(hoL('مصدر اختبار المشغلات','Engine test source'),function(){var base=location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');var d={id:'foxxum-demo-021',type:'m3u',name:'HO Engine Test 021',url:base+'engine-test.m3u',format:'ts',user:'',pass:''};if(!state.sources.some(function(x){return x.id===d.id;})){state.sources.push(d);writeJSON(SOURCES_KEY,state.sources);}openSource(d);});
    add(t('Edit source'),function(){if(src)openForm(src);else toast(t('No source selected'));});
    add(t('Remove source'),function(){if(!src){toast(t('No source selected'));return;}showModal({title:'Remove this source?',name:src.name,opts:[['Remove',''],['Cancel','']],initialIndex:1,onPick:function(i){if(i===0)deleteSource(src);}});});
    showModal({title:'Sources menu',name:src?hoL('المصدر الحالي: ','Current source: ')+src.name:hoL('لا يوجد مصدر نشط','No active source'),sidebar:true,opts:acts.map(function(a){return [a[0],''];}),onPick:function(i){if(acts[i])acts[i][1]();}});
}
function openSwitcher() {
    var list=state.sources.slice();if(!list.length){openForm(null);return;}
    var cur=state.source?state.source.id:null,ci=0;
    var opts=list.map(function(s,i){if(s.id===cur)ci=i;return [(s.id===cur?'✓ ':'')+s.name,''];});
    showModal({title:'Switch source',name:hoL('اختر المصدر','Choose source'),sidebar:true,initialIndex:ci,opts:opts,onPick:function(i){var s=list[i];if(s&&(!state.source||s.id!==state.source.id))openSource(s);}});
}
function onHubKey(k) {
    switch(k){
      case KEY.GREEN:openManage(state.source);break;
      case KEY.LEFT:case KEY.RIGHT:
       var delta=(k===KEY.RIGHT?1:-1)*(S.get('identity')!=='modern'&&I18n.isRtl()?-1:1);if(S.get('identity')==='modern'){var base=state.hi<5?0:5, len=base?HUB.length-5:5;state.hi=base+wrapIndex(state.hi-base+delta,len);}else state.hi=wrapIndex(state.hi+delta,HUB.length);setCursor($('hub-list'),state.hi);hubSwitchCursor();break;
      case KEY.UP:case KEY.DOWN:if(S.get('identity')==='modern'&&((k===KEY.DOWN&&state.hi<5)||(k===KEY.UP&&state.hi>=5))){state.hi=state.hi<5?5:Math.min(4,state.hoRC2Main||0);setCursor($('hub-list'),state.hi);hubSwitchCursor();}break;
      case KEY.ENTER:openKind(HUB[state.hi]);break;
      case KEY.YELLOW:openSettings();break;
      case KEY.BLUE:openAccount(state.source);break;
      case KEY.RED:ho227Refresh(state.source);break;
      case KEY.BACK:case KEY.BACK_ALT:confirmAppExit();break;
      case KEY.EXIT:exitApp();break;
    }
}
function ho224MoveHubFrame(){if(S.get('identity')==='modern'&&state.hi<5)state.hoRC2Main=state.hi;var hub=$('hub');if(hub)hub.classList.remove('ho224-frame-ready');}

$('hub-list').addEventListener('click',function(e){if($('splash')&&!$('splash').classList.contains('out')||state.modal||state.screen!=='hub')return;var n=e.target;while(n&&n.parentNode!==$('hub-list'))n=n.parentNode;if(n&&n.parentNode===$('hub-list')){state.hi=Array.prototype.indexOf.call($('hub-list').children,n);setCursor($('hub-list'),state.hi);onHubKey(KEY.ENTER);}});
