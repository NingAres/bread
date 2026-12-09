import { createRoot } from 'react-dom/client';
import App from './App';
import { runtime } from './data/runtime';

void runtime.initialize();
createRoot(document.getElementById('root')!).render(<App/>);
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load',()=>{void navigator.serviceWorker.register('/sw.js').catch(()=>{});});
