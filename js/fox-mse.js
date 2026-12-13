/* Experimental MSE fragmented MP4, including unencrypted single-rendition fMP4 HLS VOD.
   Bounded XHR, no proxy, no external library. No MKV conversion or MPEG-TS demux. */
var FoxMSE = (function(){
 'use strict';
 var MAX=8*1024*1024, CHUNK=512*1024;
 function codec(bytes){
   var a=new Uint8Array(bytes), av='',audio=false,frag=false;
   function hex(n){return ('0'+n.toString(16)).slice(-2);}
   for(var i=4;i+8<a.length;i++){
     if(a[i]===97&&a[i+1]===118&&a[i+2]===99&&a[i+3]===67&&a[i+4]===1)av='avc1.'+hex(a[i+5])+hex(a[i+6])+hex(a[i+7]);
     if(a[i]===109&&a[i+1]===112&&a[i+2]===52&&a[i+3]===97)audio=true;
     if(a[i]===109&&a[i+1]===118&&a[i+2]===101&&a[i+3]===120)frag=true;
   }
   return av&&frag?'video/mp4; codecs="'+av+(audio?',mp4a.40.2':'')+'"':'';
 }
 function absolute(base,rel){var a=document.createElement('a');a.href=base;var b=a.href;if(/^https?:\/\//i.test(rel))b=rel;else if(/^\/\//.test(rel))b=a.protocol+rel;else if(rel.charAt(0)==='/')b=a.protocol+'//'+a.host+rel;else b=b.split(/[?#]/)[0].replace(/[^/]*$/,'')+rel;a.href=b;return /^https?:$/.test(a.protocol)?a.href:'';}
 function playlist(text,base){
   if(!/^\s*#EXTM3U/.test(text)||!/#EXT-X-ENDLIST/.test(text)||/#EXT-X-(STREAM-INF|BYTERANGE|DISCONTINUITY)/.test(text)||/#EXT-X-KEY:(?!METHOD=NONE(?:,|\s|$))/.test(text))return null;
   var m=/#EXT-X-MAP:URI="([^"]+)"/.exec(text);if(!m||(text.match(/#EXT-X-MAP:/g)||[]).length!==1||/BYTERANGE/.test(text))return null;
   var urls=[absolute(base,m[1])];String(text).split(/\r?\n/).forEach(function(line){line=line.trim();if(line&&line.charAt(0)!=='#')urls.push(absolute(base,line));});
   return urls.length>1&&urls.length<10000&&urls.every(function(x){return !!x;})?urls:null;
 }
 function create(video,url,fmt,cb){
   var MS=window.MediaSource||window.WebKitMediaSource, ms=null,sb=null,objectUrl='',request=null,timer=null,closed=false,failed=false,offset=0,total=0,segments=null,index=0,done=false,opened=false,playing=false,first=true;
   var U=window.URL||window.webkitURL;
   function close(){if(closed)return;closed=true;clearInterval(timer);if(request){try{request.onload=request.onerror=request.ontimeout=request.onprogress=null;request.abort();}catch(e){}request=null;}
     try{if(sb){sb.removeEventListener('updateend',pump);sb.removeEventListener('error',bufferError);if(sb.updating)sb.abort();}}catch(e2){}
     try{if(ms)ms.removeEventListener('sourceopen',open);}catch(e3){}
     try{video.pause();video.removeAttribute('src');video.load();}catch(e4){}
     try{if(objectUrl)U.revokeObjectURL(objectUrl);}catch(e5){} }
   function fail(kind,code){if(closed||failed)return;failed=true;close();cb.error(kind,code);}
   function bufferError(){fail('unsupported','MSE append failed');}
   function fetch(u,range,text,fn){if(closed)return;var x=new XMLHttpRequest();request=x;
     function end(){if(request===x)request=null;}
     try{x.open('GET',u,true);x.timeout=25000;if(!text)x.responseType='arraybuffer';if(range)x.setRequestHeader('Range','bytes='+range[0]+'-'+range[1]);
       x.onprogress=function(e){if(e.loaded>MAX){end();x.abort();fail('unsupported','MSE response exceeds limit');}};
       x.onerror=x.ontimeout=function(){end();fail('network','MSE request failed (CORS/HTTPS/network)');};
       x.onload=function(){end();if(closed)return;if(x.status!==200&&x.status!==206){fail('network','MSE HTTP '+x.status);return;}var v=text?x.responseText:x.response;if(!v||(text?v.length:v.byteLength)>MAX){fail('unsupported','MSE response invalid or too large');return;}fn(v,x);};x.send();
     }catch(e){end();fail('network','MSE request unavailable');}}
   function append(buf){if(closed)return;try{if(first){var mime=codec(buf);if(!mime||!MS.isTypeSupported(mime)){fail('unsupported','MSE requires fragmented AVC/AAC MP4');return;}sb=ms.addSourceBuffer(mime);sb.addEventListener('updateend',pump);sb.addEventListener('error',bufferError);first=false;}sb.appendBuffer(buf);if(!playing){playing=true;var p=video.play();if(p&&p.catch)p.catch(function(){/* actual media event or timeout reports failure */});}}catch(e){fail('unsupported','MSE append rejected');}}
   function pump(){if(closed||!opened||request||(sb&&sb.updating)||done)return;
     if(sb){try{var b=sb.buffered,t=video.currentTime||0;if(b.length&&t-b.start(0)>25){sb.remove(b.start(0),t-15);return;}if(b.length&&b.end(b.length-1)-t>25)return;}catch(e){}}
     if(segments){if(index>=segments.length){finish();return;}var next=segments[index++];fetch(next,null,false,function(buf){append(buf);});return;}
     if(total&&offset>=total){finish();return;}
     var from=offset,to=from+CHUNK-1;fetch(url,[from,to],false,function(buf,x){if(x.status===206){var r=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(x.getResponseHeader('Content-Range')||'');if(!r||Number(r[1])!==from||Number(r[2])-from+1!==buf.byteLength||Number(r[3])<=Number(r[2])){fail('unsupported','MSE range metadata unavailable');return;}total=Number(r[3]);offset=Number(r[2])+1;}else if(from===0){total=buf.byteLength;offset=total;}else{fail('unsupported','MSE server does not honor ranges');return;}append(buf);});
   }
   function finish(){done=true;clearInterval(timer);try{if(ms.readyState==='open')ms.endOfStream();}catch(e){fail('media','MSE end failed');}}
   function open(){if(closed||opened)return;opened=true;timer=setInterval(pump,800);if(fmt==='hls'){fetch(url,null,true,function(txt){segments=playlist(txt,url);if(!segments){fail('unsupported','MSE requires unencrypted fMP4 HLS VOD');return;}pump();});}else pump();}
   function start(){if(!MS||!MS.isTypeSupported||!U||!U.createObjectURL||!MS.isTypeSupported('video/mp4; codecs="avc1.42E01E,mp4a.40.2"')){fail('unsupported','MSE AVC/AAC unavailable');return;}try{ms=new MS();ms.addEventListener('sourceopen',open);objectUrl=U.createObjectURL(ms);video.src=objectUrl;}catch(e){fail('unsupported','MSE initialization failed');}}
   function seek(msValue){if(closed||!sb)return false;try{var b=sb.buffered,v=msValue/1000;for(var i=0;i<b.length;i++){if(v>=b.start(i)&&v<=b.end(i)){video.currentTime=v;return true;}}}catch(e){}return false;}
   return {start:start,stop:close,seek:seek};
 }
 return {create:create,codec:codec,playlist:playlist};
})();
