import { calculate } from '../model.ts';
import type { Ingredient } from '../model.ts';

/** 统一限制用户录入的克数；无效草稿返回 false，不能参与保存或换算。 */
export function validGrams(value: number, minimum = 0): boolean {
  return Number.isFinite(value) && value >= minimum && value <= 1e9;
}

/** 根据实际总面粉和已有水分返回补水差额；负值表示超出，零面粉不提供结果。 */
export function waterGap(flour: number, water: number, target: number): number | null {
  if (!validGrams(flour, 0.001) || !validGrams(water) || !Number.isFinite(target) || target < 0 || target > 200) return null;
  return flour * target / 100 - water;
}

/** 等水量替换的总克数；水分系数按百分数传入，零含水率没有可用的换算结果。 */
export function equivalentLiquid(grams: number, fromPercent: number, toPercent: number): number | null {
  if (!validGrams(grams) || !Number.isFinite(fromPercent) || fromPercent <= 0 || fromPercent > 100 || !Number.isFinite(toPercent) || toPercent <= 0 || toPercent > 100) return null;
  return grams * fromPercent / toPercent;
}

/** 单独使用一种液体达到目标的总质量，区别于已有配方的额外补水量。 */
export function requiredLiquid(flour: number, target: number, percent: number): number | null {
  const water = waterGap(flour, 0, target);
  return water === null ? null : equivalentLiquid(water, 100, percent);
}

/** 份量预览由未取整的配方计算；拒绝无面粉缩放、非法数量及放大后溢出的克数。 */
export function batchPlan(items: Ingredient[], currentCount: number, nextCount: number, nextFlour?: number): { factor: number; dough: number; perLoaf: number } | null {
  if (!Number.isInteger(currentCount) || currentCount < 1 || !Number.isInteger(nextCount) || nextCount < 1 || nextCount > 1e6) return null;
  const total = calculate(items);
  if (nextFlour !== undefined && (!validGrams(nextFlour, 0.001) || total.flour <= 0)) return null;
  const factor = nextFlour === undefined ? nextCount / currentCount : nextFlour / total.flour;
  if (!Number.isFinite(factor) || factor <= 0 || items.some(item => !validGrams(item.weight * factor))) return null;
  return { factor, dough: total.dough * factor, perLoaf: total.dough * factor / nextCount };
}
