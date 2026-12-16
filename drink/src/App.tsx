import { Activity, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconLeaf, IconPlus, IconX, IconPencil, IconCopy, IconTrash, IconSearch, IconCup, IconDroplet, IconCube, IconCoffee, IconMilk, IconApple, IconPlant, IconBottle, IconStar, IconNotebook, IconFlask, IconChevronLeft, IconChevronRight, IconCheck, IconAlertCircle } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { runtime } from './data/runtime';
import { AccountPanel, AccountAvatar } from './AccountPanel';
import { categories, drinkTypes, money, number, calculate, convert, scaleRecipe, brewMetrics } from './model';
import type { Ingredient, PreRecipe, Recipe, Trial } from './model';
import type { Workspace } from './domain/workspace';
import { exampleWorkspace } from './domain/examples';
import { IngredientEditor, RecipeEditor, TrialEditor, MaterialSummary, uid } from './Editors';
import { BrewPanel } from './BrewPanel';
import { NewRecipe } from './NewRecipe';
import { CategoryCards, CategoryPicker } from './CategoryPicker';
import { RecipeParts } from './RecipeParts';
import { StepTimeline } from './StepTimeline';
import { MaterialIcon } from './MaterialIcon';
import { DrinkGlass, compositionColor } from './DrinkGlass';
import './app.css';
import './account.css';
import './ui-review.css';

type Modal = {kind:'recipe'|'material'|'trial'|'account';id?:string} | {kind:'delete';collection:'recipes'|'library'|'preRecipes';id:string};
/** 饮品工作台：配方导航、编辑对话框和结算展示，写入统一经过持久化事务。 */
export default function App(){
  const cloud=useSyncExternalStore(runtime.subscribe,runtime.getSnapshot);
  const [toast,setToast]=useState<{text:string;error:boolean;id:number}|null>(null);
  const notify=useCallback((text:string,error=false)=>setToast({text,error,id:performance.now()}),[]);
  useEffect(()=>{
    if(cloud.error&&cloud.envelope)notify(cloud.error,true);
  },[cloud.error,notify]);
  useEffect(()=>{
    if(!toast)return;
    const timer=window.setTimeout(()=>setToast(null),toast.error?4500:2800);
    return ()=>window.clearTimeout(timer);
  },[toast]);
  const [creatingBase,setCreatingBase]=useState(false);
  const [material,setMaterial]=useState<{id?:string}|null>(null);
  const [positions,setPositions]=useState<Record<string,{search:string;filter:string;y:number}>>({});
  const [view,setView]=useState<'recipes'|'library'|'bases'>('recipes'),[selected,setSelected]=useState(''),[search,setSearch]=useState(''),[filter,setFilter]=useState('全部'),[tab,setTab]=useState<'parts'|'steps'|'trials'>('parts'),[modal,setModalState]=useState<Modal|null>(null),[modalOpen,setModalOpen]=useState(false),[modalGeneration,setModalGeneration]=useState(0),[mobileDetail,setMobileDetail]=useState(false);
  // Retain the dialog descriptor while Radix plays its exit animation; clearing it would flash an empty form.
  function setModal(next:Modal|null){
    if(next?.kind==='material'&&view==='library'&&matchMedia('(max-width:760px)').matches){
      setMaterial(next);window.scrollTo(0,0);return;
    }
    if(next){setModalState(next);setModalGeneration(value=>value+1);}setModalOpen(next!==null);
  }
  useLayoutEffect(()=>{
    window.scrollTo(0,positions[view]?.y??0);
  },[view,positions]);
  useLayoutEffect(()=>{
    setPositions({});setMaterial(null);setCreatingBase(false);setMobileDetail(false);
    setSelected('');setSearch('');setFilter('全部');
  },[cloud.owner]);
  const workspace=cloud.envelope?.workspace;
  if(!workspace)return <div className="loading-screen"><IconLeaf size={36}/><h1>饮方</h1><p role="status">{cloud.error||'正在打开你的饮品手记…'}</p>{cloud.error&&<button className="secondary" onClick={()=>location.reload()}>重新打开</button>}</div>;
  const {recipes,library,preRecipes}=workspace;
  const recipe=recipes.find(r=>r.id===selected)??recipes[0];
  const visible=recipes.filter(r=>(filter==='全部'||r.category===filter)&&r.name.toLowerCase().includes(search.toLowerCase()));
  const signedIn=!!cloud.owner&&!cloud.needsLogin;
  const status=cloud.envelope!.conflicts.length?'版本冲突':cloud.needsLogin?'请重新登录':!cloud.online?'离线':cloud.error?'同步异常':cloud.saving?'保存中':cloud.syncing?'同步中':signedIn?(cloud.envelope!.dirty?'待同步':cloud.lastSync?'已同步':'尚未同步'):'';
  async function edit(transform:(w:Workspace)=>Workspace,close=true){await runtime.edit(transform);if(close)setModal(null);}
  async function saveRecipe(r:Recipe,additions:Ingredient[]=[],newBases:PreRecipe[]=[]){
    await edit(w=>({...w,library:[...w.library,...additions],preRecipes:[...w.preRecipes,...newBases],recipes:w.recipes.some(i=>i.id===r.id)?w.recipes.map(i=>i.id===r.id?r:i):[...w.recipes,r]}));
    if(!recipes.some(i=>i.id===r.id)){setTab('parts');setSearch('');setFilter('全部');}
    setSelected(r.id);setView('recipes');setMobileDetail(true);
  }
  async function updateRecipe(transform:(r:Recipe)=>Recipe,close=true){if(!recipe)return;await edit(w=>({...w,recipes:w.recipes.map(r=>r.id===recipe.id?transform(r):r)}),close);}
  function report(action:()=>Promise<unknown>){void action().catch(runtime.report);}
  function nav(next:typeof view){
    if(next===view)return;
    setPositions({...positions,[view]:{search,filter,y:window.scrollY}});
    const previous=positions[next];
    setView(next);setSearch(previous?.search??'');setFilter(previous?.filter??'全部');
  }
  const query=(page:typeof view)=>page===view?search:positions[page]?.search??'';
  const libraryFilter=view==='library'?filter:positions.library?.filter??'全部';
  function materialForm(id:string|undefined,close:()=>void){
    return <IngredientEditor initialCategory={categories.find(c=>c===libraryFilter)} item={library.find(i=>i.id===id)}
      onCancel={close} onSave={async item=>{
        await edit(w=>({...w,library:w.library.some(i=>i.id===item.id)?w.library.map(i=>i.id===item.id?item:i):[...w.library,item]}),false);
        close();
      }}/>;
  }
  async function saveBase(base:PreRecipe,additions:Ingredient[]){
    await edit(w=>({...w,library:[...w.library,...additions],preRecipes:w.preRecipes.some(b=>b.id===base.id)
      ?w.preRecipes.map(b=>b.id===base.id?base:b):[...w.preRecipes,base]}),false);
    if(!preRecipes.some(b=>b.id===base.id)){setCreatingBase(false);setSearch('');}
  }
  async function loadExample(){const example=exampleWorkspace();await edit(w=>({...w,library:[...w.library,...example.library.filter(i=>!w.library.some(m=>m.id===i.id))],preRecipes:[...w.preRecipes,...example.preRecipes.filter(i=>!w.preRecipes.some(m=>m.id===i.id))],recipes:[...w.recipes,...example.recipes.filter(i=>!w.recipes.some(m=>m.id===i.id))]}),false);setSelected(example.recipes[0].id);setView('recipes');setMobileDetail(true);}
  let editor:ReactNode=null,title='';
  const cancel=()=>setModal(null);
  if(modal?.kind==='recipe'){title=modal.id?'编辑配方':'新建饮品配方';editor=modal.id
    ?<RecipeEditor recipe={recipes.find(r=>r.id===modal.id)} onCancel={cancel} onSave={saveRecipe}/>
    :<NewRecipe workspace={workspace} onCancel={cancel} onSave={saveRecipe}/>;}
  if(modal?.kind==='material'){title=modal.id?'编辑原料':'添加原料';editor=materialForm(modal.id,cancel);}
  if(modal?.kind==='trial'&&recipe){title='记录这次试做';editor=<TrialEditor recipe={recipe} workspace={workspace} onCancel={cancel} onSave={trial=>updateRecipe(r=>({...r,trials:[trial,...r.trials]}))}/>;}
  if(modal?.kind==='delete'){title='确认删除';const m=modal;const item=workspace[m.collection].find(i=>i.id===m.id);const referenced=m.collection==='library'?(preRecipes.some(b=>b.parts.some(p=>p.ingredientId===m.id))||recipes.some(r=>r.items.some(p=>p.ingredientId===m.id))):m.collection==='preRecipes'?recipes.some(r=>r.items.some(p=>p.preRecipeId===m.id)):false;editor=<><p>{referenced?'这项材料仍被配方引用，请先移除相关配方中的引用。':`删除「${item?.name}」${cloud.owner?'并同步到其他设备':''}？`}</p><footer className="modal-actions"><button className="secondary" onClick={cancel}>取消</button>{!referenced&&<button className="primary destructive" onClick={()=>report(()=>edit(w=>({...w,[m.collection]:w[m.collection].filter(i=>i.id!==m.id)})))}>确认删除</button>}</footer></>;}
  return <div key={cloud.owner??'guest'} className={`app-shell view-${view} ${recipes.length?'has-recipes':''} ${view==='recipes'&&recipe&&mobileDetail?'mobile-detail':''} ${view==='library'&&material?'editing-material':''}`}>
    <aside className="sidebar"><div className="sidebar-botanical" aria-hidden="true"><img className="jasmine-corner" src="/art/jasmine-sprig.png" alt=""/><img className="jasmine-lower" src="/art/jasmine-sprig.png" alt=""/></div><button className="brand" onClick={()=>nav('recipes')} aria-label="饮方配方首页"><span className="brand-mark"><IconLeaf size={29} stroke={1.7}/></span><strong>饮方</strong></button>
      <nav className="workspace-nav" aria-label="工作区"><button className={view==='recipes'?'active':''} onClick={()=>nav('recipes')}><IconNotebook size={20}/>配方</button><button className={view==='library'?'active':''} onClick={()=>nav('library')}><IconPlant size={20}/>原料库</button><button className={view==='bases'?'active':''} onClick={()=>nav('bases')}><IconFlask size={20}/>茶底库</button></nav>
      <div className="search-field"><IconSearch size={19}/><input aria-label="搜索" placeholder={view==='recipes'?'搜索饮品配方…':view==='library'?'搜索原料…':'搜索茶底…'} value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {view==='recipes'&&<>
        <div className="sidebar-heading">
          <span>我的配方 <small>{visible.length}</small></span>
          <CategoryPicker label="饮品分类" options={['全部',...drinkTypes]} value={drinkTypes.find(t=>t===filter)??'全部'} onChange={setFilter}/>
        </div>
        <div className="recipe-list">
          {visible.map(r=><SwipeRow key={r.id} name={r.name} edit={()=>setModal({kind:'recipe',id:r.id})} remove={()=>setModal({kind:'delete',collection:'recipes',id:r.id})}>
            <button className={`recipe-link ${recipe?.id===r.id?'selected':''}`} onClick={()=>{setSelected(r.id);setTab('parts');setMobileDetail(true);window.scrollTo(0,0);}}><span className="recipe-icon"><MaterialIcon category={r.category}/></span><span><strong>{r.name}</strong><small>{r.category} · <Changing value={r.cups}/> 杯</small></span></button>
          </SwipeRow>)}
          {recipes.length>0&&!visible.length&&<p className="sidebar-empty">没有符合条件的配方</p>}
          <AddCard label="新建配方" onClick={()=>setModal({kind:'recipe'})}/>
        </div>
      </>}
      <button className="account-button" aria-label={signedIn?'我的账户':'登录饮方'} title={cloud.email||'登录饮方'} onClick={()=>setModal({kind:'account'})}>
        <span className="account-profile"><AccountAvatar/></span>
        <span className="account-name"><strong>{signedIn?cloud.displayName||cloud.email.split('@')[0]:'登录饮方'}</strong>
          {status&&<small>{status}</small>}
        </span><IconChevronRight size={17} aria-hidden="true"/>
      </button>
    </aside>
    <Activity mode={view==='recipes'?'visible':'hidden'}>
    <main className="main-content">
      {recipe?<><header className="page-header"><div><button className="mobile-back text-button" onClick={()=>{setMobileDetail(false);window.scrollTo(0,0);}}><IconChevronLeft size={18}/>配方列表</button><div className="title-line"><h1>{recipe.name}</h1><span className="category-label">{recipe.category}</span></div></div><div className="header-actions"><button className="icon-button" aria-label="复制配方" title="复制配方" onClick={()=>report(()=>saveRecipe({...structuredClone(recipe),id:uid(),name:`${recipe.name.slice(0,60)} · 副本`,trials:[]}))}><IconCopy size={18}/></button><button className="icon-button" aria-label="编辑配方" title="编辑配方" onClick={()=>setModal({kind:'recipe',id:recipe.id})}><IconPencil size={18}/></button><button className="icon-button danger" aria-label="删除配方" onClick={()=>setModal({kind:'delete',collection:'recipes',id:recipe.id})}><IconTrash size={18}/></button></div></header>
      <nav className="recipe-tabs" aria-label="配方详情">{([['parts','配方组成'],['steps','制作方法'],['trials','试做记录']] as const).map(([key,label])=><button key={key} className={tab===key?'selected':''} aria-current={tab===key?'page':undefined} onClick={()=>setTab(key)}>{label}{key==='trials'&&recipe.trials.length>0&&<small>{recipe.trials.length}</small>}</button>)}</nav>
      <div className="recipe-layout"><div className="recipe-body" key={recipe.id+tab}>{tab==='parts'?<><section><div className="section-heading"><h2>配方组成</h2><span className="muted"><Changing value={recipe.cups}/> 杯用量</span></div><RecipeParts recipe={recipe} workspace={workspace} onCreate={()=>setModal({kind:'material'})}
        onUpdate={change=>updateRecipe(r=>({...r,items:change(r.items)}),false)}/></section>
      {recipe.items.filter(i=>i.preRecipeId).map(part=>{const base=preRecipes.find(b=>b.id===part.preRecipeId);return base?<BrewPanel key={part.id} base={base} library={library} onSave={saveBase}/>:null;})}</>:tab==='steps'?<StepTimeline steps={recipe.steps} onChange={steps=>updateRecipe(r=>({...r,steps}),false)}/>:<section className="trial-panel"><div className="section-heading"><h2>试做记录</h2><button className="primary" onClick={()=>setModal({kind:'trial'})}><IconPlus size={17}/>记一次试做</button></div>{recipe.trials.length?recipe.trials.map(trial=><TrialCard key={trial.id} trial={trial} onDelete={()=>report(()=>updateRecipe(r=>({...r,trials:r.trials.filter(t=>t.id!==trial.id)}),false))}/>):<div className="journal-empty"><IconNotebook size={42} stroke={1.2}/><h3>暂无试做记录</h3></div>}</section>}</div><Settlement recipe={recipe} library={library} bases={preRecipes} onScale={cups=>report(()=>updateRecipe(r=>scaleRecipe(r,cups),false))}/></div></>:<div className="welcome"><span className="welcome-icon"><IconCup size={54} stroke={1.3}/></span><h1>我的饮品配方</h1><button className="primary" onClick={()=>setModal({kind:'recipe'})}><IconPlus size={19}/>新建饮品配方</button><button className="text-button" onClick={()=>report(loadExample)}>载入示例配方</button></div>}
    </main>
    </Activity>
    <Activity mode={view==='library'?'visible':'hidden'}>
      <main className="main-content">
        {material?<><header className="page-header"><h1>{material.id?'编辑原料':'添加原料'}</h1></header>
          {materialForm(material.id,()=>setMaterial(null))}</>:<>
          <header className="page-header library-heading"><h1>原料库</h1><button className="icon-button" aria-label="添加原料" onClick={()=>setModal({kind:'material'})}><IconPlus size={26}/></button></header>
          <CategoryCards label="原料分类" options={['全部',...categories]} value={categories.find(t=>t===libraryFilter)??'全部'} onChange={setFilter}/>
          <div className="library-grid">{library.filter(i=>(libraryFilter==='全部'||i.category===libraryFilter)&&i.name.includes(query('library'))).map(raw=>{
            const editRaw=()=>setModal({kind:'material',id:raw.id});
            const remove=()=>setModal({kind:'delete',collection:'library',id:raw.id});
            return <SwipeRow key={raw.id} name={raw.name} edit={editRaw} remove={remove}>
              <article className="library-item"><button className="library-main" onClick={editRaw}><MaterialSummary item={raw}/><IconPencil size={18}/></button><button className="icon-button danger" aria-label={`删除原料${raw.name}`} onClick={remove}><IconTrash size={17}/></button></article>
            </SwipeRow>;
          })}</div>
          {!library.length&&<div className="journal-empty"><IconPlant size={40}/><h3>暂无原料</h3></div>}
        </>}
      </main>
    </Activity>
    <Activity mode={view==='bases'?'visible':'hidden'}>
    <main className="main-content">
        <header className="page-header"><h1>茶底与预制配方</h1></header>
        <div className="base-grid">
          {preRecipes.filter(b=>b.name.includes(query('bases'))).map(base=><div className="base-library-row" key={base.id}>
            <BrewPanel base={base} library={library} onSave={saveBase}/>
            <button className="icon-button danger" aria-label={`删除茶底${base.name}`} onClick={()=>setModal({kind:'delete',collection:'preRecipes',id:base.id})}><IconTrash size={17}/></button>
          </div>)}
          {creatingBase?<BrewPanel library={library} onSave={saveBase} onCancel={()=>setCreatingBase(false)}/>
            :<AddCard label="新建茶底" onClick={()=>setCreatingBase(true)}/>}
        </div>
    </main>
    </Activity>
    {toast&&<div className="drink-toast" role={toast.error?'alert':'status'} key={toast.id}>
      {toast.error?<IconAlertCircle size={19}/>:<IconCheck size={19}/>}{toast.text}
    </div>}
    <Dialog.Root open={modalOpen} onOpenChange={open=>{if(!open)setModal(null);}}><Dialog.Portal><Dialog.Overlay className="modal-overlay"/><Dialog.Content aria-describedby={undefined} key={modalGeneration} className={`modal-content ${modal?.kind==='account'?'account-modal':''}`}><Dialog.Close className="modal-close icon-button" aria-label="关闭弹窗"><IconX size={22}/></Dialog.Close>{modal?.kind==='account'?<AccountPanel notify={notify}/>:<><Dialog.Title>{title}</Dialog.Title>{editor}</>}</Dialog.Content></Dialog.Portal></Dialog.Root>
  </div>;
}

/** Touch uses native horizontal snapping; mouse dragging also works in the phone preview. */
function SwipeRow({name,edit,remove,children}:{name:string;edit:()=>void;remove:()=>void;children:ReactNode}){
  const drag=useRef<{x:number;start:number}|null>(null);
  const moved=useRef(false);
  return <div className="swipe-row" onPointerDown={e=>{
    moved.current=false;
    if(e.pointerType==='mouse'&&e.button===0&&e.currentTarget.scrollWidth>e.currentTarget.clientWidth)
      drag.current={x:e.clientX,start:e.currentTarget.scrollLeft};
  }} onPointerMove={e=>{
    const row=e.currentTarget;
    if(!drag.current||!e.buttons)return;
    const dx=drag.current.x-e.clientX;
    if(!moved.current&&Math.abs(dx)<6)return;
    moved.current=true;row.setPointerCapture(e.pointerId);
    row.style.scrollSnapType='none';row.scrollLeft=drag.current.start+dx;
  }} onPointerUp={e=>{
    drag.current=null;
    if(!moved.current)return;
    const row=e.currentTarget;
    const left=row.scrollLeft>(row.scrollWidth-row.clientWidth)/2?row.scrollWidth:0;
    row.style.scrollSnapType='';row.scrollTo({left,behavior:'smooth'});
  }} onPointerCancel={e=>{drag.current=null;e.currentTarget.style.scrollSnapType='';}}
    onClickCapture={e=>{
      const row=e.currentTarget;
      if(e.detail&&(moved.current||row.scrollLeft>0&&!(e.target as Element).closest('.swipe-actions'))){
        e.stopPropagation();e.preventDefault();
        if(!moved.current)row.scrollTo({left:0,behavior:'smooth'});
      }
    }} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.scrollLeft=0;}}>
    {children}
    <div className="swipe-actions" onClick={e=>{e.currentTarget.parentElement!.scrollLeft=0;}}>
      <button aria-label={`编辑${name}`} onClick={edit}>编辑</button>
      <button aria-label={`删除${name}`} onClick={remove}>删除</button>
    </div>
  </div>;
}

/** 列表和茶底库共用的新增卡片，圆头和内凹转角保持小尺寸下的辨识度。 */
function AddCard({label,onClick}:{label:string;onClick:()=>void}){
  return <button type="button" className="add-card" aria-label={label} title={label} onClick={onClick}>
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M17 11a7 7 0 0 1 14 0v4q0 2 2 2h4a7 7 0 0 1 0 14h-4q-2 0-2 2v4a7 7 0 0 1-14 0v-4q0-2-2-2h-4a7 7 0 0 1 0-14h4q2 0 2-2Z" fill="#91d5ac" stroke="currentColor" strokeWidth="2.4"/>
      <path d="M21 12q0-4 4-4M9 22q1-1 4-1" stroke="#e9fff1" strokeWidth="2.6" strokeLinecap="round"/>
    </svg>
  </button>;
}

/** Animate the formatted result only; never show intermediate quantities or delay edits. */
function Changing({value}:{value:string|number}){
  return <span className="changing-value" key={value}>{value}</span>;
}

function Settlement({recipe,library,bases,onScale}:{recipe:Recipe;library:Ingredient[];bases:PreRecipe[];onScale:(cups:number)=>void}){
  const result=calculate(recipe,library,bases);
  // Ice always belongs in the legend. Its mass contributes volume only with an explicit density.
  const composition=result.rows.flatMap((row,index)=>{
    const {part,name,category}=row;
    const ice=category==='水与冰'&&/冰|^ice\b/i.test(name);
    if(part.amount<=0||(!ice&&part.unit==='g'))return [];
    const density=ice?library.find(i=>i.id===part.ingredientId)?.density:null;
    const volume=convert(part.amount,part.unit,'mL',density??null);
    const level=ice?3:/糖浆|糖液|果糖|糖蜜|syrup/i.test(name)?0:part.preRecipeId?1:2;
    return [{part,name,ice,volume,level,color:ice?'#8dcfe1':compositionColor(category,index)}];
  }).sort((a,b)=>a.level-b.level);
  const layers=composition.flatMap(row=>row.volume===null?[]:[{id:row.part.id,amount:row.volume,color:row.color}]);
  const volume=layers.reduce((sum,l)=>sum+l.amount,0);
  const hasIce=composition.some(row=>row.ice);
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
      <span><IconDroplet size={20}/>{composition.some(row=>row.volume===null)?'已知体积':'体积用量'}<b>{volume?<><Changing value={number(volume)}/> mL</>:'—'}</b></span>
      <span><IconCube size={20}/>质量用量<b><Changing value={number(result.mass)}/> g</b></span>
    </div>
    {composition.length>0&&<div className="composition"><h3>体积组成</h3><div className="mix-chart">
      <DrinkGlass layers={layers} hasIce={hasIce}/>
      <div className="mix-legend">{composition.map(({part,name,color,volume})=><span key={part.id}>
        <i style={{background:color}}/><span className="mix-name" title={name}>{name}</span>
        <small><Changing value={number(part.amount)}/> {part.unit}{part.unit==='g'&&volume!==null&&<> · <Changing value={number(volume)}/> mL</>}</small>
      </span>).reverse()}</div>
    </div></div>}
  </aside>;
}
function TrialCard({trial,onDelete}:{trial:Trial;onDelete:()=>void}){return <article className="trial-card"><header><time dateTime={trial.date}>{trial.date}</time><span className="rating" aria-label={`评分${trial.score}分`}>{Array.from({length:5},(_,i)=><IconStar key={i} size={17} fill={i<trial.score?'currentColor':'none'}/>)}</span><button className="icon-button danger" aria-label={`删除${trial.date}试做记录`} onClick={onDelete}><IconTrash size={17}/></button></header><p>{trial.notes}</p>{trial.changes&&<div className="trial-changes"><strong>下次改良</strong><p>{trial.changes}</p></div>}<details className="details"><summary>查看当时的配方快照</summary><p>{trial.snapshot.name} · {trial.snapshot.cups} 杯 · {trial.complete?'成本':'已知成本'} {money(trial.cost)}</p>{calculate(trial.snapshot,trial.snapshot.materials,trial.snapshot.bases).rows.map(row=><p key={row.part.id}>{row.name} · {number(row.part.amount)} {row.part.unit}</p>)}{trial.snapshot.bases.map(base=>{
  const {ratio}=brewMetrics(base,trial.snapshot.materials);
  return <p key={base.id}>{base.name} · {ratio===null?'—':`1:${number(ratio)}`} · {base.temperature??'—'}°C · {base.minutes??'—'}min</p>;
})}</details></article>;}
