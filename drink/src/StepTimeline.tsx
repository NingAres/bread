import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { IconCheck, IconGripVertical, IconPencil, IconPlus } from '@tabler/icons-react';
import { parseSteps } from './domain/recognition';
import { SwipeRow, useInlineForm, type RowActions } from './RowActions';
import { number, type Step } from './model';

export function StepContent({step}:{step:Step}){
  return <>
    <p>{step.text}</p>
    {(step.temperature!==null||step.minutes!==null)&&<div className="method-metrics">
      {step.temperature!==null&&<b>{number(step.temperature)}<small>°C</small></b>}
      {step.minutes!==null&&<b>{number(step.minutes)}<small>min</small></b>}
    </div>}
  </>;
}

type Hold = {
  pointer:number; startY:number; from:number; to:number;
  bounds:DOMRect[]; scroll:number;
};

/** Keep the persisted order untouched until release. Measure each row since text may wrap. */
export function StepTimeline({steps,onChange,row,recipeId}:{
  row:RowActions;recipeId:string;
  steps:Step[]; onChange:(steps:Step[])=>Promise<void>;
}){
  const [draft,setDraft]=useState<Step|null>(null);
  const [pasted,setPasted]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const adding=draft&&!steps.some(s=>s.id===draft.id);
  function edit(step?:Step){
    setError('');setPasted(false);setParsed([]);
    setDraft(step??{id:crypto.randomUUID(),text:'',minutes:null,temperature:null});
  }
  async function save(next:Step[]){
    if(busy)return;
    setBusy(true);setError('');
    try{
      await onChange(next);
      setDraft(null);
    }
    catch(e){setError(e instanceof Error?e.message:'保存失败');}
    finally{setBusy(false);}
  }
  function cancelDraft(){setDraft(null);setError('');}
  const form=useInlineForm(cancelDraft,!!draft&&!busy);
  const [parsed,setParsed]=useState<Step[]>([]);
  function editor(step:Step){
    return <form ref={form} className="inline-step" onKeyDown={e=>{
      if(e.key==='Escape'&&!busy)cancelDraft();
      if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.nativeEvent.isComposing)e.preventDefault();
    }} onSubmit={e=>{
      e.preventDefault();
      if(!step.text.trim()){setError('请填写操作内容');return;}
      const value={...step,text:step.text.trim()};
      void save(adding?[...steps,value,...parsed]:steps.map(s=>s.id===step.id?value:s));
    }}>
      <textarea autoFocus required rows={2} aria-label="操作内容" maxLength={3000} placeholder="这一步做什么？"
        value={step.text} onPaste={()=>setPasted(true)} onChange={e=>{if(!e.target.value)setPasted(false);setDraft({...step,text:e.target.value});}}/>
      <div className="inline-metrics">
        <label><input type="number" aria-label="温度" placeholder="温度" min="0" max="300" step="any" value={step.temperature??''}
          onChange={e=>setDraft({...step,temperature:e.target.value===''?null:e.target.valueAsNumber})}/>°C</label>
        <label><input type="number" aria-label="时间（分钟）" placeholder="时间" min="0" step="any" value={step.minutes??''}
          onChange={e=>setDraft({...step,minutes:e.target.value===''?null:e.target.valueAsNumber})}/>min</label>
      </div>
      <div className="inline-actions">
        <button className="icon-button save-tick" type="submit" aria-label="保存步骤" disabled={busy}><IconCheck size={17}/></button>
      </div>
      {adding&&(pasted||step.text.includes('\n'))&&step.text.trim()&&step.temperature===null&&step.minutes===null&&
        <button type="button" className="text-button parse-inline" disabled={busy} onClick={()=>{
          const parsed=parseSteps(step.text);
          if(parsed.length){setDraft({...parsed[0],id:step.id});setParsed(parsed.slice(1));setPasted(false);}else setError('未识别到步骤');
        }}>识别步骤</button>}
      {parsed.map(p=><span className="parse-inline" key={p.id}>{p.text}</span>)}
    </form>;
  }
  const hold=useRef<Hold|null>(null);
  const list=useRef<HTMLOListElement>(null);
  const [drag,setDrag]=useState<{from:number;to:number;dy:number;height:number}|null>(null);
  const rows=steps;
  useEffect(()=>{
    function cancel(){hold.current=null;setDrag(null);}
    function escape(e:KeyboardEvent){if(e.key==='Escape')cancel();}
    window.addEventListener('blur',cancel);
    window.addEventListener('keydown',escape);
    return ()=>{
      hold.current=null;
      window.removeEventListener('blur',cancel);
      window.removeEventListener('keydown',escape);
    };
  },[]);

  function move(from:number,to:number){
    if(from===to||to<0||to>=rows.length)return;
    const next=rows.slice();
    next.splice(to,0,...next.splice(from,1));
    void save(next);
  }
  function start(e:PointerEvent<HTMLLIElement>,from:number){
    if(draft||busy||!e.isPrimary||e.button!==0||rows.length<2||hold.current||!(e.target as Element).closest('.step-grip,.method-index'))return;
    const node=e.currentTarget;
    const h:Hold={pointer:e.pointerId,startY:e.clientY,from,to:from,
      bounds:Array.from(list.current!.children,el=>el.getBoundingClientRect()),scroll:window.scrollY};
    node.setPointerCapture(h.pointer);
    setDrag({from,to:from,dy:0,height:h.bounds[from].height});
    hold.current=h;
  }
  function track(e:PointerEvent<HTMLLIElement>){
    const h=hold.current;
    if(!h||e.pointerId!==h.pointer)return;
    const dy=e.clientY-h.startY+window.scrollY-h.scroll;
    const y=e.clientY+window.scrollY-h.scroll;
    h.to=h.from;
    h.bounds.forEach((r,i)=>{
      if(i<h.from&&y<=r.top+r.height*.58)h.to=Math.min(h.to,i);
      if(i>h.from&&y>=r.top+r.height*.42)h.to=i;
    });
    setDrag({from:h.from,to:h.to,dy,height:h.bounds[h.from].height});
  }
  function finish(e:PointerEvent<HTMLLIElement>,commit:boolean){
    const h=hold.current;
    if(!h||h.pointer!==e.pointerId)return;
    hold.current=null;
    setDrag(null);
    if(commit)move(h.from,h.to);
  }
  function offset(index:number){
    if(!drag)return 0;
    if(index===drag.from)return drag.dy;
    if(index>drag.from&&index<=drag.to)return -drag.height;
    if(index<drag.from&&index>=drag.to)return drag.height;
    return 0;
  }
  return <section className="method-panel">
    <h2>制作方法</h2>
    <ol className="method-list" ref={list}>
      {rows.map((step,index)=>draft?.id===step.id?<li key={step.id}><span className="method-index">{index+1}</span>{editor(draft)}</li>:<li key={step.id} className={drag?.from===index?'moving':''}
        style={drag?{transform:`translateY(${offset(index)}px)`}:undefined}
        onPointerDown={e=>start(e,index)} onPointerMove={track} onPointerUp={e=>finish(e,true)}
        onPointerCancel={e=>finish(e,false)} onLostPointerCapture={e=>finish(e,false)}
        >
        <span className="method-index">{index+1}</span>
        <SwipeRow name={`步骤 ${index+1}`} action={row({collection:'steps',recipeId,id:step.id})}>
        <div className="method-card">
          <span className="step-grip" tabIndex={0} role="button" aria-label={`调整步骤 ${index+1} 顺序`} title="拖动排序" onKeyDown={e=>{
            if(!busy&&!draft&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();move(index,index+(e.key==='ArrowUp'?-1:1));}
          }}><IconGripVertical size={17}/></span>
          <StepContent step={step}/>
          <button className="icon-button step-more" disabled={busy} aria-label={`编辑步骤 ${index+1}`} onClick={()=>edit(step)}><IconPencil size={17}/></button>
        </div>
        </SwipeRow>
      </li>)}
      {adding&&<li key={draft.id}><span className="method-index">{steps.length+1}</span>{editor(draft)}</li>}
    </ol>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {!adding&&<button className="append-step" disabled={busy} onClick={()=>edit()}><IconPlus size={18}/>添加步骤</button>}
  </section>;
}
