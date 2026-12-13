/* Foxxum 0.2.4: compatibility bridge for original RC9 app. */
(function(){
 var root=document.documentElement;
 function theme(){var th=root.getAttribute('data-theme')||'midnightgold';if(!THEME_META[th])th='midnightgold';var l=document.getElementById('foxxum-theme'),url='css/foxxum/'+th+'.css?v=024';if(l.getAttribute('href')!==url)l.setAttribute('href',url);}
 var old=applyAppearance;applyAppearance=function(){old();theme();};theme();
 var defs=settingDefs;settingDefs=function(){return defs().filter(function(d){return ['overlayAlpha','cardAlpha','pageAlpha','userAgent','keepAwake','liveGrid'].indexOf(d.k)<0&&['pair','export','import'].indexOf(d.a)<0;});};
 openQr=function(){toast(hoL('الإضافة بالريموت في هذه النسخة','Use manual remote entry in this build'));};
 openLink=openQr;linkInit=function(){};
 ho226OpenYoutube=function(){toast(hoL('غير متاح في نسخة فوكسوم','Not available on Foxxum Alpha'));};
 exitApp=function(){try{Player.release();if(hoAudio)hoStop(hoAudio);}catch(e){}try{if(window.oipfApplicationManager){var a=window.oipfApplicationManager.getOwnerApplication(document);if(a){a.destroyApplication();return;}}}catch(e){}toast(hoL('اضغط زر الرجوع للخروج من الأداة','Use the TV Back / Exit key to leave Web App Tester'));};
 var sp=document.querySelectorAll('.flow-outline path');for(var i=0;i<sp.length;i++){var n=/--len:(\d+)/.exec(sp[i].getAttribute('style')||'');if(n){sp[i].style.strokeDasharray=n[1];sp[i].style.strokeDashoffset=n[1];}}
 // Source API errors must not be confused with a decoder failure.
 var originalToast=toast;toast=function(msg,err){if(err&&/network error/i.test(String(msg)))msg=hoL('خطأ اتصال: تحقق من HTTPS و CORS لدى المزود','Network error: check provider HTTPS / CORS');originalToast(msg,err);};
})();

function foxErasePersonal(){
 var keys=[], failed=false;
 try {Player.release();stopBg();}catch(e){}
 window.foxErasing=true;foxPrivateSession=true;foxSessionData={};
 state.streamToken++;state.testTok=(state.testTok||0)+1;
 ['cat','epg','epgx','guide','detail','resolve','test'].forEach(function(k){try{Net.cancel(k);}catch(e){}});
 try{Net.clear();}catch(e){}
 try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&(k.indexOf(HOBrand.name+'.')===0||k.indexOf(HOBrand.legacy+'.')===0||/^(ho\.|ho227\.|ho228\.|mdx_)/.test(k)||k==='ho2.migrated'))keys.push(k);}keys.forEach(function(k){localStorage.removeItem(k);});localStorage.setItem('ho2.migrated','1');}catch(e){failed=true;}
 Store.clear().then(function(ok){if(!ok||failed){window.foxErasing=false;toast(hoL('تعذر تأكيد المسح الكامل؛ امسح بيانات المتصفح','Could not confirm full erase; clear TV browser data'),true);return;}location.reload();});
}
