const CACHE='listok-shell-v1';
const assets=['./','./index.html','./app.mjs','./model.mjs','./style.css','./app.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
const urls=new Set(assets.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 for(const path of assets){
  const response=await fetch(new URL(path,self.registration.scope),{cache:'reload',redirect:'error'});
  if(!response.ok)throw new Error('Missing app asset: '+path);
  if((path==='./'||path==='./index.html')&&!(await response.clone().text()).includes('id="modal"'))throw new Error('Expected Listok app shell');
  await cache.put(new URL(path,self.registration.scope),response);
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('listok-shell-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||!urls.has(request.url))return;
 event.respondWith((async()=>{
  const cached=await (await caches.open(CACHE)).match(request);
  if(request.mode==='navigate'){
   try{
    const response=await fetch(request);
    return response.status>=500&&cached?cached:response;
   }catch(error){if(cached)return cached;throw error;}
  }
  return cached||fetch(request);
 })());
});
