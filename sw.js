/* Wartungsübersicht · Service Worker v2.0.1 – Netzwerk zuerst, Cache nur als Offline-Fallback */
var CACHE_PREFIX='wartung-';
var VERSION_URL='./version.json';
var ASSETS=['./','./index.html','./manifest.json','./icon-180.png','./icon-192.png','./icon-512.png'];
function cacheName(){
  return fetch(VERSION_URL,{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){return CACHE_PREFIX+d.version;}).catch(function(){return CACHE_PREFIX+'offline';});
}
self.addEventListener('install',function(e){
  self.skipWaiting();
  e.waitUntil(cacheName().then(function(name){
    return caches.open(name).then(function(cache){
      // einzeln & tolerant: ein fehlendes Asset darf die Installation nicht verhindern
      return Promise.all(ASSETS.map(function(u){
        return fetch(new Request(u,{cache:'reload'})).then(function(r){if(r&&r.ok)return cache.put(u,r);}).catch(function(){});
      }));
    });
  }));
});
self.addEventListener('activate',function(e){
  e.waitUntil(cacheName().then(function(name){
    return caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){return k.indexOf(CACHE_PREFIX)===0&&k!==name;}).map(function(k){return caches.delete(k);}));
    });
  }).then(function(){return self.clients.claim();}));
});
function networkFirst(req,timeoutMs){
  return new Promise(function(resolve){
    var done=false;
    function fallback(){
      return caches.match(req,{ignoreSearch:true}).then(function(c){
        if(c)return c;
        return caches.keys().then(function(keys){
          var chain=Promise.resolve(null);
          keys.forEach(function(k){chain=chain.then(function(f){if(f)return f;return caches.open(k).then(function(cc){return cc.match('./index.html').then(function(x){return x||cc.match('./');});});});});
          return chain;
        });
      }).then(function(c){
        return c||new Response('<meta charset="utf-8"><body style="font-family:sans-serif;background:#1c2430;color:#fff;padding:30px"><h2>Offline noch nicht bereit</h2><p>Die App wurde noch nie mit Internet vollständig geladen. Bitte einmal mit Internet öffnen, 10 Sekunden warten und die App neu starten.</p>',{headers:{'Content-Type':'text/html;charset=utf-8'}});
      });
    }
    var t=setTimeout(function(){if(done)return;fallback().then(function(c){if(c&&!done){done=true;resolve(c);}});},timeoutMs);
    fetch(req,{cache:'no-store'}).then(function(r){
      if(done)return;
      done=true;clearTimeout(t);
      if(r&&r.ok){var copy=r.clone();cacheName().then(function(n){caches.open(n).then(function(c){c.put(req,copy);});});}
      resolve(r);
    }).catch(function(){clearTimeout(t);if(done)return;fallback().then(function(c){done=true;resolve(c||Response.error());});});
  });
}
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url=new URL(req.url);
  if(url.origin!==location.origin)return;
  var p=url.pathname;
  if(req.mode==='navigate'||p.endsWith('/')||p.endsWith('index.html')||p.endsWith('version.json')){
    e.respondWith(networkFirst(req,p.endsWith('version.json')?3000:5000));
    return;
  }
  e.respondWith(caches.match(req).then(function(c){
    return c||fetch(req).then(function(r){
      if(r&&r.ok){var copy=r.clone();cacheName().then(function(n){caches.open(n).then(function(cc){cc.put(req,copy);});});}
      return r;
    });
  }));
});
