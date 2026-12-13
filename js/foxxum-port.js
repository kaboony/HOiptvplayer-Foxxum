/* Foxxum 0.1.0: compatibility bridge for original RC9 app. */
(function(){
 var root=document.documentElement;
 function theme(){var th=root.getAttribute('data-theme')||'midnightgold';if(!THEME_META[th])th='midnightgold';var l=document.getElementById('foxxum-theme'),url='css/foxxum/'+th+'.css?v=010';if(l.getAttribute('href')!==url)l.setAttribute('href',url);}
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
