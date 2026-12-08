import { useState } from 'react';
import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconPlus, IconSearch, IconPencil, IconTrash, IconCopy, IconCheck, IconBread, IconBowl, IconArrowLeft, IconArrowUpRight, IconDroplet, IconPaperBag } from '@tabler/icons-react';
import { categories, calculate, ingredientCost, money, number, preRecipeUse, sortIngredients } from './model';
import type { Category, Ingredient, PreRecipe, UsageCounts } from './model';
import { Symbol } from './Symbol';
import { IconPicker } from './IconPicker';
import { IngredientPicker } from './IngredientPicker';
import type { Recipe } from './domain/workspace';
import { ingredientError, preRecipeError } from './domain/editor-validation';
import { validGrams } from './domain/recipe-tools';

/** 统一数值输入的单位位置；空值作为草稿保留，由表单验证。 */
function Numeric({label,value,onChange,unit='g',min=0,max=1e9,required=true}: {label:string;value:number|null;onChange:(n:number|null)=>void;unit?:string;min?:number;max?:number;required?:boolean}) {
 return <label className="stacked-field">{label}<span className="input-unit"><input aria-label={label} type="number" min={min} max={max} step="any" required={required} value={value!==null&&Number.isFinite(value)?value:''} placeholder={required?'':'未填写'} onChange={e=>onChange(e.target.value===''?null:e.target.valueAsNumber)}/><span>{unit}</span></span></label>;
}
const kindFor = (category:Category) => category==='面粉'?'flour':category==='液体'?'liquid':'other';
const iconFor: Record<Category,string> = {'面粉':'flour','液体':'water','糖盐':'sugar','酵母':'yeast','黄油':'butter','其他配料':'nut','调味粉料':'powder'};

/** 配方仅编辑用量与含水率；原料身份和采购资料统一在库中维护，空价按零元。 */
export function IngredientEditor({item,origin,isNew,onSave,onCancel,onDelete,onEditPurchase,onChooseMaterial}: {item:Ingredient;origin:'recipe'|'library';isNew?:boolean;onSave:(i:Ingredient,o:'recipe'|'library')=>void;onCancel:()=>void;onDelete:()=>void;onEditPurchase?:(draft:Ingredient)=>void;onChooseMaterial?:(draft:Ingredient)=>void}) {
 const [draft,setDraft]=useState({...item,packagePrice:origin==='library'?(item.packagePrice??0):item.packagePrice});
 const [iconCustomized,setIconCustomized]=useState(!isNew);
 const [error,setError]=useState('');
 const patch=(v:Partial<Ingredient>)=>setDraft(prev=>({...prev,...v}));
 const unit=!draft.packagePrice?0:draft.packageGrams?draft.packagePrice/draft.packageGrams*100:null;
 const cost=ingredientCost(draft);
 return <form className="material-form" onSubmit={e=>{e.preventDefault();const error=ingredientError(draft,origin);if(error){setError(error);return;}onSave({...draft,name:draft.name.trim()},origin);}}>
 <div className="editor-heading"><span className="editor-symbol"><Symbol name={draft.icon}/></span><div><Dialog.Title>{isNew?(origin==='library'?'新建原料':'添加配方原料'):`编辑${item.name}`}</Dialog.Title><Dialog.Description>{origin==='library'?'维护材料资料与采购价格':'调整本配方的原料用量'}</Dialog.Description></div></div>
 {origin==='library'?<div className="form-section"><label className="stacked-field">原料名称<input aria-label="原料名称" required maxLength={32} value={draft.name} placeholder="例如：淡奶油" onChange={e=>patch({name:e.target.value})}/></label><span className="field-label">材料分类</span><div className="category-options">{categories.map(c=><button key={c} type="button" aria-pressed={draft.category===c} className={draft.category===c?'selected':''} onClick={()=>patch({category:c,kind:kindFor(c),icon:iconCustomized?draft.icon:iconFor[c],includeWater:c==='液体',waterPercent:c==='面粉'?0:draft.waterPercent,sugarSalt:c==='糖盐'?(draft.sugarSalt??(draft.id==='salt'?'salt':'sugar')):undefined})}>{c}</button>)}</div></div>:<div className="material-identity"><strong>{draft.name}</strong><span>{draft.category}</span></div>}
 {draft.category==='糖盐'&&origin==='library'?<div className="form-section"><span className="field-label">糖盐类型</span><div className="category-options">{(['sugar','salt'] as const).map(role=><button type="button" key={role} aria-pressed={(draft.sugarSalt??(draft.id==='salt'?'salt':'sugar'))===role} className={(draft.sugarSalt??(draft.id==='salt'?'salt':'sugar'))===role?'selected':''} onClick={()=>patch({sugarSalt:role,icon:iconCustomized?draft.icon:role==='salt'?'salt':'sugar'})}>{role==='sugar'?'糖类':'盐类'}</button>)}</div></div>:null}
 {origin==='library'?<IconPicker value={draft.icon} onChange={icon=>{setIconCustomized(true);patch({icon});}}/>:null}
 {onChooseMaterial?<button type="button" className="text-button" onClick={()=>onChooseMaterial(draft)}><IconPencil size={18}/>更换原料</button>:null}
 <div className="form-section field-pair">{origin==='recipe'?<Numeric label="配方用量" min={item.coreSlot?0.001:0} value={draft.weight} onChange={n=>patch({weight:n??NaN})}/>:null}{draft.kind!=='flour'?<Numeric label="含水率" unit="%" max={100} value={draft.waterPercent} onChange={n=>patch({waterPercent:n??NaN})}/>:null}</div>
 {origin==='library'&&draft.kind!=='flour'?<label className="include-water compact-toggle"><input type="checkbox" checked={draft.includeWater} onChange={e=>patch({includeWater:e.target.checked})}/>计入配方水分</label>:null}
 {origin==='library'?<div className="form-section purchase-section"><h3>采购规格</h3><div className="field-pair"><Numeric label="包装净重" value={draft.packageGrams} min={0.001} required={false} onChange={n=>patch({packageGrams:n})}/><Numeric label="包装价格" unit="元" value={draft.packagePrice} required={false} onChange={n=>patch({packagePrice:n??0})}/></div><div className="unit-price"><span>每 100 g</span><b>{unit===null?'待补净重':money(unit)}</b></div><details className="subtle-help"><summary>价格填写说明</summary>未填价格默认为 0 元，不计成本。填写价格后需补齐包装净重。含水率可按包装资料修改。</details></div>:<div className="purchase-reference"><div className="purchase-reference-summary"><span>采购参考</span><strong>{money(draft.packagePrice??0)}{draft.packageGrams!==null?<small> / {number(draft.packageGrams)} g</small>:null}</strong><small>{unit===null?'待补包装净重':!draft.packagePrice?'默认不计成本':`${money(unit)} / 100 g`}</small></div>{onEditPurchase?<button className="purchase-edit-action" type="button" onClick={()=>onEditPurchase(draft)}><span className="purchase-edit-icon"><IconPencil size={20}/></span><span><b>编辑采购资料</b><small>前往原料库 · {draft.name}</small></span><IconArrowUpRight size={20}/></button>:null}</div>}

 {origin==='recipe'?<div className="editor-preview">带水 {number(calculate([draft]).water)} g · 本次 {cost===null?'待补净重':money(cost)}</div>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}<Actions onCancel={onCancel} onDelete={origin==='recipe'&&!isNew?onDelete:undefined} submit={isNew?'添加原料':'保存修改'}/>
 </form>;
}
function Actions({onCancel,onDelete,submit='保存'}:{onCancel:()=>void;onDelete?:()=>void;submit?:string}) {return <div className="dialog-actions">{onDelete?<button className="delete-button" type="button" aria-label="从配方移除" onClick={onDelete}><IconTrash size={21}/></button>:null}<button type="button" className="secondary" onClick={onCancel}>取消</button><button type="submit" className="primary">{submit}</button></div>;}

/** 七类原料分组显示，筛选不影响独立的预食谱区。 */
export function LibraryPanel({usage,library,preRecipes,search,onSearch,onEdit,onNew,onPreEdit}: {usage:UsageCounts;library:Ingredient[];preRecipes:PreRecipe[];search:string;onSearch:(s:string)=>void;onEdit:(i:Ingredient)=>void;onNew:()=>void;onPreEdit:(p:PreRecipe)=>void}) {
 const [category,setCategory]=useState<Category|'全部'>('全部');
 const visible=sortIngredients(library,usage).filter(i=>i.name.includes(search.trim())&&(category==='全部'||i.category===category));
 return <><div className="library-toolbar"><label className="search-field"><IconSearch size={21}/><input aria-label="搜索原料" placeholder="搜索材料名称" value={search} onChange={e=>onSearch(e.target.value)}/></label><button className="primary" onClick={onNew}><IconPlus/>新建原料</button></div><div className="category-filter" aria-label="原料分类">{(['全部',...categories] as const).map(c=><button key={c} aria-pressed={category===c} className={category===c?'selected':''} onClick={()=>setCategory(c)}>{c}<small>{c==='全部'?library.length:library.filter(i=>i.category===c).length}</small></button>)}</div>
 {categories.filter(c=>visible.some(i=>i.category===c)).map(c=><section className="library-section" key={c}><div className="group-heading"><h2>{c}</h2><small>{visible.filter(i=>i.category===c).length} 种</small></div><div className="ingredient-grid library-grid">{visible.filter(i=>i.category===c).map(i=><button className={`ingredient-card ${i.kind==='flour'||i.kind==='liquid'?'green':'peach'}`} key={i.id} onClick={()=>onEdit(i)}><span className="icon-badge"><Symbol name={i.icon}/></span><span className="card-content"><span className="card-name">{i.name}</span><strong className="library-price">{money(i.packagePrice??0)}{i.packageGrams!==null?<small> / {number(i.packageGrams)} g</small>:null}</strong><span className="card-caption">{i.kind==='flour'?'计入面粉基数':i.includeWater?`含水率 ${i.waterPercent}%`:'不计水'}</span></span><IconPencil className="card-edit" size={21}/></button>)}</div></section>)}
 {!visible.length?<div className="empty-state"><IconSearch/><h2>没有找到材料</h2><p>试试其他分类或名称</p></div>:null}
 <section className="pre-library"><div className="section-title"><h2>预食谱</h2><button className="primary" onClick={()=>onPreEdit({id:crypto.randomUUID(),name:'',parts:[]})}><IconPlus/>新建预食谱</button></div><div className="ingredient-grid library-grid">{preRecipes.map(pre=>{const use=preRecipeUse(pre,library),total=calculate([use]);return <button className="ingredient-card green" key={pre.id} onClick={()=>onPreEdit(pre)}><span className="icon-badge"><IconBowl size={36}/></span><span className="card-content"><span className="card-name">{pre.name}</span><strong className="library-price">{number(use.weight)}<small> g / 份</small></strong><span className="card-caption">{pre.parts.length} 种原料 · {total.hydration===null?'无面粉':`${number(total.hydration)}%`}</span></span><IconPencil className="card-edit" size={21}/></button>;})}</div></section></>;
}

/** 组成材料以卡片选择；草稿内编辑用量，取消选料保留名称和已有组成。 */
export function PreRecipeEditor({pre,library,usage,onSave,onCancel}: {pre:PreRecipe;library:Ingredient[];usage:UsageCounts;onSave:(p:PreRecipe)=>void;onCancel:()=>void}) {
 const [draft,setDraft]=useState(structuredClone(pre)),[error,setError]=useState('');
 // -1 追加原料，非负索引替换该行，null 显示组成编辑。
 const [picking,setPicking]=useState<number|null>(null);
 const preview={...draft,parts:draft.parts.filter(p=>library.some(i=>i.id===p.ingredientId))};
 const use=preRecipeUse(preview,library),total=calculate([use]);
 if(picking!==null) return <><Dialog.Title>选择组成原料</Dialog.Title><Dialog.Description>从原料库选择，再填写预食谱用量。</Dialog.Description><button type="button" className="text-button picker-back" onClick={()=>setPicking(null)}><IconArrowLeft size={19}/>返回预食谱</button><IngredientPicker library={library} usage={usage} selectedIds={draft.parts.filter((_,k)=>k!==picking).map(p=>p.ingredientId)} disableSelected onSelect={item=>{setDraft(prev=>({...prev,parts:picking===-1?[...prev.parts,{ingredientId:item.id,weight:0}]:prev.parts.map((part,k)=>k===picking?{...part,ingredientId:item.id}:part)}));setPicking(null);}}/></>;
 return <form className="pre-recipe-form" onSubmit={e=>{e.preventDefault();const error=preRecipeError(draft,library);if(error){setError(error);return;}onSave({...draft,name:draft.name.trim()});}}>
 <Dialog.Title>{pre.name?`编辑${pre.name}`:'新建预食谱'}</Dialog.Title><Dialog.Description>组合原料，作为一份可重复使用的配方。</Dialog.Description>
 <label className="stacked-field">预食谱名称<input aria-label="预食谱名称" value={draft.name} required maxLength={32} onChange={e=>setDraft({...draft,name:e.target.value})} placeholder="例如：中种、汤种"/></label>
 <div className="composition-rows">{draft.parts.map((part,index)=>{const item=library.find(i=>i.id===part.ingredientId);return <div className="composition-row composition-card" key={index}>
 <button type="button" className="composition-material" aria-label={`更换组成原料 ${index+1}：${item?.name??'已移除原料'}`} onClick={()=>setPicking(index)}><span className="composition-icon"><Symbol name={item?.icon??'bowl'} size={28}/></span><span><b>{item?.name??'已移除原料'}</b><small>{item?.category??'请重新选择'}</small></span><IconPencil size={17}/></button>
 <Numeric label={`用量 ${index+1}`} value={part.weight} min={0.001} onChange={n=>setDraft({...draft,parts:draft.parts.map((v,k)=>k===index?{...v,weight:n??NaN}:v)})}/>
 <button type="button" className="delete-button" aria-label={`移除组成 ${index+1}`} onClick={()=>setDraft({...draft,parts:draft.parts.filter((_,k)=>k!==index)})}><IconTrash size={20}/></button></div>;})}</div>
 <button type="button" className="composition-add" onClick={()=>setPicking(-1)}><IconPlus size={24}/>{draft.parts.length?'添加组成原料':'选择组成原料'}</button>
 <div className="composition-total"><Stat label="总量" value={`${number(use.weight)} g`}/><Stat label="面粉" value={`${number(total.flour)} g`}/><Stat label="水分" value={`${number(total.water)} g`}/><Stat label={total.missingPrices?'已知成本':'成本'} value={money(total.cost)}/></div>
 {error?<p className="form-error" role="alert">{error}</p>:null}<Actions onCancel={onCancel}/></form>;
}
function Stat({label,value}:{label:string;value:ReactNode}) {return <span><small>{label}</small><b>{value}</b></span>;}
/** 在主配方中只编辑使用克数，组成信息由源预食谱实时解析。 */
export function PreUseEditor({item,isNew,library,preRecipes,onSave,onCancel,onDelete}: {item:Ingredient;isNew?:boolean;library:Ingredient[];preRecipes:PreRecipe[];onSave:(i:Ingredient)=>void;onCancel:()=>void;onDelete:()=>void}) {
 const [weight,setWeight]=useState(item.weight);const pre=preRecipes.find(p=>p.id===item.preRecipeId);
 if(!pre)return <><Dialog.Title>预食谱已不存在</Dialog.Title><Dialog.Description>该预食谱可能已在另一台设备删除，请关闭后重新选择。</Dialog.Description><button className="secondary full-width" onClick={onCancel}>关闭</button></>;
 const use=preRecipeUse(pre,library,weight),total=calculate([use]);
 return <form onSubmit={e=>{e.preventDefault();if(validGrams(weight))onSave(use);}}><Dialog.Title>{item.name} · 使用量</Dialog.Title><Dialog.Description>按预食谱比例带入面粉、水分与成本。</Dialog.Description><Numeric label="预食谱用量" value={weight} onChange={n=>setWeight(n??NaN)}/><div className="use-parts">{use.components?.map((i,k)=><div key={k}><span>{i.name}</span><b>{number(i.weight)} g</b></div>)}</div><div className="editor-preview">面粉 {number(total.flour)} g · 水分 {number(total.water)} g</div><Actions onCancel={onCancel} onDelete={!isNew?onDelete:undefined} submit={isNew?'加入配方':'保存修改'}/></form>;
}

/** 配方管理集中处理创建、切换、命名、复制与二次确认删除，允许列表为空。 */
export function RecipeManager({recipes,activeId,onSwitch,onCreate,onRename,onCopy,onDelete}: {recipes:Recipe[];activeId:string;onSwitch:(id:string)=>void;onCreate:(name:string)=>void;onRename:(id:string,name:string)=>void;onCopy:(id:string)=>void;onDelete:(id:string)=>void}) {
 const [query,setQuery]=useState(''),[mode,setMode]=useState<'list'|'create'|'rename'|'delete'>('list'),[chosen,setChosen]=useState(''),[name,setName]=useState('');
 const selected=recipes.find(r=>r.id===chosen);
 return <><Dialog.Title>我的配方</Dialog.Title><Dialog.Description>创建、选择和管理你的面包配方。</Dialog.Description>{mode==='create'||mode==='rename'?<form onSubmit={e=>{e.preventDefault();if(!name.trim())return; if(mode==='create')onCreate(name.trim());else onRename(chosen,name.trim());setMode('list');}}><label className="stacked-field">{mode==='create'?'新配方名称':'配方名称'}<input autoFocus aria-label="配方名称" value={name} required maxLength={40} onChange={e=>setName(e.target.value)}/></label><Actions onCancel={()=>setMode('list')} submit={mode==='create'?'创建配方':'保存名称'}/></form>:mode==='delete'?<><p>删除「{selected?.name}」？此操作会移除这份配方。</p><div className="dialog-actions"><button className="secondary" onClick={()=>setMode('list')}>保留配方</button><button className="primary danger" onClick={()=>{onDelete(chosen);setMode('list');}}>确认删除</button></div></>:<><div className="manager-toolbar"><label className="search-field"><IconSearch size={20}/><input aria-label="搜索配方" placeholder="搜索配方" value={query} onChange={e=>setQuery(e.target.value)}/></label><button className="primary" onClick={()=>{setName('');setMode('create');}}><IconPlus size={20}/>新建</button></div><div className="managed-recipes">{recipes.filter(r=>r.name.includes(query.trim())).map(r=>{const stats=calculate(r.items);return <div className={`managed-recipe ${r.id===activeId?'selected':''}`} key={r.id}><button className="recipe-select" onClick={()=>onSwitch(r.id)}><IconBread size={28}/><span><b>{r.name}</b><span className="recipe-facts"><span><IconPaperBag size={18}/><strong>{number(stats.flour)}<em> g</em></strong></span><span><IconDroplet size={18}/><strong>{stats.hydration===null?'—':`${number(stats.hydration)}%`}</strong></span></span></span>{r.id===activeId?<IconCheck size={20}/>:null}</button><div className="recipe-actions"><button aria-label={`重命名${r.name}`} onClick={()=>{setChosen(r.id);setName(r.name);setMode('rename');}}><IconPencil size={19}/></button><button aria-label={`复制${r.name}`} onClick={()=>onCopy(r.id)}><IconCopy size={19}/></button><button aria-label={`删除${r.name}`} onClick={()=>{setChosen(r.id);setMode('delete');}}><IconTrash size={19}/></button></div></div>;})}</div>{!recipes.length?<div className="empty-state"><IconBread size={42}/><h2>还没有配方</h2><p>新建一份，开始搭配原料。</p></div>:!recipes.some(r=>r.name.includes(query.trim()))?<div className="empty-state">没有找到配方</div>:null}</>}</>;
}
