import { useEffect, useId, useRef, useState } from 'react';
import { IconCircleCheckFilled } from '@tabler/icons-react';
import { MaterialIcon } from './MaterialIcon';
import type { Category, DrinkType } from './model';
import './category-picker.css';

type Choice=Category|DrinkType|'茶底'|'全部';
type Props<T extends Choice> = {
  name?:string;
  options:readonly T[]; value:T; label:string; onChange:(value:T)=>void; onPick?:(value:T)=>void;
};

/** 同一组卡片既可直接展示，也可收进紧凑的下拉面板。 */
export function CategoryCards<T extends Choice>({options,value,label,onChange,onPick}:Props<T>){
  const columns=options.length===6?3:4;
  const filter=options[0]==='全部'&&!onPick;
  return <div className={filter?'category-picker category-filter':'category-picker'} role="radiogroup" aria-label={label} style={filter?undefined:{gridTemplateColumns:`repeat(${columns},minmax(0,1fr))`}}>
    {options.map((category,index)=><button key={category} type="button" role="radio" aria-checked={value===category}
      tabIndex={value===category?0:-1} className={value===category?'selected':''} onClick={()=> (onPick??onChange)(category)}
      onKeyDown={event=>{
        const stride=filter?getComputedStyle(event.currentTarget.parentElement!).gridTemplateColumns.split(' ').length:columns;
        const delta=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:event.key==='ArrowDown'?stride:event.key==='ArrowUp'?-stride:0;
        if(!delta&&event.key!=='Home'&&event.key!=='End')return;
        event.preventDefault();
        const next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+delta+options.length)%options.length;
        event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
        onChange(options[next]);
      }}>
      <MaterialIcon category={category} size={filter?21:26}/><span>{category}</span>
      {!filter&&value===category&&<IconCircleCheckFilled className="category-check" size={16} aria-hidden="true"/>}
    </button>)}
  </div>;
}

/** 顶层弹出避免被可滚动的表单裁切；关闭后焦点回到原行。 */
export function CategoryPicker<T extends Choice>(props:Props<T>){
  const id=useId(),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{
    if(!expanded)return;
    const el=panel.current!;
    // Radix 在 document 捕获 Escape；先只收起最上层的分类列表。
    function escape(event:KeyboardEvent){
      if(event.key!=='Escape'||!el.matches(':popover-open'))return;
      event.preventDefault();event.stopPropagation();
      el.hidePopover();trigger.current?.focus({preventScroll:true});
    }
    function close(){if(el.matches(':popover-open'))el.hidePopover();}
    const dialog=el.closest('[role="dialog"],.sidebar');
    window.addEventListener('keydown',escape,true);
    window.addEventListener('resize',close);
    dialog?.addEventListener('scroll',close);
    return ()=>{
      window.removeEventListener('keydown',escape,true);
      window.removeEventListener('resize',close);
      dialog?.removeEventListener('scroll',close);
    };
  },[expanded]);
  function open(){
    const el=panel.current!,button=trigger.current!;
    if(el.matches(':popover-open')){el.hidePopover();return;}
    const rect=button.getBoundingClientRect();
    el.showPopover();
    const left=Math.max(10,Math.min(rect.left,window.innerWidth-el.offsetWidth-10));
    const top=rect.bottom+el.offsetHeight+16>window.innerHeight?rect.top-el.offsetHeight-6:rect.bottom+6;
    el.style.left=`${left}px`;
    el.style.top=`${Math.max(8,Math.min(top,window.innerHeight-el.offsetHeight-8))}px`;
    el.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus({preventScroll:true});
  }
  return <>
    <button type="button" className="category-trigger" ref={trigger} aria-label={`${props.label}：${props.value}`}
      aria-controls={id} aria-expanded={expanded} popoverTarget={id} onClick={e=>{e.preventDefault();open();}}>
      <MaterialIcon name={props.name} category={props.value} size={21}/><span>{props.value}</span>
    </button>
    <div id={id} popover="auto" ref={panel} className="category-popover"
      onToggle={e=>setExpanded(e.currentTarget.matches(':popover-open'))}
      onBlur={e=>{if(e.relatedTarget&&e.relatedTarget!==trigger.current&&!e.currentTarget.contains(e.relatedTarget))e.currentTarget.hidePopover();}}>
      <CategoryCards {...props} onPick={value=>{
        props.onChange(value);panel.current?.hidePopover();trigger.current?.focus({preventScroll:true});
      }}/>
    </div>
  </>;
}
