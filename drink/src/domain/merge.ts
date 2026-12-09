import { emptyWorkspace, same } from './workspace.ts';
import type { Workspace } from './workspace.ts';
export type Collection = 'recipes'|'library'|'preRecipes';
export type Conflict = {id:string;collection:Collection;recordId:string;name:string;local:unknown;remote:unknown};
/** 按记录三方合并；试做随配方保留，冲突支持双配方，并恢复跨设备删改中的依赖定义。 */
export function mergeWorkspaces(base:Workspace|null,local:Workspace,remote:Workspace):{workspace:Workspace;conflicts:Conflict[]} {
  const original=base??emptyWorkspace(),workspace=structuredClone(remote),conflicts:Conflict[]=[];
  for(const collection of ['recipes','library','preRecipes'] as const){
    const b=new Map(original[collection].map(i=>[i.id,i])),l=new Map(local[collection].map(i=>[i.id,i])),r=new Map(remote[collection].map(i=>[i.id,i]));const merged:unknown[]=[];
    for(const id of new Set([...r.keys(),...l.keys(),...b.keys()])){const before=b.get(id)??null,left=l.get(id)??null,right=r.get(id)??null;const lc=!same(before,left),rc=!same(before,right);if(lc&&rc&&!same(left,right))conflicts.push({id:`${collection}:${id}`,collection,recordId:id,name:(left??right)?.name??id,local:left,remote:right});const chosen=lc?left:right;if(chosen)merged.push(chosen);}
    Object.assign(workspace,{[collection]:merged});
  }
  for(const recipe of workspace.recipes)for(const part of recipe.items)if(part.preRecipeId&&!workspace.preRecipes.some(b=>b.id===part.preRecipeId)){const b=local.preRecipes.find(b=>b.id===part.preRecipeId)??remote.preRecipes.find(b=>b.id===part.preRecipeId)??original.preRecipes.find(b=>b.id===part.preRecipeId);if(b)workspace.preRecipes.push(structuredClone(b));}
  for(const part of [...workspace.recipes.flatMap(r=>r.items),...workspace.preRecipes.flatMap(b=>b.parts)])if(part.ingredientId&&!workspace.library.some(m=>m.id===part.ingredientId)){const m=local.library.find(m=>m.id===part.ingredientId)??remote.library.find(m=>m.id===part.ingredientId)??original.library.find(m=>m.id===part.ingredientId);if(m)workspace.library.push(structuredClone(m));}
  workspace.usage={...remote.usage};for(const[id,count]of Object.entries(local.usage))workspace.usage[id]=Math.max(count,remote.usage[id]??0);
  return {workspace,conflicts};
}
