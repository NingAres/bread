import { StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './app.css';
import './polish.css';
import './account.css';
import { runtime } from './data/runtime';

const root = createRoot(document.getElementById('root')!);
function Startup() {
  const state = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  if (state.envelope) return <App/>;
  if (state.loading) return <div className="app-loading">正在读取本机配方…</div>;
  return <div className="app-loading"><h1>暂时无法读取本机配方</h1><p role="alert">{state.error}</p><button className="primary" onClick={() => location.reload()}>重新读取</button><p>原有数据未被重置。</p></div>;
}
root.render(<StrictMode><Startup/></StrictMode>);
void runtime.initialize();
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* Storage still works; offline shell availability is reported in release checks. */ });
