// Deterministic playback events and watchdog deadlines, using the production CE adapter and player.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup(t) {
    t.mock.timers.enable({apis:['Date','setTimeout','setInterval'], now:1000});
    const events = {errors:[], buffering:[]};
    let object;
    function media() {
        return {style:{}, currentTime:0, readyState:0, src:'', paused:false,
            cloneNode:media, removeAttribute(){this.src='';}, getAttribute(){return this.src || null;},
            load(){}, play(){}, pause(){}, buffered:{length:0}, parentNode:parent};
    }
    const parent = { replaceChild(next){video=next;}, insertBefore(next){object=next;next.parentNode=this;}, removeChild(){} };
    let video = media();
    const c = {Date, setTimeout, clearTimeout, setInterval, clearInterval, navigator:{onLine:true},
        document:{getElementById:()=>video, documentElement:{classList:{toggle(){}, remove(){}}},
            createElement:()=>({style:{},playState:4,playPosition:0,play(){},stop(){},setAttribute(){},removeAttribute(){}})}};
    c.window=c;
    vm.createContext(c);
    for (const f of ['smart-memory229','playerctl','fox-ce','player']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',f+'.js'),'utf8'),c);
    }
    const p=c.Player;
    p.init({buffering:b=>events.buffering.push(b), error:e=>events.errors.push(e.kind),stall:e=>events.errors.push(e.kind)});
    p.setEngine('auto');
    const play=(live=false,retry=null)=>p.play('https://example.test/clip.mp4',{live,smartId:'clip',retry});
    const tick=ms=>{for(let i=0;i<ms;i+=500)t.mock.timers.tick(Math.min(500,ms-i));};
    return {p,c,play,tick,events,get video(){return video;},get ce(){return object;}};
}

test('VOD slow start and rebuffer resume on HTML5 with no dimensions yet', t=>{
    const f=setup(t); f.play();
    f.video.onwaiting(); f.tick(30000);
    assert.deepEqual(f.events.errors,[]);
    f.video.onplaying(); f.video.onwaiting(); f.tick(5000);
    assert.equal(f.p.engine(),'native');
    f.video.currentTime=1; f.video.readyState=3; f.video.ontimeupdate();
    assert.equal(f.events.buffering.at(-1),false);
    assert.deepEqual(f.events.errors,[]);
});

for(const live of [true,false]) test('HTML5 startup timeout stays on the same engine, live='+live,t=>{
    const f=setup(t); f.play(live); f.tick(46000);
    assert.deepEqual(f.events.errors,['timeout']); assert.equal(f.p.engine(),'native');
});

test('network failure before and after playback goes to retry, including offline source error', t=>{
    const f=setup(t);
    for(const started of [false,true]) {
        f.play(); if(started)f.video.onplaying();
        f.video.error={code:2}; f.video.onerror();
        assert.equal(f.p.engine(),'native');
    }
    f.play(); f.c.navigator.onLine=false; f.video.error={code:4}; f.video.onerror();
    assert.deepEqual(f.events.errors,['network','network','network']);
});

test('unsupported and startup decode errors fall back once, fixed selection stays fixed', t=>{
    const f=setup(t);
    for(const code of [3,4]){
        f.play(); f.video.error={code}; f.video.onerror(); assert.equal(f.p.engine(),'ce');
        f.ce.error=0; f.ce.playState=6; f.ce.onPlayStateChange(); assert.equal(f.p.engine(),'ce');
    }
    f.p.setEngine('html5'); f.play(); f.video.error={code:4}; f.video.onerror();
    assert.equal(f.p.engine(),'native');
    f.p.setEngine('ce'); f.play(); f.ce.error=0; f.ce.playState=6; f.ce.onPlayStateChange();
    assert.equal(f.p.engine(),'ce');
});

test('CE slow startup, buffer, network retry before memory is saved and manual override',t=>{
    const f=setup(t); f.play(); f.video.error={code:4}; f.video.onerror();
    f.tick(20000); assert.deepEqual(f.events.errors,[]); assert.equal(f.p.engine(),'ce');
    f.ce.playState=1; f.ce.playPosition=1000; f.tick(500);
    f.ce.playState=4; f.tick(6000); assert.equal(f.events.buffering.at(-1),true);
    f.ce.error=1; f.ce.playState=6; f.ce.onPlayStateChange();
    assert.deepEqual(f.events.errors,['network']);
    f.play(false,f.p.retrySelection()); assert.equal(f.p.engine(),'ce');
    f.tick(26000); assert.deepEqual(f.events.errors,['network','timeout']); assert.equal(f.p.engine(),'ce');
    f.play(); f.p.chooseEngine('ce'); f.play(false,f.p.retrySelection());
    f.ce.error=0; f.ce.playState=6; f.ce.onPlayStateChange(); assert.equal(f.p.engine(),'ce');
});

test('application reconnect retains CE after the retry budget stops the player',t=>{
    const f=setup(t);
    f.play(); f.video.error={code:4}; f.video.onerror();
    const c=f.c;
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/app/playback.js'),'utf8'),c);
    Object.assign(c,{
        state:{screen:'player',list:[{kind:'live'}],idx:0,healthy:false,retries:0,quiet:true},
        S:{get:()=>0}, isVod:()=>false, t:s=>s, errText:e=>e.message,
        syncBusy(){},rcFatal(){},showInfo(){},setInfoState(){}
    });
    c.handleError({kind:'network',message:'Disconnected'});
    assert.equal(f.p.engine(),null);
    c.startStream=retry=>f.play(false,retry);
    c.onOnline(); f.tick(500);
    assert.equal(f.p.engine(),'ce');
});
