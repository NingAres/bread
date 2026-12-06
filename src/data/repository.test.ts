import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { Repository } from './repository.ts';
import { SyncEngine } from './sync.ts';
import { initialWorkspace } from '../domain/workspace.ts';
import { createBackup, readBackup } from './backup.ts';
import type { SyncApi, SaveResult } from './sync.ts';
import type { Remote } from './repository.ts';
import { legacyInitialLibrary, initialLibrary } from '../domain/excel-library.ts';

function server(): SyncApi & { snapshot: Remote; receipts: Map<string, SaveResult>; loseResponse: boolean } {
  return {
    snapshot: { revision: 0, workspace: null }, receipts: new Map(), loseResponse: false,
    async read() { return structuredClone(this.snapshot); },
    async save(pending) {
      const receipt = this.receipts.get(pending.id);
      if (receipt) return structuredClone(receipt);
      const result: SaveResult = pending.revision === this.snapshot.revision ? { status: 'applied', revision: this.snapshot.revision + 1 } : { status: 'conflict', ...structuredClone(this.snapshot) };
      if (result.status === 'applied') this.snapshot = { revision: result.revision, workspace: structuredClone(pending.workspace) };
      this.receipts.set(pending.id, result);
      if (this.loseResponse) { this.loseResponse = false; throw new Error('response lost after commit'); }
      return structuredClone(result);
    },
  };
}

test('旧云资料补导与清理后同步，重启和第二设备不复活旧预置项或丢失升级前副本', async () => {
  const legacy = initialWorkspace(); delete legacy.sourceLibraryVersion; legacy.library = legacyInitialLibrary();
  const api = server(); api.snapshot = {revision:4,workspace:legacy};
  const factory = new IDBFactory();
  const repository = new Repository(factory); await repository.open('dev:alice',{schema:1,recipes:[],library:[],preRecipes:[],usage:{}});
  await new SyncEngine(repository,api).synchronize();
  assert.deepEqual(api.snapshot.workspace!.library,initialLibrary());
  assert.equal(repository.getSnapshot()!.conflicts.length,0);
  assert.ok(repository.getSnapshot()!.archives.some(archive=>archive.workspace.library.some(item=>item.id==='salted-butter')));
  await repository.edit(w=>{w.library=w.library.filter(item=>item.id!=='excel-cost-12');return w;});
  await new SyncEngine(repository,api).synchronize();
  repository.close();
  const reopened = new Repository(factory); await reopened.open('dev:alice'); await new SyncEngine(reopened,api).synchronize();
  assert.equal(reopened.getSnapshot()!.workspace.library.some(item=>item.id==='excel-cost-12'),false);
  const second = new Repository(new IDBFactory()); await second.open('dev:alice',{schema:1,recipes:[],library:[],preRecipes:[],usage:{}}); await new SyncEngine(second,api).synchronize();
  assert.deepEqual(second.getSnapshot()!.workspace.library,reopened.getSnapshot()!.workspace.library);
});

test('本地旧库打开时升级并保留恢复记录，未确认的待发送内容不被修改', async () => {
  const legacy = initialWorkspace(); delete legacy.sourceLibraryVersion; legacy.library = legacyInitialLibrary();
  const factory = new IDBFactory(); const repository = new Repository(factory); await repository.open('dev:alice');
  await repository.change(e=>({...e,workspace:legacy,dirty:true})); await repository.prepare();
  const pending = structuredClone(repository.getSnapshot()!.pending);
  repository.close(); const reopened = new Repository(factory); await reopened.open('dev:alice');
  assert.deepEqual(reopened.getSnapshot()!.pending,pending);
  assert.deepEqual(reopened.getSnapshot()!.workspace.library,initialLibrary());
  assert.ok(reopened.getSnapshot()!.archives.some(archive=>archive.reason==='Excel 原料资料升级前'));
});

test('restart retains business data and identical unacknowledged operation', async () => {
  const factory = new IDBFactory(); const repository = new Repository(factory);
  await repository.open('dev:alice');
  await repository.edit(w => { w.recipes[0].items[1].weight = 160; return w; });
  await repository.prepare(); const pending = structuredClone(repository.getSnapshot()!.pending);
  repository.close(); const reopened = new Repository(factory); await reopened.open('dev:alice');
  assert.deepEqual(reopened.getSnapshot()!.pending, pending);
  assert.equal(reopened.getSnapshot()!.workspace.recipes[0].items[1].weight, 160);
});

test('lost acknowledgement retries exactly once without a duplicate revision', async () => {
  const repository = new Repository(new IDBFactory()); await repository.open('dev:alice', initialWorkspace(), true);
  const api = server(); api.loseResponse = true; const sync = new SyncEngine(repository, api);
  await assert.rejects(sync.synchronize(), /response lost/);
  const id = repository.getSnapshot()!.pending!.id;
  await sync.synchronize();
  assert.equal(api.snapshot.revision, 1); assert.equal(api.receipts.size, 1); assert.ok(api.receipts.has(id));
  assert.equal(repository.getSnapshot()!.dirty, false);
});

test('an edit during upload survives the old acknowledgement and is uploaded next', async () => {
  const repository = new Repository(new IDBFactory()); await repository.open('dev:alice', initialWorkspace(), true);
  const api = server(); const save = api.save.bind(api); let edited = false;
  api.save = async pending => { if (!edited) { edited = true; await repository.edit(w => { w.recipes[0].name = 'Edited during upload'; return w; }); } return save(pending); };
  await new SyncEngine(repository, api).synchronize();
  assert.equal(api.snapshot.workspace!.recipes[0].name, 'Edited during upload'); assert.equal(api.snapshot.revision, 2);
});

test('independent device edits merge, same-record conflict keeps both and unrelated work', async () => {
  const factory = new IDBFactory(); const a = new Repository(factory, 'device-a'); const b = new Repository(factory, 'device-b');
  const api = server(); await a.open('dev:alice', initialWorkspace(), true); await new SyncEngine(a, api).synchronize();
  await b.open('dev:alice', { schema: 1, recipes: [], library: [], preRecipes: [], usage: {} }); await new SyncEngine(b, api).synchronize();
  await a.edit(w => { w.recipes[0].items[1].weight = 160; return w; }); await new SyncEngine(a, api).synchronize();
  await b.edit(w => { w.recipes[0].items[1].weight = 170; w.recipes.push({ ...structuredClone(w.recipes[0]), id: 'independent', name: 'Independent recipe' }); return w; });
  await new SyncEngine(b, api).synchronize();
  assert.equal(b.getSnapshot()!.conflicts.length, 1);
  await b.resolve('recipes:milk-toast', 'both'); await new SyncEngine(b, api).synchronize();
  const saved = api.snapshot.workspace!; assert.equal(saved.recipes.length, 3); assert.ok(saved.recipes.some(r => r.id === 'independent'));
  assert.ok(saved.recipes.some(r => r.items[1].weight === 160)); assert.ok(saved.recipes.some(r => r.items[1].weight === 170));
  assert.ok(b.getSnapshot()!.archives.length >= 2);
});

test('deletion is not resurrected after sync or first download on an empty device', async () => {
  const repository = new Repository(new IDBFactory()); const api = server(); await repository.open('dev:alice', initialWorkspace(), true);
  const sync = new SyncEngine(repository, api); await sync.synchronize();
  await repository.edit(w => { w.recipes = []; return w; }); await sync.synchronize(); await sync.synchronize();
  assert.deepEqual(api.snapshot.workspace!.recipes, []);
  const emptyDevice = new Repository(new IDBFactory()); await emptyDevice.open('dev:alice', { schema: 1, recipes: [], library: [], preRecipes: [], usage: {} }); await new SyncEngine(emptyDevice, api).synchronize();
  assert.deepEqual(emptyDevice.getSnapshot()!.workspace.recipes, []);
});

test('delete-versus-edit requires a version choice and keeps unrelated pending recipes', async () => {
  const repository = new Repository(new IDBFactory()); const api = server();
  await repository.open('dev:alice', initialWorkspace(), true); const sync = new SyncEngine(repository, api); await sync.synchronize();
  api.snapshot.workspace!.recipes[0].name = 'Changed remotely'; api.snapshot.revision++;
  await repository.edit(w => { const copy = { ...structuredClone(w.recipes[0]), id: 'unrelated', name: 'Unrelated' }; w.recipes = [copy]; return w; });
  await sync.synchronize();
  assert.equal(repository.getSnapshot()!.conflicts[0].local, null);
  assert.equal(repository.getSnapshot()!.workspace.recipes[0].id, 'unrelated');
  await repository.resolve('recipes:milk-toast', 'remote'); await sync.synchronize();
  assert.equal(api.snapshot.workspace!.recipes.length, 2);
  assert.ok(api.snapshot.workspace!.recipes.some(r => r.name === 'Changed remotely'));
  assert.ok(api.snapshot.workspace!.recipes.some(r => r.id === 'unrelated'));
});

test('account scopes and simultaneous local transactions remain isolated', async () => {
  const factory = new IDBFactory(); const a = new Repository(factory); const b = new Repository(factory);
  await a.open('dev:alice'); await b.open('dev:alice');
  await Promise.all([a.edit(w => { w.recipes[0].name = 'From tab A'; return w; }), b.edit(w => { w.library[0].packagePrice = 99; return w; })]);
  await a.refresh(); assert.equal(a.getSnapshot()!.workspace.recipes[0].name, 'From tab A'); assert.equal(a.getSnapshot()!.workspace.library[0].packagePrice, 99);
  await a.open('dev:bob'); assert.notEqual(a.getSnapshot()!.workspace.recipes[0].name, 'From tab A');
  await a.open('production:alice'); assert.notEqual(a.getSnapshot()!.workspace.recipes[0].name, 'From tab A');
});

test('invalid mutation rolls back and backup checksum prevents corrupt restore', async () => {
  const repository = new Repository(new IDBFactory()); await repository.open('dev:alice');
  await assert.rejects(repository.edit(w => { w.recipes[0].items[0].weight = NaN; return w; }), /有效范围/);
  assert.equal(repository.getSnapshot()!.workspace.recipes[0].items[0].weight, 250);
  const backup = await createBackup(repository.getSnapshot()!); assert.deepEqual(await readBackup(backup), repository.getSnapshot()!.workspace);
  await assert.rejects(readBackup(backup.replace('牛奶小吐司', 'Corrupt recipe')), /校验失败/);
});
