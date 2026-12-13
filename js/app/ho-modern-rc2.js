/* RC2 identity isolation and startup choice. */
var HO_RC2_CLASSIC_HUB=['live','vod','series','radio','quran','sources'];
function hoRC2Identity(){
 var modern=S.get('identity')==='modern', old=HUB[state.hi];
 HUB=modern?['live','vod','series','radio','quran','sources','settings']:HO_RC2_CLASSIC_HUB.slice();
 state.hi=Math.max(0,HUB.indexOf(old));
 document.documentElement.setAttribute('data-identity',modern?'modern':'classic');
 if(typeof renderHints==='function')renderHints();
}
function hoRC2ChooseIdentity(){
 if(S.get('identityChosen'))return;
 showModal({title:hoL('اختر الهوية البصرية','Choose visual identity'),name:hoL('يمكنك تغييرها لاحقاً من الإعدادات','You can switch later in Settings'),sidebar:true,opts:[['HO Classic',''],['HO Modern','']],onPick:function(i){S.set('identity',i?'modern':'classic');S.set('identityChosen',true);hoRC2Identity();applyAppearance();if(state.screen==='hub')renderHub();}});
}
(function(){
 document.addEventListener('visibilitychange',function(){document.documentElement.classList.toggle('ho-rc2-suspended',document.hidden);});
 var names={identity:['palette','Choose Classic or Modern'],saverHome:['moon','Activate on the home screen'],saverQuran:['moon','Activate during Quran listening'],saverRadio:['moon','Activate during radio listening'],saverBrightness:['sun','Brightness of clock and text'],saverClock:['clock','Time format in screen saver'],smartMemory:['chip','Remember successful playback engines'],smartClear:['db','Forget saved playback preferences']};
 Object.keys(names).forEach(function(k){SET_ICON_OF[k]=names[k][0];SET_DESC[k]=names[k][1];});
 var oldRender=renderSettings,oldMove=moveSettingsCursor,oldKey=onSettingsKey,oldOpen=openSettings;
 var pane='categories', category=0;
 function groups(){var out=[]; (state.set.defs||[]).forEach(function(d,i){if(d.h)out.push({title:d.h,start:i,end:Infinity});});out.forEach(function(g,i){if(out[i+1])g.end=out[i+1].start;g.rows=state.set.foc.map(function(n,j){return n>g.start&&n<g.end?j:-1;}).filter(function(j){return j>=0;});});return out;}
 function select(cat,first){var all=groups();category=wrapIndex(cat,all.length);if(all[category].rows.length&&(first||all[category].rows.indexOf(state.set.i)<0))state.set.i=all[category].rows[0];state.set.confirm=null;}
 function syncCategories(){
  var list=$('settings-list'),side=$('ho-rc2-settings-categories'),box=$('settings-box');
  if(!side){side=document.createElement('nav');side.id='ho-rc2-settings-categories';box.insertBefore(side,list);}
  var all=groups();if(!all.length)return;category=clamp(category,0,all.length-1);var g=all[category];
  side.classList.remove('hidden');if(box.getAttribute('data-pane')!==pane)box.setAttribute('data-pane',pane);
  var labels=all.map(function(group){return t(group.title);}),sig=JSON.stringify(labels);
  if(side._rc9Labels!==sig){side._rc9Labels=sig;side.innerHTML='';labels.forEach(function(label,i){var el=document.createElement('button');el.textContent=label;el.onclick=function(){pane='details';select(i,true);syncCategories();};side.appendChild(el);});}
  Array.prototype.forEach.call(side.children,function(el,i){el.classList.toggle('active',i===category);});
  var cursor=state.set.foc[state.set.i];
  Array.prototype.forEach.call(list.children,function(el){var d=el.getAttribute('data-d'),visible=d!==null&&Number(d)>g.start&&Number(d)<g.end;var display=visible?'':'none';if(el.style.display!==display)el.style.display=display;if(d!==null)el.classList.toggle('cursor',Number(d)===cursor);});
  var cur=list.querySelector('.srow.cursor');if(cur&&pane==='details')reveal(list,cur,false);else if(list.scrollTop)list.scrollTop=0;reveal(side,side.children[category],false);
 }
 $('settings-list').addEventListener('click',function(e){var el=e.target;while(el&&el!==$('settings-list')&&!el.classList.contains('srow'))el=el.parentElement;if(!el||el===$('settings-list'))return;var at=state.set.foc.indexOf(Number(el.getAttribute('data-d')));if(at<0)return;if(state.set.i!==at)state.set.confirm=null;pane='details';state.set.i=at;renderSettings();onSettingsKey(KEY.ENTER);});
 openSettings=function(){pane='categories';category=0;oldOpen();};
 renderSettings=function(){oldRender();syncCategories();};
 moveSettingsCursor=function(){oldMove();};
 onSettingsKey=function(k){
  var all=groups();if(!all.length)return;
  if(k===KEY.LEFT||k===KEY.RIGHT){pane=(k===KEY.RIGHT)?'details':'categories';var hadConfirm=!!state.set.confirm;select(category,false);if(hadConfirm)renderSettings();else syncCategories();return;}
  if(k===KEY.UP||k===KEY.DOWN){var delta=k===KEY.UP?-1:1,hadConfirm=!!state.set.confirm;if(pane==='categories')select(category+delta,true);else{var rows=all[category].rows;if(!rows.length)return;state.set.i=rows[wrapIndex(rows.indexOf(state.set.i)+delta,rows.length)];state.set.confirm=null;}if(hadConfirm)renderSettings();else if(pane==='details')moveSettingsCursor();else syncCategories();return;}
  if(k===KEY.ENTER&&pane==='categories'){pane='details';syncCategories();return;}
  if((k===KEY.BACK||k===KEY.BACK_ALT)&&pane==='details'){pane='categories';var hadConfirm=!!state.set.confirm;state.set.confirm=null;if(hadConfirm)renderSettings();else syncCategories();return;}
  if(k===KEY.ENTER&&!all[category].rows.length)return;
  oldKey(k);
 };
})();
