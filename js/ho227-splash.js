/* 2.2.7: animation completion, not application startup time. */
(function(){
 var running=false,finished=false,callbacks=[];
 window.ho227StartSplash=function(cb){
  if(typeof cb==='function')callbacks.push(cb);
  if(finished){flush();return;} if(running)return;running=true;
  var scene=document.querySelector('.flow226'), marker=scene&&scene.querySelector('.ho227-end'), img=scene&&scene.querySelector('.flow-fill');
  var timer=0, begun=false, imageTimer=0;
  function finish(){if(finished)return;finished=true;clearTimeout(timer);clearTimeout(imageTimer);if(scene)scene.classList.add('ho227-done');flush();}
  function begin(){if(begun||finished)return;begun=true;clearTimeout(imageTimer);
   requestAnimationFrame(function(){requestAnimationFrame(function(){
    if(!scene||!marker||document.documentElement.classList.contains('noanim')||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)){finish();return;}
    marker.addEventListener('animationend',function(e){if(e.target===marker&&e.animationName==='ho227Hold')finish();});
    scene.classList.add('ho227-running');
    // Emergency completion only for engines which never dispatch animationend. Show the final frame before leaving.
    timer=setTimeout(function(){scene.classList.add('ho227-done');setTimeout(finish,800);},5000);
   });});
  }
  if(!img||img.complete)begin();else{img.addEventListener('load',begin);img.addEventListener('error',begin);imageTimer=setTimeout(begin,1800);}
 };
 function flush(){var q=callbacks.splice(0);q.forEach(function(fn){try{fn();}catch(e){setTimeout(function(){throw e;},0);}});}
})();
