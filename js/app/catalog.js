/* HOiptvplayer — Catalog cache and background warm-up. */
'use strict';

function clearCache(id) {
    KINDS.forEach(function (k) { delete state.catCache[id + ':' + k]; });
    Catalog.forget(id);
    try { localStorage.removeItem(COUNT_KEY + id); } catch (e) { }
}

function remember(src, kind, items) {
    state.catCache[src.id + ':' + kind] = items;
    var counts = readJSON(COUNT_KEY + src.id, {});
    counts[kind] = items.length;
    writeJSON(COUNT_KEY + src.id, counts);
    if(typeof ho227Refreshing!=='undefined'&&!ho227Refreshing[src.id]){var stamps=KINDS.map(function(k){return Catalog.age(src,k);});if(stamps.every(function(n){return n>0;})){var complete=Math.min.apply(Math,stamps),key='ho227.updated:'+src.id;if(complete>Number(readJSON(key,0)))writeJSON(key,complete);}}
}

Catalog.listen(remember);

function staleCheck(src, kind, at) {
    if (!S.get('bgRefresh') || !at || (typeof ho227Refreshing!=='undefined'&&ho227Refreshing[src.id])) return;
    if (state.screen === 'player') return;
    if (Date.now() - at < S.get('cacheHours') * 3600000) return;
    var key = src.id + ':' + kind;
    if (state.refresh[key]) return;
    state.refresh[key] = setTimeout(function () {
        if(ho227Refreshing[src.id]||state.source!==src||state.screen!=='hub'){delete state.refresh[key];return;}
        PROVIDERS[src.type].catalog(src, kind, { force: true }).then(function () {
            delete state.refresh[key];
            if (state.screen === 'hub' && state.source && state.source.id === src.id) renderHub();
        }, function () { delete state.refresh[key]; });
    }, 5000);
}

function getCatalog(src, kind, force) {
    var key = src.id + ':' + kind;
    if (!force && state.catCache[key]) return Promise.resolve(state.catCache[key]);
    if (!force && state.pend[key]) return state.pend[key];
    var p = PROVIDERS[src.type].catalog(src, kind, { force: !!force }).then(function (items) {
        state.catCache[key] = items;
        staleCheck(src, kind, Catalog.age(src, kind));
        return items;
    });
    state.pend[key] = p;
    function done() { if (state.pend[key] === p) delete state.pend[key]; }
    p.then(done, done);
    return p;
}

function warm(src) {
    setTimeout(function () {
        if (document.hidden || state.source !== src || state.screen === 'player') return;
        var key = src.id + ':live';
        if (state.catCache[key] || state.pend[key]) return;
        Catalog.peek(src, 'live').then(function (items) {
            if (!items || state.catCache[key]) return;
            state.catCache[key] = items;
            staleCheck(src, 'live', Catalog.age(src, 'live'));
        });
    }, 600);
}

/* Manual refresh: stage all three libraries before publishing any of them. */
var ho227Refreshing={};
function ho227Updated(src){
 if(!src)return hoL('لا يوجد مصدر','No source');
 var ts=Number(readJSON('ho227.updated:'+src.id,0));
 if(!ts)return hoL('لم يتم تحديث القائمة بالكامل','Not refreshed');
 var d=new Date(ts);return hoL('آخر تحديث: ','Updated: ')+pad2date(ts/1000)+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
}
function ho227Refresh(src){
 if(!src){toast(hoL('اختر مصدرًا أولًا','Select a source first'));return Promise.resolve(false);}
 if(ho227Refreshing[src.id]){toast(hoL('جاري التحديث','Refreshing…'));return ho227Refreshing[src.id];}
 if(KINDS.some(function(k){return state.pend[src.id+':'+k]||Catalog.pending(src,k);})) {toast(hoL('انتظر انتهاء التحميل الحالي','Wait for the current load'),true);return Promise.resolve(false);}
 toast(hoL('جاري تحديث القائمة','Refreshing list…'));
 var p=Promise.resolve().then(function(){
    if(src.type==='m3u')return M3U.refreshAll(src);
    var staged={};return KINDS.reduce(function(chain,k){return chain.then(function(){return PROVIDERS[src.type].catalog(src,k,{force:true,stage:true}).then(function(items){staged[k]=items;});});},Promise.resolve()).then(function(){return staged;});
 }).then(function(staged){
    if(!state.sources.some(function(s){return s===src;}))throw new Error('Source changed');
    if(KINDS.some(function(k){return !Array.isArray(staged[k]);}))throw new Error('Incomplete refresh');
    return Promise.all(KINDS.map(function(k){return Catalog.put(src,k,staged[k]);}));
 }).then(function(){writeJSON('ho227.updated:'+src.id,Date.now());if(state.screen==='hub'&&state.source===src)renderHub();toast(hoL('تم تحديث القائمة','List refreshed'));return true;},function(){toast(hoL('تعذر التحديث — تم الاحتفاظ بالقائمة السابقة','Refresh failed — previous list kept'),true);return false;});
 ho227Refreshing[src.id]=p;p.then(function(){delete ho227Refreshing[src.id];},function(){delete ho227Refreshing[src.id];});return p;
}
