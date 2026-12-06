import type { Ingredient, PreRecipe } from '../model.ts';
import { validGrams } from './recipe-tools.ts';

/** 校验待提交的原料；null 采购价代表未知，明确的零元仍可保存。 */
export function ingredientError(item: Ingredient, origin: 'recipe' | 'library'): string | null {
  if (!item.name.trim() || item.name.trim().length > 32) return '请填写 1–32 字的原料名称';
  if (!validGrams(item.weight, origin === 'recipe' && item.coreSlot ? 0.001 : 0)) return '请填写有效用量，基础材料用量须大于 0';
  if (!Number.isFinite(item.waterPercent) || item.waterPercent < 0 || item.waterPercent > 100) return '含水率须在 0–100% 之间';
  if (item.packageGrams !== null && !validGrams(item.packageGrams, 0.001)) return '包装净重须大于 0，或留空';
  if (item.packagePrice !== null && !validGrams(item.packagePrice)) return '采购价格须为非负金额，或留空';
  return null;
}

/** 预食谱只引用库中普通材料，组成不可重复且至少有一种有效用量。 */
export function preRecipeError(pre: PreRecipe, library: Ingredient[]): string | null {
  if (!pre.name.trim() || pre.name.trim().length > 32) return '请填写 1–32 字的预食谱名称';
  if (!pre.parts.length) return '请至少添加一种组成原料';
  if (new Set(pre.parts.map(p => p.ingredientId)).size !== pre.parts.length) return '组成原料不可重复';
  if (pre.parts.some(p => !library.some(i => i.id === p.ingredientId && i.kind !== 'preRecipe'))) return '部分原料已不存在，请重新选择';
  if (pre.parts.some(p => !validGrams(p.weight, 0.001))) return '请为每种组成原料填写大于 0 的用量';
  return null;
}
