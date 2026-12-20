// Run with playwright-core and a local Chromium executable. All page requests are intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const root = path.resolve(__dirname, '..');
const origin = 'https://foxxum.test';
const types = { '.js':'application/javascript', '.css':'text/css', '.html':'text/html', '.png':'image/png', '.svg':'image/svg+xml', '.jpg':'image/jpeg' };

async function run() {
    const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH, chromiumSandbox:true });
    try {
        const context = await browser.newContext({ viewport:{ width:1280, height:720 } });
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname === '/player_api.php') {
                return route.fulfill({ json:url.searchParams.has('action') ? [] : {user_info:{auth:1,status:'Active'}} });
            }
            const file = path.resolve(root, '.' + url.pathname);
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
            return route.fulfill({ path:file, contentType:types[path.extname(file)] });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const ready = () => page.waitForFunction(() => window.state && state.ho227Started);
        async function reload() { await page.reload(); await ready(); }
        async function submit(name, choice) {
            await page.evaluate(name => {
                openForm(null);
                Object.assign(state.form.values, {name, url:location.origin, user:'fixture-user', pass:'fixture-pass'});
                saveForm(false);
            }, name);
            await page.locator('#modal-btns .btn').nth(choice).dispatchEvent('click');
            await page.waitForFunction(() => !state.loadingOn && (state.screen !== 'form' || !!state.form.err));
        }
        let pairing;
        await context.route('https://identitytoolkit.googleapis.com/**', route =>
            route.fulfill({json:{idToken:'test',localId:'owner'},headers:{'access-control-allow-origin':'*'}}));
        await context.route('https://*.firebasedatabase.app/**', route => {
            const method = route.request().method();
            if (method === 'PUT') pairing = route.request().postDataJSON();
            if (method === 'DELETE') pairing = null;
            return route.fulfill({json:pairing || {},headers:{'access-control-allow-origin':'*',
                'access-control-allow-methods':'GET, PUT, DELETE, OPTIONS','access-control-allow-headers':'content-type'}});
        });
        await page.goto(origin + '/index.html');
        await ready();
        assert.equal(await page.locator('#touch-remote').count(),0);
        async function scan(automatic) {
            await page.locator('#splash').waitFor({state:'detached'});
            if (!automatic) {
                await page.evaluate(() => openManage());
                await page.getByText('Add from phone',{exact:true}).filter({visible:true}).first().dispatchEvent('click');
            }
            const canvas = page.locator('#qr-canvas');
            await canvas.waitFor({state:'visible'});
            const png = await canvas.screenshot();
            const url = require('node:child_process').execFileSync('zbarimg',['--nodbus','--quiet','--raw','-'],{input:png}).toString().trim();
            assert.ok(url.startsWith('https://kaboony.github.io/ho-iptv/#'));
            return url;
        }
        for (const type of ['xtream','m3u']) {
            const url = await scan(true);
            pairing.message = await page.evaluate(async ({url,type}) => {
                const [topic,secret] = url.split('#')[1].split('.');
                const bytes = Uint8Array.from(atob(secret.replace(/-/g,'+').replace(/_/g,'/')), x=>x.charCodeAt(0));
                const key = await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt']);
                const nonce = crypto.getRandomValues(new Uint8Array(12));
                const enc = new TextEncoder();
                const data = {t:topic,type,name:'تجربة',server:location.origin,username:'fixture',password:'sample'};
                const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:enc.encode(topic)},key,enc.encode(JSON.stringify(data)));
                const encode = data => btoa(String.fromCharCode(...new Uint8Array(data)));
                return {nonce:encode(nonce),cipher:encode(cipher)};
            },{url,type});
            await page.waitForFunction(()=>!state.qr);
            assert.equal(await page.evaluate(type=>state.form.type===type && state.form.values.name==='تجربة' &&
                state.form.values.url===location.origin && !state.showPass && state.sources.length===0,type),true);
            if(type==='xtream'){
                await page.evaluate(()=>saveForm(false));
                await page.locator('#modal-btns .btn').nth(1).dispatchEvent('click');
                await page.waitForFunction(()=>state.sources.length===1);
                await reload();
                assert.equal(await page.evaluate(()=>state.sources[0].pass==='sample'),true);
                await Promise.all([page.waitForNavigation(),page.evaluate(()=>foxErasePersonal())]);
                await ready();
            } else await page.evaluate(()=>goHome());
            console.log('PASS QR scan, encrypted receive and review', type);
        }
        await scan();
        await page.evaluate(()=>closeQr());
        assert.equal(await page.evaluate(()=>state.qr),false);
        console.log('PASS cancel pairing');
        const names = () => page.evaluate(() => state.sources.map(s => s.name));
        await page.goto(origin + '/index.html');
        await ready();
        await page.locator('#qr-canvas').waitFor({state:'visible'});
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>!state.qr && state.screen==='form'),true);
        await submit('TV', 1);
        await reload();
        await page.locator('#splash').waitFor({state:'detached'});
        assert.equal(await page.evaluate(()=>!!state.qr),false);
        assert.deepEqual(await names(), ['TV']);
        assert.equal(await page.evaluate(() => state.sources[0].type === 'xtream' &&
            state.sources[0].user === 'fixture-user' && state.sources[0].pass === 'fixture-pass'), true);
        await submit('Session', 0);
        assert.deepEqual(await names(), ['TV','Session']);
        await reload();
        assert.deepEqual(await names(), ['TV']);
        console.log('PASS persistent Xtream and session-only reload');

        await page.evaluate(() => {
            localStorage.removeItem(SOURCES_KEY);
            const original = Storage.prototype.setItem;
            Storage.prototype.setItem = function(k,v) {
                if (k === SOURCES_KEY) throw new Error('simulated quota');
                return original.call(this,k,v);
            };
        });
        await submit('Mirror', 1);
        assert.equal(await page.evaluate(() => localStorage.getItem(SOURCES_KEY)), null);
        await reload();
        assert.deepEqual(await names(), ['TV','Mirror']);
        console.log('PASS IndexedDB-only save and reload');

        await page.evaluate(() => {
            localStorage.removeItem(SOURCES_KEY);
            Storage.prototype.setItem = function(){ throw new Error('simulated quota'); };
            const tx = IDBDatabase.prototype.transaction;
            IDBDatabase.prototype.transaction = function(stores,mode) {
                const t = tx.call(this,stores,mode);
                if (mode === 'readwrite') t.abort();
                return t;
            };
        });
        await submit('Failed', 1);
        assert.deepEqual(await names(), ['TV','Mirror']);
        assert.equal(await page.evaluate(() => !!state.form.err && state.form.values.name === 'Failed'), true);
        await reload();
        assert.deepEqual(await names(), ['TV','Mirror']);
        console.log('PASS storage failure retains form and previous subscriptions');

        await page.evaluate(() => {
            localStorage.setItem(HOBrand.legacy + '.sources', localStorage.getItem(SOURCES_KEY));
            localStorage.removeItem(SOURCES_KEY);
            localStorage.setItem(HOBrand.legacy + '.settings', JSON.stringify({lang:'ar',engine:'ce',foxEngineBeta:true}));
        });
        await reload();
        assert.deepEqual(await names(), ['TV','Mirror']);
        assert.equal(await page.evaluate(() => S.get('lang') === 'ar' && S.get('engine') === 'ce'), true);
        await submit('Upgrade', 1);
        await reload();
        assert.deepEqual(await names(), ['TV','Mirror','Upgrade']);
        console.log('PASS upgrade retains sources, Arabic and CE preference');

        await page.evaluate(() => {
            HO228Radio.write([]);
            HO228Radio.save('radio',{id:'r',url:'https://foxxum.test/radio'});
            HO228Radio.save('quran',{id:'q',url:'https://foxxum.test/audio'},'fixture');
            localStorage.setItem('unrelated.fixture','keep');
        });
        await Promise.all([page.waitForNavigation(), page.evaluate(() => foxErasePersonal())]);
        await ready();
        assert.deepEqual(await names(), []);
        assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => /^ho228\./.test(k))), false);
        assert.equal(await page.evaluate(() => localStorage.getItem('unrelated.fixture')), 'keep');
        assert.equal(await page.evaluate(() => Store.get(HOBrand.mirror(SOURCES_KEY))), null);
        await page.evaluate(() => localStorage.setItem(SOURCES_KEY,JSON.stringify([
            {id:'foxxum-demo-010',type:'m3u',url:location.origin+'/demo.m3u'},
            {id:'foxxum-demo-021',type:'m3u',url:location.origin+'/engine-test.m3u'}
        ])));
        await reload();
        await page.locator('#qr-canvas').waitFor({state:'visible'});
        assert.deepEqual(await names(),[]);
        await page.evaluate(()=>{closeQr();goHome();S.set('animations',false);});
        for (const identity of ['classic','modern']) {
            for (const lang of ['en','ar']) {
                await page.evaluate(({identity,lang})=>{
                    S.set('identity',identity); S.set('lang',lang);
                    hoRC2Identity(); applyAppearance(); renderHub();
                },{identity,lang});
                await page.waitForFunction(()=>document.getElementById('foxxum-theme').sheet);
                const layout = await page.evaluate(()=>{
                    const footer=document.querySelector('#hub footer');
                    const cards=Array.from(document.querySelectorAll('#hub-list .tile'),x=>x.getBoundingClientRect());
                    return [footer.getBoundingClientRect().bottom,footer.scrollWidth<=footer.clientWidth,
                        Math.max(...cards.map(r=>r.bottom))<=footer.getBoundingClientRect().top,
                        document.querySelector('#hub .topbar').getBoundingClientRect().bottom<=Math.min(...cards.map(r=>r.top))];
                });
                console.log(identity,lang,layout);
                assert.deepEqual(layout,[720,true,true,true]);
            }
        }
        assert.deepEqual(errors, []);
        console.log('PASS radio, recitation and subscription erase with unrelated data preserved');
    } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
