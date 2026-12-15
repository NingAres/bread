import { useState } from 'react';
import { IconScan, IconTrash } from '@tabler/icons-react';
import { EditorForm, Field, MaterialSummary, RecipeEditor, SourceDialog, StepFields, UnitSelect, uid } from './Editors';
import { recognize, resolveRows } from './domain/recognition';
import type { Row } from './domain/recognition';
import type { Workspace } from './domain/workspace';
import { categories, drinkTypes } from './model';
import type { Ingredient, Recipe } from './model';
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
      <button type="button" aria-pressed={!quick} onClick={()=>setQuick(false)}>手动填写</button>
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
      <div className="section-heading"><strong>校对配方</strong><button type="button" className="text-button" onClick={()=>{setDraft(undefined);setPicking(undefined);}}>修改原文</button></div>
      <Field label="配方名称"><input required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></Field>
      <div className="form-grid">
        <Field label="饮品类别"><select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value as Recipe['category']})}>{drinkTypes.map(t=><option key={t}>{t}</option>)}</select></Field>
        <Field label="制作杯数"><input type="number" min={1} max={10000} required value={cups||''} onChange={e=>setCups(Number(e.target.value))}/></Field>
      </div>
      {draft.skipped.length>0&&<span className="form-error">未识别：{draft.skipped.join('、')}。请修改原文或在保存后补充。</span>}
      <strong>配方组成 · {draft.rows.length} 项</strong>
      <div className="recognized-list">{draft.rows.map((row,i)=>{
        const source=row.source;
        const current=source&&('ingredientId' in source?workspace.library.find(r=>r.id===source.ingredientId):workspace.preRecipes.find(r=>r.id===source.preRecipeId));
        return <div className="recognized-item" key={i}>
          <div className="recognized-row">
            {current?<button type="button" className="library-main source-card" onClick={()=>setPicking(i)}><MaterialSummary item={current}/></button>:
              <div className="recognized-name"><MaterialIcon category={row.category} size={23}/><input aria-label={`原料${i+1}`} required maxLength={80} value={row.name} onChange={e=>update(i,{name:e.target.value})}/></div>}
            <div className="quantity-input"><input aria-label={`第${i+1}项用量`} required type="number" min="0.001" step="any" value={row.amount} onChange={e=>update(i,{amount:e.target.value})}/><UnitSelect value={row.unit} onChange={unit=>update(i,{unit,inferred:false})}/></div>
            <button type="button" className="icon-button danger" aria-label={`移除第${i+1}项`} onClick={()=>{setPicking(undefined);setDraft({...draft,rows:draft.rows.filter((_,j)=>i!==j)});}}><IconTrash size={17}/></button>
          </div>
          <div className="recognized-options">
            {!current&&<label>新增至<select aria-label={`第${i+1}项分类`} value={row.category} onChange={e=>update(i,{category:e.target.value as Row['category']})}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>}
            {!!sources.length&&<button type="button" className="text-button" aria-haspopup="dialog" onClick={()=>setPicking(i)}>{current?'更换':'选原料或茶底'}</button>}
            {row.inferred&&<span>原文缺单位，暂按 g</span>}
          </div>
          <SourceDialog open={picking===i} onClose={()=>setPicking(undefined)} items={sources} current={current} onPick={item=>{
            update(i,{source:'category' in item?{ingredientId:item.id}:{preRecipeId:item.id}});setPicking(undefined);
          }}>{current&&<button type="button" className="text-button" onClick={()=>{update(i,{source:undefined});setPicking(undefined);}}>作为新原料</button>}</SourceDialog>
        </div>;
      })}</div>
      <strong>制作方法 · {draft.steps.length} 步</strong>
      <StepFields steps={draft.steps} setSteps={steps=>setDraft({...draft,steps})}/>
      <details className="details"><summary>原文（存入配方备注）</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{text}</p></details>
    </EditorForm>)}
  </>;
}
