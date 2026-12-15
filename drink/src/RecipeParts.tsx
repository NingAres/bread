import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconPencil, IconPlus, IconX } from '@tabler/icons-react';
import { PartEditor } from './Editors';
import { removeRow } from './removeRow';
import { MaterialIcon } from './MaterialIcon';
import { calculate, number, type Part, type Recipe } from './model';
import type { Workspace } from './domain/workspace';
import './recipe-parts.css';

const confirmMs=4000;

export function RecipeParts({recipe,workspace,onCreate,onUpdate}:{
  recipe:Recipe;
  workspace:Workspace;
  onCreate:()=>void;
  onUpdate:(change:(items:Part[])=>Part[])=>Promise<void>;
}){
  const [draft,setDraft]=useState<{part?:Part}|null>(null);
  const [armed,setArmed]=useState<{id:string;until:number}|null>(null);
  const [removing,setRemoving]=useState('');
  const [error,setError]=useState('');
  const plus=useRef<HTMLButtonElement>(null);
  const {rows}=calculate(recipe,workspace.library,workspace.preRecipes);

  // A confirmation belongs to one row, never to its position or another recipe.
  useEffect(()=>{
    if(!armed)return;
    const cancel=()=>setArmed(null);
    const timer=window.setTimeout(cancel,Math.max(0,armed.until-Date.now()));
    window.addEventListener('blur',cancel);
    return ()=>{window.clearTimeout(timer);window.removeEventListener('blur',cancel);};
  },[armed]);

  async function remove(id:string,row:Element|null){
    if(removing)return;
    setError('');
    if(armed?.id!==id||Date.now()>=armed.until){
      setArmed({id,until:Date.now()+confirmMs});
      return;
    }
    setArmed(null);setRemoving(id);
    try{await removeRow(row,()=>onUpdate(items=>items.filter(item=>item.id!==id)));}
    catch(reason){setError(reason instanceof Error?reason.message:'删除失败');}
    finally{setRemoving('');}
  }
  function edit(part?:Part){
    setArmed(null);setError('');setDraft({part});
  }
  function close(){
    setDraft(null);
    if(!draft?.part)requestAnimationFrame(()=>plus.current?.focus({preventScroll:true}));
  }
  function editor(part?:Part){
    return <PartEditor key={part?.id??'new'} part={part} workspace={workspace} onCreate={onCreate} onCancel={close} onSave={async value=>{
      await onUpdate(items=>{
        if(!part)return [...items,value];
        if(!items.some(item=>item.id===part.id))throw new Error('这项原料已被移除');
        return items.map(item=>item.id===part.id?value:item);
      });
      close();
    }}/>;
  }
  const locked=!!draft||!!removing;
  return <div className="ingredient-rows" onKeyDown={e=>{if(e.key==='Escape')setArmed(null);}}>
    {rows.map(({part,name,category})=>{
      if(draft?.part?.id===part.id)return editor(part);
      const confirm=armed?.id===part.id;
      return <div key={part.id} className={`ingredient-row${confirm?' confirm-remove':''}`}>
        <button className="ingredient-main" disabled={locked} onClick={()=>edit(part)}>
          <span className="material-icon"><MaterialIcon name={name} category={category} size={30}/></span>
          <span><strong>{name}</strong><small>{category}</small></span>
          <b><span className="changing-value" key={part.amount}>{number(part.amount)}</span> <small>{part.unit}</small></b>
        </button>
        <button className="icon-button" disabled={locked} aria-label={`编辑${name}用量`} onClick={()=>edit(part)}><IconPencil size={18}/></button>
        <button className="icon-button row-delete" disabled={locked} aria-label={`${confirm?'确认删除':'移除'}${name}`}
          onBlur={()=>{if(confirm)setArmed(null);}} onClick={e=>void remove(part.id,e.currentTarget.parentElement)}><IconX size={17}/></button>
      </div>;
    })}
    {draft&&!draft.part&&editor()}
    {!draft&&<button ref={plus} className="part-add" disabled={!!removing} aria-label="添加原料或茶底" onClick={()=>edit()}><IconPlus size={19}/></button>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {armed&&createPortal(<div key={armed.id} role="status" className="remove-toast" style={{animationDuration:`${confirmMs}ms`}}>确认删除，请再点击一次。</div>,document.body)}
  </div>;
}
