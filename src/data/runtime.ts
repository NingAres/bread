import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';
import { emptyWorkspace, initialWorkspace } from '../domain/workspace.ts';
import type { Workspace } from '../domain/workspace.ts';
import { Repository } from './repository.ts';
import type { Envelope, Pending } from './repository.ts';
import { SyncEngine } from './sync.ts';
import { mergeWorkspaces } from '../domain/merge.ts';

export const environment = import.meta.env.VITE_APP_ENVIRONMENT || 'bread-local';
export const authClient = createAuthClient(new URL('/api/auth', window.location.origin).href, { adapter: BetterAuthReactAdapter() });
type RuntimeState = { envelope: Envelope | null; loading: boolean; saving: number; error: string; configured: boolean; online: boolean; email: string; displayName: string; avatarUrl: string | null; owner: string | null; syncing: boolean; lastSync: string | null; needsLogin: boolean };

/** Coordinates browser lifecycle, account-isolated storage and best-effort foreground synchronization. */
class Runtime {
  private listeners = new Set<() => void>();
  private value: RuntimeState = { envelope: null, loading: true, saving: 0, error: '', configured: false, online: navigator.onLine, email: '', displayName: '', avatarUrl: null, owner: null, syncing: false, lastSync: null, needsLogin: false };
  private repository: Repository | null = null;
  private unsubscribe: (() => void) | null = null;
  private engine: SyncEngine | null = null;
  private writes: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retry = 0;
  private epoch = 0;
  private refreshing: Promise<void> | null = null;
  private channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`maijian:${environment}`) : null;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.value;
  private patch(patch: Partial<RuntimeState>) { this.value = { ...this.value, ...patch }; for (const listener of this.listeners) listener(); }
  report = (error: unknown) => this.patch({ error: error instanceof TypeError && /fetch|network/i.test(error.message) ? '网络暂时不可用，本机修改已保留' : error instanceof Error ? error.message : '操作失败，请稍后重试' });
  clearError = () => this.patch({ error: '' });

  private async open(owner: string | null) {
    const repository = new Repository(indexedDB);
    await repository.open(`${environment}:${owner ?? 'guest'}`, owner ? emptyWorkspace() : initialWorkspace());
    this.unsubscribe?.();
    this.repository = repository;
    this.engine = null;
    this.epoch++;
    this.unsubscribe = repository.subscribe(() => { this.patch({ envelope: repository.getSnapshot() }); if (this.value.envelope?.dirty) this.schedule(800); });
    this.patch({ envelope: repository.getSnapshot(), syncing: false });
  }

  /** Restore cached account data offline; only a validated server session enables cloud access. */
  async initialize() {
    try {
      const previousOwner = localStorage.getItem(`maijian:last-owner:${environment}`);
      await this.open(previousOwner);
      this.patch({ loading: false, needsLogin: Boolean(previousOwner) });
      const configResponse = await fetch('/api/config', { signal: AbortSignal.timeout(10000), cache: 'no-store' });
      if (!configResponse.ok) throw new Error('暂时无法读取云端配置，本机可继续使用');
      const config = await configResponse.json();
      if (config.environment !== environment || config.protocol !== 1) throw new Error('前后端环境不一致，请检查配置后重新构建');
      this.patch({ configured: config.configured });
      if (config.configured && navigator.onLine) await this.refreshSession();
    } catch (error) { this.patch({ loading: false }); this.report(error); }
    window.addEventListener('online', () => { this.patch({ online: true }); void this.refreshSession().catch(this.report); });
    window.addEventListener('offline', () => { this.patch({ online: false }); if (this.timer) clearTimeout(this.timer); });
    window.addEventListener('focus', () => { if (navigator.onLine) void this.refreshSession().catch(this.report); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.schedule(0); else if (this.timer) clearTimeout(this.timer); });
    this.channel?.addEventListener('message', () => { void this.repository?.refresh().catch(this.report); });
    window.addEventListener('beforeunload', event => { if (this.value.saving > 0) { event.preventDefault(); } });
  }

  private async api(path: string, init: RequestInit = {}, expectedOwner?: string) {
    const tokenResult = await authClient.getSession();
    const token = tokenResult.data?.session.token;
    if (expectedOwner && tokenResult.data?.user.id !== expectedOwner) throw new Error('账户已切换，原账户的待同步修改已保留');
    if (tokenResult.error || !token) { this.patch({ needsLogin: true }); throw new Error('请重新登录，本机修改已保留'); }
    const response = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', 'X-Maijian-Environment': environment, Authorization: `Bearer ${token}`, ...init.headers }, signal: AbortSignal.timeout(20000), cache: 'no-store' });
    let body;
    try { body = await response.json(); } catch { throw new Error(`云端响应异常（${response.status}），本机修改已保留`); }
    if (response.status === 401) this.patch({ needsLogin: true });
    if (!response.ok && !(response.status === 409 && body.status === 'conflict')) throw new Error(body.error ?? `云端请求失败（${response.status}）`);
    if (body.environment !== environment) throw new Error('云端返回了不同环境的数据，已停止同步');
    return body;
  }

  refreshSession(importGuest = false): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.establishSession(importGuest).finally(() => { this.refreshing = null; });
    return this.refreshing;
  }
  private async establishSession(importGuest: boolean) {
    if (!navigator.onLine) return;
    if (!this.value.configured) {
      const response = await fetch('/api/config', { signal: AbortSignal.timeout(10000), cache: 'no-store' });
      if (!response.ok) throw new Error('暂时无法连接云端配置，本机可继续使用');
      const config = await response.json();
      if (config.environment !== environment || config.protocol !== 1) throw new Error('前后端环境不一致，已停止同步');
      this.patch({ configured: config.configured });
      if (!config.configured) return;
    }
    const result = await authClient.getSession();
    if (result.error) throw new Error(result.error.message ?? '无法恢复登录状态');
    if (!result.data?.user) { this.patch({ owner: null, email: '', displayName: '', avatarUrl: null, needsLogin: Boolean(localStorage.getItem(`maijian:last-owner:${environment}`)) }); return; }
    const identity = await this.api('/api/session');
    if (identity.owner !== this.value.owner || !this.engine) {
      await this.flush();
      const guest = importGuest && this.value.envelope?.scope.endsWith(':guest') ? structuredClone(this.value.envelope.workspace) : null;
      await this.open(identity.owner);
      if (guest) await this.repository!.change(e => { const merged = mergeWorkspaces(null, guest, e.workspace); e.workspace = merged.workspace; e.conflicts = merged.conflicts; e.dirty = true; return e; });
      const repository = this.repository!;
      this.engine = new SyncEngine(repository, {
        read: () => this.api('/api/workspace', {}, identity.owner),
        save: (pending: Pending) => this.api('/api/workspace', { method: 'PUT', body: JSON.stringify({ protocol: 1, operationId: pending.id, baseRevision: pending.revision, workspace: pending.workspace }) }, identity.owner),
      });
      localStorage.setItem(`maijian:last-owner:${environment}`, identity.owner);
    }
    this.patch({ owner: identity.owner, email: identity.email || result.data.user.email, displayName: result.data.user.name?.trim() ?? '', avatarUrl: result.data.user.image ?? null, needsLogin: false });
    await this.synchronize();
  }

  /** Queue local transactions; callers can await flush before showing a successful-save message. */
  edit = (transform: (workspace: Workspace) => Workspace) => this.mutate(() => this.repository!.edit(transform));
  resolve = (id: string, choice: 'local' | 'remote' | 'both') => this.mutate(() => this.repository!.resolve(id, choice));
  restore = (workspace: Workspace) => this.mutate(() => this.repository!.restore(workspace));
  private mutate(fn: () => Promise<unknown>) {
    this.patch({ saving: this.value.saving + 1 });
    const promise = this.writes.catch(() => {}).then(fn).then(() => { this.channel?.postMessage('changed'); }).catch(error => { this.report(error); throw error; }).finally(() => this.patch({ saving: this.value.saving - 1 }));
    this.writes = promise;
    void promise.catch(() => {});
    return promise;
  }
  flush = () => this.writes;
  private schedule(delay: number) {
    if (!this.engine || !this.value.owner || this.value.needsLogin || !navigator.onLine || document.visibilityState === 'hidden') return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.synchronize(); }, delay);
  }

  synchronize = async () => {
    if (!this.engine || !this.value.owner || this.value.needsLogin || !navigator.onLine || this.value.syncing) return;
    this.patch({ syncing: true });
    const epoch = this.epoch;
    // 单设备使用为主：空闲检查每30分钟一次，编辑与前台恢复仍单独触发同步。
    try { await this.engine.synchronize(); if (epoch !== this.epoch) return; this.retry = 0; this.patch({ lastSync: new Date().toISOString(), error: '' }); this.schedule(30 * 60 * 1000); }
    catch (error) { if (epoch === this.epoch) { this.report(error); this.retry++; this.schedule(Math.min(60000, 2000 * 2 ** Math.min(this.retry, 5))); } }
    finally { if (epoch === this.epoch) this.patch({ syncing: false }); }
  };

  async signOut() {
    await this.flush();
    const response = await authClient.signOut();
    if (response.error) throw new Error(response.error.message ?? '退出登录失败');
    if (this.timer) clearTimeout(this.timer);
    this.engine = null;
    localStorage.removeItem(`maijian:last-owner:${environment}`);
    await this.open(null);
    this.patch({ owner: null, email: '', displayName: '', avatarUrl: null, needsLogin: false, lastSync: null, error: '' });
  }
}
export const runtime = new Runtime();
