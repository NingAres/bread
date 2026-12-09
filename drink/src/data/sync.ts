import type { Repository, Pending, Remote } from './repository.ts';
export type SaveResult = { status: 'applied' | 'conflict'; revision: number; workspace?: Remote['workspace'] };
export type SyncApi = { read(): Promise<Remote>; save(pending: Pending): Promise<SaveResult> };

/** 串行处理持久化发件箱；冲突暂停上传，独立修改自动合并，确认丢失可幂等重试。 */
export class SyncEngine {
  private running: Promise<void> | null = null;
  private repository: Repository;
  private api: SyncApi;
  constructor(repository: Repository, api: SyncApi) { this.repository = repository; this.api = api; }
  synchronize(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.run().finally(() => { this.running = null; });
    return this.running;
  }
  private async run() {
    for (let attempt = 0; attempt < 8; attempt++) {
      let local = await this.repository.refresh();
      if (local.conflicts.length) return;
      let read = false;
      if (!local.initialized && !local.pending) { await this.repository.receive(await this.api.read()); local = await this.repository.refresh(); read = true; }
      if (!read && !local.pending && !local.dirty) { await this.repository.receive(await this.api.read()); local = await this.repository.refresh(); }
      if (local.conflicts.length || (!local.dirty && !local.pending)) return;
      local = await this.repository.prepare();
      if (!local.pending) return;
      const pending = local.pending;
      const result = await this.api.save(pending);
      if (result.status === 'applied') await this.repository.acknowledge(pending.id, result.revision);
      else {
        if (!result.workspace) throw new Error('云端冲突响应缺少版本内容');
        await this.repository.receive({ revision: result.revision, workspace: result.workspace }, pending.id);
      }
      local = await this.repository.refresh();
      if (local.conflicts.length || !local.dirty) return;
    }
    throw new Error('数据仍在变化，稍后将继续同步');
  }
}
