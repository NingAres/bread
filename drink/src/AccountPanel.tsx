import { useRef, useState, useSyncExternalStore } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconCheck, IconChevronRight, IconCloud, IconCloudOff, IconDownload, IconHistory, IconLogout, IconRefresh, IconUpload, IconUser } from '@tabler/icons-react';
import { authClient, runtime } from './data/runtime';
import { createBackup, readBackup } from './data/backup';
import type { Workspace } from './domain/workspace';
import type { Conflict } from './domain/merge';

/** 账户设置面板：沿用 Radix 弹窗语义，分组呈现真实同步状态、认证与备份操作。 */
export function AccountPanel({ status }: { status: string }) {
  const state = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  const envelope = state.envelope!;
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [otp, setOtp] = useState(''), [codeSent, setCodeSent] = useState(false);
  const [includeLocal, setIncludeLocal] = useState(envelope.scope.endsWith(':guest'));
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [imported, setImported] = useState<Workspace | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const signedIn = Boolean(state.owner && !state.needsLogin);
  const syncLabel = !state.online ? '当前离线' : state.syncing ? '正在同步' : envelope.conflicts.length ? '版本冲突' : envelope.dirty ? '待同步' : state.error ? '同步异常' : state.lastSync ? '已同步' : '尚未同步';
  const syncTone = !state.online || envelope.conflicts.length || state.error ? 'warning' : state.syncing || envelope.dirty || !state.lastSync ? 'pending' : 'success';
  const nickname = state.displayName || state.email.split('@')[0] || '调饮者';

  /** 串行执行账户或备份操作，并将服务端错误转为可见反馈。 */
  async function perform(action: () => Promise<void>) {
    setBusy(true); setMessage('');
    try { await action(); } catch (error) {
      const detail = error instanceof Error ? error.message : '操作失败，请稍后重试';
      setMessage(/invalid email or password/i.test(detail) ? '邮箱或密码不正确' : /already exists|already registered/i.test(detail) ? '此邮箱已注册，请直接登录' : detail);
    }
    finally { setBusy(false); }
  }
  /** 按当前表单模式完成登录、注册或邮箱验证码重置。 */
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
    const response = mode === 'signup' ? await authClient.signUp.email({ email, password, name: email.split('@')[0] || '调饮者' }) : await authClient.signIn.email({ email, password });
    if (response.error) {
      const detail = response.error.message ?? '';
      throw new Error(/invalid email or password/i.test(detail) ? '邮箱或密码不正确' : /already exists|already registered/i.test(detail) ? '此邮箱已注册，请直接登录' : detail || '登录失败，请检查邮箱与密码');
    }
    setPassword('');
    await runtime.refreshSession(includeLocal);
    if (!runtime.getSnapshot().owner) throw new Error('会话尚未建立，请重试登录');
  }
  /** 等待本机保存后下载带校验的备份，不导出会话或密钥。 */
  async function download() {
    await runtime.flush();
    const json = await createBackup(runtime.getSnapshot().envelope!);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `饮方备份-${new Date().toISOString().slice(0, 10)}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="account-panel">
    <header className="account-heading">
      <Dialog.Title>账户与数据</Dialog.Title>
      <Dialog.Description>{signedIn ? '管理账户、云端同步与本机备份。' : state.needsLogin ? '本机数据已保留，登录后继续同步。' : '登录后，在其他设备继续使用你的配方。'}</Dialog.Description>
    </header>
    {signedIn ? <>
      <div className="account-identity">
        <span className="account-avatar" aria-hidden="true">{nickname.slice(0, 1).toUpperCase()}{state.avatarUrl ? <img key={state.avatarUrl} src={state.avatarUrl} alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }}/> : null}</span>
        <div className="account-identity-copy"><strong>{nickname}</strong><span>{state.email}</span></div>
        <span className="account-session">已登录</span>
      </div>
      <section className="account-section" aria-labelledby="account-sync-title">
        <h3 id="account-sync-title">云端同步</h3>
        <div className="account-setting-row">
          <span className={`account-row-icon ${syncTone}`} aria-hidden="true">{!state.online ? <IconCloudOff/> : <IconCloud/>}</span>
          <div className="account-row-copy"><div className="account-sync-label"><strong>配方与原料</strong><span className={`account-badge ${syncTone}`} role="status">{syncTone === 'success' ? <IconCheck size={13}/> : null}{syncLabel}</span></div><small>{state.lastSync ? `最近同步 ${new Date(state.lastSync).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : '尚未完成首次同步'}</small></div>
          <button className="secondary account-row-action" disabled={busy || state.syncing || !state.online || Boolean(envelope.conflicts.length)} onClick={() => void perform(() => runtime.synchronize())}><IconRefresh size={16} className={state.syncing ? 'account-syncing' : undefined}/>{state.syncing ? '同步中' : '立即同步'}</button>
        </div>
      </section>
    </> : <form className="account-section account-auth" aria-label="账户登录与注册" onSubmit={e => { e.preventDefault(); void perform(login); }}>
      <div className="account-auth-status"><IconUser size={18}/><span>{state.needsLogin ? '登录已过期' : '尚未登录'}</span><span className="account-save-status" role="status">{status}</span></div>
      <div className="segmented"><button type="button" disabled={busy} aria-pressed={mode === 'login'} className={mode === 'login' ? 'selected' : ''} onClick={() => { setMode('login'); setCodeSent(false); setMessage(''); }}>登录</button><button type="button" disabled={busy} aria-pressed={mode === 'signup'} className={mode === 'signup' ? 'selected' : ''} onClick={() => { setMode('signup'); setCodeSent(false); setMessage(''); }}>注册</button></div>
      {mode === 'reset' ? <h3>重置密码</h3> : null}
      <label className="stacked-field">邮箱<input aria-label="登录邮箱" type="email" autoComplete="email" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)}/></label>
      {mode !== 'reset' || codeSent ? <label className="stacked-field">{mode === 'reset' ? '新密码' : '密码'}<input aria-label={mode === 'reset' ? '新密码' : '登录密码'} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)}/></label> : null}
      {mode === 'reset' && codeSent ? <label className="stacked-field">邮箱验证码<input aria-label="邮箱验证码" autoComplete="one-time-code" inputMode="numeric" required value={otp} maxLength={8} onChange={e => setOtp(e.target.value)}/></label> : null}
      {envelope.scope.endsWith(':guest') && mode !== 'reset' ? <label className="include-water compact-toggle"><input type="checkbox" checked={includeLocal} onChange={e => setIncludeLocal(e.target.checked)}/>同时导入本机配方</label> : null}
      <button className="primary full-width" disabled={busy || !state.configured || !state.online}>{busy ? '处理中…' : mode === 'reset' ? codeSent ? '重置密码' : '发送重置验证码' : mode === 'signup' ? '注册并同步' : '登录并同步'}</button>
      {mode !== 'reset' ? <button className="text-button account-forgot" type="button" disabled={busy} onClick={() => { setMode('reset'); setCodeSent(false); setMessage(''); }}>忘记密码</button> : null}
      {!state.configured ? <p className="help-text">云服务尚未连接，可继续本机使用和导出备份。</p> : null}
    </form>}
    {envelope.conflicts.length ? <section className="account-section"><h3>选择要保留的版本</h3>{envelope.conflicts.map(conflict => <ConflictChoice key={conflict.id} conflict={conflict} busy={busy} onChoose={choice => void perform(async () => { await runtime.resolve(conflict.id, choice); })}/>)}</section> : null}
    <section className="account-section" aria-labelledby="account-backup-title"><h3 id="account-backup-title">备份与恢复</h3>
      <div className="account-setting-row"><span className="account-row-icon" aria-hidden="true"><IconDownload/></span><div className="account-row-copy"><strong>导出备份</strong><small>保存一份数据到本机</small></div><button className="secondary account-row-action" aria-label="导出备份" disabled={busy} onClick={() => void perform(download)}>导出</button></div>
      <div className="account-setting-row"><span className="account-row-icon" aria-hidden="true"><IconUpload/></span><div className="account-row-copy"><strong>导入备份</strong><small>从备份文件恢复数据</small></div><button className="secondary account-row-action" aria-label="导入备份" disabled={busy} onClick={() => importInput.current?.click()}>导入</button><input ref={importInput} hidden type="file" aria-label="选择饮方备份" accept=".json,application/json" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void perform(async () => { if (file.size > 20 * 1024 * 1024) throw new Error('备份超过 20 MB'); setImported(await readBackup(await file.text())); }); e.target.value = ''; }}/></div>
      {imported ? <div className="restore-confirm"><p>备份包含 {imported.recipes.length} 份配方、{imported.library.length} 种原料。恢复前会保留当前版本。</p><div className="dialog-actions"><button className="secondary" disabled={busy} onClick={() => setImported(null)}>取消</button><button className="primary" disabled={busy} onClick={() => void perform(async () => { await runtime.restore(imported); setImported(null); setMessage('备份已恢复，原数据保存在恢复记录中'); })}>恢复这份备份</button></div></div> : null}
      {envelope.archives.length ? <details className="account-history"><summary><IconHistory size={18}/><span>恢复记录</span><span className="account-history-count">{envelope.archives.length}</span><IconChevronRight size={16} className="account-history-chevron"/></summary>{envelope.archives.slice().reverse().map(archive => <div className="archive-row" key={archive.id}><span>{archive.reason}<small>{new Date(archive.createdAt).toLocaleString('zh-CN')}</small></span><button className="text-button" disabled={busy} onClick={() => setImported(archive.workspace)}>查看并恢复</button></div>)}</details> : null}
    </section>
    {message ? <p role="status" className="form-error">{message}</p> : null}
    {state.error ? <p role="alert" className="form-error">{state.error}</p> : null}
    {signedIn ? <footer className="account-footer"><span><IconCheck size={15}/>{status}</span><button className="text-button account-signout" disabled={busy} onClick={() => void perform(() => runtime.signOut())}><IconLogout size={16}/>退出登录</button></footer> : null}
  </div>;
}

function describe(value: unknown) {
  if (value === null) return '已删除';
  const record = value as { name: string; items?: unknown[]; cups?: number; packageAmount?: number | null; packageUnit?: string; parts?: unknown[] };
  return record.items ? `${record.items.length} 项组成 · ${record.cups} 杯` : record.parts ? `${record.parts.length} 项投入原料` : record.packageAmount ? `采购净含量 ${record.packageAmount} ${record.packageUnit}` : '采购资料待补';
}
function ConflictChoice({ conflict, busy, onChoose }: { conflict: Conflict; busy: boolean; onChoose: (choice: 'local' | 'remote' | 'both') => void }) {
  return <div className="conflict-choice"><b>{conflict.name}</b><div className="conflict-versions"><div><small>这台设备</small><span>{describe(conflict.local)}</span></div><div><small>云端版本</small><span>{describe(conflict.remote)}</span></div></div><details className="subtle-help"><summary>查看具体差异</summary><pre>{JSON.stringify({ 本机: conflict.local, 云端: conflict.remote }, null, 2)}</pre></details><div className="conflict-actions"><button className="secondary" disabled={busy} onClick={() => onChoose('local')}>用本机版本</button><button className="secondary" disabled={busy} onClick={() => onChoose('remote')}>用云端版本</button>{conflict.collection === 'recipes' && conflict.local && conflict.remote ? <button className="primary" disabled={busy} onClick={() => onChoose('both')}>两份都保留</button> : null}</div></div>;
}
