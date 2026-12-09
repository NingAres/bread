import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from './api.mjs';
import { exampleWorkspace } from '../src/domain/examples.ts';
import worker from './worker.mjs';
const origin='https://drink.betterclipboard.top',environment='drink-production';
function request(workspace,env=environment){return new Request(origin+'/api/workspace',{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json','X-Drink-Environment':env},body:JSON.stringify({protocol:1,operationId:crypto.randomUUID(),baseRevision:0,workspace})});}
test('饮品API校验app与环境，账户来自已验证身份，不接受请求体owner',async()=>{
  let saved;const api=createApi({authenticate:async()=>({owner:'verified-user'}),database:{save:async(owner,revision,id,workspace)=>{saved={owner,workspace};return {status:'applied',revision:1};}},environment,origin});const w=exampleWorkspace();w.owner='spoofed';assert.equal((await api(request(w))).status,200);assert.equal(saved.owner,'verified-user');assert.equal((await api(request(w,'bread-production'))).status,409);delete w.app;assert.equal((await api(request(w))).status,400);
});
test('Worker隔离饮品环境，限制大请求并保留同源身份边界',async()=>{
  const env={APP_ENVIRONMENT:environment,APP_ORIGIN:origin,ASSETS:{fetch:async()=>new Response('drink')}};const config=await (await worker.fetch(new Request(origin+'/api/config'),env)).json();assert.equal(config.environment,environment);assert.equal(config.configured,false);assert.equal((await worker.fetch(new Request(origin+'/api/auth/sign-in/email',{method:'POST',body:'x'.repeat(1024*1024+1)}),env)).status,413);
});
