'use strict';
const CACHE = 'neon-overdrive-v6';
const CORE = [
  './', './index.html', './game.js?v=6', './manifest.webmanifest?v=6',
  './icon-180.png', './icon-192.png', './icon-512.png',
  './neon_drive.mp3', './voltage.mp3', './overdrive.mp3'
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Cache assets individually so one optional icon/audio failure cannot block the app update.
    await Promise.all(CORE.map(async path => {
      try { const response=await fetch(path,{cache:'reload'}); if(response.ok) await cache.put(path,response); }
      catch (_) { /* Online use still works; missing items can be cached on first request. */ }
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('neon-overdrive-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  const isDocument=req.mode==='navigate'||url.pathname.endsWith('/index.html');
  const isCode=url.pathname.endsWith('/game.js')||url.pathname.endsWith('/sw.js');
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(isDocument||isCode){
      try{
        const fresh=await fetch(req,{cache:'no-cache'});
        if(fresh&&fresh.ok)cache.put(req,fresh.clone()).catch(()=>{});
        return fresh;
      }catch(_){
        const hit=await cache.match(req,{ignoreSearch:true});
        if(hit)return hit;
        if(isDocument)return(await cache.match('./index.html'))||Response.error();
        return Response.error();
      }
    }
    const hit=await cache.match(req,{ignoreSearch:true});
    if(hit)return hit;
    try{
      const fresh=await fetch(req);
      if(fresh&&fresh.ok)cache.put(req,fresh.clone()).catch(()=>{});
      return fresh;
    }catch(_){return Response.error();}
  })());
});
