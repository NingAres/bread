import { useState } from 'react';
import { IconCheck, IconLeaf } from '@tabler/icons-react';
import { useInlineForm } from './RowActions';
import { brewMetrics, number, setTeaRatio } from './model';
import type { Ingredient, PreRecipe } from './model';

type Props={
  base?:PreRecipe;
  library:Ingredient[];
  onSave:(base:PreRecipe,additions:Ingredient[])=>Promise<void>;
  onCancel?:()=>void;
};

/** 新茶底用一份茶叶和对应水量表达比例，不需要先建一批实际产量。 */
function teaDefinition(name:string,library:Ingredient[],ratio:number,existing?:PreRecipe){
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
    const leaf=library.find(i=>i.category==='茶叶'&&[name,teaName,teaName+'茶'].includes(i.name));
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
  const form=useInlineForm(()=>onCancel?.(),!busy);
  return <form ref={form} className="tea-card tea-edit" onKeyDown={e=>{
    if(e.key==='Escape'&&!busy)onCancel?.();
    if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.nativeEvent.isComposing)e.preventDefault();
  }}
    onSubmit={async e=>{
      e.preventDefault();
      if(busy)return;
      const values=new FormData(e.currentTarget);
      const name=base?.name??String(values.get('name')).trim();
      const value=Number(values.get('ratio'));
      const temperature=values.get('temperature')===''?null:Number(values.get('temperature'));
      const minutes=values.get('minutes')===''?null:Number(values.get('minutes'));
      setBusy(true);
      try{
        if(!name)throw new Error('请填写茶底名称');
        const next=base&&(!value||value===ratio)?{base,additions:[]}:teaDefinition(name,library,value,base);
        await onSave({...next.base,temperature,minutes},next.additions);
        onCancel?.();
      }catch(err){setError(err instanceof Error?err.message:'保存失败');}
      finally{setBusy(false);}
    }}>
    <div className="tea-title"><IconLeaf size={22}/>
      {base?<span>{base.name}</span>:<input name="name" aria-label="茶底名称" placeholder="茶底名称" required maxLength={80} autoFocus/>}
      <button className="icon-button save-tick" aria-label="保存茶底" disabled={busy}><IconCheck size={17}/></button>
    </div>
    <div className="tea-stats">
      <label><b>1:<input name="ratio" aria-label="茶水比" autoFocus={!!base} required={!base||ratio!==null} type="number" min="0.001" step="any" defaultValue={ratio??''}/></b>茶水比</label>
      <label><b><input name="temperature" aria-label="温度" type="number" min="0" max="150" step="any" defaultValue={base?.temperature??''}/><small>°C</small></b>温度</label>
      <label><b><input name="minutes" aria-label="泡制时长" type="number" min="0" max="100000" step="any" defaultValue={base?.minutes??''}/><small>min</small></b>泡制时长</label>
    </div>
    {error&&<p role="alert" className="form-error">{error}</p>}
  </form>;
}
