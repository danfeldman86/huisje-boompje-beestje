/* Huisje, Boompje, Beestje: Google Drive sync.
   Saves everyone's progress (Werkwoorden, Zeg het maar, Inburgering A2 and all drill scores)
   to a private, hidden app folder in their own Google Drive, and merges it on every device.
   Turned on by putting a Google OAuth client ID in sync-config.js. Inactive inside Claude. */
(function(){
  var box=document.getElementById('sync');
  if(!box)return;
  var CID=((window.HBB_SYNC||{}).googleClientId||'').trim();
  if(!CID||window.claude){box.remove();return}

  var SCOPE='https://www.googleapis.com/auth/drive.appdata',FILE='hbb-progress.json';
  var META='hbb-sync-meta',ON='hbb-drive-on';
  var token=null,exp=0,fileId=null,busy=false,again=false,client=null,lastSync=0,timer=0,lastSnap={},state='off';

  var ls={get:function(k){try{return localStorage.getItem(k)}catch(e){return null}},
          set:function(k,v){try{localStorage.setItem(k,v)}catch(e){}},
          del:function(k){try{localStorage.removeItem(k)}catch(e){}}};
  function isSynced(k){return k==='dutchverbs.v1'||k==='inb-a2-v1'||k==='hbb-scores'||k.indexOf('zhm:')===0}
  function keys(){var o=[];try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&isSynced(k))o.push(k)}}catch(e){}return o}
  function snapshot(){var o={};keys().forEach(function(k){o[k]=ls.get(k)});return o}
  function meta(){try{return JSON.parse(ls.get(META)||'{}')||{}}catch(e){return {}}}
  function saveMeta(m){ls.set(META,JSON.stringify(m))}
  // Record when each synced key last changed on this device.
  function stamp(){
    var m=meta(),s=snapshot(),now=Date.now(),changed=false;
    for(var k in s)if(s[k]!==lastSnap[k]){m[k]=now;changed=true}
    lastSnap=s;if(changed)saveMeta(m);return changed;
  }
  // First look on this visit: data that has never been synced counts as old (time 1).
  (function(){var m=meta(),s=snapshot();for(var k in s)if(!m[k])m[k]=1;saveMeta(m);lastSnap=s})();

  /* ---------- UI ---------- */
  box.innerHTML='<div class="sync-st"><span class="sync-dot" id="syncDot"></span><span id="syncText"></span></div>'
    +'<div class="sync-row"><button type="button" class="sync-btn" id="syncBtn"></button><button type="button" class="sync-link" id="syncOut" hidden>Disconnect</button></div>';
  var $t=document.getElementById('syncText'),$b=document.getElementById('syncBtn'),$o=document.getElementById('syncOut'),$d=document.getElementById('syncDot');
  function ago(t){var s=Math.round((Date.now()-t)/1000);if(s<45)return 'just now';var m=Math.round(s/60);if(m<60)return m+' min ago';var h=Math.round(m/60);return h+(h===1?' hour ago':' hours ago')}
  function render(){
    var on=!!ls.get(ON),live=valid();
    $o.hidden=!on;
    if(state==='busy'){$t.textContent='Syncing with Google Drive…';$b.textContent='Syncing…';$b.disabled=true;$d.className='sync-dot busy';return}
    $b.disabled=false;
    if(state==='error'){$t.textContent='Sync didn’t work. Check your connection and try again.';$b.textContent='Try again';$d.className='sync-dot err';return}
    if(!on){$t.textContent='Save your progress to Google Drive to use it on all your devices.';$b.textContent='Sign in with Google';$d.className='sync-dot';return}
    if(live&&lastSync){$t.textContent='Synced with Google Drive · '+ago(lastSync);$b.textContent='Sync now';$d.className='sync-dot ok';return}
    $t.textContent='Google Drive is connected. Tap anywhere to sync.';$b.textContent='Sync now';$d.className='sync-dot';
  }
  render();setInterval(render,30000);

  /* ---------- Google sign-in (token model, no server) ---------- */
  function valid(){return token&&Date.now()<exp}
  function loadGis(){return new Promise(function(res,rej){
    if(window.google&&google.accounts&&google.accounts.oauth2)return res();
    var s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=function(){res()};s.onerror=function(){rej(new Error('gis'))};document.head.appendChild(s);
  })}
  function getClient(){
    if(client)return client;
    client=google.accounts.oauth2.initTokenClient({client_id:CID,scope:SCOPE,
      callback:function(r){
        if(!r||r.error||!r.access_token){state='error';render();return}
        if(google.accounts.oauth2.hasGrantedAllScopes&&!google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE)){state='error';render();return}
        token=r.access_token;exp=Date.now()+(Number(r.expires_in||3600)-60)*1000;ls.set(ON,'1');sync(true);
      },
      error_callback:function(){declined=true;state=ls.get(ON)?'idle':'off';render()}});
    return client;
  }
  loadGis().then(getClient).catch(function(){});
  function signIn(){
    loadGis().then(function(){getClient().requestAccessToken({prompt:ls.get(ON)?'':'consent'})}).catch(function(){state='error';render()});
  }
  $b.addEventListener('click',function(){
    if(valid()){sync(true);return}
    declined=false;signIn();
  });
  // Already connected on this device: the first tap anywhere renews Google's sign-in and syncs.
  // (Google only renews it after a tap or click, so it can't happen silently on load.)
  var declined=false,lastTry=0;
  function autoTap(e){
    if(valid()||declined||!ls.get(ON)||busy)return;
    if(e&&e.target&&e.target.closest&&e.target.closest('#sync'))return;
    if(!(window.google&&google.accounts&&google.accounts.oauth2)||Date.now()-lastTry<60000)return;
    lastTry=Date.now();getClient().requestAccessToken({prompt:''});
  }
  document.addEventListener('click',autoTap,true);
  function hookFrame(){try{var d=document.getElementById('frame').contentDocument;if(d&&!d.__hbbTap){d.__hbbTap=1;d.addEventListener('click',autoTap,true)}}catch(e){}}
  $o.addEventListener('click',function(){
    try{if(token&&google.accounts.oauth2.revoke)google.accounts.oauth2.revoke(token,function(){})}catch(e){}
    token=null;exp=0;fileId=null;lastSync=0;ls.del(ON);state='off';render();
  });

  /* ---------- Drive REST ---------- */
  function api(method,url,body,type){
    var h={Authorization:'Bearer '+token};if(type)h['Content-Type']=type;
    return fetch(url,{method:method,headers:h,body:body}).then(function(r){
      if(r.status===401){token=null;exp=0;throw new Error('auth')}
      return r;
    });
  }
  function findFile(){
    var q=encodeURIComponent("name='"+FILE+"' and trashed=false");
    return api('GET','https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=10&orderBy=modifiedTime%20desc&fields=files(id)&q='+q)
      .then(function(r){if(!r.ok)throw new Error('list '+r.status);return r.json()}).then(function(j){return j.files&&j.files[0]?j.files[0].id:null});
  }
  function download(id){
    return api('GET','https://www.googleapis.com/drive/v3/files/'+id+'?alt=media').then(function(r){
      if(r.status===404)return null;if(!r.ok)throw new Error('get '+r.status);return r.json().catch(function(){return null});
    });
  }
  function upload(id,data){
    var json=JSON.stringify(data);
    if(id)return api('PATCH','https://www.googleapis.com/upload/drive/v3/files/'+id+'?uploadType=media',json,'application/json')
      .then(function(r){if(!r.ok)throw new Error('put '+r.status);return id});
    var b='hbb'+Math.random().toString(36).slice(2);
    var body='--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name:FILE,parents:['appDataFolder']})
      +'\r\n--'+b+'\r\nContent-Type: application/json\r\n\r\n'+json+'\r\n--'+b+'--';
    return api('POST','https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',body,'multipart/related; boundary='+b)
      .then(function(r){if(!r.ok)throw new Error('create '+r.status);return r.json()}).then(function(j){return j.id});
  }

  /* ---------- merge: newest change per item wins ---------- */
  function sync(manual){
    if(!valid()){render();return Promise.resolve()}
    if(busy){again=true;return Promise.resolve()}
    busy=true;if(manual){state='busy';render()}
    stamp();
    var pulled=false;
    return (fileId?Promise.resolve(fileId):findFile()).then(function(id){fileId=id;return id?download(id):null})
      .then(function(remote){
        var rk=(remote&&remote.v===1&&remote.keys)||{},m=meta(),push=!fileId,all={};
        Object.keys(rk).forEach(function(k){all[k]=1});keys().forEach(function(k){all[k]=1});
        Object.keys(all).forEach(function(k){
          if(!isSynced(k))return;
          var R=rk[k],lt=m[k]||0,lv=ls.get(k);
          if(R&&R.t>lt){if(R.v!==lv){ls.set(k,R.v);pulled=true}m[k]=R.t}
          else if(lv!==null&&(!R||lt>R.t))push=true;
        });
        saveMeta(m);lastSnap=snapshot();
        if(!push)return;
        var out={v:1,saved:Date.now(),keys:{}};
        keys().forEach(function(k){out.keys[k]={v:ls.get(k),t:m[k]||1}});
        return upload(fileId,out).then(function(id){fileId=id});
      })
      .then(function(){lastSync=Date.now();state='idle';if(pulled)reloadLesson();labelLesson()})
      .catch(function(e){state=(e&&e.message==='auth')?'idle':'error';if(e&&e.message==='auth')lastSync=0})
      .then(function(){busy=false;render();if(again){again=false;sync(false)}});
  }
  function reloadLesson(){try{var f=document.getElementById('frame');if(f&&f.contentWindow)f.contentWindow.location.reload()}catch(e){}}
  function labelLesson(){try{var d=document.getElementById('frame').contentDocument,el=d&&d.getElementById('sync');if(el&&valid())el.textContent='Progress synced with Google Drive'}catch(e){}}
  var fr=document.getElementById('frame');if(fr){fr.addEventListener('load',labelLesson);fr.addEventListener('load',hookFrame);hookFrame()}

  // Watch for new progress and upload it a few seconds later while signed in.
  setInterval(function(){if(stamp()&&valid()){clearTimeout(timer);timer=setTimeout(function(){sync(false)},3000)}},3000);
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'&&valid()&&stamp())sync(false)});
  window.hbbDriveSync={sync:sync,state:function(){return {state:state,valid:valid(),fileId:fileId,lastSync:lastSync}}};
})();
