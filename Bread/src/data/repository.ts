import { initialWorkspace, same, validateWorkspace } from '../domain/workspace.ts';
import type { Workspace } from '../domain/workspace.ts';
import { mergeWorkspaces } from '../domain/merge.ts';
import type { Conflict } from '../domain/merge.ts';
import { migrateSourceLibrary } from '../domain/source-library.ts';

export type Pending = { id: string; revision: number; workspace: Workspace; base: Workspace | null };
export type Archive = { id: string; createdAt: string; reason: string; workspace: Workspace; conflicts: Conflict[] };
export type Envelope = {
  schema: 1; scope: string; workspace: Workspace; base: Workspace | null; revision: number;
  initialized: boolean; dirty: boolean; pending: Pending | null; conflicts: Conflict[]; archives: Archive[];
};
export type Remote = { revision: number; workspace: Workspace | null };

/** IndexedDB 的单条事务同时保存业务状态、待同步快照和服务端版本，支持多页签读改写。 */
export class Repository {
  private db: IDBDatabase | null = null;
  private scope = '';
  private value: Envelope | null = null;
  private listeners = new Set<() => void>();
  private factory: IDBFactory;
  private name: string;
  constructor(factory: IDBFactory, name = 'maijian-v1') { this.factory = factory; this.name = name; }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.value;
  private publish(value: Envelope) { this.value = value; for (const listener of this.listeners) listener(); }

  /** 打开指定环境与账户的独立空间；存储损坏时保留原数据并报错，不重置为示例。 */
  async open(scope: string, seed: Workspace = initialWorkspace(), dirty = false) {
    if (!this.db) this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = this.factory.open(this.name, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('workspaces', { keyPath: 'scope' }); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('请关闭旧版麦间页面后重试'));
    });
    this.scope = scope;
    await this.change(e => {
      const migrated = migrateSourceLibrary(e.workspace);
      if (!same(migrated, e.workspace)) { this.archive(e, 'Excel 原料资料升级前'); e.workspace = migrated; e.dirty = true; }
      return e;
    }, { schema: 1, scope, workspace: validateWorkspace(seed), base: null, revision: 0, initialized: false, dirty, pending: null, conflicts: [], archives: [] });
  }

  /** 转换函数在同一读写事务内执行；提交完成后才通知界面，失败不伪报保存成功。 */
  async change(transform: (e: Envelope) => Envelope, initial?: Envelope): Promise<Envelope> {
    const scope = this.scope;
    if (!this.db || !scope) throw new Error('本机存储尚未就绪');
    const value = await new Promise<Envelope>((resolve, reject) => {
      const tx = this.db!.transaction('workspaces', 'readwrite');
      const store = tx.objectStore('workspaces');
      const request = store.get(scope);
      let result: Envelope;
      let failure: unknown;
      request.onsuccess = () => {
        try {
          const current: Envelope = request.result ?? initial;
          if (!current || current.schema !== 1 || current.scope !== scope) throw new Error('本机数据版本无效，原数据已保留');
          validateWorkspace(current.workspace);
          result = transform(structuredClone(current));
          validateWorkspace(result.workspace);
          store.put(result);
        } catch (error) { failure = error; tx.abort(); }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('本机保存失败，请导出备份并检查浏览器存储空间'));
      tx.onerror = () => { /* onabort reports the transaction's final failure. */ };
    });
    if (scope === this.scope) this.publish(value);
    return value;
  }
  refresh = () => this.change(e => e);
  edit = (fn: (workspace: Workspace) => Workspace) => this.change(e => {
    const next = validateWorkspace(fn(structuredClone(e.workspace)));
    if (!same(next, e.workspace)) { e.workspace = next; e.dirty = true; }
    return e;
  });

  /** 待发送操作一经生成就保持编号与内容，超时/重启后原样重试。 */
  prepare = () => this.change(e => {
    if (!e.pending && e.dirty && !e.conflicts.length) e.pending = { id: crypto.randomUUID(), revision: e.revision, workspace: structuredClone(e.workspace), base: structuredClone(e.base) };
    return e;
  });
  acknowledge = (id: string, revision: number) => this.change(e => {
    if (e.pending?.id !== id) return e;
    e.base = e.pending.workspace; e.revision = revision; e.pending = null; e.initialized = true;
    e.dirty = !same(e.workspace, e.base);
    return e;
  });

  /** 下载应用与版本推进共用事务；请求期间的新修改参与三方合并，不被返回值覆盖。 */
  receive = (remote: Remote, rejectedId?: string) => this.change(e => {
    if (rejectedId && e.pending?.id !== rejectedId) return e;
    if (!rejectedId && e.pending) return e;
    if (remote.revision < e.revision || (e.initialized && remote.revision === e.revision && !rejectedId)) return e;
    if (remote.workspace === null) {
      if (!e.initialized) { if (!e.dirty && !e.workspace.library.length) e.workspace = initialWorkspace(); e.dirty = true; e.initialized = true; }
      return e;
    }
    const downloaded = validateWorkspace(remote.workspace);
    const migratedRemote = migrateSourceLibrary(downloaded);
    if (!same(downloaded,migratedRemote)) this.archive(e, '云端 Excel 原料资料升级前', downloaded);
    const base = e.pending?.base ?? e.base;
    const merged = mergeWorkspaces(base ? migrateSourceLibrary(base) : null, migrateSourceLibrary(e.workspace), migratedRemote);
    if (merged.conflicts.length) this.archive(e, '同步冲突前的本机版本');
    e.workspace = merged.workspace; e.conflicts = merged.conflicts; e.base = downloaded;
    e.revision = remote.revision; e.initialized = true; e.pending = null; e.dirty = !same(e.workspace, downloaded);
    return e;
  });

  private archive(e: Envelope, reason: string, workspace: Workspace = e.workspace) {
    e.archives.push({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), reason, workspace: structuredClone(workspace), conflicts: structuredClone(e.conflicts) });
  }

  /** 只解决选中的记录；其他配方、待同步修改与冲突保持不变。配方支持另存副本。 */
  resolve = (id: string, choice: 'local' | 'remote' | 'both') => this.change(e => {
    const conflict = e.conflicts.find(c => c.id === id);
    if (!conflict) return e;
    this.archive(e, `解决冲突：${conflict.name}`);
    const records = e.workspace[conflict.collection] as { id: string; name: string }[];
    const latestLocal = records.find(r => r.id === conflict.recordId) ?? null;
    if (choice === 'both' && conflict.collection === 'recipes' && latestLocal && conflict.remote) {
      const remoteRecipe = structuredClone(conflict.remote) as { id: string; name: string };
      records.push({ ...remoteRecipe, id: crypto.randomUUID(), name: `${remoteRecipe.name.slice(0, 65)} · 云端副本` });
    } else if (choice === 'remote') {
      Object.assign(e.workspace, { [conflict.collection]: records.filter(r => r.id !== conflict.recordId).concat(conflict.remote ? [structuredClone(conflict.remote) as { id: string; name: string }] : []) });
    }
    // Keep the last definition when a referenced material/pre-recipe is chosen as deleted.
    // The dependent recipe remains usable; its retained version is visible in recovery history.
    if (choice === 'remote' && conflict.remote === null && latestLocal) {
      const referenced = conflict.collection === 'library' ? e.workspace.preRecipes.some(p => p.parts.some(part => part.ingredientId === conflict.recordId)) : conflict.collection === 'preRecipes' ? e.workspace.recipes.some(r => r.items.some(i => i.preRecipeId === conflict.recordId)) : false;
      if (referenced) (e.workspace[conflict.collection] as unknown[]).push(latestLocal);
    }
    validateWorkspace(e.workspace);
    e.conflicts = e.conflicts.filter(c => c.id !== id); e.dirty = !same(e.workspace, e.base);
    return e;
  });

  /** 导入前保留可恢复副本；已发送的操作仍等待原确认，新内容随后以新操作同步。 */
  restore = (workspace: Workspace) => this.change(e => { this.archive(e, '导入备份前'); e.workspace = migrateSourceLibrary(validateWorkspace(workspace)); e.conflicts = []; e.dirty = true; return e; });
  close() { this.db?.close(); this.db = null; }
}
