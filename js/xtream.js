var Xtream = (function () {
    'use strict';

    var bases = {};

    function base(src) {
        var v = Validate.server(src.url);
        var b = v.ok ? v.value : String(src.url || '').trim().replace(/\/+$/, '');
        if (src.id) bases[src.id] = b;
        return b;
    }

    function problem(src) {
        var r = Validate.server(src && src.url);
        if (!r.ok) return r.error;
        r = Validate.user(src.user);
        if (!r.ok) return r.error;
        r = Validate.pass(src.pass);
        if (!r.ok) return r.error;
        return '';
    }

    function api(src, action, extra) {
        var u = base(src) + '/player_api.php?username=' + encodeURIComponent(Validate.clean(src.user)) +
                '&password=' + encodeURIComponent(String(src.pass == null ? '' : src.pass).trim());
        if (action) u += '&action=' + action;
        if (extra) u += '&' + extra;
        return u;
    }

    function asArray(x) {
        return Array.isArray(x) ? x : [];
    }

    function login(src) {
        var bad = problem(src);
        if (bad) return Promise.reject(new Error(bad));
        return Net.json(api(src), null, { timeout: 12000, retries: 1, ttl: 120000, prio: true }).then(function (info) {
            if (!info || typeof info !== 'object' || Array.isArray(info)) throw new Error('Invalid response from server');
            var ui = info.user_info;
            if (!ui || typeof ui !== 'object') throw new Error('Invalid response from server');
            if (String(ui.auth) !== '1') throw new Error('Invalid username or password');
            if (ui.status && ui.status !== 'Active') throw new Error('Account status: ' + ui.status);
            var exp = parseInt(ui.exp_date, 10);
            if (exp > 0 && exp * 1000 < Date.now()) throw new Error('Account expired');
            return info;
        });
    }

    // Raw account details for the Account screen. Unlike login(), it does not reject expired or disabled accounts.
    function account(src) {
        var bad = problem(src);
        if (bad) return Promise.reject(new Error(bad));
        return Net.json(api(src), null, { timeout: 12000, retries: 1, ttl: 120000, prio: true }).then(function (info) {
            if (!info || typeof info !== 'object' || Array.isArray(info) || !info.user_info || typeof info.user_info !== 'object') throw new Error('Invalid response from server');
            return info;
        });
    }

    var CATS = {
        live: ['get_live_categories', 'get_live_streams'],
        vod: ['get_vod_categories', 'get_vod_streams'],
        series: ['get_series_categories', 'get_series']
    };

    function catalog(src, kind, opts) {
        var bad = problem(src);
        if (bad) return Promise.reject(new Error(bad));
        return Catalog.get(src, kind, function () { return remote(src, kind); }, opts);
    }

    function remote(src, kind) {
        var a = CATS[kind];
        var bad = problem(src);
        if (bad) return Promise.reject(new Error(bad));
        // Log in first: a wrong password or expired account must not trigger the huge channel/movie downloads.
        return login(src).then(function () {
            var cats = Net.json(api(src, a[0]), null, { timeout: 15000, retries: 1, scope: 'cat', prio: true }).catch(function (e) {
                if (e && e.aborted) throw e;
                return [];
            });
            var data = Net.text(api(src, a[1]), null, { timeout: 180000, retries: 1, scope: 'cat', prio: true });
            data.catch(function () { });
            cats.catch(function () { });
            return Promise.all([cats, data]);
        }).then(function (res) {
            var map = {};
            asArray(res[0]).forEach(function (c) { map[c.category_id] = c.category_name; });
            return Net.work('xt', [res[1], kind, map], 'cat');
        }).then(function (r) {
            return r.items || [];
        });
    }

    // Provider episode metadata varies: season arrays, keyed objects and flat arrays.
    function episodeList(d, serie) {
        var seasons = d && d.episodes || {}, eps = [], seen = Object.create(null);
        function positive(v, fallback) { var n = parseInt(v, 10); return n > 0 ? n : fallback; }
        function add(e, sn, j, key) {
            if (!e || typeof e !== 'object') return;
            var info = e.info && typeof e.info === 'object' ? e.info : {};
            var id = e.id != null && String(e.id).trim() ? e.id : e.stream_id != null ? e.stream_id : e.episode_id != null ? e.episode_id : key;
            if (id == null || !/^[A-Za-z0-9_-]+$/.test(String(id)) || String(id) === 'undefined' || String(id) === 'null') return;
            id = String(id);
            if (seen[id]) return;
            seen[id] = true;
            var season = positive(e.season, positive(e.season_number, sn));
            var num = positive(e.episode_num, positive(e.episode_number, j + 1));
            var rawExt = e.container_extension || info.container_extension || e.extension || info.extension || '';
            var direct = e.direct_source || info.direct_source || '';
            // A provider-supplied direct URL can also identify the container.
            var match = typeof direct === 'string' && /\.([a-z0-9]{1,10})(?:[?#]|$)/i.exec(direct);
            eps.push({ id:id, name:e.title || e.name || ('Episode ' + num), group:'Season ' + season,
                season:season, num:num, logo:info.movie_image || serie.logo || '', kind:'ep',
                ext:vodExtension(rawExt || (match && match[1])), directSource:typeof direct === 'string' ? direct : '',
                seriesId:String(serie.id), plot:info.plot || '' });
        }
        function episodeLike(e) { return e && typeof e === 'object' && !Array.isArray(e) && (e.id != null || e.stream_id != null || e.episode_id != null || e.episode_num != null || e.episode_number != null || e.container_extension != null); }
        Object.keys(seasons).forEach(function(k, idx) {
            var bucket = seasons[k], sn = Array.isArray(seasons) ? idx + 1 : positive(k, idx + 1);
            if (episodeLike(bucket)) { add(bucket, 1, idx, Array.isArray(seasons) ? null : k); return; }
            if (!bucket || typeof bucket !== 'object') return;
            Object.keys(bucket).forEach(function(ek, j) { add(bucket[ek], sn, j, Array.isArray(bucket) ? null : ek); });
        });
        eps.sort(function(a,b) { return a.season-b.season || a.num-b.num; });
        return eps;
    }
    function seriesInfo(src, serie, fresh) {
        return Net.json(api(src, 'get_series_info', 'series_id=' + encodeURIComponent(serie.id)), null, { timeout: 30000, retries: fresh ? 0 : 2, ttl: fresh ? 0 : (window.CONFIG && CONFIG.SERIES_TTL_MS) || 600000, persist: false, fresh: !!fresh, scope: fresh ? 'resolve' : 'cat', prio: !!fresh }).then(function(d) {
            return episodeList(d, serie);
        });
    }

    function vodExtension(ext) {
        var e=String(ext||'').trim().replace(/^\.+/,'');
        return /^[a-z0-9]{1,10}$/i.test(e) ? e.toLowerCase() : 'mp4';
    }
    function providerOrigin(u) { var a=document.createElement('a');a.href=u;return a.protocol+'//'+a.host; }
    function safeAlternate(src, u) {
        if(typeof u!=='string'||!/^https?:\/\//i.test(u)||!Validate.httpUrl(u).ok)return '';
        return providerOrigin(u)===providerOrigin(base(src))?u:'';
    }
    // Query official VOD metadata only on a native format failure. No invented extension or proxy.
    function vodAlternate(src,item,original) {
        if(item.kind==='ep') {
            var directEp=safeAlternate(src,item.directSource);
            if(directEp && directEp!==original)return Promise.resolve(directEp);
            if(!item.seriesId)return Promise.resolve('');
            return seriesInfo(src,{id:item.seriesId,logo:''},true).then(function(eps){
                for(var i=0;i<eps.length;i++)if(eps[i].id===String(item.id)){
                    var ep=eps[i], alternate=safeAlternate(src,ep.directSource);
                    if(alternate&&alternate!==original)return alternate;
                    if(ep.ext!==vodExtension(item.ext))return resolve(src,ep).then(function(u){return u===original?'':u;});
                }
                return '';
            },function(){return '';});
        }
        if(item.kind!=='vod')return Promise.resolve('');
        return Net.json(api(src,'get_vod_info','vod_id='+encodeURIComponent(item.id)),null,{timeout:10000,retries:0,scope:'resolve',prio:true}).then(function(d){
            var m=d&&d.movie_data||{}, direct=safeAlternate(src,m.direct_source);
            if(direct&&direct!==original)return direct;
            if(m.container_extension&&vodExtension(m.container_extension)!==vodExtension(item.ext)) {
                var copy={id:item.id,kind:item.kind,ext:vodExtension(m.container_extension)};
                return resolve(src,copy);
            }
            return '';
        },function(){return '';});
    }
    function resolve(src, item) {
        var bad = problem(src);
        if (bad) return Promise.reject(new Error(bad));
        var b = base(src);
        var u = encodeURIComponent(Validate.clean(src.user));
        var p = encodeURIComponent(String(src.pass == null ? '' : src.pass).trim());
        if (item.kind === 'live') {
            return Promise.resolve(b + '/live/' + u + '/' + p + '/' + item.id + '.' + (src.format === 'ts' ? 'ts' : 'm3u8'));
        }
        var seg = item.kind === 'ep' ? 'series' : 'movie';
        return Promise.resolve(b + '/' + seg + '/' + u + '/' + p + '/' + item.id + '.' + vodExtension(item.ext));
    }

    function decodeB64(s) {
        try { return decodeURIComponent(escape(atob(s))); } catch (e) { return s || ''; }
    }

    function entry(e) {
        var s = parseInt(e.start_timestamp, 10) || 0;
        var en = parseInt(e.stop_timestamp, 10) || 0;
        return {
            title: decodeB64(e.title),
            // Timestamps are absolute, so the clock shown is the TV's local time (the text fields are in the server's zone).
            start: s ? stamp(s) : (e.start || '').slice(11, 16),
            end: en ? stamp(en) : (e.end || '').slice(11, 16)
        };
    }

    function epg(src, ch) {
        return Net.json(api(src, 'get_short_epg', 'stream_id=' + ch.id + '&limit=4'), null, { timeout: 8000, retries: 0, scope: 'epg' }).then(function (d) {
            var list = asArray(d && d.epg_listings);
            if (!list.length) return null;
            var nowSec = Math.floor(Date.now() / 1000);
            var cur = -1;
            for (var i = 0; i < list.length; i++) {
                var s = parseInt(list[i].start_timestamp, 10) || 0;
                var en = parseInt(list[i].stop_timestamp, 10) || 0;
                if (s && en && s <= nowSec && nowSec < en) { cur = i; break; }
            }
            if (cur < 0) {
                // No programme is airing now by the timestamps: use the first one that has not ended, else fall back to the first entry.
                for (var j = 0; j < list.length; j++) {
                    var e2 = parseInt(list[j].stop_timestamp, 10) || 0;
                    if (!e2 || e2 > nowSec) { cur = j; break; }
                }
                if (cur < 0) return null;
            }
            return { now: entry(list[cur]), next: list[cur + 1] ? entry(list[cur + 1]) : null };
        });
    }

    function detail(src, item) {
        if (item.kind === 'series') {
            return Net.json(api(src, 'get_series_info', 'series_id=' + item.id), null, { timeout: 15000, retries: 1, ttl: (window.CONFIG && CONFIG.SERIES_TTL_MS) || 600000, persist: true, scope: 'detail' }).then(function (d) {
                var i = (d && d.info) || {};
                return {
                    plot: i.plot || i.description || '',
                    year: String(i.releaseDate || i.release_date || '').slice(0, 4),
                    rating: i.rating ? String(i.rating) : '',
                    genre: i.genre ? String(i.genre) : '',
                    cast: i.cast ? String(i.cast) : ''
                };
            });
        }
        return Net.json(api(src, 'get_vod_info', 'vod_id=' + item.id), null, { timeout: 10000, retries: 1, ttl: (window.CONFIG && CONFIG.DETAIL_TTL_MS) || 600000, persist: true, scope: 'detail' }).then(function (d) {
            var info = (d && d.info) || {};
            return {
                plot: info.plot || info.description || '',
                year: String(info.releasedate || '').slice(0, 4),
                rating: info.rating ? String(info.rating) : '',
                genre: info.genre ? String(info.genre) : '',
                cast: info.cast ? String(info.cast) : (info.actors ? String(info.actors) : '')
            };
        });
    }

    function stamp(sec) {
        var d = new Date(sec * 1000);
        function p(n) { return n < 10 ? '0' + n : '' + n; }
        return p(d.getHours()) + ':' + p(d.getMinutes());
    }

    // Only this source's cached requests are dropped; other sources and TMDB keep theirs.
    function forget(id) {
        if (id && bases[id]) { Net.clear(bases[id]); delete bases[id]; }
        if (id) Catalog.forget(id);
    }

    function guide(src, ch) {
        return Net.json(api(src, 'get_simple_data_table', 'stream_id=' + ch.id), null, { timeout: 10000, retries: 0, scope: 'guide' }).then(function (d) {
            return asArray(d && d.epg_listings).map(function (e) {
                var s = parseInt(e.start_timestamp, 10) || 0;
                var en = parseInt(e.stop_timestamp, 10) || 0;
                return {
                    title: decodeB64(e.title),
                    time: s ? stamp(s) : (e.start || '').slice(11, 16),
                    s: s, e: en,
                    raw: String(e.start || ''),
                    mins: en > s ? Math.ceil((en - s) / 60) : 0,
                    arch: String(e.has_archive) === '1'
                };
            }).filter(function (p) { return p.s && p.e; }).sort(function (a, b) { return a.s - b.s; });
        });
    }

    function catchupUrl(src, ch, p) {
        var b = base(src);
        var u = encodeURIComponent(Validate.clean(src.user));
        var pw = encodeURIComponent(String(src.pass == null ? '' : src.pass).trim());
        var m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(p.raw);
        if (!m) return '';
        return b + '/timeshift/' + u + '/' + pw + '/' + p.mins + '/' + m[1] + ':' + m[2] + '-' + m[3] + '/' + ch.id + '.m3u8';
    }

    return { guide: guide, catchupUrl: catchupUrl, login: login, account: account, catalog: catalog, seriesInfo: seriesInfo, resolve: resolve, vodAlternate: vodAlternate, epg: epg, detail: detail, forget: forget };
})();
