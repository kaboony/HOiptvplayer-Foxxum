/* OIPF/CE-HTML A/V Control object. No third-party code. */
var FoxCE = (function () {
    'use strict';
    var mime = {mp4:'video/mp4',mkv:'video/x-matroska',webm:'video/webm',ts:'video/mpeg',mpeg:'video/mpeg',hls:'application/vnd.apple.mpegurl',avi:'video/x-msvideo',wmv:'video/x-ms-wmv',audio:'audio/mpeg',dash:'application/dash+xml',flv:'video/x-flv'};
    function create(url, format, cb) {
        var o=document.createElement('object'), stopped=false, timer=null, last=0, lastMove=Date.now(), began=false, waiting=true, paused=false, ended=false;
        function position(){try{return Math.max(0,Number(o.playPosition)||0);}catch(e){return 0;}}
        function duration(){try{var d=Number(o.playTime);return isFinite(d)&&d>0&&d<604800000?d:0;}catch(e){return 0;}}
        function stop(){if(stopped)return;stopped=true;clearInterval(timer);o.onPlayStateChange=null;try{o.stop();}catch(e){}try{o.removeAttribute('data');if(o.parentNode)o.parentNode.removeChild(o);}catch(e){}}
        function error(kind,code){if(stopped||ended)return;ended=true;stop();cb.error(kind,code);}
        function poll(){if(stopped||ended)return;var s,p=position(),now=Date.now();try{s=Number(o.playState);}catch(e){error('unsupported','CE state unavailable');return;}
            if(s===6){var c;try{c=Number(o.error);}catch(e2){}error(c===1?'network':c===0||c===4?'unsupported':'media','CE error '+(isFinite(c)?c:'?'));return;}
            if(s===5){ended=true;clearInterval(timer);cb.ended();return;}
            if(paused){lastMove=now;last=p;return;}
            if(s===1 && Math.abs(p-last)>20){lastMove=now;began=true;if(waiting){waiting=false;cb.playing();}if(cb.progress)cb.progress();}
            else if((s===3||s===4||now-lastMove>5000)&&!waiting){waiting=true;cb.waiting();}
            last=p;
            if(now-lastMove>(began?30000:25000)){error('timeout',began?'CE no progress':'CE start timeout');}
        }
        o.id='fox-ce-video';o.setAttribute('type',mime[format]||'video/mpeg');o.setAttribute('width','1280');o.setAttribute('height','720');
        o.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;z-index:0;background:transparent;border:0;';
        var v=document.getElementById('html-video');v.parentNode.insertBefore(o,v);o.setAttribute('data',url);
        function start(){if(stopped)return;try{if(typeof o.play!=='function'||typeof o.stop!=='function'){error('unsupported','CE API unavailable');return;}o.onPlayStateChange=poll;timer=setInterval(poll,500);if(o.play(1)===false)error('unsupported','CE rejected playback');}catch(e){error('unsupported','CE start failed');}}
        function toggle(){if(stopped||ended)return false;try{var p=paused?1:0;if(o.play(p)===false)return !paused;paused=!paused;lastMove=Date.now();if(!paused){waiting=true;cb.waiting();}return !paused;}catch(e){return !paused;}}
        function seek(ms){if(stopped||ended||!duration()||typeof o.seek!=='function')return false;try{var ok=o.seek(Math.min(duration(),Math.max(0,ms)));lastMove=Date.now();return ok!==false;}catch(e){return false;}}
        return {start:start,stop:stop,position:position,duration:duration,toggle:toggle,seek:seek,state:function(){try{return Number(o.playState);}catch(e){return -1;}}};
    }
    return {create:create};
})();
