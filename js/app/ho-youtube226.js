'use strict';
function ho226YoutubeIcon(){return "<svg viewBox=\"0 0 100 100\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linejoin=\"round\"><rect x=\"7\" y=\"23\" width=\"86\" height=\"54\" rx=\"15\"/><path d=\"M43 37L65 50L43 63Z\" fill=\"currentColor\" stroke=\"none\"/></svg>";}
function ho226StopForYoutube(){stopBg();try{Player.release();}catch(e){}if(typeof hoAudio!=='undefined'&&hoAudio){try{hoStop(hoAudio);}catch(e){}}}
var ho226LaunchPending=false;
function ho226OpenYoutube(){
 if(ho226LaunchPending)return;ho226LaunchPending=true;ho226StopForYoutube();
 var ids=['9Ur5IzDKqV.TizenYouTube','111299001912'],done=false;
 function finish(ok){if(done)return;done=true;clearTimeout(deadline);ho226LaunchPending=false;if(!ok)toast(hoL('تطبيق YouTube الرسمي غير متاح','Official YouTube app unavailable'),true);}
 var deadline=setTimeout(function(){finish(false);},10000);
 function launch(i){if(done)return;if(i>=ids.length){finish(false);return;}try{tizen.application.launch(ids[i],function(){finish(true);},function(){launch(i+1);});}catch(e){launch(i+1);}}
 try{tizen.application.getAppsInfo(function(apps){if(done)return;apps.filter(function(a){return /^youtube$/i.test(a.name||'');}).forEach(function(a){if(a.id&&ids.indexOf(a.id)<0)ids.unshift(a.id);});launch(0);},function(){launch(0);});}catch(e){launch(0);}
}
document.addEventListener('visibilitychange',function(){document.documentElement.classList.toggle('ho226-youtube',document.hidden);});
