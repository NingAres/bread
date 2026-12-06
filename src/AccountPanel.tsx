import { useState, useSyncExternalStore } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconDownload, IconRefresh } from '@tabler/icons-react';
import { authClient, runtime } from './data/runtime';
import { createBackup, readBackup } from './data/backup';
import type { Workspace } from './domain/workspace';
import type { Conflict } from './domain/merge';

/** Real account, local backup and per-record conflict controls share the existing modal surface. */
export function AccountPanel({ status }: { status: string }) {
  const state = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  const envelope = state.envelope!;
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [otp, setOtp] = useState(''), [codeSent, setCodeSent] = useState(false);
  const [includeLocal, setIncludeLocal] = useState(envelope.scope.endsWith(':guest'));
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [imported, setImported] = useState<Workspace | null>(null);

  async function perform(action: () => Promise<void>) {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) {
      const detail = error instanceof Error ? error.message : '操作失败，请稍后重试';
      setMessage(/invalid email or password/i.test(detail) ? '邮箱或密码不正确' : /already exists|already registered/i.test(detail) ? '此邮箱已注册，请直接登录' : detail);
    }
    finally { setBusy(false); }
  }
  async function login() {
    if (mode === 'reset') {
      if (!codeSent) {
        const result = await authClient.$fetch('/email-otp/request-password-reset', { method: 'POST', body: { email } });
        if (result.error) throw new Error(result.error.message ?? '验证码发送失败');
        setCodeSent(true); setMessage('若邮箱已注册，验证码将发送至该邮箱'); return;
      }
      const result = await authClient.$fetch('/email-otp/reset-password', { method: 'POST', body: { email, otp, password } });
      if (result.error) throw new Error(result.error.message ?? '重置失败，请检查验证码');
      setMode('login'); setCodeSent(false); setPassword(''); setMessage('密码已重置，请重新登录'); return;
    }
    const response = mode === 'signup' ? await authClient.signUp.email({ email, password, name: email.split('@')[0] || '烘焙者' }) : await authClient.signIn.email({ email, password });
    if (response.error) {
      const detail = response.error.message ?? '';
      throw new Error(/invalid email or password/i.test(detail) ? '邮箱或密码不正确' : /already exists|already registered/i.test(detail) ? '此邮箱已注册，请直接登录' : detail || '登录失败，请检查邮箱与密码');
    }
    setPassword('');
    await runtime.refreshSession(includeLocal);
    if (!runtime.getSnapshot().owner) throw new Error('会话尚未建立，请重试登录');
  }
  async function download() {
    await runtime.flush();
    const json = await createBackup(runtime.getSnapshot().envelope!);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `麦间备份-${new Date().toISOString().slice(0, 10)}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="account-panel">
    <Dialog.Title>账户与数据</Dialog.Title>
    <Dialog.Description>{state.owner ? state.email : state.needsLogin ? '本机数据已保留，登录后继续同步。' : '本机自动保存，登录后可在其他设备继续使用。'}</Dialog.Description>
    {!state.owner || state.needsLogin ? <p className="account-save-status" role="status">{status}</p> : null}
    {state.owner && !state.needsLogin ? <section className="account-section"><div className="sync-details"><span>{!state.online ? '当前离线' : state.syncing ? '正在同步' : envelope.conflicts.length ? '等待处理版本冲突' : envelope.dirty ? '本机有待同步修改' : '云端已同步'}</span><small>{state.lastSync ? `最近同步 ${new Date(state.lastSync).toLocaleTimeString('zh-CN')}` : '尚未完成同步'}</small></div><button className="secondary full-width" disabled={busy || state.syncing || !state.online || Boolean(envelope.conflicts.length)} onClick={() => void perform(() => runtime.synchronize())}><IconRefresh size={19}/>立即同步</button><button className="text-button full-width" disabled={busy} onClick={() => void perform(() => runtime.signOut())}>退出登录</button></section> : <form className="account-section" onSubmit={e => { e.preventDefault(); void perform(login); }}>
      <div className="segmented"><button type="button" className={mode === 'login' ? 'selected' : ''} onClick={() => { setMode('login'); setMessage(''); }}>登录</button><button type="button" className={mode === 'signup' ? 'selected' : ''} onClick={() => { setMode('signup'); setMessage(''); }}>注册</button></div>
      <label className="stacked-field">邮箱<input aria-label="登录邮箱" type="email" autoComplete="email" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)}/></label>
      {mode !== 'reset' || codeSent ? <label className="stacked-field">{mode === 'reset' ? '新密码' : '密码'}<input aria-label={mode === 'reset' ? '新密码' : '登录密码'} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)}/></label> : null}
      {mode === 'reset' && codeSent ? <label className="stacked-field">邮箱验证码<input aria-label="邮箱验证码" autoComplete="one-time-code" inputMode="numeric" required value={otp} maxLength={8} onChange={e => setOtp(e.target.value)}/></label> : null}
      {envelope.scope.endsWith(':guest') && mode !== 'reset' ? <label className="include-water compact-toggle"><input type="checkbox" checked={includeLocal} onChange={e => setIncludeLocal(e.target.checked)}/>同时导入本机配方</label> : null}
      <button className="primary full-width" disabled={busy || !state.configured || !state.online}>{busy ? '处理中…' : mode === 'reset' ? codeSent ? '重置密码' : '发送重置验证码' : mode === 'signup' ? '注册并同步' : '登录并同步'}</button>
      <button className="text-button full-width" type="button" disabled={busy} onClick={() => { setMode('reset'); setCodeSent(false); setMessage(''); }}>忘记密码</button>
      {!state.configured ? <p className="help-text">云服务尚未连接，可继续本机使用和导出备份。</p> : null}
    </form>}
    {envelope.conflicts.length ? <section className="account-section"><h3>选择要保留的版本</h3>{envelope.conflicts.map(conflict => <ConflictChoice key={conflict.id} conflict={conflict} busy={busy} onChoose={choice => void perform(async () => { await runtime.resolve(conflict.id, choice); })}/>)}</section> : null}
    <section className="account-section"><h3>备份与恢复</h3><div className="backup-actions"><button className="secondary" disabled={busy} onClick={() => void perform(download)}><IconDownload size={18}/>导出备份</button><label className="secondary import-label">导入备份<input type="file" aria-label="选择麦间备份" accept=".json,application/json" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void perform(async () => { if (file.size > 20 * 1024 * 1024) throw new Error('备份超过 20 MB'); setImported(await readBackup(await file.text())); }); e.target.value = ''; }}/></label></div>
      {imported ? <div className="restore-confirm"><p>备份包含 {imported.recipes.length} 份配方、{imported.library.length} 种原料。恢复前会保留当前版本。</p><div className="dialog-actions"><button className="secondary" disabled={busy} onClick={() => setImported(null)}>取消</button><button className="primary" disabled={busy} onClick={() => void perform(async () => { await runtime.restore(imported); setImported(null); setMessage('备份已恢复，原数据保存在恢复记录中'); })}>恢复这份备份</button></div></div> : null}
      {envelope.archives.length ? <details className="subtle-help"><summary>恢复记录（{envelope.archives.length}）</summary>{envelope.archives.slice().reverse().map(archive => <div className="archive-row" key={archive.id}><span>{archive.reason}<small>{new Date(archive.createdAt).toLocaleString('zh-CN')}</small></span><button className="text-button" onClick={() => setImported(archive.workspace)}>查看并恢复</button></div>)}</details> : null}
    </section>
    {message ? <p role="status" className="form-error">{message}</p> : null}
    {state.error ? <p role="alert" className="form-error">{state.error}</p> : null}
  </div>;
}

function describe(value: unknown) {
  if (value === null) return '已删除';
  const record = value as { name: string; items?: unknown[]; weight?: number; loaves?: number; parts?: unknown[] };
  return record.items ? `${record.items.length} 项原料 · ${record.loaves} 个` : record.parts ? `${record.parts.length} 项组成` : `${record.weight ?? 0} g`;
}
function ConflictChoice({ conflict, busy, onChoose }: { conflict: Conflict; busy: boolean; onChoose: (choice: 'local' | 'remote' | 'both') => void }) {
  return <div className="conflict-choice"><b>{conflict.name}</b><div className="conflict-versions"><div><small>这台设备</small><span>{describe(conflict.local)}</span></div><div><small>云端版本</small><span>{describe(conflict.remote)}</span></div></div><details className="subtle-help"><summary>查看具体差异</summary><pre>{JSON.stringify({ 本机: conflict.local, 云端: conflict.remote }, null, 2)}</pre></details><div className="conflict-actions"><button className="secondary" disabled={busy} onClick={() => onChoose('local')}>用本机版本</button><button className="secondary" disabled={busy} onClick={() => onChoose('remote')}>用云端版本</button>{conflict.collection === 'recipes' && conflict.local && conflict.remote ? <button className="primary" disabled={busy} onClick={() => onChoose('both')}>两份都保留</button> : null}</div></div>;
}
