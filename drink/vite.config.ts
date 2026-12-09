import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins:[react(),{name:'drink-offline-shell',generateBundle(_,bundle){
    const cache=`drink-shell-${Date.now()}`,paths=['/',...Object.keys(bundle).map(name=>`/${name}`),'/drink.svg','/art/jasmine-sprig.png','/art/default-avatar.png'];
    this.emitFile({type:'asset',fileName:'sw.js',source:`const CACHE=${JSON.stringify(cache)},PATHS=${JSON.stringify(paths)};self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PATHS)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('drink-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>caches.match('/')));else e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});`});
  }}],
  publicDir:'Assets/public',cacheDir:'Build/Cache/vite',
  build:{outDir:'Build/Debug/web',emptyOutDir:true},
  server:{host:'127.0.0.1',port:4280,strictPort:true,proxy:{'/api':'http://127.0.0.1:4281'}},
});
