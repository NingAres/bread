import { Children, cloneElement, isValidElement, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { FormEvent, ReactNode, ReactElement } from 'react';
import { IconPlus, IconTrash, IconCircleCheckFilled, IconCheck, IconX, IconChevronDown } from '@tabler/icons-react';
import { categories, drinkTypes, units, snapshot, calculate, money, number, brewMetrics } from './model';
import type { Ingredient, Part, PreRecipe, Recipe, Step, Trial, Unit } from './model';
import type { Workspace } from './domain/workspace';
import { displayNotes } from './domain/examples';
import { MaterialIcon } from './MaterialIcon';
import { CategoryCards, CategoryPicker } from './CategoryPicker';
import { parseSteps } from './domain/recognition';

export const uid = () => crypto.randomUUID();
const nullable = (value:string) => value.trim()==='' ? null : Number(value);
/** 表单统一等待持久化提交；失败留在表单并展示原因，不清空用户草稿。 */
export function EditorForm({children,onSave,onCancel,label='保存'}:{children:ReactNode;onSave:()=>Promise<void>;onCancel:()=>void;label?:string}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{await onSave();}catch(e){setError(e instanceof Error?e.message:'保存失败，请重试');}finally{setBusy(false);}}
  return <form className="editor-form" onSubmit={e=>void submit(e)}>{children}{error&&<p role="alert" className="form-error">{error}</p>}<footer className="modal-actions"><button type="button" className="secondary" onClick={onCancel} disabled={busy}>取消</button><button className="primary" disabled={busy}>{busy?'保存中…':label}</button></footer></form>;
}
/** 复合用量控件分别命名数值和单位，避免选择框选项混入输入框的可访问名称。 */
export function Field({label,children}:{label:string;children:ReactNode}){
  function nameControl(node:ReactNode):ReactNode {
    if(!isValidElement(node))return node;
    const element=node as ReactElement<{'aria-label'?:string;children?:ReactNode}>;
    if(typeof element.type==='string'&&['input','select','textarea'].includes(element.type))return cloneElement(element,{'aria-label':element.props['aria-label']??label});
    return element.props.children?cloneElement(element,{},Children.map(element.props.children,nameControl)):element;
  }
  return <div className="field"><span>{label}</span>{Children.map(children,nameControl)}</div>;
}
export function UnitSelect({value,onChange}:{value:Unit;onChange:(v:Unit)=>void}){return <select className="unit-select" aria-label="单位" value={value} onChange={e=>onChange(e.target.value as Unit)}>{units.map(unit=><option key={unit}>{unit}</option>)}</select>;}
export function IngredientEditor({item,initialCategory,onSave,onCancel}:{item?:Ingredient;initialCategory?:Ingredient['category'];onSave:(item:Ingredient)=>Promise<void>;onCancel:()=>void}) {
  const [name,setName]=useState(item?.name??''),[category,setCategory]=useState(item?.category??initialCategory??categories[0]);
  const [amount,setAmount]=useState(item?.packageAmount?.toString()??''),[price,setPrice]=useState(item?.packagePrice?.toString()??''),[unit,setUnit]=useState<Unit>(item?.packageUnit??'g'),[density,setDensity]=useState(item?.density?.toString()??'');
  return <EditorForm onCancel={onCancel} onSave={()=>onSave({id:item?.id??uid(),name:name.trim(),category,packageAmount:nullable(amount),packagePrice:nullable(price),packageUnit:unit,density:nullable(density)})}>
    <Field label="原料名称"><input autoFocus required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></Field>
    <Field label="原料分类"><CategoryCards label="原料分类" options={categories} value={category} onChange={setCategory}/></Field>
    <div className="form-grid"><Field label="采购价格（元）"><input type="number" min="0" step="any" placeholder="待补" value={price} onChange={e=>setPrice(e.target.value)}/></Field><Field label="包装净含量"><div className="quantity-input"><input type="number" min="0.001" step="any" placeholder="待补" value={amount} onChange={e=>setAmount(e.target.value)}/><UnitSelect value={unit} onChange={setUnit}/></div></Field></div>
    <details className="details"><summary>质量与体积换算</summary><Field label="每 mL 对应克数（g/mL）"><input type="number" min="0.00001" max="100" step="any" placeholder="仅在 g 与体积混用时填写" value={density} onChange={e=>setDensity(e.target.value)}/></Field></details>
  </EditorForm>;
}
export function RecipeEditor({recipe,onSave,onCancel,children}:{recipe?:Recipe;onSave:(item:Recipe)=>Promise<void>;onCancel:()=>void;children?:ReactNode}){
  const [name,setName]=useState(recipe?.name??''),[category,setCategory]=useState(recipe?.category??drinkTypes[1]),[cups,setCups]=useState(recipe?.cups??1),[notes,setNotes]=useState(recipe?displayNotes(recipe):'');
  return <EditorForm onCancel={onCancel} onSave={()=>onSave(recipe?{...recipe,name:name.trim(),category,notes}:{id:uid(),name:name.trim(),category,cups,notes,items:[],steps:[],trials:[]})}>
    <Field label="配方名称"><input autoFocus required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></Field>
    <div className="form-grid">
      <Field label="饮品类别"><CategoryPicker label="饮品类别" options={drinkTypes} value={category} onChange={setCategory}/></Field>
      {!recipe&&<Field label="制作杯数"><input type="number" min="1" max="10000" step="1" required value={cups} onChange={e=>setCups(Number(e.target.value))}/></Field>}
    </div>
    {children}
    <Field label="配方备注"><textarea rows={3} maxLength={10000} value={notes} onChange={e=>setNotes(e.target.value)}/></Field>
  </EditorForm>;
}
type Source = Ingredient | PreRecipe;
const sourceCategory = (item:Source) => 'category' in item ? item.category : '预制配方';
const sourceKey = (item:Source) => ('category' in item?'raw:':'base:')+item.id;

/** The library and both editors share the same item identity and purchase/yield details. */
export function MaterialSummary({item,library=[]}:{item:Source;library?:Ingredient[]}) {
  const category=sourceCategory(item);
  const ratio='parts' in item?brewMetrics(item,library).ratio:null;
  const detail='category' in item
    ? item.packagePrice===null?'采购资料待补':`${money(item.packagePrice)} / ${item.packageAmount===null?'—':number(item.packageAmount)} ${item.packageUnit}`
    : [ratio===null?'':`1:${number(ratio)}`,item.temperature===null?'':`${number(item.temperature)}°C`,item.minutes===null?'':`${number(item.minutes)} min`].filter(Boolean).join(' · ');
  return <><span className="material-icon"><MaterialIcon category={category} name={item.name} size={30}/></span>
    <span className="library-copy"><strong>{item.name}</strong>{category!==item.name&&<small>{category}</small>}<span className="material-detail">{detail}</span></span></>;
}

export function SourceCards<T extends Source>({items,current,onPick}:{items:T[];current?:T;onPick:(item:T)=>void}) {
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('全部');
  const groups=['全部',...new Set(items.map(sourceCategory))];
  const library=items.filter((i):i is T & Ingredient=>'category' in i);
  const shown=items.filter(item=>(filter==='全部'||sourceCategory(item)===filter)&&
    `${item.name} ${sourceCategory(item)} ${'method' in item?'茶底 '+item.method:''}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="source-picker">
    <input type="search" aria-label="搜索材料" placeholder="搜索名称或分类" value={query}
      onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
        if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();if(shown.length===1)onPick(shown[0]);}
      }}/>
    <div className="source-filters">{groups.map(group=><button key={group} type="button" aria-pressed={group===filter} onClick={()=>setFilter(group)}>
      {group!=='全部'&&<MaterialIcon category={group} size={17}/>}{group==='预制配方'?'茶底 / 预制':group}
    </button>)}</div>
    <div className={items.length<=2?'source-grid short-list':'source-grid'} key={filter+query}>
      {shown.map(item=><button className="library-main source-card" key={sourceKey(item)} type="button"
        aria-pressed={current===item} onClick={()=>onPick(item)}>
        <MaterialSummary item={item} library={library}/>{current===item&&<IconCircleCheckFilled size={18}/>}
      </button>)}
      {!shown.length&&<p role="status">未找到材料</p>}
    </div>
  </div>;
}

export function SourceDialog<T extends Source>({open,onClose,onAfterClose,items,current,onPick,children,title='选择原料或茶底'}:{
  onAfterClose?:()=>void;
  open:boolean;onClose:()=>void;items:T[];current?:T;onPick:(item:T)=>void;children?:ReactNode;title?:string;
}){
  return <Dialog.Root open={open} onOpenChange={value=>{if(!value)onClose();}}>
    <Dialog.Portal><Dialog.Overlay className="modal-overlay picker-overlay"/>
      <Dialog.Content className="modal-content picker-dialog" aria-describedby={undefined}
        onCloseAutoFocus={event=>{if(onAfterClose){event.preventDefault();onAfterClose();}}}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Close type="button" className="modal-close icon-button" aria-label="关闭选料">×</Dialog.Close>
        <SourceCards items={items} current={current} onPick={onPick}/>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function PartEditor({part,workspace,onSave,onCancel,onCreate}:{part?:Part;workspace:Workspace;onSave:(item:Part)=>Promise<void>;onCancel:()=>void;onCreate:()=>void}){
// 采购资料由原料库统一维护；这里只保存引用和用量。
  const items=[...workspace.preRecipes,...workspace.library];
  const [key,setKey]=useState(part?.preRecipeId?'base:'+part.preRecipeId:part?.ingredientId?'raw:'+part.ingredientId:'');
  const current=items.find(item=>sourceKey(item)===key);
  const [choosing,setChoosing]=useState(false);
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const [amount,setAmount]=useState(part?.amount.toString()??''),[unit,setUnit]=useState<Unit>(part?.unit??'mL');
  const quantity=useRef<HTMLInputElement>(null);
  async function submit(e:FormEvent){
    e.preventDefault();
    if(!current||choosing||saving)return;
    setSaving(true);setError('');
    try{
      await onSave({id:part?.id??uid(),...('category' in current?{ingredientId:current.id}:{preRecipeId:current.id}),amount:Number(amount),unit});
    }catch(reason){setError(reason instanceof Error?reason.message:'保存失败');}
    finally{setSaving(false);}
  }
  return <form className="part-draft" onSubmit={submit} onKeyDown={e=>{
    if(e.key==='Escape'&&!choosing&&!saving&&!e.nativeEvent.isComposing&&!e.defaultPrevented)onCancel();
  }}>
    <button type="button" className="draft-source" autoFocus={!part} disabled={saving} aria-haspopup="dialog" onClick={()=>items.length?setChoosing(true):onCreate()}>
      {current?<><MaterialIcon category={sourceCategory(current)} name={current.name}/><strong>{current.name}</strong></>:<span>{items.length?'选择原料或茶底':'新建原料'}</span>}
      <IconChevronDown size={16}/>
    </button>
    <SourceDialog open={choosing} onClose={()=>setChoosing(false)} items={items} current={current} onAfterClose={()=>{
      if(quantity.current?.disabled)quantity.current.closest('form')?.querySelector<HTMLButtonElement>('.draft-source')?.focus();
      else {quantity.current?.focus();quantity.current?.select();}
    }} onPick={item=>{
      if(current!==item)setUnit('category' in item?item.packageUnit:item.yieldUnit);
      setKey(sourceKey(item));setChoosing(false);
    }}/>
    <div className="quantity-input"><input ref={quantity} aria-label="用量" placeholder="用量" autoFocus={!!part} disabled={!current||saving} type="number" min="0.001" step="any" required value={amount} onChange={e=>setAmount(e.target.value)}/>{current&&<UnitSelect value={unit} onChange={setUnit}/>}</div>
    <div className="inline-actions">
      <button className="icon-button" type="button" disabled={saving} aria-label="取消选料" onClick={onCancel}><IconX size={17}/></button>
      <button className="icon-button" type="submit" disabled={!current||!amount||saving} aria-label="保存用量"><IconCheck size={18}/></button>
    </div>
    {error&&<p className="form-error" role="alert">{error}</p>}
  </form>;
}
export function StepFields({steps,setSteps}:{steps:Step[];setSteps:(steps:Step[])=>void}){
  const [text,setText]=useState('');
  function update(id:string,patch:Partial<Step>){setSteps(steps.map(step=>step.id===id?{...step,...patch}:step));}
  return <><details className="details"><summary>粘贴制作步骤</summary>
    <Field label="操作流程"><textarea rows={3} maxLength={10000} placeholder={'85℃ 泡茶 5 分钟\n加冰摇匀 15 秒'} value={text}
      ref={el=>el?.setCustomValidity(text.trim()?'请先识别并追加，或清空这段文字。':'')} onChange={e=>setText(e.target.value)}/></Field>
    <button type="button" className="text-button" disabled={!text.trim()} onClick={()=>{
      const parsed=parseSteps(text);
      const blank=steps.length===1&&!steps[0].text&&steps[0].minutes===null&&steps[0].temperature===null;
      if(parsed.length){setSteps(blank?parsed:[...steps,...parsed]);setText('');}
    }}>识别并追加</button>
  </details>
  {steps.map((step,index)=><div className="step-editor" key={step.id}>
    <div className="section-heading"><strong>步骤 {index+1}</strong><button type="button" className="icon-button danger" aria-label={`删除步骤${index+1}`} onClick={()=>setSteps(steps.filter(s=>s.id!==step.id))}><IconTrash size={18}/></button></div>
    <Field label="操作内容"><textarea rows={2} required maxLength={3000} value={step.text} onChange={e=>update(step.id,{text:e.target.value})}/></Field>
    <div className="form-grid"><Field label="时间（分钟）"><input type="number" min="0" step="any" value={step.minutes??''} onChange={e=>update(step.id,{minutes:nullable(e.target.value)})}/></Field><Field label="温度（°C）"><input type="number" min="0" max="300" step="any" value={step.temperature??''} onChange={e=>update(step.id,{temperature:nullable(e.target.value)})}/></Field></div>
  </div>)}
  <button className="add-row" type="button" onClick={()=>setSteps([...steps,{id:uid(),text:'',minutes:null,temperature:null}])}><IconPlus size={18}/>添加制作步骤</button></>;
}
export function TrialEditor({recipe,workspace,onSave,onCancel}:{recipe:Recipe;workspace:Workspace;onSave:(trial:Trial)=>Promise<void>;onCancel:()=>void}){
  const [date,setDate]=useState(new Date().toLocaleDateString('en-CA')),[score,setScore]=useState(4),[notes,setNotes]=useState(''),[changes,setChanges]=useState('');
  return <EditorForm onCancel={onCancel} onSave={()=>{const cost=calculate(recipe,workspace.library,workspace.preRecipes);return onSave({id:uid(),date,score,notes,changes,snapshot:snapshot(recipe,workspace.library,workspace.preRecipes),cost:cost.cost,complete:cost.complete});}}><div className="form-grid"><Field label="试做日期"><input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label="评分"><select value={score} onChange={e=>setScore(Number(e.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></Field></div><Field label="这次喝起来怎么样"><textarea autoFocus required rows={4} maxLength={10000} placeholder="茶香、甜度、口感" value={notes} onChange={e=>setNotes(e.target.value)}/></Field><Field label="下次改良"><textarea rows={3} maxLength={10000} placeholder="例如：糖浆减至 8 mL" value={changes} onChange={e=>setChanges(e.target.value)}/></Field></EditorForm>;
}
