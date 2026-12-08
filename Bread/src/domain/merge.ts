import { emptyWorkspace, same } from './workspace.ts';
import type { Workspace } from './workspace.ts';

export type Collection = 'recipes' | 'library' | 'preRecipes';
export type Conflict = { id: string; collection: Collection; recordId: string; name: string; local: unknown; remote: unknown };

/** 按稳定编号三方合并；删除由基线与当前集合的差异表达，同项并发修改保留双方。 */
export function mergeWorkspaces(base: Workspace | null, local: Workspace, remote: Workspace): { workspace: Workspace; conflicts: Conflict[] } {
  const original = base ?? emptyWorkspace();
  const workspace = structuredClone(remote);
  const conflicts: Conflict[] = [];
  for (const collection of ['recipes', 'library', 'preRecipes'] as const) {
    const b = new Map(original[collection].map(v => [v.id, v]));
    const l = new Map(local[collection].map(v => [v.id, v]));
    const r = new Map(remote[collection].map(v => [v.id, v]));
    const merged: unknown[] = [];
    for (const id of new Set([...r.keys(), ...l.keys(), ...b.keys()])) {
      const before = b.get(id) ?? null, left = l.get(id) ?? null, right = r.get(id) ?? null;
      const localChanged = !same(before, left), remoteChanged = !same(before, right);
      if (localChanged && remoteChanged && !same(left, right)) conflicts.push({ id: `${collection}:${id}`, collection, recordId: id, name: (left ?? right)?.name ?? id, local: left, remote: right });
      const chosen = localChanged ? left : right;
      if (chosen) merged.push(chosen);
    }
    // Each array retains its own domain type; values originate from the same collection above.
    Object.assign(workspace, { [collection]: merged });
  }
  workspace.usage = { ...remote.usage };
  for (const [id, count] of Object.entries(local.usage)) workspace.usage[id] = Math.max(count, remote.usage[id] ?? 0);
  // References may be removed on one device while another edits a dependent record.
  // Keep the referenced definition available and let its conflict be resolved explicitly.
  for (const recipe of workspace.recipes) for (const item of recipe.items) if (item.preRecipeId && !workspace.preRecipes.some(p => p.id === item.preRecipeId)) {
    const pre = local.preRecipes.find(p => p.id === item.preRecipeId) ?? remote.preRecipes.find(p => p.id === item.preRecipeId) ?? original.preRecipes.find(p => p.id === item.preRecipeId);
    if (pre) workspace.preRecipes.push(structuredClone(pre));
  }
  for (const pre of workspace.preRecipes) for (const part of pre.parts) if (!workspace.library.some(i => i.id === part.ingredientId)) {
    const material = local.library.find(i => i.id === part.ingredientId) ?? remote.library.find(i => i.id === part.ingredientId) ?? original.library.find(i => i.id === part.ingredientId);
    if (material) workspace.library.push(structuredClone(material));
  }
  return { workspace, conflicts };
}
