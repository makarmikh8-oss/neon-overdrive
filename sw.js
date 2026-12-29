'use strict';
const CACHE='neon-overdrive-x-v1.0-r2';
const CORE=[
 './','./index.html','./game.js?v=1.0-r2','./manifest.webmanifest?v=1.0-r2',
 './icon-180.png','./icon-192.png','./icon-512.png',
 './stereo_madness_x.mp3','./dry_out_x.mp3','./cant_let_go_x.mp3','./jumper_x.mp3','./fingerdash_x.mp3','./platform_zero_x.mp3','./pulse_tower_x.mp3'
];
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await Promise.all(CORE.map(async path=>{
   try{const response=await fetch(path,{cache:'reload'});if(response.ok)await cache.put(path,response);}catch(_){/* Optional offline assets can be fetched on first use. */}
  }));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('neon-overdrive-')&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;
 const url=new URL(req.url);if(url.origin!==self.location.origin)return;
 const documentRequest=req.mode==='navigate'||url.pathname.endsWith('/index.html');
 const codeRequest=url.pathname.endsWith('/game.js')||url.pathname.endsWith('/sw.js');
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  if(documentRequest||codeRequest){
   try{const fresh=await fetch(req,{cache:'no-cache'});if(fresh&&fresh.ok)cache.put(req,fresh.clone()).catch(()=>{});return fresh;}
   catch(_){const hit=await cache.match(req,{ignoreSearch:true});if(hit)return hit;if(documentRequest)return(await cache.match('./index.html'))||Response.error();return Response.error();}
  }
  const hit=await cache.match(req,{ignoreSearch:true});if(hit)return hit;
  try{const fresh=await fetch(req);if(fresh&&fresh.ok)cache.put(req,fresh.clone()).catch(()=>{});return fresh;}catch(_){return Response.error();}
 })());
});
