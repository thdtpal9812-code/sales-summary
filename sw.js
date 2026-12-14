// GENORAY 매출보고 오프라인 지원: 화면(대시보드·매뉴얼)은 인터넷이 되면 항상 최신본을 받고, 끊기면 마지막으로 받은 사본을 엽니다.
const CACHE='sales-report-v3';
const PAGE='./index.html';
const ASSETS=['./manual.html','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/maskable-512.png','./icons/apple-touch-icon.png','./icons/favicon-32.png'];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})));
    const page=await fetch(PAGE,{cache:'reload'});
    if(page.ok)await cache.put(PAGE,page);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key!==CACHE)await caches.delete(key);
    await self.clients.claim();
  })());
});

function withTimeout(promise,ms){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('timeout')),ms);
    promise.then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)});
  });
}

async function pageResponse(request,key){
  const cache=await caches.open(CACHE);
  try{
    const fresh=await withTimeout(fetch(request,{cache:'no-cache'}),8000);
    if(fresh.ok){await cache.put(key,fresh.clone());return fresh}
    throw new Error('status '+fresh.status);
  }catch(error){
    const cached=await cache.match(key);
    if(cached)return cached;
    throw error;
  }
}

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  const scope=new URL(self.registration.scope);
  const isPage=request.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===scope.pathname+'index.html');
  if(isPage){event.respondWith(pageResponse(request,PAGE));return}
  // 매뉴얼도 배포 직후 바로 새 내용이 보이도록 최신본을 먼저 받습니다.
  if(request.mode==='navigate'&&url.pathname===scope.pathname+'manual.html'){event.respondWith(pageResponse(request,'./manual.html'));return}
  // 공유 업로드 데이터(data/)는 항상 최신본을 먼저 받고, 끊겼을 때만 마지막 사본을 씁니다.
  if(url.pathname.startsWith(scope.pathname+'data/')){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      try{const fresh=await fetch(request,{cache:'no-store'});if(fresh.ok)await cache.put(url.pathname,fresh.clone());return fresh}
      catch(error){const cached=await cache.match(url.pathname);if(cached)return cached;throw error}
    })());
    return;
  }
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(request,{ignoreSearch:true});
    const network=fetch(request).then(response=>{if(response.ok)cache.put(request,response.clone());return response}).catch(()=>cached);
    return cached||network;
  })());
});
