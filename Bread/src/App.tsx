import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconBread, IconPaperBag, IconCoins, IconBowl, IconPencil, IconCloud, IconPlus, IconX, IconChevronDown, IconSearch, IconTrash, IconAlertCircle, IconAdjustmentsHorizontal, IconUser, IconCheck, IconRefresh, IconDroplet, IconScan } from '@tabler/icons-react';
import { calculate, ingredientCost, money, number, split, templates, preRecipeUse, resolveItems, knownCost, newRecipeIngredients, removeRecipeIngredient, withCoreIngredients, coreMaterials, coreLabels } from './model';
import type { Ingredient, PreRecipe } from './model';
import { Symbol } from './Symbol';
import { IngredientPicker } from './IngredientPicker';
import { IngredientEditor, LibraryPanel, PreRecipeEditor, PreUseEditor, RecipeManager } from './Workflows';

import { useWorkspace } from './data/use-workspace';
import { runtime } from './data/runtime';
import { AccountPanel } from './AccountPanel';
import { InlineNotice } from './InlineNotice';
import { BatchEditor, TargetEditor, Converters } from './RecipeTools';
import { waterGap } from './domain/recipe-tools';
import { ProcessPanel } from './RecipeProcess';
import type { RecipeImport } from './domain/recipe-import';
import type { Recipe } from './domain/workspace';
export type { Recipe } from './domain/workspace';
type Modal = {type:'core';item:Ingredient} | { type: 'preRecipe'; pre: PreRecipe } | { type: 'preUse'; item: Ingredient; isNew?: boolean } | { type: 'ingredient'; item: Ingredient; origin: 'recipe' | 'library'; isNew?: boolean; returnTo?: {item:Ingredient;isNew?:boolean;tab:number;creating?:boolean} } | { type: 'add' | 'recipes' | 'batch' | 'target' | 'sync' | 'conflict' | 'settings' | 'recognize' | 'process' } | null;
const RecipeRecognition=lazy(()=>import('./RecipeRecognition').then(module=>({default:module.RecipeRecognition})));
const ProcessEditor=lazy(()=>import('./RecipeProcessEditor').then(module=>({default:module.ProcessEditor})));
const tabs = ['含水量', '制作流程', '成本计算', '原料库', '换算工具'];

/** 正式工作区：原型交互保留，业务状态通过 IndexedDB 与 Neon 同步。 */
export default function App() {
  const { workspace, cloud, statusLabel, setRecipes, setLibrary, setPreRecipes, setUsage } = useWorkspace();
  const { recipes, library, preRecipes, usage } = workspace;
  const [activeId, setActiveId] = useState(() => recipes[0]?.id ?? '');
  const [tab, setActiveTab] = useState(0);
  const [hasSwitchedTab, setHasSwitchedTab] = useState(false);
  const [modal, setRenderedModal] = useState<Modal>(null);
  const [requestedModal, setRequestedModal] = useState<Modal>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const opener = useRef<HTMLElement | null>(null);
  const dialogContent = useRef<HTMLDivElement | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storedRecipe = recipes.find(r => r.id === activeId);
  const recipe: Recipe = storedRecipe ? { ...storedRecipe, items: resolveItems(withCoreIngredients(storedRecipe.items), library, preRecipes) } : {id:'',name:'尚无配方',items:[],loaves:1,target:72};
  const result = calculate(recipe.items);
  const gap = result.flour * recipe.target / 100 - result.water;
  const waterItems = recipe.items.filter(i => split(i).water > 0);
  const unweighed = recipe.process?.unweighedMaterials ?? [];
  const incompleteCost = result.missingPrices > 0 || unweighed.length > 0;
  const missingPriceMessage = [result.missingPrices ? `${result.missingPrices} 项原料已填价格，待补包装净重。` : '', unweighed.length ? `${unweighed.join('、')}用量待补，尚未计入。` : '', '当前显示已知成本。'].join('');
  const nickname = cloud.displayName || cloud.email.split('@')[0] || (cloud.needsLogin ? '待登录' : '未登录');
  const avatar = cloud.avatarUrl?.startsWith('https://') ? cloud.avatarUrl : null;
  useEffect(() => { if (!recipes.some(r => r.id === activeId)) setActiveId(recipes[0]?.id ?? ''); }, [recipes, activeId]);
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  useEffect(() => { if (requestedModal) dialogContent.current?.querySelector<HTMLElement>('form input, .material-picker input')?.focus({preventScroll:true}); }, [modal]);

  /** 关闭时保留内容直到透明度过渡结束；关闭无可见动画时直接卸载。 */
  useEffect(() => {
    if (requestedModal || !modal) return;
    const content = dialogContent.current;
    if (!content) { setRenderedModal(null); return; }
    const style = window.getComputedStyle(content);
    if (Number.parseFloat(style.opacity) === 0 || style.transitionDuration.split(',').every(v => Number.parseFloat(v) === 0)) setRenderedModal(null);
  }, [requestedModal, modal]);
  function setModal(next: Modal) {
    setRequestedModal(next);
    if (next) setRenderedModal(next);
  }
  /** 首次加载直接呈现，只有用户切换页签时使用轻量淡入。 */
  function setTab(next: number) { setHasSwitchedTab(true); setActiveTab(next); }

  /** 合并当前配方字段，不影响其他配方。 */
  function update(patch: Partial<Recipe>) { setRecipes(prev => prev.map(r => r.id === activeId ? { ...r, ...patch } : r)); }
  /** 开启弹窗；根部点击捕获负责记录触发控件并恢复焦点。 */
  function open(next: Modal) { setModal(next); }
  /** 事务提交后才提示本机操作成功；云端状态由独立的同步状态显示。 */
  function notice(message: string) {
    void runtime.flush().then(() => {
      setToast(message);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(''), 2800);
    }).catch(() => {});
  }
  function edit(item: Ingredient, origin: 'recipe' | 'library' = 'recipe') { open(origin==='recipe'&&item.coreSlot&&item.weight===0 ? {type:'core',item} : item.kind === 'preRecipe' ? {type:'preUse',item} : { type: 'ingredient', item, origin }); }
  /** 定位实际库记录；保留尚未提交的配方草稿，补价后可继续填写用量。 */
  function editPurchase(draft: Ingredient) {
    if (modal?.type !== 'ingredient') return;
    const material = library.find(item=>item.id===draft.id);
    if (!material) return;
    setTab(3); setSearch(material.name);
    setModal({type:'ingredient',origin:'library',item:material,returnTo:{item:draft,isNew:modal.isNew,tab}});
  }
  function returnFromPurchase(material?: Ingredient) {
    if (modal?.type!=='ingredient'||!modal.returnTo) {setModal(null);return;}
    const previous=modal.returnTo;
    setTab(previous.tab);
    if (previous.creating&&!material) {setModal({type:'add'});return;}
    setModal({type:'ingredient',origin:'recipe',isNew:previous.isNew,item:material?{...material,weight:previous.item.weight,coreSlot:previous.item.coreSlot,...(!previous.creating?{waterPercent:previous.item.waterPercent,includeWater:previous.item.includeWater}:{})}:previous.item});
  }
  /** 仅成功加入原料后累计频率，取消、调整用量或复制配方不增加次数。 */
  function recordUsage(ids: string[]) {
    setUsage(prev=>{const next={...prev};for(const id of ids)next[id]=(next[id]??0)+1;return next;});
  }
  /** 保存原料资料，保留各配方的用量与计水覆盖值；等持久化完成再返回草稿。 */
  async function saveItem(item: Ingredient, origin: 'recipe' | 'library') {
    if (origin === 'recipe') {
      const previous = recipe.items.find(i => item.coreSlot ? i.coreSlot === item.coreSlot : i.id === item.id);
      if (!previous || (item.coreSlot && (previous.id !== item.id || previous.weight === 0))) recordUsage([item.id]);
      update({ items: previous ? recipe.items.map(i => item.coreSlot ? i.coreSlot === item.coreSlot ? item : i : i.id === item.id ? item : i) : [...recipe.items, item] });
      if (item.kind !== 'preRecipe' && !library.some(i => i.id === item.id)) setLibrary(prev => [...prev, { ...item, weight: 0 }]);
      else if (item.kind !== 'preRecipe' && library.find(i => i.id === item.id)?.icon !== item.icon) setLibrary(prev => prev.map(i => i.id === item.id ? { ...i, icon: item.icon } : i));
    } else {
      setLibrary(prev => prev.some(i => i.id === item.id) ? prev.map(i => i.id === item.id ? item : i) : [...prev, item]);
      setRecipes(prev => prev.map(r => ({ ...r, items: r.items.map(i => i.id === item.id ? { ...item, weight: i.weight, coreSlot: i.coreSlot, waterPercent:i.waterPercent,includeWater:i.includeWater } : i) })));
    }
    await runtime.flush();
    if (origin==='library'&&modal?.type==='ingredient'&&modal.returnTo) returnFromPurchase(item); else setModal(null);
    notice('已更新');
  }
  /** 在一次本机事务中保存确认后的原料、流程和使用记录，随后激活新配方。 */
  async function importRecipe(draft: RecipeImport) {
    const {buildImportedRecipe}=await import('./domain/recipe-import');
    let importedId='';
    await runtime.edit(current=>{
      const {recipe:imported,newMaterials}=buildImportedRecipe(draft,current.library);
      importedId=imported.id;
      const usage={...current.usage};
      for(const item of imported.items) if(item.weight>0) usage[item.id]=(usage[item.id]??0)+1;
      return {...current,library:[...current.library,...newMaterials],recipes:[...current.recipes,imported],usage};
    });
    setActiveId(importedId);setTab(1);setModal(null);notice('已创建配方与制作流程');
  }
  /** 将份量/面粉缩放系数一次应用到全部原料，保持配方比例。 */
  function scale(factor: number, loaves: number) {
    update({ items: recipe.items.map(i => ({ ...i, weight: i.weight * factor })), loaves });
    setModal(null); notice('已按比例调整');
  }
  /** 根据弹窗提交的新目标补入实际纯水，避免使用旧目标或被改写的水分系数。 */
  function addWater(target: number) {
    const added = waterGap(result.flour, result.water, target);
    if (added === null || added <= 0) return;
    const knownWater = library.find(i => i.id === 'water' && i.waterPercent === 100 && i.includeWater);
    const pureWater = knownWater ?? { ...templates.find(i => i.id === 'water')!, id: crypto.randomUUID(), name: '纯水', packageGrams: null, packagePrice: 0 };
    if (!knownWater) setLibrary(previous => [...previous, { ...pureWater, weight: 0 }]);
    const existing = recipe.items.find(i => i.id === pureWater.id && i.waterPercent === 100 && i.includeWater);
    const id = !existing && recipe.items.some(i => i.id === pureWater.id) ? crypto.randomUUID() : pureWater.id;
    update({ target, items: existing ? recipe.items.map(i => i.id === existing.id ? { ...i, weight: i.weight + added } : i) : [...recipe.items, { ...pureWater, id, weight: added }] });
    setModal(null); notice(`已加入 ${number(added)} g 水`);
  }
  const summary = <div className="summary" aria-live="polite">
    <button className="summary-item main-metric" aria-label={`含水量 ${number(result.hydration ?? 0)}%，调整目标`} onClick={() => open({ type: 'target' })}><span className="hydration-symbol" aria-hidden="true"><IconDroplet/><span>%</span></span><strong>{result.hydration === null ? '—' : `${number(result.hydration)}%`}</strong></button>
    <div className="summary-item flour-metric" aria-label={`水分 ${number(result.water)} 克，面粉 ${number(result.flour)} 克`}><span className="metric-pair"><IconDroplet aria-hidden="true"/><b>{number(result.water)}<em> g</em></b></span><span className="metric-slash">/</span><span className="metric-pair"><IconPaperBag aria-hidden="true"/><b>{number(result.flour)}<em> g</em></b></span></div>
    <div className="summary-item cost-summary"><button className="summary-cost-action" aria-label="查看配方成本" onClick={() => setTab(2)}><IconCoins aria-hidden="true"/><strong>{money(result.cost)}</strong></button>{incompleteCost ? <span className="price-notice-position"><InlineNotice variant="dot" message={missingPriceMessage}/></span> : null}</div>
    <div className="summary-item" aria-label="每个原料成本"><IconBread aria-hidden="true"/><strong>{incompleteCost ? '待完善' : money(result.cost / recipe.loaves)}</strong><span className="metric-unit">/ 个</span></div>
  </div>;

  return <>
    <div className="shell" onClickCapture={e => { const control = (e.target as Element).closest('button,a'); if (control instanceof HTMLElement) opener.current = control; }}>
      <header className="app-header">
        <a href="#" className="brand" onClick={e => { e.preventDefault(); setTab(0); }} aria-label="麦间首页"><IconBread size={52} stroke={1.4}/><span>麦间</span></a>
        <button className="recipe-switch" onClick={() => open({ type: 'recipes' })}>{recipe.name}<IconChevronDown size={20} aria-hidden="true"/></button>
        <button className="user-menu-button" aria-label={`账户与数据：${nickname}`} onClick={() => open({ type: 'sync' })}><span className="user-avatar" aria-hidden="true">{cloud.owner ? nickname.slice(0, 1).toUpperCase() : <IconUser size={21}/>} {avatar ? <img key={avatar} src={avatar} alt="" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }}/> : null}</span><span className="user-nickname">{nickname}</span></button>
      </header>
      <nav className="top-tabs" aria-label="计算工具" style={{ '--active-tab': tab } as CSSProperties}>
        {tabs.map((name, i) => <button key={name} className={tab === i ? 'active' : ''} aria-current={tab === i ? 'page' : undefined} onClick={() => { setTab(i); setSearch(''); }}>{name}</button>)}
      </nav>
      {cloud.error ? <div className="inline-alert storage-alert" role="alert"><IconAlertCircle/><span>{cloud.error}</span><button className="text-button" onClick={() => open({type:'sync'})}>查看</button><button aria-label="关闭提示" className="text-button" onClick={runtime.clearError}><IconX size={18}/></button></div> : null}
      <main key={tab} className={`tab-panel ${hasSwitchedTab ? 'has-tab-transition' : ''}`}>
        <div className="recipe-heading"><h1>{tab === 3 ? '原料库' : tab === 4 ? '换算工具' : recipe.name}</h1>
          <div className="recipe-heading-actions"><button className="text-button quick-recognition" onClick={()=>open({type:'recognize'})}><IconScan size={20}/>快速识别</button><button disabled={!storedRecipe} className="batch-button" onClick={() => open({ type: 'batch' })}><span>{recipe.loaves} 个 · 面团 {number(result.dough)} g</span><IconPencil size={24} aria-hidden="true"/></button></div></div>
        {tab !== 3 ? storedRecipe && tab!==1 ? summary : null : <p className="section-description">原料含水率、采购规格与价格</p>}

        {!storedRecipe && tab !== 3 ? <div className="empty-state"><IconBread size={48}/><h2>开始一份新配方</h2><button className="primary full-width" onClick={() => open({type:'recipes'})}>新建配方</button></div> : null}
        {tab === 0 && storedRecipe ? <>
          {result.flour <= 0 ? <div className="inline-alert"><IconAlertCircle/>选择面粉并填写用量，即可计算含水量。</div> : null}
          {unweighed.length?<div className="process-warning dismissible-warning"><p>{unweighed.join('、')}用量待补，含水量仅按已填写的原料计算。</p><button type="button" aria-label="删除待补用量提醒" onClick={()=>{update({process:{...recipe.process!,unweighedMaterials:[]}});notice('已删除提醒');}}><IconX size={19}/></button></div>:null}
          <SectionTitle title="配方原料" action={<button className="primary" onClick={() => open({ type: 'add' })}><IconPlus aria-hidden="true"/>添加原料</button>}/>
          <div className="ingredient-grid">
            {recipe.items.map(i => <IngredientCard key={i.id} item={i} onClick={() => edit(i)} />)}
            <button className="add-card" onClick={() => open({ type: 'add' })}><IconPlus size={36} stroke={1.4}/><span>添加原料</span></button>
          </div>
          <SectionTitle title="水分来源" action={<button className="text-button" onClick={() => open({ type: 'settings' })}><IconAdjustmentsHorizontal size={20}/>计水设置</button>}/>
          <div className="water-sources">
            {waterItems.length ? waterItems.map(i => <div className="source-row" key={i.id}><span className="source-label"><Symbol name={i.icon} size={28}/>{i.name}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${result.water ? split(i).water / result.water * 100 : 0}%` }}/></div><span className="source-value">{number(split(i).water)} g <small>({number(split(i).water / result.water * 100)}%)</small></span></div>) : <p className="quiet">尚未加入含水原料</p>}
            <button className="source-row target-row" onClick={() => open({ type: 'target' })}><span className="source-label"><IconDroplet size={28}/>目标 {number(recipe.target)}%</span><div className="bar-track"><div className="bar-fill light" style={{ width: `${Math.min(100, result.flour ? Math.max(gap, 0) / (result.flour * recipe.target / 100 || 1) * 100 : 0)}%` }}/></div><span className="source-value">{result.flour <= 0 ? '先添加面粉' : gap >= 0 ? `还需加水 ${number(gap)} g` : `超出水量 ${number(-gap)} g`}</span></button>
          </div>
        </> : null}

        {tab === 1 && storedRecipe ? <ProcessPanel recipe={recipe} onEdit={()=>open({type:'process'})}/>:null}
        {tab === 2 && storedRecipe ? <>
          <SectionTitle title={<span className="cost-section-heading">原料成本{incompleteCost ? <InlineNotice message={missingPriceMessage}/> : null}</span>} action={<button className="text-button" onClick={() => setTab(3)}><IconPencil size={20}/>维护价格</button>}/>
          <div className="ingredient-grid costs-grid">{recipe.items.map(i => <IngredientCard key={i.id} item={i} costMode onClick={() => edit(i)}/>)}</div>
          <SectionTitle title="成本构成"/>
          <div className="cost-breakdown">{recipe.items.filter(i => knownCost(i) > 0).sort((a, b) => knownCost(b) - knownCost(a)).map(i => <div className="source-row" key={i.id}><span className="source-label">{i.name}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${result.cost ? knownCost(i) / result.cost * 100 : 0}%` }}/></div><span className="source-value">{money(knownCost(i))} <small>({number(knownCost(i) / result.cost * 100)}%)</small></span></div>)}</div>
        </> : null}

        {tab === 3 ? <LibraryPanel usage={usage} library={library} preRecipes={preRecipes} search={search} onSearch={setSearch} onEdit={i=>edit(i,'library')} onNew={()=>open({type:'ingredient',origin:'library',isNew:true,item:newIngredient()})} onPreEdit={pre=>open({type:'preRecipe',pre})}/> : null}
        {tab === 4 && storedRecipe ? <Converters recipe={recipe} library={library} onTarget={() => open({ type: 'target' })}/> : null}
        <footer className="app-footer"><span>麦间 · 吐司配方</span><button onClick={() => open({type:"sync"})}><IconCloud size={16}/>账户与备份</button></footer>
      </main>
    </div>

    <Dialog.Root open={requestedModal !== null} onOpenChange={isOpen => { if (!isOpen) returnFromPurchase(); }}>
      {modal ? <Dialog.Portal forceMount><Dialog.Overlay forceMount className="dialog-overlay"/><Dialog.Content forceMount ref={dialogContent} className={`dialog-content ${modal.type === 'sync' || modal.type === 'conflict' ? 'account-dialog' : ''} ${modal?.type === 'recognize' || modal?.type === 'process' || modal?.type === 'add' || modal?.type === 'recipes' || modal?.type === 'preRecipe' || modal?.type === 'core' ? 'wide' : ''}`} onTransitionEnd={e => { if (e.target === e.currentTarget && e.propertyName === 'opacity' && !requestedModal) setRenderedModal(null); }} onCloseAutoFocus={e => { e.preventDefault(); if (opener.current?.isConnected) opener.current.focus(); }}>
        <Dialog.Close className="close-button" aria-label="关闭弹窗"><IconX size={25}/></Dialog.Close>
        {modal?.type === 'recognize' ? <Suspense fallback={<><Dialog.Title>快速识别配方</Dialog.Title><Dialog.Description>正在打开识别…</Dialog.Description></>}><RecipeRecognition library={library} usage={usage} onCreate={importRecipe} onCancel={()=>setModal(null)}/></Suspense>:null}
        {modal?.type === 'process' ? <Suspense fallback={<><Dialog.Title>编辑制作流程</Dialog.Title><Dialog.Description>正在打开编辑器…</Dialog.Description></>}><ProcessEditor process={recipe.process} onCancel={()=>setModal(null)} onSave={process=>{update({process,...(process.portions?{loaves:process.portions}:{})});setModal(null);notice('已保存制作流程');}}/></Suspense>:null}
        {modal?.type === 'ingredient' ? <IngredientEditor key={`${modal.origin}-${modal.item.id}`} item={modal.item} origin={modal.origin} isNew={modal.isNew} onSave={saveItem} onCancel={()=>returnFromPurchase()} onEditPurchase={modal.origin==='recipe'&&library.some(i=>i.id===modal.item.id)?editPurchase:undefined} onChooseMaterial={modal.origin==='recipe'&&modal.item.coreSlot?draft=>setModal({type:'core',item:draft}):undefined} onDelete={() => { update({ items: removeRecipeIngredient(recipe.items,modal.item) }); setModal(null); notice(modal.item.coreSlot?'已恢复待填写':'已移除原料'); }}/> : null}
        {modal?.type === 'core' && modal.item.coreSlot ? <><Dialog.Title>选择{coreLabels[modal.item.coreSlot]}</Dialog.Title><Dialog.Description>选择材料后填写用量。</Dialog.Description><IngredientPicker key={modal.item.coreSlot} library={coreMaterials(modal.item.coreSlot,library)} usage={usage} selectedIds={recipe.items.map(i=>i.id)} disabledIds={recipe.items.filter(i=>i.coreSlot!==modal.item.coreSlot).map(i=>i.id)} onSelect={item=>setModal({type:'ingredient',origin:'recipe',item:{...item,coreSlot:modal.item.coreSlot,weight:modal.item.weight}})}/></> : null}
        {modal?.type === 'add' ? <><Dialog.Title>添加原料</Dialog.Title><Dialog.Description>按分类选择材料，再填写用量。</Dialog.Description><IngredientPicker library={library} usage={usage} selectedIds={recipe.items.map(i=>i.id)} preRecipes={preRecipes} onSelect={i=>{const exists=recipe.items.find(r=>r.id===i.id);setModal({type:'ingredient',item:exists??{...i,weight:i.weight||0},origin:'recipe',isNew:!exists});}} onPreSelect={pre=>{const exists=recipe.items.find(i=>i.preRecipeId===pre.id);setModal({type:'preUse',item:exists??preRecipeUse(pre,library),isNew:!exists});}}/><button className="text-button" onClick={()=>{const item=newIngredient();setModal({type:'ingredient',item,origin:'library',isNew:true,returnTo:{item,isNew:true,tab,creating:true}});}}><IconPlus size={20}/>自定义原料</button></> : null}
        {modal?.type === 'batch' ? <BatchEditor recipe={recipe} onSave={scale} onCancel={() => setModal(null)}/> : null}
        {modal?.type === 'target' ? <TargetEditor target={recipe.target} flour={result.flour} water={result.water} onSave={target => { update({ target }); setModal(null); notice('已更新目标'); }} onCancel={() => setModal(null)} onApply={addWater}/> : null}
        {modal?.type === 'settings' ? <><Dialog.Title>计水设置</Dialog.Title><Dialog.Description>种中的面粉和水会分别计入总量。</Dialog.Description><div className="setting-list">{recipe.items.filter(i => i.kind !== 'flour' && i.kind !== 'preRecipe').map(i => <label className="switch-row" key={i.id}><span>{i.name}<small>参考含水率 {i.waterPercent}%</small></span><input type="checkbox" checked={i.includeWater} onChange={e => update({ items: recipe.items.map(r => r.id === i.id ? { ...r, includeWater: e.target.checked } : r) })}/></label>)}</div><p className="help-text">黄油、酵母默认不计水，可按你的配方口径开启。</p><button className="primary full-width" onClick={() => setModal(null)}>完成</button></> : null}
        {modal?.type === 'recipes' ? <RecipeManager recipes={recipes.map(r=>({...r,items:resolveItems(r.items,library,preRecipes)}))} activeId={activeId} onSwitch={id=>{setActiveId(id);setModal(null);}} onCreate={name=>{const id=crypto.randomUUID();setRecipes(prev=>[...prev,{id,name,items:newRecipeIngredients(library),loaves:1,target:72}]);void runtime.flush().then(()=>{setActiveId(id);setTab(0);setModal(null);}).catch(()=>{});notice('请依次选择基础材料并填写用量');}} onRename={(id,name)=>{setRecipes(prev=>prev.map(r=>r.id===id?{...r,name}:r));notice('已重命名');}} onCopy={id=>{const source=recipes.find(r=>r.id===id)!;const newId=crypto.randomUUID();setRecipes(prev=>[...prev,{...structuredClone(source),id:newId,name:`${source.name} · 副本`}]);void runtime.flush().then(()=>setActiveId(newId)).catch(()=>{});notice('已复制配方');}} onDelete={id=>{const remaining=recipes.filter(r=>r.id!==id);setRecipes(remaining);if(activeId===id)setActiveId(remaining[0]?.id??'');notice('已删除配方');}}/> : null}
        {modal?.type === 'preRecipe' ? <PreRecipeEditor usage={usage} key={modal.pre.id} pre={modal.pre} library={library} onCancel={()=>setModal(null)} onSave={pre=>{const previous=preRecipes.find(p=>p.id===pre.id);recordUsage([...new Set(pre.parts.filter(part=>!previous?.parts.some(p=>p.ingredientId===part.ingredientId)).map(p=>p.ingredientId))]);setPreRecipes(prev=>prev.some(p=>p.id===pre.id)?prev.map(p=>p.id===pre.id?pre:p):[...prev,pre]);setModal(null);notice('已保存预食谱');}}/> : null}
        {modal?.type === 'preUse' ? <PreUseEditor key={modal.item.id} item={modal.item} isNew={modal.isNew} library={library} preRecipes={preRecipes} onSave={i=>saveItem(i,'recipe')} onCancel={()=>setModal(null)} onDelete={()=>{update({items:recipe.items.filter(i=>i.id!==modal.item.id)});setModal(null);}}/> : null}
        {modal?.type === 'sync' || modal?.type === 'conflict' ? <AccountPanel status={statusLabel}/> : null}
      </Dialog.Content></Dialog.Portal> : null}
    </Dialog.Root>
    <div className={`toast ${toast ? 'visible' : ''}`} role="status">{toast ? <><IconCheck size={19}/>{toast}</> : null}</div>
  </>;
}

function newIngredient(): Ingredient { return { id: crypto.randomUUID(), addedAt: Date.now(), name: '', category: '其他配料', kind: 'other', icon: 'bowl', weight: 0, waterPercent: 0, includeWater: false, packageGrams: null, packagePrice: 0 }; }

/** 卡片只显示数据，整张按钮均可打开弹窗。 */
function IngredientCard({ item: i, onClick, costMode = false }: { item: Ingredient; onClick: () => void; costMode?: boolean }) {
  const water = split(i).water, cost = ingredientCost(i), pending = Boolean(i.coreSlot && i.weight===0);
  const name = pending && i.coreSlot ? coreLabels[i.coreSlot] : i.name;
  return <button className={`ingredient-card ${pending?'pending-card':i.kind === 'flour' || i.kind === 'liquid' || i.kind === 'preRecipe' ? 'green' : 'peach'}`} onClick={onClick} aria-label={pending?`填写${name}`:`编辑${name}`}>
    <span className="icon-badge"><Symbol name={i.icon}/></span><span className="card-content"><span className="card-name">{name}</span><strong className="card-quantity">{pending?<span className="pending-quantity">待填写</span>:costMode ? <>{cost === null ? '待补净重' : money(cost)}<small className="cost-weight"> / {number(i.weight)} g</small></> : <>{number(i.weight)}<small> g</small></>}</strong><span className="card-caption">{pending?`选择${name}与用量`:costMode ? i.kind === 'preRecipe' ? '按组成原料计价' : !i.packagePrice ? '默认不计成本' : i.packageGrams === null ? '待补包装净重' : `${money(i.packagePrice)} / ${number(i.packageGrams)} g` : i.kind === 'flour' ? '面粉基数' : water > 0 ? `带水 ${number(water)} g` : '不计水'}</span></span>{pending?<IconPlus className="card-edit" size={23} aria-hidden="true"/>:<IconPencil className="card-edit" size={23} aria-hidden="true"/>}
  </button>;
}
function SectionTitle({ title, action }: { title: ReactNode; action?: ReactNode }) { return <div className="section-title"><h2>{title}</h2>{action}</div>; }

