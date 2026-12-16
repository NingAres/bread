import { useState } from 'react';
import { IconScan, IconTrash, IconArrowsExchange, IconPencil, IconMinus, IconPlus } from '@tabler/icons-react';
import { EditorForm, Field, RecipeEditor, SourceDialog, StepFields, UnitSelect, uid } from './Editors';
import { classify, recognize, resolveRows } from './domain/recognition';
import type { Row } from './domain/recognition';
import type { Workspace } from './domain/workspace';
import { categories, drinkTypes } from './model';
import type { Ingredient, PreRecipe, Recipe } from './model';
import { CategoryPicker } from './CategoryPicker';
import { MaterialIcon } from './MaterialIcon';
import './recognition.css';

const example='满杯红玉石榴\n\n80g石榴汁+70g茉莉绿茶+250g冰块和水+20冰糖糖浆+50g石榴';
const entryCategories=[...categories,'茶底'] as const;
type Props={workspace:Workspace;onSave:(r:Recipe,additions?:Ingredient[],newBases?:PreRecipe[])=>Promise<void>;onCancel:()=>void};

export function NewRecipe({workspace,onSave,onCancel}:Props){
  const [quick,setQuick]=useState(false),[text,setText]=useState('');
  const [draft,setDraft]=useState<ReturnType<typeof recognize>>();
  const [cups,setCups]=useState(1),[manual,setManual]=useState<Row[]>([]);
  function save(recipe:Recipe,rows:Row[]){
    const {items,additions,newBases}=resolveRows(rows,workspace);
    return onSave({...recipe,items},additions,newBases);
  }
  return <>
    <div className="recognition-tabs">
      <button type="button" aria-pressed={!quick} onClick={()=>setQuick(false)}><IconPencil size={18}/>手动填写</button>
      <button type="button" aria-pressed={quick} onClick={()=>setQuick(true)}><IconScan size={18}/>快速识别</button>
    </div>
    <div hidden={quick}><RecipeEditor onSave={recipe=>save(recipe,manual)} onCancel={onCancel}>
      <RecipeRows workspace={workspace} rows={manual} onChange={setManual}/>
    </RecipeEditor></div>
    {quick&&(!draft?<EditorForm key="paste" label="识别配方" onCancel={onCancel} onSave={async()=>{
      const parsed=recognize(text,workspace);
      if(!parsed.rows.length)throw new Error('未识别到用量，请写成「80g石榴汁」或「石榴汁 80mL」。');
      if(parsed.rows.length>100||parsed.steps.length>100)throw new Error('原料和步骤各最多 100 项，请分次整理。');
      setDraft(parsed);
    }}>
      <Field label="配方与做法"><textarea autoFocus required rows={8} maxLength={10000} placeholder={example+'\n\n做法：加冰摇匀，倒入杯中。'} value={text} onChange={e=>setText(e.target.value)}/></Field>
      {!text&&<button className="text-button" type="button" onClick={()=>setText(example)}>试用「满杯红玉石榴」</button>}
    </EditorForm>:<EditorForm key="review" label="确认新建" onCancel={onCancel} onSave={async()=>{
      if(!draft.rows.length)throw new Error('请保留至少一项原料。');
      await save({id:uid(),name:draft.name.trim(),category:draft.category,cups,items:[],steps:draft.steps,notes:text,trials:[]},draft.rows);
    }}>
      <div className="review-header">
        <input aria-label="配方名称" placeholder="配方名称" required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
        <button type="button" className="text-button" onClick={()=>setDraft(undefined)}>修改原文</button>
        <CategoryPicker label="饮品类别" options={drinkTypes} value={draft.category} onChange={category=>setDraft({...draft,category})}/>
        <div className="review-cups">
          <button type="button" aria-label="减少一杯" disabled={cups<=1} onClick={()=>setCups(cups-1)}><IconMinus size={16}/></button>
          <input aria-label="制作杯数" type="number" min={1} max={10000} required value={cups||''} onChange={e=>setCups(Number(e.target.value))}/>杯
          <button type="button" aria-label="增加一杯" disabled={cups>=10000} onClick={()=>setCups(cups+1)}><IconPlus size={16}/></button>
        </div>
      </div>
      {draft.skipped.length>0&&<span className="form-error">未识别：{draft.skipped.join('、')}。请修改原文或在保存后补充。</span>}
      <RecipeRows workspace={workspace} rows={draft.rows} onChange={rows=>setDraft({...draft,rows})}/>
      <div className="review-heading"><strong>制作方法</strong><span>{draft.steps.length} 步</span></div>
      <StepFields steps={draft.steps} setSteps={steps=>setDraft({...draft,steps})}/>
      <details className="details"><summary>原文</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{text}</p></details>
    </EditorForm>)}
  </>;
}

/** 两种新建方式只维护草稿；原料和配方在保存时一起提交。 */
function RecipeRows({workspace,rows,onChange}:{workspace:Workspace;rows:Row[];onChange:(rows:Row[])=>void}){
  const [picking,setPicking]=useState<number>();
  const sources=[...workspace.preRecipes,...workspace.library];
  function update(index:number,patch:Partial<Row>){
    onChange(rows.map((row,i)=>i===index?{...row,...patch}:row));
  }
  return <>
      <div className="review-heading"><strong>配方组成</strong>{!!rows.length&&<span>{rows.length} 项</span>}
        <button type="button" className="text-button" disabled={rows.length>=100}
          onClick={()=>onChange([...rows,{name:'',amount:'',unit:'g',category:'风味配料'}])}><IconPlus size={17}/>添加原料</button>
      </div>
      {!!rows.length&&<div className="recognized-list">{rows.map((row,i)=>{
        const source=row.source;
        const current=source&&('ingredientId' in source?workspace.library.find(r=>r.id===source.ingredientId):workspace.preRecipes.find(r=>r.id===source.preRecipeId));
        return <div className="recognized-item" key={i}>
          <div className="recognized-row">
            {current?<button type="button" className="recognized-name matched-source" aria-haspopup="dialog" title="更换原料或茶底" onClick={()=>setPicking(i)}>
              <span className="category-trigger"><MaterialIcon name={current.name} category={'category' in current?current.category:'茶底'} size={21}/>{'category' in current?current.category:'茶底'}</span>
              <strong>{current.name}</strong><IconArrowsExchange size={18}/>
            </button>:
              <div className="recognized-name">
                <CategoryPicker name={row.name} label={`第${i+1}项分类`} options={entryCategories} value={row.category} onChange={category=>update(i,{category,categoryChosen:true})}/>
                <input aria-label={`原料${i+1}`} placeholder="原料名称" autoFocus={!row.name} required maxLength={80} value={row.name} onChange={e=>update(i,{name:e.target.value,category:row.categoryChosen?row.category:classify(e.target.value)})}/>
                {!!sources.length&&<button type="button" className="icon-button" aria-label={`为${row.name}选原料或茶底`} title="选原料或茶底" aria-haspopup="dialog" onClick={()=>setPicking(i)}><IconArrowsExchange size={18}/></button>}
              </div>}
            <div className="review-quantity"><input aria-label={`第${i+1}项用量`} placeholder="用量" required type="number" min="0.001" step="any" value={row.amount} onChange={e=>update(i,{amount:e.target.value})}/><UnitSelect value={row.unit} onChange={unit=>update(i,{unit})}/></div>
            <button type="button" className="icon-button danger" aria-label={`移除第${i+1}项`} onClick={()=>{setPicking(undefined);onChange(rows.filter((_,j)=>i!==j));}}><IconTrash size={17}/></button>
          </div>
          <SourceDialog open={picking===i} onClose={()=>setPicking(undefined)} items={sources} current={current} onPick={item=>{
            const unit=row.amount?row.unit:'category' in item?item.packageUnit:item.yieldUnit;
            update(i,{unit,source:'category' in item?{ingredientId:item.id}:{preRecipeId:item.id}});setPicking(undefined);
          }}>{current&&<button type="button" className="text-button" onClick={()=>{update(i,{source:undefined});setPicking(undefined);}}>手动填写</button>}</SourceDialog>
        </div>;
      })}</div>}
  </>;
}
