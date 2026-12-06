import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name: 'maijian-offline-shell',
    generateBundle(_, bundle) {
      const paths = ['/', '/index.html', ...Object.keys(bundle).map(name => `/${name}`), '/icons/bread.svg', '/icons/food/butter-outline-regular.svg', '/icons/food/salt-outline-regular.svg', '/icons/food/sugar-outline-regular.svg'];
      const cache = `maijian-shell-${Date.now()}`;
      // Cloudflare canonicalizes /index.html to /. Cache fallback must use the non-redirected root response.
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const CACHE=${JSON.stringify(cache)};const PATHS=${JSON.stringify(paths)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PATHS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('maijian-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/')));return;}event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));});` });
    },
  }], publicDir: 'Assets/public', cacheDir: 'Build/Cache/vite',
  build: { outDir: 'Build/Debug/web', emptyOutDir: true },
  server: { host: '127.0.0.1', port: 4180, strictPort: true, proxy: { '/api': 'http://127.0.0.1:4181' } },
});
