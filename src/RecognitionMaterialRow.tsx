import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { IconChevronDown, IconTrash, IconX } from '@tabler/icons-react';
import type { Ingredient, UsageCounts } from './model';
import { Symbol } from './Symbol';
import { IngredientPicker } from './IngredientPicker';
import { importCategory, matchMaterial } from './domain/recipe-import';
import type { ImportMaterial } from './domain/recipe-import';

type Props={row:ImportMaterial;index:number;library:Ingredient[];usage:UsageCounts;expanded:boolean;disabled:boolean;onToggle:()=>void;onChange:(patch:Partial<ImportMaterial>)=>void;onDelete:()=>void};
const fallbackIcons={面粉:'flour',液体:'water',糖盐:'sugar',酵母:'yeast',黄油:'butter',其他配料:'bowl',调味粉料:'powder'};

/** 识别条目复用原料图标卡片选择；横向左滑删除，竖向滚动和编辑中的输入不触发删除。 */
export function RecognitionMaterialRow({row,index,library,usage,expanded,disabled,onToggle,onChange,onDelete}:Props) {
  const selected=library.find(item=>item.id===row.materialId),icon=selected?.icon??fallbackIcons[importCategory(row.name)];
  const category=selected?.category??(row.name.trim()?importCategory(row.name):undefined);
  const matchButton=useRef<HTMLButtonElement>(null);
  const gesture=useRef<{x:number;y:number;active:boolean;pointer:number}|null>(null);
  const suppressClick=useRef(false);
  const [offset,setOffset]=useState(0);
  function start(event:PointerEvent<HTMLDivElement>) {
    suppressClick.current=false;
    const target=event.target as Element;
    if(disabled||event.button!==0||target.closest('.recognition-match-picker')||((target.matches('input,textarea')||target.closest('[contenteditable=true]'))&&target===document.activeElement)) return;
    gesture.current={x:event.clientX,y:event.clientY,active:false,pointer:event.pointerId};
  }
  function move(event:PointerEvent<HTMLDivElement>) {
    const current=gesture.current;if(!current||current.pointer!==event.pointerId)return;
    const dx=event.clientX-current.x,dy=event.clientY-current.y;
    if(!current.active) {
      if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){gesture.current=null;return;}
      if(dx>=-10||Math.abs(dx)<Math.abs(dy)*1.4)return;
      current.active=true;suppressClick.current=true;event.currentTarget.setPointerCapture(event.pointerId);
    }
    event.preventDefault();setOffset(Math.max(-120,Math.min(0,dx)));
  }
  function finish(event:PointerEvent<HTMLDivElement>,cancelled=false) {
    const current=gesture.current;gesture.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    const remove=!cancelled&&current?.active&&event.clientX-current.x<=-72&&Math.abs(event.clientY-current.y)<44;
    setOffset(0);
    if(remove)onDelete();
    setTimeout(()=>{suppressClick.current=false;},0);
  }
  function choose(materialId:string) {onChange({materialId});onToggle();matchButton.current?.focus({preventScroll:true});}
  return <div className="recognition-swipe" data-row-key={row.key} role="group" tabIndex={disabled?-1:0} aria-label={`识别条目 ${index+1}：${row.name}`} aria-keyshortcuts="Delete" onKeyDown={event=>{if(!disabled&&event.target===event.currentTarget&&event.key==='Delete'){event.preventDefault();onDelete();}}} onPointerDown={start} onPointerMove={move} onPointerUp={event=>finish(event)} onPointerCancel={event=>finish(event,true)} onClickCapture={event=>{if(suppressClick.current){event.preventDefault();event.stopPropagation();}}}>
    <span className="recognition-delete-tray" aria-hidden="true"><IconTrash size={23}/>删除</span>
    <div className={`recognition-row ${row.included?'':'excluded'} ${offset?'is-swiping':''}`} style={{transform:offset?`translateX(${offset}px)`:undefined}}>
      <label className="recognition-include"><input aria-label={`保留原料 ${index+1}`} type="checkbox" disabled={disabled} checked={row.included} onChange={event=>onChange({included:event.target.checked})}/></label>
      <label className="stacked-field">原料 {index+1}<input aria-label={`识别原料 ${index+1}`} value={row.name} maxLength={32} required={row.included} disabled={disabled||!row.included} onChange={event=>onChange({name:event.target.value,materialId:matchMaterial(event.target.value,library)})}/><small>{row.originalAmount}</small></label>
      <label className="stacked-field">用量（g）<input aria-label={`识别用量 ${index+1}`} type="number" min="0.001" max="1000000000" step="any" value={row.grams??''} placeholder="待补用量" disabled={disabled||!row.included} onChange={event=>onChange({grams:event.target.value===''?null:event.target.valueAsNumber})}/></label>
      <div className="stacked-field recognition-match-field"><span>原料库对应</span><button ref={matchButton} type="button" className="recognition-match-button" aria-label={`对应原料 ${index+1}`} aria-expanded={expanded} aria-controls={`match-${row.key}`} disabled={disabled||!row.included} onClick={onToggle}><Symbol name={icon} size={25}/><span><b title={selected?.name}>{selected?.name??'新原料'}</b><small>{selected?'点击更换':'默认不计成本'}</small></span><IconChevronDown size={17}/></button></div>
      {expanded?<div className="recognition-match-picker" id={`match-${row.key}`} role="region" aria-label={`原料 ${index+1} 的对应材料`}><div className="recognition-match-heading"><h3>选择对应原料</h3><button type="button" className="text-button" aria-label="收起对应材料" onClick={()=>{onToggle();matchButton.current?.focus({preventScroll:true});}}><IconX size={20}/></button></div><button type="button" className="recognition-new-match" onClick={()=>choose('')}><Symbol name={fallbackIcons[importCategory(row.name)]} size={24}/><span>使用新原料<small>默认不计成本</small></span></button><IngredientPicker key={category??'all'} library={library} usage={usage} initialCategory={category} selectedIds={row.materialId?[row.materialId]:[]} onSelect={item=>choose(item.id)}/></div>:null}
    </div>
  </div>;
}
