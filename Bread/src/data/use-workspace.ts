import { useSyncExternalStore } from 'react';
import type { SetStateAction } from 'react';
import type { Workspace } from '../domain/workspace.ts';
import { runtime } from './runtime';

/** Existing workflow callbacks write through the durable repository instead of page-only React state. */
export function useWorkspace() {
  const cloud = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  const workspace = cloud.envelope!.workspace;
  function setter<K extends keyof Workspace>(field: K) {
    return (action: SetStateAction<Workspace[K]>) => {
      void runtime.edit(current => ({ ...current, [field]: typeof action === 'function' ? (action as (previous: Workspace[K]) => Workspace[K])(current[field]) : action })).catch(() => {});
    };
  }
  const statusLabel = cloud.saving ? '保存中' : cloud.envelope!.conflicts.length ? '有版本冲突' : !cloud.online ? '离线 · 已保存' : cloud.needsLogin ? '请重新登录' : cloud.syncing ? '同步中' : cloud.owner ? cloud.envelope!.dirty || !cloud.lastSync ? '待同步' : '已同步' : '本机已保存';
  return { workspace, cloud, statusLabel, setRecipes: setter('recipes'), setLibrary: setter('library'), setPreRecipes: setter('preRecipes'), setUsage: setter('usage') };
}
