/* Huisje, Boompje, Beestje: saves each drill's best and latest score in this browser
   (key "hbb-scores"), and shows the best score next to each drill. Synced to Google Drive
   by the main page when Drive sync is set up. */
(function(){
  var KEY='hbb-scores';
  var lesson=(location.pathname.split('/').pop()||'').replace(/\.html$/,'');
  function all(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){return {}}}
  function labelFor(mode){
    var inp=document.querySelector('input[name=mode][value="'+mode+'"]');
    if(!inp)return mode;
    var lab=inp.parentElement.cloneNode(true),b=lab.querySelector('.best');if(b)b.remove();
    return lab.textContent.trim();
  }
  function save(mode,s,n){
    if(!n)return;
    var a=all(),l=a[lesson]=a[lesson]||{},first=!l[mode],d=l[mode]||{best:0,bestN:n,rounds:0};
    d.label=labelFor(mode);d.rounds=(d.rounds||0)+1;d.last=s;d.lastN=n;d.at=Date.now();
    if(first||s/n>=(d.best||0)/(d.bestN||n)){d.best=s;d.bestN=n}
    l[mode]=d;
    try{localStorage.setItem(KEY,JSON.stringify(a))}catch(e){}
    decorate();
  }
  function decorate(){
    var l=all()[lesson]||{};
    document.querySelectorAll('input[name=mode]').forEach(function(inp){
      var lab=inp.parentElement,t=lab.querySelector('.best'),d=l[inp.value];
      if(!d){if(t)t.remove();return}
      if(!t){t=document.createElement('span');t.className='best';lab.appendChild(t)}
      t.textContent='best '+d.best+'/'+d.bestN;
      t.title='Last round: '+d.last+'/'+d.lastN+' · '+d.rounds+(d.rounds===1?' round':' rounds');
    });
  }
  var st=document.createElement('style');
  st.textContent='.best{margin-left:4px;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700;background:var(--voks);color:var(--vok);white-space:nowrap}';
  document.head.appendChild(st);
  window.hbbScores={save:save,decorate:decorate,all:all};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',decorate);else decorate();
  window.addEventListener('storage',function(e){if(e.key===KEY)decorate()});
})();
