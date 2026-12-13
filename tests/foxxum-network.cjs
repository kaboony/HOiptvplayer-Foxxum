// Play the bundled sample through the real HTML5 element with an intercepted, delayed response.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const origin = 'https://foxxum.test';
const clip = fs.readFileSync(path.join(root,'media-001b/test-360.mp4'));
const scripts = ['playerctl','smart-memory229','fox-ce','player'];

async function run() {
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,chromiumSandbox:true});
    try {
        const context = await browser.newContext({viewport:{width:1280,height:720}});
        let held, hold = true;
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:
                '<video id="html-video" muted></video>' + scripts.map(s=>'<script src="/js/'+s+'.js"></script>').join('')});
            if (url.pathname === '/clip.mp4') {
                if (hold) { held = route; return; }
                return route.fulfill({contentType:'video/mp4',body:clip});
            }
            if (scripts.some(s=>url.pathname==='/js/'+s+'.js')) return route.fulfill({
                path:path.join(root,url.pathname),contentType:'application/javascript'});
            return route.abort();
        });
        const page = await context.newPage();
        await page.goto(origin);
        await page.evaluate(() => {
            window.failures=[];
            Player.init({error:e=>failures.push(e.kind),stall:e=>failures.push(e.kind)});
            Player.setEngine('auto');
            const button=document.createElement('button');
            button.textContent='Play';
            button.onclick=()=>Player.play(location.origin+'/clip.mp4',{live:false,retry:Player.retrySelection()});
            document.body.appendChild(button);
        });
        const play=()=>page.getByText('Play',{exact:true}).click();
        const waitRequest=()=>page.waitForRequest(origin+'/clip.mp4');
        await Promise.all([waitRequest(),play()]);
        await new Promise(resolve=>setTimeout(resolve,4000));
        assert.equal(await page.evaluate(()=>Player.engine()),'native');
        await held.fulfill({body:clip,contentType:'video/mp4'});
        await page.waitForFunction(()=>document.querySelector('video').currentTime>0.25);
        assert.deepEqual(await page.evaluate(()=>failures),[]);
        console.log('PASS delayed HTML5 response plays the bundled MP4');
        held=null;
        await Promise.all([waitRequest(),play()]);
        await context.setOffline(true);
        await page.waitForFunction(()=>navigator.onLine===false);
        await held.abort('internetdisconnected');
        await page.waitForFunction(()=>failures.length>0);
        assert.equal(await page.evaluate(()=>failures[0]),'network');
        assert.equal(await page.evaluate(()=>Player.engine()),'native');
        hold=false;
        await context.setOffline(false);
        await play();
        await page.waitForFunction(()=>document.querySelector('video').currentTime>0.25);
        assert.equal(await page.evaluate(()=>Player.engine()),'native');
        console.log('PASS interrupted request reports network failure and HTML5 plays after reconnect');
    } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
