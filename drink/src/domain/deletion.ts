import type { Workspace } from './workspace.ts';
import type { Collection } from './merge.ts';

export type Target = {collection:Collection;id:string} |
  {collection:'items'|'steps'|'trials';recipeId:string;id:string};

function records(w:Workspace,t:Target):{id:string}[]{
  if(!('recipeId' in t))return w[t.collection];
  const recipe=w.recipes.find(r=>r.id===t.recipeId);
  if(!recipe)throw new Error('找不到对应的配方');
  return recipe[t.collection];
}

export function referenceWarning(w:Workspace,t:Target){
  if(t.collection==='library'&&(w.preRecipes.some(b=>b.parts.some(p=>p.ingredientId===t.id))||
    w.recipes.some(r=>r.items.some(p=>p.ingredientId===t.id))))return '原料仍在使用，请先移除引用';
  if(t.collection==='preRecipes'&&w.recipes.some(r=>r.items.some(p=>p.preRecipeId===t.id)))
    return '茶底仍在使用，请先移除引用';
}

/** Apply only to the repository transaction's private copy. Never roll back unrelated edits. */
export function takeRecord(w:Workspace,t:Target){
  const warning=referenceWarning(w,t);
  if(warning)throw new Error(warning);
  const list=records(w,t),index=list.findIndex(item=>item.id===t.id);
  if(index<0)throw new Error('此项已被移除');
  const [item]=list.splice(index,1);
  const nextId=list[index]?.id,previousId=list[index-1]?.id;
  return (latest:Workspace)=>{
    const current=records(latest,t);
    if(current.some(entry=>entry.id===item.id))throw new Error('此项已存在');
    const next=current.findIndex(entry=>entry.id===nextId);
    const previous=current.findIndex(entry=>entry.id===previousId);
    current.splice(next>=0?next:previous>=0?previous+1:index,0,item);
    return latest;
  };
}
