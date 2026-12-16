import { useState, useSyncExternalStore } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconCloud, IconCloudOff, IconEye, IconEyeOff, IconLock, IconLogout, IconMail, IconRefresh } from '@tabler/icons-react';
import { authClient, runtime } from './data/runtime';
import type { Conflict } from './domain/merge';

type Mode='login'|'signup'|'reset';
type Notify=(text:string,error?:boolean)=>void;

/** The profile and sidebar share an image, including the fallback for unavailable remote avatars. */
export function AccountAvatar(){
  const {avatarUrl}=useSyncExternalStore(runtime.subscribe,runtime.getSnapshot);
  const fallback='/art/default-avatar.png';
  return <span className="avatar"><img src={avatarUrl||fallback} alt="" referrerPolicy="no-referrer"
    onError={e=>{if(e.currentTarget.getAttribute('src')!==fallback)e.currentTarget.src=fallback;}}/></span>;
}

export function AccountPanel({notify}:{notify:Notify}){
  const state=useSyncExternalStore(runtime.subscribe,runtime.getSnapshot);
  const envelope=state.envelope!;
  const {recipes,library,preRecipes}=envelope.workspace;
  const hasLocal=envelope.scope.endsWith(':guest')&&!!(recipes.length||library.length||preRecipes.length);
  const [email,setEmail]=useState(''),[password,setPassword]=useState('');
  const [mode,setMode]=useState<Mode>('login');
  const [otp,setOtp]=useState(''),[codeSent,setCodeSent]=useState(false);
  const [includeLocal,setIncludeLocal]=useState(true),[visible,setVisible]=useState(false);
  const [busy,setBusy]=useState(false);
  const signedIn=!!state.owner&&!state.needsLogin;
  const reset=mode==='reset',signup=mode==='signup';
  const title=reset?'重置密码':signup?'注册饮方':state.needsLogin?'重新登录':'登录饮方';
  const syncLabel=!state.online?'当前离线':state.syncing?'正在同步':envelope.conflicts.length?'版本冲突':state.error?'同步异常':envelope.dirty?'待同步':state.lastSync?'已同步':'尚未同步';
  const nickname=state.displayName||state.email.split('@')[0]||'调饮者';

  function switchMode(next:Mode){
    setMode(next);setCodeSent(false);setOtp('');setPassword('');setVisible(false);
  }
  async function perform(action:()=>Promise<void>){
    if(busy)return;
    setBusy(true);
    try{await action();}
    catch(error){
      const detail=error instanceof Error?error.message:'';
      notify(/invalid (email|password|credentials)|incorrect password/i.test(detail)?'邮箱或密码不正确'
        :/already exists|already registered/i.test(detail)?'此邮箱已注册，请直接登录'
        :/fetch|network/i.test(detail)?'网络暂时不可用，请稍后重试'
        :detail||'操作失败，请稍后重试',true);
    }finally{setBusy(false);}
  }
  async function login(){
    if(reset){
      if(!codeSent){
        const result=await authClient.$fetch('/email-otp/request-password-reset',{method:'POST',body:{email}});
        if(result.error)throw new Error(result.error.message||'验证码发送失败');
        setCodeSent(true);notify('若邮箱已注册，验证码将发送至该邮箱');return;
      }
      const result=await authClient.$fetch('/email-otp/reset-password',{method:'POST',body:{email,otp,password}});
      if(result.error)throw new Error(result.error.message||'重置失败，请检查验证码');
      switchMode('login');notify('密码已重置，请重新登录');return;
    }
    const response=signup?await authClient.signUp.email({email,password,name:email.split('@')[0]||'调饮者'}):await authClient.signIn.email({email,password});
    if(response.error)throw new Error(response.error.message||(signup?'注册失败，请检查邮箱与密码':'邮箱或密码不正确'));
    switchMode('login');
    await runtime.refreshSession(hasLocal&&includeLocal);
    const current=runtime.getSnapshot();
    if(!current.owner||current.needsLogin)throw new Error('会话尚未建立，请重试登录');
    if(!current.error)notify(signup?'注册成功':'登录成功');
  }
  async function sync(){
    await runtime.synchronize();
    // The runtime reports failed sync through its snapshot rather than rejecting.
    const current=runtime.getSnapshot();
    if(current.error)throw new Error(current.error);
    if(current.envelope?.conflicts.length)notify('请选择要保留的版本',true);
    else if(current.online&&current.owner&&!current.needsLogin&&!current.envelope?.dirty&&current.lastSync)notify('同步完成');
    else notify('尚未完成同步，请稍后重试',true);
  }

  return <div className="account-panel">
    {signedIn?<div className="profile-view">
      <header className="profile-identity">
        <AccountAvatar/><Dialog.Title>{nickname}</Dialog.Title><span>{state.email}</span>
      </header>
      <dl className="profile-counts">
        <div><dt>配方</dt><dd>{recipes.length}</dd></div>
        <div><dt>原料</dt><dd>{library.length}</dd></div>
        <div><dt>茶底</dt><dd>{preRecipes.length}</dd></div>
      </dl>
      <div className="profile-sync">
        {state.online?<IconCloud size={23}/>:<IconCloudOff size={23}/>}
        <div><strong role="status">{syncLabel}</strong>
          {state.lastSync&&<small>最近同步 {new Date(state.lastSync).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</small>}
        </div>
        <button className="secondary" disabled={busy||state.syncing||!state.online||!!envelope.conflicts.length} onClick={()=>void perform(sync)}>
          <IconRefresh size={16} className={state.syncing?'account-syncing':''}/>立即同步
        </button>
      </div>
      <button className="text-button profile-signout" disabled={busy} onClick={()=>void perform(async()=>{
        await runtime.signOut();setEmail('');switchMode('login');notify('已退出登录');
      })}><IconLogout size={17}/>退出登录</button>
    </div>:<form key={mode} className="auth-view" onSubmit={e=>{
      e.preventDefault();void perform(login);
    }} onInvalid={e=>{
      e.preventDefault();const field=e.target as HTMLInputElement;
      if(field!==field.form?.querySelector(':invalid'))return;
      field.focus();notify(field.validity.valueMissing?'请填写'+field.placeholder:field.type==='email'?'请输入有效邮箱':'密码至少需要 8 位',true);
    }}>
      <Dialog.Title>{title}</Dialog.Title>
      <label className="auth-field"><IconMail/><input aria-label="邮箱" placeholder="邮箱" type="email" autoComplete="email" maxLength={254} required readOnly={codeSent||busy} value={email} onChange={e=>setEmail(e.target.value)}/></label>
      {reset&&codeSent&&<label className="auth-field"><IconMail/><input aria-label="邮箱验证码" placeholder="邮箱验证码" autoComplete="one-time-code" inputMode="numeric" required maxLength={8} value={otp} onChange={e=>setOtp(e.target.value)}/></label>}
      {(!reset||codeSent)&&<div className="auth-field"><IconLock/><input aria-label={reset?'新密码':'密码'} placeholder={reset?'新密码':'密码'} type={visible?'text':'password'} autoComplete={mode==='login'?'current-password':'new-password'} minLength={8} maxLength={128} required readOnly={busy} value={password} onChange={e=>setPassword(e.target.value)}/>
        <button type="button" className="icon-button" aria-label={visible?'隐藏密码':'显示密码'} onClick={()=>setVisible(!visible)}>{visible?<IconEyeOff/>:<IconEye/>}</button>
      </div>}
      {hasLocal&&!reset&&<label className="auth-import"><input type="checkbox" checked={includeLocal} disabled={busy} onChange={e=>setIncludeLocal(e.target.checked)}/>同时导入本机配方</label>}
      <button className="primary" disabled={busy||!state.configured||!state.online}>{busy?'处理中…':!state.online?'当前离线':!state.configured?'云服务未连接':reset?codeSent?'重置密码':'发送验证码':signup?'注册':'登录'}</button>
      <div className="auth-links">
        {!reset&&<button type="button" disabled={busy} onClick={()=>switchMode('reset')}>忘记密码</button>}
        <button type="button" disabled={busy} onClick={()=>switchMode(mode==='login'?'signup':'login')}>{mode==='login'?'注册':'返回登录'}</button>
      </div>
    </form>}
    {!!envelope.conflicts.length&&<section className="account-conflicts"><h3>选择要保留的版本</h3>
      {envelope.conflicts.map(conflict=><ConflictChoice key={conflict.id} conflict={conflict} busy={busy} onChoose={choice=>void perform(async()=>{await runtime.resolve(conflict.id,choice);notify('已保存选择');})}/>)}
    </section>}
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
