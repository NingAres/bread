import { useRef, useState } from 'react';
import { IconPlus } from '@tabler/icons-react';
import { PartEditor } from './Editors';
import { SwipeRow, type RowActions } from './RowActions';
import { MaterialIcon } from './MaterialIcon';
import { calculate, number, type Part, type Recipe } from './model';
import type { Workspace } from './domain/workspace';
import './recipe-parts.css';

export function PartContent({part,name,category}:ReturnType<typeof calculate>['rows'][number]){
  return <>
    <span className="material-icon"><MaterialIcon name={name} category={category} size={30}/></span>
    <span><strong>{name}</strong><small>{category}</small></span>
    <b className={part.unit==='g'?'mass':'volume'}><span className="changing-value" key={part.amount}>{number(part.amount)}</span> <small>{part.unit}</small></b>
  </>;
}

export function RecipeParts({recipe,workspace,onCreate,onUpdate,row}:{
  row:RowActions;
  recipe:Recipe;
  workspace:Workspace;
  onCreate:()=>void;
  onUpdate:(change:(items:Part[])=>Part[])=>Promise<void>;
}){
  const [draft,setDraft]=useState<{part?:Part}|null>(null);
  const plus=useRef<HTMLButtonElement>(null);
  const {rows}=calculate(recipe,workspace.library,workspace.preRecipes);

  function edit(part?:Part){
    setDraft({part});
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
  return <div className="ingredient-rows">
    {rows.map(item=>{
      const {part,name}=item;
      if(draft?.part?.id===part.id)return editor(part);
      return <SwipeRow key={part.id} name={name} action={row({collection:'items',recipeId:recipe.id,id:part.id})}>
        <button className="ingredient-main ingredient-row" onClick={()=>edit(part)}>
          <PartContent {...item}/>
        </button>
      </SwipeRow>;
    })}
    {draft&&!draft.part&&editor()}
    {(!draft||draft.part)&&<button ref={plus} className="part-add" aria-label="添加原料或茶底" onClick={()=>edit()}><IconPlus size={19}/></button>}
  </div>;
}
