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
        const context = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true });
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname === '/player_api.php') {
                const action = url.searchParams.get('action');
                if (action === 'get_vod_categories') return route.fulfill({json:[{category_id:'1',category_name:'Films'}]});
                if (action === 'get_vod_streams') return route.fulfill({json:Array.from({length:16},(_,i)=>({stream_id:i+1,name:'Sample movie '+i,category_id:'1',container_extension:'mp4'}))});
                return route.fulfill({ json:action ? [] : {user_info:{auth:1,status:'Active'}} });
            }
            if (url.pathname.endsWith('.mp4')) return route.fulfill({path:path.join(root,'media-001b/test-360.mp4'),contentType:'video/mp4'});
            const file = path.resolve(root, '.' + url.pathname);
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
            return route.fulfill({ path:file, contentType:types[path.extname(file)] });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(origin + '/index.html');
        const tap = selector => page.locator(selector).first().tap();
        await page.locator('#splash').waitFor({state:'detached'});
        await page.waitForFunction(()=>state.screen==='form' && !state.qr);
        for (const [field,value] of Object.entries({url:origin,user:'sample',pass:'sample',name:'Touch'})) {
            await tap('#form-rows input[data-key="'+field+'"]');
            await page.locator('#touch-editor input').fill(value);
            await tap('#touch-editor button[type=submit]');
        }
        await tap('#form-rows .actions .btn');
        await page.locator('#modal-btns .btn').nth(1).tap();
        await page.waitForFunction(()=>state.screen==='hub' && state.source);
        console.log('PASS touch entry and Xtream save');
        await tap('#touch-remote .touch-RIGHT');
        assert.equal(await page.evaluate(()=>state.hi),1);
        await tap('#hub-list .t-vod');
        await page.waitForFunction(()=>state.ctx && !state.ctx.loading && state.ctx.items.length);
        await tap('#group-list li');
        const area = await page.locator('#channel-list li').first().boundingBox();
        const client = await context.newCDPSession(page);
        const point = {x:area.x+area.width/2,y:area.y+area.height*0.8};
        await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x,y:point.y-50}]});
        await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForFunction(()=>state.ctx.ws>0);
        console.log('PASS swipe to next page');
        await tap('#channel-list li');
        await page.waitForFunction(()=>state.screen==='player' && Player.position()>100);
        await tap('#touch-remote .touch-PLAYPAUSE');
        await page.waitForFunction(()=>state.paused);
        await tap('#touch-remote .touch-BACK');
        await page.waitForFunction(()=>state.screen==='browse');
        console.log('PASS touch browse, play, pause and back');
        await page.setViewportSize({width:844,height:390});
        await tap('#touch-remote > button');
        assert.equal(await page.locator('#touch-remote .touch-ENTER').isVisible(),true);
        await tap('#touch-remote > button');
        assert.equal(await page.locator('#touch-remote .touch-ENTER').isVisible(),false);
        assert.deepEqual(errors,[]);
        console.log('PASS landscape controls');
    } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
