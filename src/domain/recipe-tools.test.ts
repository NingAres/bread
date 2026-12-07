import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculate, coreMaterials, initialIngredients, initialPreRecipes, ingredientCost, knownCost, newRecipeIngredients, removeRecipeIngredient, withCoreIngredients, preRecipeUse, resolveItems, sortIngredients, templates } from '../model.ts';
import { batchPlan, equivalentLiquid, requiredLiquid, waterGap } from './recipe-tools.ts';

const near = (actual: number | null, expected: number) => assert.ok(actual !== null && Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const material = (id: string) => structuredClone(templates.find(i => i.id === id)!);

test('原表案例：按实际面粉求和，修正手填分母和糖价错引', () => {
  const items = [{ ...material('flour'), weight: 150 }, { ...material('water'), weight: 115 }, { ...material('egg'), weight: 51.8 }];
  const total = calculate(items);
  near(total.water, 154.368);
  near(total.flour, 150);
  near(total.hydration, 102.912);
  near(ingredientCost({ ...material('sugar'), weight: 100 }), 1.125);
  near(equivalentLiquid(225, 100, 90), 250);
  near(requiredLiquid(254, 58, 100), 147.32);
  near(requiredLiquid(254, 58, 90), 163.6888888888889);
});

test('补水扣除已有水分，保留超出差额；空值和零面粉不提供结果', () => {
  near(waterGap(250, 173, 80), 27);
  near(waterGap(250, 173, 60), -23);
  near(waterGap(250, 0, 0), 0);
  for (const invalid of [NaN, Infinity, -1]) {
    assert.equal(waterGap(250, 173, invalid), null);
    assert.equal(equivalentLiquid(invalid, 100, 90), null);
  }
  assert.equal(waterGap(0, 173, 72), null);
  assert.equal(equivalentLiquid(225, 100, 0), null);
  assert.equal(equivalentLiquid(225, NaN, 90), null);
  assert.equal(requiredLiquid(254, 201, 90), null);
  assert.equal(requiredLiquid(0, 58, 90), null);
});

test('份量和面粉量缩放保持含水率与完整成本，不进行行级取整', () => {
  const items = initialIngredients();
  const total = calculate(items);
  const plan = batchPlan(items, 2, 4)!;
  near(plan.factor, 2); near(plan.dough, total.dough * 2); near(plan.perLoaf, total.dough / 2);
  const doubled = calculate(items.map(i => ({ ...i, weight: i.weight * plan.factor })));
  near(doubled.hydration, total.hydration!); near(doubled.cost, total.cost * 2);
  near(batchPlan(items, 2, 3, 375)!.factor, 1.5);
  for (const count of [0, -1, 1.5, NaN, Infinity, 1e6 + 1]) assert.equal(batchPlan(items, 2, count), null);
  assert.equal(batchPlan(items, 2, 2, NaN), null);
  assert.equal(batchPlan([], 1, 2, 200), null);
  assert.equal(batchPlan([{ ...material('flour'), weight: 1e9 }], 1, 2), null);
});

test('预食谱按实际组成计粉计水一次，源价格与组成修改后重新计算', () => {
  const use = preRecipeUse(initialPreRecipes[0], templates, 80);
  const total = calculate([use]);
  near(total.flour, 50); near(total.water, 30); near(total.dough, 80); near(total.hydration, 60);
  const combined = calculate([...initialIngredients(), use]);
  near(combined.flour, 300); near(combined.water, 203); near(combined.hydration, 67.66666666666667);
  const changed = [{ ...initialPreRecipes[0], parts: [{ ingredientId: 'flour', weight: 100 }, { ingredientId: 'water', weight: 100 }] }];
  const resolved = calculate(resolveItems([use], templates, changed));
  near(resolved.flour, 40); near(resolved.water, 40); near(resolved.dough, 80);
  const prices = templates.map(i => i.id === 'flour' ? { ...i, packagePrice: 60 } : i);
  near(calculate(resolveItems([use], prices, initialPreRecipes)).cost, 2);
  near(calculate([preRecipeUse(initialPreRecipes[0], templates, 0)]).cost, 0);
});

test('正价缺净重保留已知费用；奶粉不进入面粉基数', () => {
  const missing = { ...material('cream'), weight: 50, packagePrice: 20, packageGrams: null };
  assert.equal(ingredientCost(missing), null);
  near(ingredientCost({ ...material('water'), weight: 50 }), 0);
  const use = preRecipeUse({ id: 'mixed', name: '测试组合', parts: [{ ingredientId: 'flour', weight: 100 }, { ingredientId: 'cream', weight: 50 }] }, [...templates.filter(i => i.id !== 'cream'), missing]);
  const total = calculate([use]);
  assert.equal(total.missingPrices, 1); assert.equal(ingredientCost(use), null);
  near(knownCost(use), 31.9 / 15); near(total.cost, 31.9 / 15);
  near(calculate([{ ...material('milk-powder'), weight: 30 }]).flour, 0);
  assert.equal(calculate([]).hydration, null);
});

test('普通配方的采购价格也使用当前原料库，避免另一设备的旧快照覆盖新价格', () => {
  const flour = { ...material('flour'), weight: 100 };
  const library = templates.map(i => i.id === 'flour' ? { ...i, packageGrams: 1000, packagePrice: 30 } : i);
  const resolved = resolveItems([flour], library, []);
  near(calculate(resolved).cost, 3);
  near(resolved[0].weight, 100);
  near(flour.packagePrice, 31.9);
  const missing = resolveItems([flour], library.map(i => i.id === 'flour' ? { ...i, packagePrice: null } : i), []);
  assert.equal(calculate(missing).missingPrices, 0);
  assert.equal(ingredientCost(missing[0]), 0);
});

test('黄油和鲜酵母默认不计水，开启后按含水率计入', () => {
  const items = [{ ...material('butter'), weight: 25 }, { ...material('fresh-yeast'), weight: 10 }];
  near(calculate(items).water, 0);
  near(calculate(items.map(i => ({ ...i, includeWater: true }))).water, 10.8);
});

test('新配方六项顺序固定、用量待填，分类筛选和排序不污染源数组', () => {
  const core = newRecipeIngredients(templates);
  assert.deepEqual(core.map(i => i.coreSlot), ['flour', 'liquid', 'sugar', 'butter', 'salt', 'yeast']);
  assert.deepEqual(core.map(i => i.name), ['面粉', '液体', '糖', '黄油', '盐', '酵母']);
  assert.ok(core.every(i => i.id.startsWith('core-') && i.packagePrice === null));
  assert.ok(core.every(i => i.weight === 0));
  assert.ok(coreMaterials('flour', templates).every(i => i.kind === 'flour'));
  assert.deepEqual(coreMaterials('salt', templates).map(i => i.id), ['salt']);
  const source = [{ ...material('flour'), id: 'old', addedAt: 10 }, { ...material('flour'), id: 'new', addedAt: 20 }, { ...material('flour'), id: 'frequent', addedAt: 1 }];
  assert.deepEqual(sortIngredients(source, { frequent: 3 }).map(i => i.id), ['frequent', 'new', 'old']);
  assert.deepEqual(source.map(i => i.id), ['old', 'new', 'frequent']);
});

test('删除六项基础原料逐项原位恢复占位卡，额外原料直接移除', () => {
  const empty = newRecipeIngredients([]);
  const ids = ['flour','milk','sugar','butter','salt','yeast'];
  const filled = empty.map((slot,index)=>({...material(ids[index]),coreSlot:slot.coreSlot,weight:30}));
  const extra = {...material('egg'),weight:20};
  for (let index=0;index<6;index++) {
    const result = removeRecipeIngredient([...filled,extra],filled[index]);
    assert.equal(result.length,7);
    assert.deepEqual(result[index],empty[index]);
    assert.ok(result.filter((_,k)=>k!==index).every(item=>item.weight>0));
  }
  assert.deepEqual(removeRecipeIngredient([...filled,extra],extra),filled);
});

test('旧配方补齐六项位置，保留已填写重量；删除既有面粉后刷新仍为待填写', () => {
  const old = initialIngredients();
  const normalized = withCoreIngredients(old);
  assert.deepEqual(normalized.slice(0,6).map(item=>item.coreSlot),['flour','liquid','sugar','butter','salt','yeast']);
  near(calculate(normalized).cost,calculate(old).cost);
  const deleted = removeRecipeIngredient(normalized,normalized[0]);
  assert.equal(withCoreIngredients(deleted)[0].name,'面粉');
  assert.equal(withCoreIngredients(deleted)[0].weight,0);
  assert.equal(withCoreIngredients([]).length,6);
});

/** 兼容旧数据的空价，同时不掩盖正价缺净重的资料缺口。 */
test('未填价和零元默认零成本，不依赖包装净重', () => {
  for (const packagePrice of [null, 0]) for (const packageGrams of [null, 1000]) {
    const item = { ...material('cream'), weight: 100, packagePrice, packageGrams };
    assert.equal(ingredientCost(item), 0);
    assert.equal(calculate([item]).missingPrices, 0);
    const use = preRecipeUse({id:'zero',name:'零成本组合',parts:[{ingredientId:'cream',weight:100}]},[item]);
    assert.equal(ingredientCost(use), 0);
  }
  assert.equal(ingredientCost({...material('cream'),weight:100,packagePrice:20,packageGrams:null}), null);
});
