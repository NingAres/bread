import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { Repository } from './repository.ts';
import { SyncEngine } from './sync.ts';
import { createBackup,readBackup } from './backup.ts';
import { exampleWorkspace } from '../domain/examples.ts';
import { emptyWorkspace } from '../domain/workspace.ts';

test('离线配方与试做修改在重启后保留，未确认操作重试保留原ID',async()=>{
  const factory=new IDBFactory(),r=new Repository(factory);await r.open('drink-dev:guest',exampleWorkspace());await r.edit(w=>({...w,recipes:w.recipes.map((i,n)=>n===0?{...i,notes:'离线试做'}:i)}));const pending=(await r.prepare()).pending!;r.close();const next=new Repository(factory);await next.open('drink-dev:guest');assert.equal(next.getSnapshot()!.workspace.recipes[0].notes,'离线试做');assert.deepEqual((await next.prepare()).pending,pending);next.close();
});
test('两设备同步、确认丢失重试、双版本与账户空间隔离',async()=>{
  const factory=new IDBFactory(),a=new Repository(factory,'a'),b=new Repository(factory,'b');await a.open('dev:alice',exampleWorkspace(),true);await b.open('dev:alice',emptyWorkspace());let revision=0,workspace:any=null;const receipts=new Map();let lose=true;const api={read:async()=>({revision,workspace:structuredClone(workspace)}),save:async(p:any)=>{if(receipts.has(p.id))return receipts.get(p.id);if(p.revision!==revision)return {status:'conflict' as const,revision,workspace:structuredClone(workspace)};workspace=structuredClone(p.workspace);const result={status:'applied' as const,revision:++revision};receipts.set(p.id,result);if(lose){lose=false;throw new Error('确认丢失');}return result;}};const ae=new SyncEngine(a,api),be=new SyncEngine(b,api);await assert.rejects(ae.synchronize());await ae.synchronize();assert.equal(revision,1);await be.synchronize();assert.equal(b.getSnapshot()!.workspace.recipes.length,2);
  await a.edit(w=>({...w,recipes:w.recipes.map((r,n)=>n===0?{...r,notes:'A'}:r)}));await b.edit(w=>({...w,recipes:w.recipes.map((r,n)=>n===0?{...r,notes:'B'}:r)}));await ae.synchronize();await be.synchronize();assert.equal(b.getSnapshot()!.conflicts.length,1);await b.resolve('recipes:jasmine-milk','both');assert.equal(b.getSnapshot()!.workspace.recipes.length,3);await b.open('dev:bob');assert.equal(b.getSnapshot()!.workspace.recipes.length,0);a.close();b.close();
});
test('备份带校验，损坏与跨应用导入拒绝，恢复保留此前副本',async()=>{
  const r=new Repository(new IDBFactory());await r.open('dev:guest',exampleWorkspace());const backup=await createBackup(r.getSnapshot()!);assert.equal((await readBackup(backup)).app,'drink');await assert.rejects(readBackup(backup.replace('茉莉','乌龙')),/校验/);await r.restore(emptyWorkspace());assert.ok(r.getSnapshot()!.archives.length);assert.equal(r.getSnapshot()!.workspace.recipes.length,0);r.close();
});
