import { useEffect, useId, useRef, useState } from 'react';
import { IconCheck, IconChevronDown, IconLeaf, IconPencil } from '@tabler/icons-react';
import { MaterialSummary } from './Editors';
import { useInlineForm } from './RowActions';
import { brewMetrics, convert, number, setTeaRatio } from './model';
import type { Ingredient, PreRecipe } from './model';

type Props={
  base?:PreRecipe;
  library:Ingredient[];
  onSave:(base:PreRecipe,additions:Ingredient[])=>Promise<void>;
  onCancel?:()=>void;
};

/** 新茶底用一份茶叶和对应水量表达比例，不需要先建一批实际产量。 */
function teaDefinition(name:string,library:Ingredient[],ratio:number,existing?:PreRecipe,selected?:Ingredient){
  const additions:Ingredient[]=[];
  const teaName=name.replace(/茶底$/,'').trim();
  function source(category:Ingredient['category'],label:string,unit:Ingredient['packageUnit']){
    const existing=library.find(i=>i.category===category&&i.name===label);
    if(existing)return existing.id;
    const id=crypto.randomUUID();
    additions.push({id,name:label,category,packageUnit:unit,packagePrice:null,packageAmount:null,density:null});
    return id;
  }
  const parts=existing?.parts.slice()??[];
  const has=(category:Ingredient['category'])=>parts.some(p=>library.some(i=>i.id===p.ingredientId&&i.category===category));
  if(!has('茶叶')){
    const leaf=selected??library.find(i=>i.category==='茶叶'&&[name,teaName,teaName+'茶'].includes(i.name));
    const ingredientId=leaf?.id??source('茶叶',teaName&&teaName!==name?teaName:name.slice(0,76)+'（茶叶）','g');
    parts.push({ingredientId,amount:1,unit:'g'});
  }
  if(!has('水与冰')){
    const ingredientId=library.find(i=>i.category==='水与冰'&&/^(饮用水|水|纯净水)$/.test(i.name))?.id??source('水与冰','饮用水','mL');
    parts.push({ingredientId,amount:ratio,unit:'mL'});
  }
  const base:PreRecipe=existing?{...existing,parts}:{id:crypto.randomUUID(),name,method:'其他',minutes:null,temperature:null,
    parts,yieldAmount:null,yieldUnit:'mL',density:null,notes:''};
  return {base:setTeaRatio(base,[...library,...additions],ratio),additions};
}

export function BrewPanel(props:Props){
  const {base,library}=props;
  const [editing,setEditing]=useState(false);
  const ratio=base?brewMetrics(base,library).ratio:null;
  if(!base||editing)return <BrewFields {...props} ratio={ratio} onCancel={()=>{setEditing(false);props.onCancel?.();}}/>;
  return <button type="button" className="tea-card" aria-label={`编辑茶底${base.name}`} onClick={()=>setEditing(true)}>
    <TeaContent base={base} library={library}/>
  </button>;
}

export function TeaContent({base,library}:{base:PreRecipe;library:Ingredient[]}){
  const {ratio}=brewMetrics(base,library);
  return <>
    <span className="tea-title"><IconLeaf size={22}/><span title={base.name}>{base.name}</span></span>
    <span className="tea-stats">
      <span><b>{ratio===null?'—':`1:${number(ratio)}`}</b>茶水比</span>
      <span><b>{base.temperature===null?'—':<>{number(base.temperature)}<small>°C</small></>}</b>温度</span>
      <span><b>{base.minutes===null?'—':<>{number(base.minutes)}<small>min</small></>}</b>泡制时长</span>
    </span>
  </>;
}

function BrewFields({base,library,ratio,onSave,onCancel}:Props&{ratio:number|null}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const teas=library.filter(i=>i.category==='茶叶');
  const [name,setName]=useState(base?.name??'');
  const [parts,setParts]=useState(()=>base?.parts??[]);
  const [selected,setSelected]=useState<string>();
  const [manual,setManual]=useState(!base&&!teas.length);
  const menu=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const menuId=useId();
  const [index,setIndex]=useState(0);
  const leaves=parts.flatMap(p=>teas.filter(i=>i.id===p.ingredientId));
  const current=leaves[index]??teas.find(t=>t.id===selected);
  const form=useInlineForm(()=>onCancel?.(),!busy);
  useEffect(()=>{
    const panel=menu.current!;
    function hide(){if(panel.matches(':popover-open'))panel.hidePopover();}
    window.addEventListener('scroll',hide);
    window.addEventListener('resize',hide);
    return ()=>{hide();window.removeEventListener('scroll',hide);window.removeEventListener('resize',hide);};
  },[]);
  function toggleMenu(){
    const panel=menu.current!,button=trigger.current!;
    if(panel.matches(':popover-open')){panel.hidePopover();return;}
    const rect=button.getBoundingClientRect();
    const below=window.innerHeight-rect.bottom-14,above=rect.top-14;
    const up=below<240&&above>below;
    panel.style.width=`${Math.max(rect.width,235)}px`;
    panel.style.maxHeight=`${Math.min(340,up?above:below)}px`;
    panel.showPopover();
    panel.style.left=`${Math.max(8,Math.min(rect.left,window.innerWidth-panel.offsetWidth-8))}px`;
    panel.style.top=`${up?rect.top-panel.offsetHeight-6:rect.bottom+6}px`;
    panel.querySelector<HTMLButtonElement>('.source-card[aria-pressed=true],.source-card:first-child')?.focus({preventScroll:true});
  }
  function pick(tea:Ingredient){
    if(current&&leaves.length){
      setParts(parts.map(p=>{
        if(p.ingredientId!==current.id||tea.id===current.id)return p;
        // Preserve the original mass even if the new leaf has a different density.
        const grams=convert(p.amount,p.unit,'g',current.density);
        return grams===null?{...p,ingredientId:tea.id}:{ingredientId:tea.id,amount:grams,unit:'g'};
      }));
    }else{
      setSelected(tea.id);
    }
    const label=leaves.length>1?leaves.map((t,i)=>i===index?tea.name:t.name).join('、'):tea.name;
    setName(label.endsWith('茶底')?label:`${label.slice(0,78)}茶底`);
    setManual(false);setError('');
    menu.current?.hidePopover();
    trigger.current?.focus({preventScroll:true});
  }
  return <form ref={form} className="tea-card tea-edit" onKeyDown={e=>{
    if(menu.current?.matches(':popover-open')||e.nativeEvent.isComposing)return;
    if(e.key==='Escape'&&!busy)onCancel?.();
    if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.nativeEvent.isComposing)e.preventDefault();
  }}
    onSubmit={async e=>{
      e.preventDefault();
      if(busy)return;
      const values=new FormData(e.currentTarget);
      const value=Number(values.get('ratio'));
      const temperature=values.get('temperature')===''?null:Number(values.get('temperature'));
      const minutes=values.get('minutes')===''?null:Number(values.get('minutes'));
      setBusy(true);
      try{
        if(!name.trim())throw new Error('请填写茶底名称');
        const draft=base?{...base,name,parts}:undefined;
        const next=draft&&!selected&&(!value||value===ratio)?{base:draft,additions:[]}
          :teaDefinition(name.trim(),library,value,draft,teas.find(t=>t.id===selected));
        await onSave({...next.base,temperature,minutes},next.additions);
        onCancel?.();
      }catch(err){setError(err instanceof Error?err.message:'保存失败');}
      finally{setBusy(false);}
    }}>
    <div className="tea-title"><IconLeaf size={22}/>
      {manual&&<input name="name" aria-label="茶底名称" value={name} onChange={e=>setName(e.target.value)} placeholder="茶底名称" required maxLength={80} autoFocus/>}
      {(!manual||!!teas.length)&&<button type="button" className={manual?'icon-button':'tea-source'} ref={trigger}
        aria-label={`选择茶叶${name?'：'+name:''}`} popoverTarget={menuId} disabled={busy} onClick={e=>{e.preventDefault();toggleMenu();}}>
        {!manual&&<span>{name||'选择茶叶'}</span>}<IconChevronDown size={17}/>
      </button>}
      <button className="icon-button save-tick" aria-label="保存茶底" disabled={busy}><IconCheck size={17}/></button>
    </div>
    <div className="tea-options" id={menuId} popover="auto" ref={menu} role="group" aria-label="茶叶">
      {leaves.length>1&&<div className="source-filters">{leaves.map((tea,i)=>
        <button type="button" key={tea.id} aria-pressed={index===i} onClick={()=>setIndex(i)}>{tea.name}</button>)}</div>}
      {teas.filter(t=>t===current||!leaves.includes(t)).map(tea=>
        <button type="button" className="library-main source-card" key={tea.id} aria-pressed={tea===current} onClick={()=>pick(tea)}>
          <MaterialSummary item={tea}/>{tea===current&&<IconCheck size={17}/>}
        </button>)}
      {!base&&!manual&&<button type="button" className="text-button" onClick={()=>{
        menu.current?.hidePopover();setManual(true);setSelected(undefined);setName('');
      }}><IconPencil size={16}/>手动填写茶底名称</button>}
      {!teas.length&&<p>请先在原料库添加茶叶。</p>}
    </div>
    <div className="tea-stats">
      <label><b>1:<input name="ratio" aria-label="茶水比" autoFocus={!!base} required={!base||ratio!==null||!!selected} type="number" min="0.001" step="any" defaultValue={ratio??''}/></b>茶水比</label>
      <label><b><input name="temperature" aria-label="温度" type="number" min="0" max="150" step="any" defaultValue={base?.temperature??''}/><small>°C</small></b>温度</label>
      <label><b><input name="minutes" aria-label="泡制时长" type="number" min="0" max="100000" step="any" defaultValue={base?.minutes??''}/><small>min</small></b>泡制时长</label>
    </div>
    {error&&<p role="alert" className="form-error">{error}</p>}
  </form>;
}
