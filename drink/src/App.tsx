import { useState, useSyncExternalStore } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconLeaf, IconPlus, IconX, IconPencil, IconCopy, IconTrash, IconSearch, IconCup, IconDroplet, IconCube, IconCoffee, IconMilk, IconApple, IconPlant, IconBottle, IconStar, IconNotebook, IconFlask, IconChevronLeft, IconChevronDown, IconCheck } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { runtime } from './data/runtime';
import { AccountPanel } from './AccountPanel';
import { categories, drinkTypes, money, number, calculate, baseCost, brewMetrics, scaleRecipe } from './model';
import type { Ingredient, Part, PreRecipe, Recipe, Trial } from './model';
import type { Workspace } from './domain/workspace';
import { exampleWorkspace, displayNotes } from './domain/examples';
import { IngredientEditor, RecipeEditor, PartEditor, BaseEditor, StepsEditor, TrialEditor, MaterialSummary, uid } from './Editors';
import { NewRecipe } from './NewRecipe';
import { StepTimeline } from './StepTimeline';
import { MaterialIcon } from './MaterialIcon';
import { DrinkGlass, compositionColor } from './DrinkGlass';
import './app.css';
import './account.css';
import './ui-review.css';

type Modal = {kind:'recipe'|'material'|'base'|'part'|'steps'|'trial'|'account';id?:string} | {kind:'delete';collection:'recipes'|'library'|'preRecipes';id:string};
/** 饮品工作台：配方导航、编辑对话框和结算展示，写入统一经过持久化事务。 */
export default function App(){
  const cloud=useSyncExternalStore(runtime.subscribe,runtime.getSnapshot);
  const [view,setView]=useState<'recipes'|'library'|'bases'>('recipes'),[selected,setSelected]=useState(''),[search,setSearch]=useState(''),[filter,setFilter]=useState('全部'),[tab,setTab]=useState<'parts'|'steps'|'trials'>('parts'),[modal,setModalState]=useState<Modal|null>(null),[modalOpen,setModalOpen]=useState(false),[modalGeneration,setModalGeneration]=useState(0),[mobileDetail,setMobileDetail]=useState(false);
  // Retain the dialog descriptor while Radix plays its exit animation; clearing it would flash an empty form.
  function setModal(next:Modal|null){if(next){setModalState(next);setModalGeneration(value=>value+1);}setModalOpen(next!==null);}
  const workspace=cloud.envelope?.workspace;
  if(!workspace)return <div className="loading-screen"><IconLeaf size={36}/><h1>饮方</h1><p role="status">{cloud.error||'正在打开你的饮品手记…'}</p>{cloud.error&&<button className="secondary" onClick={()=>location.reload()}>重新打开</button>}</div>;
  const {recipes,library,preRecipes}=workspace;
  const recipe=recipes.find(r=>r.id===selected)??recipes[0];
  const visible=recipes.filter(r=>(filter==='全部'||r.category===filter)&&r.name.toLowerCase().includes(search.toLowerCase()));
  const status=cloud.saving?'保存中…':cloud.envelope!.conflicts.length?'有版本冲突':!cloud.online?'离线 · 本机已保存':cloud.needsLogin?'需重新登录':cloud.syncing?'同步中…':cloud.owner?(cloud.envelope!.dirty?'待同步':'已同步'):'本机已保存';
  async function edit(transform:(w:Workspace)=>Workspace,close=true){await runtime.edit(transform);if(close)setModal(null);}
  async function saveRecipe(r:Recipe,additions:Ingredient[]=[]){
    await edit(w=>({...w,library:[...w.library,...additions],recipes:w.recipes.some(i=>i.id===r.id)?w.recipes.map(i=>i.id===r.id?r:i):[...w.recipes,r]}));
    if(!recipes.some(i=>i.id===r.id)){setTab('parts');setSearch('');setFilter('全部');}
    setSelected(r.id);setView('recipes');setMobileDetail(true);
  }
  async function updateRecipe(transform:(r:Recipe)=>Recipe,close=true){if(!recipe)return;await edit(w=>({...w,recipes:w.recipes.map(r=>r.id===recipe.id?transform(r):r)}),close);}
  function report(action:()=>Promise<unknown>){void action().catch(runtime.report);}
  function nav(next:typeof view){setView(next);setSearch('');setFilter('全部');setMobileDetail(false);}
  async function loadExample(){const example=exampleWorkspace();await edit(w=>({...w,library:[...w.library,...example.library.filter(i=>!w.library.some(m=>m.id===i.id))],preRecipes:[...w.preRecipes,...example.preRecipes.filter(i=>!w.preRecipes.some(m=>m.id===i.id))],recipes:[...w.recipes,...example.recipes.filter(i=>!w.recipes.some(m=>m.id===i.id))]}),false);setSelected(example.recipes[0].id);setView('recipes');setMobileDetail(true);}
  let editor:ReactNode=null,title='';
  const cancel=()=>setModal(null);
  if(modal?.kind==='recipe'){title=modal.id?'编辑配方':'新建饮品配方';editor=modal.id
    ?<RecipeEditor recipe={recipes.find(r=>r.id===modal.id)} onCancel={cancel} onSave={saveRecipe}/>
    :<NewRecipe workspace={workspace} onCancel={cancel} onSave={saveRecipe}/>;}
  if(modal?.kind==='material'){title=modal.id?'编辑原料':'添加原料';editor=<IngredientEditor item={library.find(i=>i.id===modal.id)} onCancel={cancel} onSave={item=>edit(w=>({...w,library:w.library.some(i=>i.id===item.id)?w.library.map(i=>i.id===item.id?item:i):[...w.library,item]}))}/>;}
  if(modal?.kind==='base'){title=modal.id?'编辑茶底与预制配方':'新建茶底与预制配方';editor=<BaseEditor base={preRecipes.find(i=>i.id===modal.id)} library={library} onCancel={cancel} onSave={item=>edit(w=>({...w,preRecipes:w.preRecipes.some(i=>i.id===item.id)?w.preRecipes.map(i=>i.id===item.id?item:i):[...w.preRecipes,item]}))}/>;}
  if(modal?.kind==='part'&&recipe){title=modal.id?'调整用量':'添加组成';editor=<PartEditor part={recipe.items.find(i=>i.id===modal.id)} workspace={workspace} onCancel={cancel} onSave={item=>updateRecipe(r=>({...r,items:r.items.some(i=>i.id===item.id)?r.items.map(i=>i.id===item.id?item:i):[...r.items,item]}))}/>;}
  if(modal?.kind==='steps'&&recipe){
    const index=recipe.steps.findIndex(step=>step.id===modal.id);
    title=modal.id?`编辑步骤 ${index+1}`:'添加步骤';
    editor=<StepsEditor step={recipe.steps[index]} onCancel={cancel} onSave={changes=>updateRecipe(r=>{
      if(modal.id&&!r.steps.some(s=>s.id===modal.id))throw new Error('此步骤已移除');
      return {...r,steps:modal.id?r.steps.map(s=>s.id===modal.id?changes[0]:s):[...r.steps,...changes]};
    })}/>;
  }
  if(modal?.kind==='trial'&&recipe){title='记录这次试做';editor=<TrialEditor recipe={recipe} workspace={workspace} onCancel={cancel} onSave={trial=>updateRecipe(r=>({...r,trials:[trial,...r.trials]}))}/>;}
  if(modal?.kind==='delete'){title='确认删除';const m=modal;const item=workspace[m.collection].find(i=>i.id===m.id);const referenced=m.collection==='library'?(preRecipes.some(b=>b.parts.some(p=>p.ingredientId===m.id))||recipes.some(r=>r.items.some(p=>p.ingredientId===m.id))):m.collection==='preRecipes'?recipes.some(r=>r.items.some(p=>p.preRecipeId===m.id)):false;editor=<><p>{referenced?'这项材料仍被配方引用，请先移除相关配方中的引用。':`删除「${item?.name}」${cloud.owner?'并同步到其他设备':''}？`}</p><footer className="modal-actions"><button className="secondary" onClick={cancel}>取消</button>{!referenced&&<button className="primary destructive" onClick={()=>report(()=>edit(w=>({...w,[m.collection]:w[m.collection].filter(i=>i.id!==m.id)})))}>确认删除</button>}</footer></>;}
  return <div className={`app-shell view-${view} ${recipes.length?'has-recipes':''} ${mobileDetail?'mobile-detail':''}`}>
    <aside className="sidebar"><div className="sidebar-botanical" aria-hidden="true"><img className="jasmine-corner" src="/art/jasmine-sprig.png" alt=""/><img className="jasmine-lower" src="/art/jasmine-sprig.png" alt=""/></div><button className="brand" onClick={()=>nav('recipes')} aria-label="饮方配方首页"><span className="brand-mark"><IconLeaf size={29} stroke={1.7}/></span><strong>饮方</strong></button>
      <nav className="workspace-nav" aria-label="工作区"><button className={view==='recipes'?'active':''} onClick={()=>nav('recipes')}><IconNotebook size={20}/>配方</button><button className={view==='library'?'active':''} onClick={()=>nav('library')}><IconPlant size={20}/>原料库</button><button className={view==='bases'?'active':''} onClick={()=>nav('bases')}><IconFlask size={20}/>茶底库</button></nav>
      <div className="search-field"><IconSearch size={19}/><input aria-label="搜索" placeholder={view==='recipes'?'搜索饮品配方…':view==='library'?'搜索原料…':'搜索茶底…'} value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {view==='recipes'&&<><div className="filter-chips" aria-label="饮品分类">{['全部',...drinkTypes].map(type=><button key={type} className={filter===type?'selected':''} aria-pressed={filter===type} onClick={()=>setFilter(type)}>{type}</button>)}</div><div className="sidebar-heading"><span>我的配方 <small>{recipes.length}</small></span><button className="icon-button" aria-label="新建配方" onClick={()=>setModal({kind:'recipe'})}><IconPlus size={20}/></button></div><div className="recipe-list">{visible.map(r=><button key={r.id} className={`recipe-link ${recipe?.id===r.id?'selected':''}`} onClick={()=>{setSelected(r.id);setTab('parts');setMobileDetail(true);}}><span className="recipe-icon"><MaterialIcon category={r.category}/></span><span><strong>{r.name}</strong><small>{r.category} · <Changing value={r.cups}/> 杯</small></span></button>)}{recipes.length>0&&!visible.length&&<p className="sidebar-empty">没有符合条件的配方</p>}</div></>}
      <button className="account-button" aria-label="账户与数据" title={cloud.email||'账户与数据'} onClick={()=>setModal({kind:'account'})}><span className="account-profile"><span className="avatar"><img src={cloud.avatarUrl||'/art/default-avatar.png'} alt="" referrerPolicy="no-referrer" onError={event=>{if(!event.currentTarget.src.endsWith('/art/default-avatar.png'))event.currentTarget.src='/art/default-avatar.png';}}/></span><IconChevronDown size={17} stroke={1.7} aria-hidden="true"/></span><small className="account-status"><IconCheck size={17} aria-hidden="true"/>{status}</small></button>
    </aside>
    <main className="main-content" key={view}>{cloud.error&&<div className="error-banner" role="alert"><span>{cloud.error}</span><button className="icon-button" aria-label="关闭提示" onClick={runtime.clearError}><IconX size={18}/></button></div>}
      {view==='recipes'?(recipe?<><header className="page-header"><div><button className="mobile-back text-button" onClick={()=>setMobileDetail(false)}><IconChevronLeft size={18}/>配方列表</button><div className="title-line"><h1>{recipe.name}</h1><span className="category-label">{recipe.category}</span></div></div><div className="header-actions"><button className="icon-button" aria-label="复制配方" title="复制配方" onClick={()=>report(()=>saveRecipe({...structuredClone(recipe),id:uid(),name:`${recipe.name.slice(0,60)} · 副本`,trials:[]}))}><IconCopy size={18}/></button><button className="icon-button" aria-label="编辑配方" title="编辑配方" onClick={()=>setModal({kind:'recipe',id:recipe.id})}><IconPencil size={18}/></button><button className="icon-button danger" aria-label="删除配方" onClick={()=>setModal({kind:'delete',collection:'recipes',id:recipe.id})}><IconTrash size={18}/></button></div></header>
      <nav className="recipe-tabs" aria-label="配方详情">{([['parts','配方组成'],['steps','制作方法'],['trials','试做记录']] as const).map(([key,label])=><button key={key} className={tab===key?'selected':''} aria-current={tab===key?'page':undefined} onClick={()=>setTab(key)}>{label}{key==='trials'&&recipe.trials.length>0&&<small>{recipe.trials.length}</small>}</button>)}</nav>
      <div className="recipe-layout"><div className="recipe-body" key={recipe.id+tab}>{tab==='parts'?<><section><div className="section-heading"><h2>配方组成</h2><span className="muted"><Changing value={recipe.cups}/> 杯用量</span></div><div className="ingredient-rows">{calculate(recipe,library,preRecipes).rows.map(row=><div className="ingredient-row" key={row.part.id}><button className="ingredient-main" onClick={()=>setModal({kind:'part',id:row.part.id})}><span className="material-icon"><MaterialIcon category={row.category} size={30}/></span><span><strong>{row.name}</strong><small>{row.category}</small></span><b><Changing value={number(row.part.amount)}/> <small>{row.part.unit}</small></b></button><button className="icon-button" aria-label={`编辑${row.name}用量`} onClick={()=>setModal({kind:'part',id:row.part.id})}><IconPencil size={18}/></button><button className="icon-button row-delete" aria-label={`移除${row.name}`} onClick={()=>report(()=>updateRecipe(r=>({...r,items:r.items.filter(i=>i.id!==row.part.id)}),false))}><IconX size={17}/></button></div>)}{!recipe.items.length&&<div className="inline-empty">暂无原料</div>}</div><button className="add-row" onClick={()=>library.length||preRecipes.length?setModal({kind:'part'}):setModal({kind:'material'})}><IconPlus size={19}/>{library.length||preRecipes.length?'添加原料或茶底':'先添加一种原料'}</button></section>
      {recipe.items.filter(i=>i.preRecipeId).map(part=>{const base=preRecipes.find(b=>b.id===part.preRecipeId);return base?<BrewPanel key={part.id} base={base} library={library} onEdit={()=>setModal({kind:'base',id:base.id})}/>:null;})}</>:tab==='steps'?<StepTimeline steps={recipe.steps} onEdit={id=>setModal({kind:'steps',id})}
        onChange={steps=>report(()=>updateRecipe(r=>({...r,steps}),false))}/>:<section className="trial-panel"><div className="section-heading"><h2>试做记录</h2><button className="primary" onClick={()=>setModal({kind:'trial'})}><IconPlus size={17}/>记一次试做</button></div>{recipe.trials.length?recipe.trials.map(trial=><TrialCard key={trial.id} trial={trial} onDelete={()=>report(()=>updateRecipe(r=>({...r,trials:r.trials.filter(t=>t.id!==trial.id)}),false))}/>):<div className="journal-empty"><IconNotebook size={42} stroke={1.2}/><h3>暂无试做记录</h3></div>}</section>}</div><Settlement recipe={recipe} library={library} bases={preRecipes} onScale={cups=>report(()=>updateRecipe(r=>scaleRecipe(r,cups),false))}/></div></>:<div className="welcome"><span className="welcome-icon"><IconCup size={54} stroke={1.3}/></span><h1>我的饮品配方</h1><button className="primary" onClick={()=>setModal({kind:'recipe'})}><IconPlus size={19}/>新建饮品配方</button><button className="text-button" onClick={()=>report(loadExample)}>载入示例配方</button></div>):view==='library'?<><header className="page-header"><div><h1>原料库</h1></div><button className="primary" onClick={()=>setModal({kind:'material'})}><IconPlus size={19}/>添加原料</button></header><div className="filter-chips library-filters">{['全部',...categories].map(c=><button className={filter===c?'selected':''} key={c} onClick={()=>setFilter(c)}>{c}</button>)}</div><div className="library-grid">{library.filter(i=>(filter==='全部'||i.category===filter)&&i.name.includes(search)).map(raw=><article className="library-item" key={raw.id}><button className="library-main" onClick={()=>setModal({kind:'material',id:raw.id})}><MaterialSummary item={raw}/><IconPencil size={18}/></button><button className="icon-button danger" aria-label={`删除原料${raw.name}`} onClick={()=>setModal({kind:'delete',collection:'library',id:raw.id})}><IconTrash size={17}/></button></article>)}</div>{!library.length&&<div className="journal-empty"><IconPlant size={40}/><h3>暂无原料</h3></div>}</>:<><header className="page-header"><div><h1>茶底与预制配方</h1></div><button className="primary" onClick={()=>setModal({kind:'base'})}><IconPlus size={19}/>新建预制配方</button></header>{preRecipes.filter(b=>b.name.includes(search)).map(base=><div className="base-library-row" key={base.id}><BrewPanel base={base} library={library} onEdit={()=>setModal({kind:'base',id:base.id})}/><button className="text-button danger" onClick={()=>setModal({kind:'delete',collection:'preRecipes',id:base.id})}><IconTrash size={16}/>删除</button></div>)}{!preRecipes.length&&<div className="journal-empty"><IconFlask size={42}/><h3>暂无茶底</h3></div>}</>}
    </main>
    <Dialog.Root open={modalOpen} onOpenChange={open=>{if(!open)setModal(null);}}><Dialog.Portal><Dialog.Overlay className="modal-overlay"/><Dialog.Content aria-describedby={undefined} key={modalGeneration} className={`modal-content ${modal?.kind==='account'?'account-modal':''}`}><Dialog.Close className="modal-close icon-button" aria-label="关闭弹窗"><IconX size={22}/></Dialog.Close>{modal?.kind==='account'?<AccountPanel status={status}/>:<><Dialog.Title>{title}</Dialog.Title>{editor}</>}</Dialog.Content></Dialog.Portal></Dialog.Root>
  </div>;
}

function BrewPanel({base,library,onEdit}:{base:PreRecipe;library:Ingredient[];onEdit:()=>void}){
  const metrics=brewMetrics(base,library),cost=baseCost(base,library);
  return <section className="brew-panel"><div className="section-heading"><div><h2>{base.name}</h2><p>{base.method} · {base.parts.map(p=>`${library.find(i=>i.id===p.ingredientId)?.name??'原料'} ${number(p.amount)} ${p.unit}`).join(' + ')||'尚未填写投入原料'}</p></div><button className="icon-button" aria-label={`编辑茶底${base.name}`} onClick={onEdit}><IconPencil size={19}/></button></div><div className="brew-metrics"><div><strong>{metrics.ratio===null?'—':`1:${number(metrics.ratio)}`}</strong><span>茶水比 <small>g:mL</small></span></div><div><strong>{base.temperature===null?'—':number(base.temperature)}<small>°C</small></strong><span>水温</span></div><div><strong>{base.minutes===null?'—':number(base.minutes)}<small>min</small></strong><span>泡制时长</span></div></div><div className="brew-yield"><span>实际产量 <b>{base.yieldAmount===null?'待填写':`${number(base.yieldAmount)} ${base.yieldUnit}`}</b></span><button className="text-button" onClick={onEdit}>调整参数</button></div><div className="brew-results">
    <span>整批{cost.issues.length?'已知':''}成本 <b>{cost.issues.length&&cost.cost===0?'—':money(cost.cost)}</b></span>
    {metrics.loss!==null&&<span>出汤差额 <b>{number(metrics.loss)} mL</b></span>}
    {cost.issues.length>0&&<details><summary>{cost.issues.length} 项待补</summary>{cost.issues.map(issue=><p key={issue}>{issue}</p>)}</details>}
    {displayNotes(base)&&<p>{displayNotes(base)}</p>}
  </div></section>;
}
/** Animate the formatted result only; never show intermediate quantities or delay edits. */
function Changing({value}:{value:string|number}){
  return <span className="changing-value" key={value}>{value}</span>;
}

function Settlement({recipe,library,bases,onScale}:{recipe:Recipe;library:Ingredient[];bases:PreRecipe[];onScale:(cups:number)=>void}){
  const result=calculate(recipe,library,bases);
  // Keep mass and volume totals separate. cc equals mL; no g-to-volume conversion is inferred by this illustration.
  // Settle syrups below the tea base without reordering the ingredient list.
  const level=(row:typeof result.rows[number])=>/糖浆|糖液|果糖|糖蜜|syrup/i.test(row.name)?0:row.part.preRecipeId?1:2;
  const liquidRows=result.rows.filter(row=>row.part.unit!=='g'&&row.part.amount>0).sort((a,b)=>level(a)-level(b));
  // SVG layers are drawn from the bottom up; the legend reads from the top down.
  const layers=liquidRows.map((row,index)=>({id:row.part.id,amount:row.part.amount,color:compositionColor(row.category,index)}));
  const hasIce=result.rows.some(row=>row.category==='水与冰'&&/冰/.test(row.name)&&row.part.amount>0);
  // A partially priced tea base can contribute cost even when its row has issues.
  const priced = result.rows.length > 0 && (result.complete || result.cost > 0 ||
    result.rows.some(row => row.part.amount > 0 && !row.issues.length));
  const partial = priced && !result.complete;
  return <aside className="settlement">
    <h2>配方结算</h2>
    <span className="cost-label">{partial?'单杯已知成本':'单杯原料成本'}</span>
    <strong aria-live="polite" className={`cost-value ${priced?'':'unpriced'}`}>
      {priced ? <Changing value={money(result.perCup)}/> : result.rows.length ? '暂无法计算' : '待添加原料'}
    </strong>
    {!result.complete&&<details className="cost-issues">
      <summary>{result.issues.length} 项资料待补</summary>
      {result.issues.map(issue=><p key={issue}>{issue}</p>)}
    </details>}
    <div className="scale-row"><label htmlFor="cup-count">制作杯数</label><div className="stepper"><button aria-label="减少一杯" disabled={recipe.cups<=1} onClick={()=>{onScale(recipe.cups-1);}}>−</button><input id="cup-count" key={recipe.id+recipe.cups} type="number" min="1" max="10000" step="1" defaultValue={recipe.cups} onBlur={e=>{const cups=Number(e.target.value);if(Number.isInteger(cups)&&cups>=1&&cups<=10000&&cups!==recipe.cups)onScale(cups);else e.target.value=String(recipe.cups);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/><button aria-label="增加一杯" disabled={recipe.cups>=10000} onClick={()=>{onScale(recipe.cups+1);}}>＋</button></div></div>
    <div className="settlement-totals">
      <span>整份{partial?'已知成本':'成本'}<b>{priced?<Changing value={money(result.cost)}/>:'—'}</b></span>
      <span><IconDroplet size={20}/>体积用量<b><Changing value={number(result.volume)}/> mL</b></span>
      <span><IconCube size={20}/>质量用量<b><Changing value={number(result.mass)}/> g</b></span>
    </div>
    {result.volume>0&&<div className="composition"><h3>体积组成</h3><div className="mix-chart"><DrinkGlass layers={layers} hasIce={hasIce}/><div className="mix-legend">{liquidRows.map((row,index)=><span key={row.part.id}><i style={{background:layers[index].color}}/><span className="mix-name" title={row.name}>{row.name}</span><small><Changing value={number(row.part.amount)}/> {row.part.unit}</small></span>).reverse()}</div></div></div>}
  </aside>;
}
function TrialCard({trial,onDelete}:{trial:Trial;onDelete:()=>void}){return <article className="trial-card"><header><time dateTime={trial.date}>{trial.date}</time><span className="rating" aria-label={`评分${trial.score}分`}>{Array.from({length:5},(_,i)=><IconStar key={i} size={17} fill={i<trial.score?'currentColor':'none'}/>)}</span><button className="icon-button danger" aria-label={`删除${trial.date}试做记录`} onClick={onDelete}><IconTrash size={17}/></button></header><p>{trial.notes}</p>{trial.changes&&<div className="trial-changes"><strong>下次改良</strong><p>{trial.changes}</p></div>}<details className="details"><summary>查看当时的配方快照</summary><p>{trial.snapshot.name} · {trial.snapshot.cups} 杯 · {trial.complete?'成本':'已知成本'} {money(trial.cost)}</p>{calculate(trial.snapshot,trial.snapshot.materials,trial.snapshot.bases).rows.map(row=><p key={row.part.id}>{row.name} · {number(row.part.amount)} {row.part.unit}</p>)}{trial.snapshot.bases.map(base=><p key={base.id}>{base.name} · {base.method} · {base.temperature??'—'}°C · {base.minutes??'—'}min · 实际产量 {base.yieldAmount??'—'} {base.yieldUnit}</p>)}</details></article>;}
