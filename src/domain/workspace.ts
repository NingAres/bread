import type { Ingredient, PreRecipe, UsageCounts } from '../model.ts';
import { categories, initialIngredients, initialPreRecipes, initialUsage } from '../model.ts';
import { initialLibrary } from './excel-library.ts';
import { validateProcess } from './recipe-process.ts';
import type { RecipeProcess } from './recipe-process.ts';

export type Recipe = { id: string; name: string; items: Ingredient[]; loaves: number; target: number; process?: RecipeProcess };
export type Workspace = { schema: 1; sourceLibraryVersion?: 1; recipes: Recipe[]; library: Ingredient[]; preRecipes: PreRecipe[]; usage: UsageCounts };
export const emptyWorkspace = (): Workspace => ({ schema: 1, sourceLibraryVersion: 1, recipes: [], library: [], preRecipes: [], usage: {} });

/** 只在本机首次使用或空云端初始化时提供示例；已有空配方库不会重新插入示例。 */
export function initialWorkspace(): Workspace {
  const library = initialLibrary();
  const items = initialIngredients().map(i => ({ ...library.find(material => material.id === i.id)!, weight: i.weight }));
  return structuredClone({ schema: 1, sourceLibraryVersion: 1, recipes: [{ id: 'milk-toast', name: '牛奶小吐司', items, loaves: 2, target: 72 }], library, preRecipes: initialPreRecipes, usage: initialUsage() });
}

/** 比较可序列化的业务值；对象属性顺序不影响冲突判断。 */
export function same(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

function assert(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
function object(v: unknown): asserts v is Record<string, unknown> { assert(v && typeof v === 'object' && !Array.isArray(v), '数据格式无效'); }
function text(v: unknown, label: string, max = 100): asserts v is string { assert(typeof v === 'string' && v.trim().length > 0 && v.length <= max && !['__proto__', 'constructor', 'prototype'].includes(v), `${label}无效`); }
function numeric(v: unknown, label: string, min = 0, max = 1e9): asserts v is number { assert(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max, `${label}超出有效范围`); }
function list(v: unknown, label: string, max: number): asserts v is unknown[] { assert(Array.isArray(v) && v.length <= max, `${label}数量超限或格式无效`); }
function unique(values: { id: string }[]) { assert(new Set(values.map(v => v.id)).size === values.length, '存在重复数据编号'); }
function ingredient(v: unknown, depth = 0): asserts v is Ingredient {
  object(v); text(v.id, '原料编号'); text(v.name, '原料名称', 80); text(v.icon, '图标', 40);
  assert((categories as readonly unknown[]).includes(v.category), '原料分类无效');
  assert(['flour', 'liquid', 'other', 'preRecipe'].includes(String(v.kind)), '原料类型无效');
  numeric(v.weight, '原料用量'); numeric(v.waterPercent, '含水率', 0, 100);
  assert(typeof v.includeWater === 'boolean', '计水选项无效');
  if (v.packageGrams !== null) numeric(v.packageGrams, '包装净重', 0.001);
  if (v.packagePrice !== null) numeric(v.packagePrice, '包装价格');
  if (v.addedAt !== undefined) numeric(v.addedAt, '添加时间', 0, Number.MAX_SAFE_INTEGER);
  if (v.coreSlot !== undefined) assert(['flour','liquid','sugar','butter','salt','yeast'].includes(String(v.coreSlot)), '基础原料位置无效');
  if (v.sugarSalt !== undefined) assert(['sugar','salt'].includes(String(v.sugarSalt)), '糖盐类型无效');
  if (v.kind === 'preRecipe') {
    assert(depth === 0, '不支持嵌套预食谱'); text(v.preRecipeId, '预食谱引用');
    if (v.components !== undefined) { list(v.components, '预食谱组成', 200); for (const c of v.components) ingredient(c, depth + 1); }
  } else assert(v.preRecipeId === undefined, '普通原料不能引用预食谱');
}

/** 在备份、云端和本地存储边界验证业务数据；拒绝无效数字、递归组合及悬空引用。 */
export function validateWorkspace(value: unknown): Workspace {
  object(value); assert(value.schema === 1, '不支持此数据版本，请先更新应用');
  assert(value.sourceLibraryVersion === undefined || value.sourceLibraryVersion === 1, '不支持此原料资料版本，请先更新应用');
  list(value.recipes, '配方', 500); list(value.library, '原料', 500); list(value.preRecipes, '预食谱', 200); object(value.usage);
  for (const i of value.library) { ingredient(i); assert(i.kind !== 'preRecipe', '原料库不能嵌套预食谱'); }
  const library = value.library as Ingredient[]; unique(library);
  const ingredientIds = new Set(library.map(i => i.id));
  for (const pre of value.preRecipes) {
    object(pre); text(pre.id, '预食谱编号'); text(pre.name, '预食谱名称', 80); list(pre.parts, '组成原料', 200);
    assert(pre.parts.length > 0, '预食谱至少包含一种原料');
    const ids: string[] = [];
    for (const p of pre.parts) { object(p); text(p.ingredientId, '组成编号'); numeric(p.weight, '组成用量', 0.001); assert(ingredientIds.has(p.ingredientId), '预食谱引用的原料不存在'); ids.push(p.ingredientId); }
    assert(new Set(ids).size === ids.length, '预食谱存在重复组成原料');
  }
  const pres = value.preRecipes as PreRecipe[]; unique(pres);
  for (const r of value.recipes) {
    object(r); text(r.id, '配方编号'); text(r.name, '配方名称', 80); numeric(r.loaves, '制作数量', 1, 1e6); assert(Number.isInteger(r.loaves), '制作数量应为整数'); numeric(r.target, '目标含水率', 0, 200); list(r.items, '配方原料', 200);
    for (const i of r.items) { ingredient(i); if (i.preRecipeId) assert(pres.some(p => p.id === i.preRecipeId), '配方引用的预食谱不存在'); }
    unique(r.items as Ingredient[]);
    if (r.process!==undefined) validateProcess(r.process);
  }
  unique(value.recipes as Recipe[]);
  assert(Object.keys(value.usage).length <= 1000, '使用记录超限');
  for (const [id, n] of Object.entries(value.usage)) { text(id, '使用记录编号'); numeric(n, '使用次数', 0, Number.MAX_SAFE_INTEGER); }
  return structuredClone(value) as Workspace;
}
