import { useRef, useState } from 'react';
import { IconBowl, IconCircleCheckFilled, IconSearch } from '@tabler/icons-react';
import { categories, sortIngredients } from './model';
import type { Category, Ingredient, PreRecipe, UsageCounts } from './model';
import { Symbol } from './Symbol';

type PickerCategory = Category | '全部' | '预食谱';
type Props = {
 library: Ingredient[];
 usage: UsageCounts;
 initialCategory?: Category;
 selectedIds?: string[];
 disableSelected?: boolean;
 disabledIds?: string[];
 preRecipes?: PreRecipe[];
 onSelect: (item: Ingredient) => void;
 onPreSelect?: (pre: PreRecipe) => void;
};

/** 共用分类卡片选择器；可指定默认分类，保留切换能力，排序不修改原数组。 */
export function IngredientPicker({library,usage,initialCategory,selectedIds=[],disableSelected=false,disabledIds=[],preRecipes=[],onSelect,onPreSelect}:Props) {
 const availableCategories=categories.filter(c=>library.some(i=>i.category===c));
 const [category,setCategory]=useState<PickerCategory>(initialCategory&&availableCategories.includes(initialCategory)?initialCategory:availableCategories.length===1&&!onPreSelect?availableCategories[0]:'全部');
 const [query,setQuery]=useState('');
 const results=useRef<HTMLDivElement>(null);
 const visible=sortIngredients(library,usage).filter(i=>i.name.includes(query.trim())&&(category==='全部'||category===i.category));
 const visiblePres=category==='全部'||category==='预食谱'?preRecipes.filter(p=>p.name.includes(query.trim())):[];
 const choices: PickerCategory[]=[...(availableCategories.length>1||onPreSelect?['全部' as const]:[]),...availableCategories,...(onPreSelect?['预食谱' as const]:[])];
 return <div className="material-picker">
  <div className="picker-controls">
   <label className="search-field"><IconSearch size={20}/><input aria-label="搜索可用原料" placeholder="搜索原料名称" value={query} onChange={e=>{setQuery(e.target.value);results.current?.scrollTo({top:0});}}/></label>
   <div className="category-filter picker-categories" aria-label="选择材料分类">{choices.map(c=><button type="button" key={c} className={category===c?'selected':''} aria-pressed={category===c} onClick={()=>{setCategory(c);results.current?.scrollTo({top:0});}}>{c}</button>)}</div>
  </div>
  <div ref={results} className="picker-results" tabIndex={0} aria-label="可选材料">
   {categories.filter(c=>visible.some(i=>i.category===c)).map(c=><section className="picker-group" key={c}><h3>{c}</h3><div className="picker-grid">{visible.filter(i=>i.category===c).map(i=>{const selected=selectedIds.includes(i.id);return <button type="button" aria-label={i.name} aria-pressed={selected} disabled={(disableSelected&&selected)||disabledIds.includes(i.id)} className={selected?'is-selected':''} key={i.id} onClick={()=>onSelect(i)}><Symbol name={i.icon} size={29}/><span>{i.name}</span><span className="picker-status" aria-hidden="true">{selected?<IconCircleCheckFilled size={21}/>:null}</span></button>;})}</div></section>)}
   {visiblePres.length?<section className="picker-group"><h3>预食谱</h3><div className="picker-grid">{visiblePres.map(pre=><button type="button" key={pre.id} aria-label={pre.name} aria-pressed={selectedIds.includes(pre.id)} onClick={()=>onPreSelect?.(pre)}><IconBowl size={29}/><span>{pre.name}</span><span className="picker-status" aria-hidden="true">{selectedIds.includes(pre.id)?<IconCircleCheckFilled size={21}/>:null}</span></button>)}</div></section>:null}
   {!visible.length&&!visiblePres.length?<div className="empty-state"><IconSearch size={30}/><h3>没有找到材料</h3><p>试试其他分类或名称</p></div>:null}
  </div>
 </div>;
}
