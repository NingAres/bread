import { spawn } from 'node:child_process';
import { startServer } from './server.mjs';

const server = startServer();
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit', windowsHide: true });
function stop() { vite.kill(); server.close(); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
vite.on('exit', code => { server.close(); process.exitCode = code ?? 0; });
