/* HO 2.2.5 in-app idle screen. No playback is interrupted. */
(function(){'use strict';
var last=Date.now(), active=false, layer=null, oldFocus=null, childDoc=null, wakeUntil=0;
function stopEvent(e){if(e){e.preventDefault();if(e.stopImmediatePropagation)e.stopImmediatePropagation();else e.stopPropagation();}}
function updateClock(){
    if(!layer)return;
    var d=new Date(), ar=I18n.isRtl(), twelve=S.get('saverClock')==='12', h=d.getHours(), m=d.getMinutes();
    var ap=twelve?(h>=12?(ar?'م':'PM'):(ar?'ص':'AM')):'';
    if(twelve)h=h%12||12;
    var days=ar?['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت']:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    var months=ar?['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']:['January','February','March','April','May','June','July','August','September','October','November','December'];
    var time=(h<10&&!twelve?'0':'')+h+':'+(m<10?'0':'')+m;
    var date=days[d.getDay()]+(ar?' ':', ')+d.getDate()+' '+months[d.getMonth()]+' '+d.getFullYear();
    var t=layer.querySelector('#ho224-saver-time'), a=layer.querySelector('#ho225-saver-ap'), q=layer.querySelector('#ho224-saver-date');
    if(t.getAttribute('data-time')!==time){t.setAttribute('data-time',time);t.innerHTML='';t.appendChild(document.createTextNode(time.split(':')[0]));var dot=document.createElement('span');dot.className='ho228-pulse';dot.textContent=':';t.appendChild(dot);t.appendChild(document.createTextNode(time.split(':')[1]));}var info=layer.querySelector('#ho228-saver-info');if(info){var playing=typeof hoAudio!=='undefined'&&hoAudio&&hoAudio.current&&hoAudio.audio.isPlaying();var n=playing?($('ho-now-name').textContent||''):'';if(info.textContent!==n)info.textContent=n;}var shift=Math.floor(Date.now()/60000)%5;var box=layer.querySelector('.ho224-timebox');box.style.opacity=String(Math.max(0.2,Math.min(.7,Number(S.get('saverBrightness'))/100||.35)));box.style.marginLeft=([0,3,-3,2,-2][shift])+'vw';box.style.marginTop=([0,-2,2,3,-3][shift])+'vh';if(a.textContent!==ap)a.textContent=ap;if(q.textContent!==date)q.textContent=date;
    a.style.display=ap?'inline-block':'none';q.dir=ar?'rtl':'ltr';
}
function busy(){var sc=state&&state.screen, a=typeof hoAudio!=='undefined'&&hoAudio; if(sc==='hub'||sc==='home'){if(!S.get('saverHome'))return true;}else if(sc==='ho-audio'){if(!a||!a.current||!a.audio.isPlaying()||!S.get(a.kind==='quran'?'saverQuran':'saverRadio'))return true;}else return true;if(document.hidden||!state||state.screen==='player'||state.bg||state.modal||state.themePick||state.quick||state.acct||state.qr||(typeof link!=='undefined'&&link.open))return true;if(document.querySelector('.ho-pad-overlay')||document.getElementById('splash')||state.backup||(state.set&&state.set.confirm)||/^(INPUT|TEXTAREA)$/.test((document.activeElement||{}).tagName||''))return true;if(state.ctx&&state.ctx.loading)return true;if(window.hoMushafFrame||document.getElementById('ho228-offline'))return true;return false;}
function show(){if(active||busy())return;oldFocus=document.activeElement;layer=document.createElement('div');layer.id='ho224-saver';layer.className='ho224-on';layer.tabIndex=-1;var b=document.createElement('div');b.className='ho224-timebox';b.innerHTML='<div id="ho225-saver-clock"><span id="ho224-saver-time"></span><span id="ho225-saver-ap"></span></div><div id="ho224-saver-date"></div><div id="ho228-saver-info"></div>';layer.appendChild(b);document.body.appendChild(layer);HOLightRC4.attachSaver(layer);document.documentElement.classList.add('ho224-saver-active');active=true;updateClock();layer.focus();try{screenSaver(false);}catch(e){}}
function hide(){if(!active)return;active=false;HOLightRC4.detachSaver();document.documentElement.classList.remove('ho224-saver-active');if(layer&&layer.parentNode)layer.parentNode.removeChild(layer);layer=null;last=Date.now();try{var audio=typeof hoAudio!=='undefined'&&hoAudio&&hoAudio.current&&hoAudio.audio.isPlaying();screenSaver(!audio);}catch(e){}try{if(oldFocus&&document.contains(oldFocus)){oldFocus.focus();if(oldFocus.tagName==='IFRAME')oldFocus.contentWindow.focus();}}catch(e){}oldFocus=null;}
function activity(e){last=Date.now();if(active){stopEvent(e);hide();wakeUntil=Date.now()+350;return true;}if(Date.now()<wakeUntil&&e&&/^(key|click|mouse|touch|pointer)/.test(e.type||'')){stopEvent(e);return true;}return false;}
window.ho224IdleActivity=activity;
['keydown','keyup','mousedown','mouseup','click','mousemove','touchstart','touchend','wheel','pointerdown','pointerup','tizenhwkey'].forEach(function(k){window.addEventListener(k,activity,true);});
function attachChild(){try{var d=window.hoMushafFrame&&hoMushafFrame.contentDocument;if(d&&d!==childDoc){childDoc=d;['keydown','mousedown','touchstart','mousemove','wheel'].forEach(function(k){d.defaultView.addEventListener(k,activity,true);});}else if(!d)childDoc=null;}catch(e){}}
function tick(){attachChild();var n=Number(S.get('idleSaverMinutes'))||0;if(!n||busy()){last=Date.now();if(active)hide();return;}if(active){updateClock();return;}if(Date.now()-last>=n*60000)show();}
document.addEventListener('visibilitychange',function(){last=Date.now();if(active)hide();});setInterval(tick,1000);
})();
