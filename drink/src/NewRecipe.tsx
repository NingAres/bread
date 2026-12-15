import { useState } from 'react';
import { IconScan, IconTrash, IconArrowsExchange, IconPencil, IconMinus, IconPlus } from '@tabler/icons-react';
import { EditorForm, Field, RecipeEditor, SourceDialog, StepFields, UnitSelect, uid } from './Editors';
import { recognize, resolveRows } from './domain/recognition';
import type { Row } from './domain/recognition';
import type { Workspace } from './domain/workspace';
import { categories, drinkTypes } from './model';
import type { Ingredient, Recipe } from './model';
import { CategoryPicker } from './CategoryPicker';
import { MaterialIcon } from './MaterialIcon';
import './recognition.css';

const example='满杯红玉石榴\n\n80g石榴汁+70g茉莉绿茶+250g冰块和水+20冰糖糖浆+50g石榴';
type Props={workspace:Workspace;onSave:(r:Recipe,additions?:Ingredient[])=>Promise<void>;onCancel:()=>void};

export function NewRecipe({workspace,onSave,onCancel}:Props){
  const [quick,setQuick]=useState(false),[text,setText]=useState('');
  const [draft,setDraft]=useState<ReturnType<typeof recognize>>();
  const [cups,setCups]=useState(1),[picking,setPicking]=useState<number>();
  const sources=[...workspace.preRecipes,...workspace.library];
  function update(index:number,patch:Partial<Row>){
    if(draft)setDraft({...draft,rows:draft.rows.map((r,i)=>i===index?{...r,...patch}:r)});
  }
  return <>
    <div className="recognition-tabs">
      <button type="button" aria-pressed={!quick} onClick={()=>setQuick(false)}><IconPencil size={18}/>手动填写</button>
      <button type="button" aria-pressed={quick} onClick={()=>setQuick(true)}><IconScan size={18}/>快速识别</button>
    </div>
    <div hidden={quick}><RecipeEditor onSave={onSave} onCancel={onCancel}/></div>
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
      const {items,additions}=resolveRows(draft.rows);
      await onSave({id:uid(),name:draft.name.trim(),category:draft.category,cups,items,steps:draft.steps,notes:text,trials:[]},additions);
    }}>
      <div className="review-header">
        <input aria-label="配方名称" placeholder="配方名称" required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>
        <button type="button" className="text-button" onClick={()=>{setDraft(undefined);setPicking(undefined);}}>修改原文</button>
        <CategoryPicker label="饮品类别" options={drinkTypes} value={draft.category} onChange={category=>setDraft({...draft,category})}/>
        <div className="review-cups">
          <button type="button" aria-label="减少一杯" disabled={cups<=1} onClick={()=>setCups(cups-1)}><IconMinus size={16}/></button>
          <input aria-label="制作杯数" type="number" min={1} max={10000} required value={cups||''} onChange={e=>setCups(Number(e.target.value))}/>杯
          <button type="button" aria-label="增加一杯" disabled={cups>=10000} onClick={()=>setCups(cups+1)}><IconPlus size={16}/></button>
        </div>
      </div>
      {draft.skipped.length>0&&<span className="form-error">未识别：{draft.skipped.join('、')}。请修改原文或在保存后补充。</span>}
      <div className="review-heading"><strong>配方组成</strong><span>{draft.rows.length} 项</span></div>
      <div className="recognized-list">{draft.rows.map((row,i)=>{
        const source=row.source;
        const current=source&&('ingredientId' in source?workspace.library.find(r=>r.id===source.ingredientId):workspace.preRecipes.find(r=>r.id===source.preRecipeId));
        return <div className="recognized-item" key={i}>
          <div className="recognized-row">
            {current?<button type="button" className="recognized-name matched-source" aria-haspopup="dialog" title="更换原料或茶底" onClick={()=>setPicking(i)}>
              <span className="category-trigger"><MaterialIcon category={'category' in current?current.category:'预制配方'} size={21}/>{'category' in current?current.category:'预制配方'}</span>
              <strong>{current.name}</strong><IconArrowsExchange size={18}/>
            </button>:
              <div className="recognized-name">
                <CategoryPicker label={`第${i+1}项分类`} options={categories} value={row.category} onChange={category=>update(i,{category})}/>
                <input aria-label={`原料${i+1}`} required maxLength={80} value={row.name} onChange={e=>update(i,{name:e.target.value})}/>
                {!!sources.length&&<button type="button" className="icon-button" aria-label={`为${row.name}选原料或茶底`} title="选原料或茶底" aria-haspopup="dialog" onClick={()=>setPicking(i)}><IconArrowsExchange size={18}/></button>}
              </div>}
            <div className="review-quantity"><input aria-label={`第${i+1}项用量`} required type="number" min="0.001" step="any" value={row.amount} onChange={e=>update(i,{amount:e.target.value})}/><UnitSelect value={row.unit} onChange={unit=>update(i,{unit,inferred:false})}/></div>
            <button type="button" className="icon-button danger" aria-label={`移除第${i+1}项`} onClick={()=>{setPicking(undefined);setDraft({...draft,rows:draft.rows.filter((_,j)=>i!==j)});}}><IconTrash size={17}/></button>
          </div>
          {row.inferred&&<div className="review-warning">原文缺单位，暂按 g</div>}
          <SourceDialog open={picking===i} onClose={()=>setPicking(undefined)} items={sources} current={current} onPick={item=>{
            update(i,{source:'category' in item?{ingredientId:item.id}:{preRecipeId:item.id}});setPicking(undefined);
          }}>{current&&<button type="button" className="text-button" onClick={()=>{update(i,{source:undefined});setPicking(undefined);}}>作为新原料</button>}</SourceDialog>
        </div>;
      })}</div>
      <div className="review-heading"><strong>制作方法</strong><span>{draft.steps.length} 步</span></div>
      <StepFields steps={draft.steps} setSteps={steps=>setDraft({...draft,steps})}/>
      <details className="details"><summary>原文（存入配方备注）</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{text}</p></details>
    </EditorForm>)}
  </>;
}
