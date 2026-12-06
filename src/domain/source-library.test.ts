import test from 'node:test';
import assert from 'node:assert/strict';
import { initialWorkspace, validateWorkspace } from './workspace.ts';
import { legacyInitialLibrary, initialLibrary } from './excel-library.ts';
import { migrateSourceLibrary } from './source-library.ts';
import { templates } from '../model.ts';

function legacy() {
  const workspace = initialWorkspace();
  delete workspace.sourceLibraryVersion;
  workspace.library = legacyInitialLibrary();
  return workspace;
}

test('旧原型库补齐 Excel 并清理无来源预置项，用户编辑、在用资料和克数保留', () => {
  const workspace = legacy();
  workspace.library = templates.map(item=>({...item,weight:0}));
  workspace.library.find(item=>item.id==='cocoa')!.packagePrice = 12;
  workspace.library.push({...templates[0],id:'my-flour',name:'我的面粉'});
  const migrated = migrateSourceLibrary(workspace);
  assert.equal(migrated.library.some(item=>item.id==='salted-butter'),false);
  assert.equal(migrated.library.find(item=>item.id==='cocoa')!.packagePrice,12);
  assert.ok(migrated.library.some(item=>item.id==='my-flour'));
  assert.equal(migrated.library.find(item=>item.id==='flour')!.packagePrice,31.9);
  assert.equal(migrated.library.find(item=>item.id==='excel-cost-12')!.packagePrice,45.9);
  assert.equal(migrated.recipes[0].items[0].weight,250);
  assert.doesNotThrow(()=>validateWorkspace(migrated));
  assert.deepEqual(migrateSourceLibrary(migrated),migrated);
  assert.ok(workspace.library.some(item=>item.id==='salted-butter'));
});

test('升级不破坏在用非来源原料和预食谱引用；升级后删除的来源项不复活', () => {
  const workspace = legacy();
  workspace.preRecipes[0].parts.push({ingredientId:'walnut',weight:10});
  const migrated = migrateSourceLibrary(workspace);
  assert.ok(migrated.library.some(item=>item.id==='walnut'));
  migrated.library = migrated.library.filter(item=>item.id!=='excel-cost-12');
  assert.equal(migrateSourceLibrary(migrated).library.some(item=>item.id==='excel-cost-12'),false);
  assert.doesNotThrow(()=>validateWorkspace(migrated));
});

test('已导入旧库升级得到纯 Excel 初始库；空库和全自建库不灌入资料', () => {
  assert.deepEqual(migrateSourceLibrary(legacy()).library,initialLibrary());
  const workspace = legacy();
  workspace.library = [];
  workspace.recipes = []; workspace.preRecipes = [];
  assert.deepEqual(migrateSourceLibrary(workspace).library,[]);
  workspace.library = [{...templates[0],id:'custom',name:'自建'}];
  assert.equal(migrateSourceLibrary(workspace).library.length,1);
});
