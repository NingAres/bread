import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { IconArrowDown, IconArrowUp, IconDots, IconGripVertical, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { number, type Step } from './model';

type Hold = {
  timer:number; pointer:number; startY:number; from:number; to:number;
  active:boolean; bounds:DOMRect[]; scroll:number;
};

/** Keep the persisted order untouched until release. Measure each row since text may wrap. */
export function StepTimeline({steps,onEdit,onChange}:{
  steps:Step[]; onEdit:(id?:string)=>void; onChange:(steps:Step[])=>void;
}){
  const hold=useRef<Hold|null>(null);
  const list=useRef<HTMLOListElement>(null);
  const menu=useRef<HTMLDivElement>(null);
  const [selected,setSelected]=useState(0);
  const [confirm,setConfirm]=useState(false);
  const [drag,setDrag]=useState<{from:number;to:number;dy:number;height:number}|null>(null);
  const rows=steps;
  useEffect(()=>{
    const node=list.current!;
    // Normal swipes still scroll; only a completed hold owns the touch gesture.
    function preventScroll(e:TouchEvent){if(hold.current?.active&&e.cancelable)e.preventDefault();}
    function cancel(){window.clearTimeout(hold.current?.timer);hold.current=null;setDrag(null);}
    function escape(e:KeyboardEvent){if(e.key==='Escape')cancel();}
    node.addEventListener('touchmove',preventScroll,{passive:false});
    window.addEventListener('blur',cancel);
    window.addEventListener('keydown',escape);
    return ()=>{
      window.clearTimeout(hold.current?.timer);
      node.removeEventListener('touchmove',preventScroll);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('keydown',escape);
    };
  },[]);

  function move(from:number,to:number){
    if(from===to||to<0||to>=rows.length)return;
    const next=rows.slice();
    next.splice(to,0,...next.splice(from,1));
    onChange(next);
  }
  function start(e:PointerEvent<HTMLLIElement>,from:number){
    if(!e.isPrimary||e.button!==0||rows.length<2||hold.current||(e.target as Element).closest('button'))return;
    const node=e.currentTarget;
    const h:Hold={pointer:e.pointerId,startY:e.clientY,from,to:from,active:false,timer:0,
      bounds:Array.from(list.current!.children,el=>el.getBoundingClientRect()),scroll:window.scrollY};
    node.setPointerCapture(h.pointer);
    h.timer=window.setTimeout(()=>{
      h.active=true;
      setDrag({from,to:from,dy:0,height:h.bounds[from].height});
    },320);
    hold.current=h;
  }
  function track(e:PointerEvent<HTMLLIElement>){
    const h=hold.current;
    if(!h||e.pointerId!==h.pointer)return;
    const dy=e.clientY-h.startY+window.scrollY-h.scroll;
    if(!h.active){
      if(Math.abs(dy)>7)finish(e,false);
      return;
    }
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
    window.clearTimeout(h.timer);
    hold.current=null;
    setDrag(null);
    if(commit&&h.active)move(h.from,h.to);
  }
  function offset(index:number){
    if(!drag)return 0;
    if(index===drag.from)return drag.dy;
    if(index>drag.from&&index<=drag.to)return -drag.height;
    if(index<drag.from&&index>=drag.to)return drag.height;
    return 0;
  }
  function show(index:number,x:number,y:number){
    if(hold.current?.active)return;
    setConfirm(false);setSelected(index);
    const panel=menu.current!;
    panel.style.left=`${Math.max(8,Math.min(innerWidth-168,x))}px`;
    panel.style.top=`${Math.max(8,Math.min(innerHeight-202,y))}px`;
    panel.showPopover();
    panel.querySelector('button')?.focus();
  }
  function close(){menu.current?.hidePopover();}
  return <section className="method-panel">
    <h2>制作方法</h2>
    <ol className="method-list" ref={list}>
      {rows.map((step,index)=><li key={step.id} className={drag?.from===index?'moving':''}
        style={drag?{transform:`translateY(${offset(index)}px)`}:undefined}
        onPointerDown={e=>start(e,index)} onPointerMove={track} onPointerUp={e=>finish(e,true)}
        onPointerCancel={e=>finish(e,false)} onLostPointerCapture={e=>finish(e,false)}
        onContextMenu={e=>{e.preventDefault();if(!hold.current)show(index,e.clientX,e.clientY);}}>
        <span className="method-index">{index+1}</span>
        <div className="method-card">
          <span className="step-grip" title="长按拖动排序"><IconGripVertical size={17}/></span>
          <p>{step.text}</p>
          {(step.temperature!==null||step.minutes!==null)&&<div className="method-metrics">
            {step.temperature!==null&&<b>{number(step.temperature)}<small>°C</small></b>}
            {step.minutes!==null&&<b>{number(step.minutes)}<small>min</small></b>}
          </div>}
          <button className="icon-button step-more" aria-label={`步骤 ${index+1} 操作`} title="编辑或排序"
            onClick={e=>{const r=e.currentTarget.getBoundingClientRect();show(index,r.right-160,r.bottom);}}><IconDots size={19}/></button>
        </div>
      </li>)}
    </ol>
    <button className="append-step" onClick={()=>onEdit()}><IconPlus size={18}/>添加步骤</button>
    <div ref={menu} popover="auto" className="method-menu">
      <button onClick={()=>{close();onEdit(rows[selected].id);}}><IconPencil size={16}/>编辑步骤</button>
      <button disabled={selected===0} onClick={()=>{close();move(selected,selected-1);}}><IconArrowUp size={16}/>上移</button>
      <button disabled={selected>=rows.length-1} onClick={()=>{close();move(selected,selected+1);}}><IconArrowDown size={16}/>下移</button>
      <button className="danger" onClick={()=>{
        if(!confirm){setConfirm(true);return;}
        close();onChange(rows.filter((_,index)=>index!==selected));
      }}><IconTrash size={16}/>{confirm?'确认删除':'删除步骤'}</button>
    </div>
  </section>;
}
