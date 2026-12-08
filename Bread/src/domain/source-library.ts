import { templates } from '../model.ts';
import type { Ingredient } from '../model.ts';
import { initialLibrary, legacyInitialLibrary } from './excel-library.ts';
import { same } from './workspace.ts';
import type { Workspace } from './workspace.ts';

/** 用量和基础槽位属于配方状态；其他资料必须与旧默认值一致才允许自动清理。 */
function definition(item: Ingredient) {
  const { weight, coreSlot, ...fields } = item;
  return fields;
}

/** 一次性升级旧预置库：补齐 Excel、清理未修改的非来源项；保留用户修改和在用引用。 */
export function migrateSourceLibrary(workspace: Workspace): Workspace {
  if (workspace.sourceLibraryVersion === 1) return workspace;
  const next = structuredClone(workspace);
  next.sourceLibraryVersion = 1;
  const legacy = legacyInitialLibrary();
  // 空库或完全自建资料不能凭版本缺失就被灌入示例原料。
  if (!next.library.some(item => legacy.some(seed => item.id === seed.id && item.name === seed.name))) return next;
  const source = initialLibrary();
  const sourceIds = new Set(source.map(item => item.id));
  const isDefault = (item: Ingredient) => [...legacy, ...templates].some(seed => seed.id === item.id && same(definition(seed), definition(item)));
  const referenced = new Set(next.preRecipes.flatMap(pre => pre.parts.map(part => part.ingredientId)));
  for (const recipe of next.recipes) for (const item of recipe.items) referenced.add(item.id);
  next.library = next.library.flatMap(item => {
    if (!isDefault(item)) return [item];
    const replacement = source.find(seed => seed.id === item.id);
    if (replacement) return [{ ...replacement, weight: item.weight }];
    return referenced.has(item.id) ? [item] : [];
  });
  for (const item of source) if (!next.library.some(existing => existing.id === item.id)) next.library.push(item);
  const keptIds = new Set(next.library.map(item => item.id));
  for (const id of Object.keys(next.usage)) if (!keptIds.has(id) && !next.preRecipes.some(pre => pre.id === id)) delete next.usage[id];
  for (const recipe of next.recipes) recipe.items = recipe.items.map(item => {
    const material = next.library.find(raw => raw.id === item.id);
    return material && sourceIds.has(item.id) && isDefault(item) ? { ...material, weight: item.weight, ...(item.coreSlot ? { coreSlot: item.coreSlot } : {}) } : item;
  });
  return next;
}
