import assert from 'node:assert/strict';
import { test } from 'node:test';
import { templates } from '../model.ts';
import { ingredientError, preRecipeError } from './editor-validation.ts';

test('采购规格拒绝除零、负价和非法数字；空价、零价及部分采购资料允许保存', () => {
  const flour = structuredClone(templates[0]);
  for (const packageGrams of [0, -1, NaN, Infinity]) assert.ok(ingredientError({ ...flour, packageGrams }, 'library'));
  for (const packagePrice of [-1, NaN, Infinity]) assert.ok(ingredientError({ ...flour, packagePrice }, 'library'));
  for (const packagePrice of [null, 0, 10]) assert.equal(ingredientError({ ...flour, packagePrice }, 'library'), null);
  assert.equal(ingredientError({ ...flour, packageGrams: null }, 'library'), null);
  assert.ok(ingredientError({ ...flour, name: '  ' }, 'library'));
  assert.ok(ingredientError({ ...flour, waterPercent: 101 }, 'library'));
  assert.ok(ingredientError({ ...flour, weight: NaN }, 'recipe'));
  assert.ok(ingredientError({ ...flour, coreSlot: 'flour', weight: 0 }, 'recipe'));
});

test('预食谱必须有真实、不重复的组成及正用量；不能将草稿和悬空引用入库', () => {
  const pre = { id: 'test', name: '汤种', parts: [{ ingredientId: 'flour', weight: 100 }] };
  assert.equal(preRecipeError(pre, templates), null);
  assert.ok(preRecipeError({ ...pre, parts: [] }, templates));
  assert.ok(preRecipeError({ ...pre, parts: [...pre.parts, ...pre.parts] }, templates));
  assert.ok(preRecipeError({ ...pre, parts: [{ ingredientId: 'deleted', weight: 100 }] }, templates));
  for (const weight of [0, -1, NaN, Infinity, 1e9 + 1]) assert.ok(preRecipeError({ ...pre, parts: [{ ingredientId: 'flour', weight }] }, templates));
});
