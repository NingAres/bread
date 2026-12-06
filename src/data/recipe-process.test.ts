import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { Repository } from './repository.ts';
import { SyncEngine } from './sync.ts';
import { createBackup, readBackup } from './backup.ts';
import { buildImportedRecipe, recognizeRecipe } from '../domain/recipe-import.ts';
import { emptyWorkspace, initialWorkspace, validateWorkspace } from '../domain/workspace.ts';
import type { Workspace } from '../domain/workspace.ts';
import { mergeWorkspaces } from '../domain/merge.ts';

function importedWorkspace() {
  const workspace=initialWorkspace();
  const imported=buildImportedRecipe(recognizeRecipe('同步配方\n面粉300g+牛奶180g\n一发40分钟\n整形松弛15分钟\n二发45分钟\n上180下190烤18分钟',workspace.library),workspace.library);
  workspace.recipes.push(imported.recipe);workspace.library.push(...imported.newMaterials);
  return {workspace,recipeId:imported.recipe.id};
}

test('制作流程完整保存到IndexedDB，重启、复制与备份恢复不丢失',async()=>{
  const {workspace,recipeId}=importedWorkspace(),factory=new IDBFactory();
  const repository=new Repository(factory);await repository.open('dev:alice');await repository.edit(()=>workspace);
  const expected=workspace.recipes.find(recipe=>recipe.id===recipeId)!.process;
  const backup=await createBackup(repository.getSnapshot()!);assert.deepEqual((await readBackup(backup)).recipes.find(recipe=>recipe.id===recipeId)!.process,expected);
  repository.close();const reopened=new Repository(factory);await reopened.open('dev:alice');
  assert.deepEqual(reopened.getSnapshot()!.workspace.recipes.find(recipe=>recipe.id===recipeId)!.process,expected);
  await reopened.edit(workspace=>{const source=workspace.recipes.find(recipe=>recipe.id===recipeId)!;workspace.recipes.push({...structuredClone(source),id:'copy',name:'副本'});return workspace;});
  assert.deepEqual(reopened.getSnapshot()!.workspace.recipes.find(recipe=>recipe.id==='copy')!.process,expected);
  const restored=new Repository(new IDBFactory());await restored.open('dev:alice',emptyWorkspace());await restored.restore(await readBackup(backup));
  assert.deepEqual(restored.getSnapshot()!.workspace.recipes.find(recipe=>recipe.id===recipeId)!.process,expected);
  repository.close();reopened.close();restored.close();
});

test('真实同步引擎传递流程字段，另一设备读回与继续编辑保持一致',async()=>{
  const {workspace,recipeId}=importedWorkspace();let snapshot:{revision:number;workspace:Workspace|null}={revision:0,workspace:null};
  const api={async read(){return structuredClone(snapshot);},async save(pending:{revision:number;workspace:Workspace}){snapshot={revision:snapshot.revision+1,workspace:validateWorkspace(pending.workspace)};return {status:'applied' as const,revision:snapshot.revision};}};
  const a=new Repository(new IDBFactory());await a.open('dev:alice',workspace,true);await new SyncEngine(a,api).synchronize();
  const b=new Repository(new IDBFactory());await b.open('dev:alice',emptyWorkspace());await new SyncEngine(b,api).synchronize();
  assert.deepEqual(b.getSnapshot()!.workspace.recipes.find(recipe=>recipe.id===recipeId)!.process,workspace.recipes.find(recipe=>recipe.id===recipeId)!.process);
  await b.edit(workspace=>{workspace.recipes.find(recipe=>recipe.id===recipeId)!.process!.baking.minutes=20;return workspace;});await new SyncEngine(b,api).synchronize();await new SyncEngine(a,api).synchronize();
  assert.equal(a.getSnapshot()!.workspace.recipes.find(recipe=>recipe.id===recipeId)!.process!.baking.minutes,20);a.close();b.close();
});

test('旧配方继续兼容，同配方流程并发修改沿用双版本保护',()=>{
  assert.doesNotThrow(()=>validateWorkspace(initialWorkspace()));
  const {workspace,recipeId}=importedWorkspace(),local=structuredClone(workspace),remote=structuredClone(workspace);
  local.recipes.find(recipe=>recipe.id===recipeId)!.process!.firstRise.minutes=50;remote.recipes.find(recipe=>recipe.id===recipeId)!.process!.firstRise.minutes=60;
  const result=mergeWorkspaces(workspace,local,remote);assert.equal(result.conflicts.length,1);assert.equal(result.conflicts[0].recordId,recipeId);
});
