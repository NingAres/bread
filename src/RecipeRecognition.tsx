import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconArrowLeft, IconClipboardText, IconPlus, IconScan } from '@tabler/icons-react';
import type { Ingredient, UsageCounts } from './model';
import { number } from './model';
import { recognizeRecipe } from './domain/recipe-import';
import type { RecipeImport, ImportMaterial } from './domain/recipe-import';
import { portionWarning } from './domain/recipe-process';
import { ProcessFields } from './RecipeProcessEditor';
import { RecognitionMaterialRow } from './RecognitionMaterialRow';

const example=`挤挤香肠包\n300g粉+186g牛奶+20g蛋液+3g干酵母+3g盐+20g糖+30g黄油\n一发40分钟\n切割16份，一份28g，松弛15分钟\n二发40分钟，香肠切4cm段\n上180下190烤18分钟\n出炉欧芹碎，沙拉番茄酱`;

/** 本地文字识别先生成可改草稿；确认后才创建配方和用户认可的新材料。 */
export function RecipeRecognition({library,usage={},onCreate,onCancel}:{library:Ingredient[];usage?:UsageCounts;onCreate:(draft:RecipeImport)=>Promise<void>;onCancel:()=>void}) {
  const [text,setText]=useState(''),[draft,setDraft]=useState<RecipeImport|null>(null),[section,setSection]=useState<'materials'|'process'>('materials'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [expandedKey,setExpandedKey]=useState<string|null>(null),[deleted,setDeleted]=useState<{row:ImportMaterial;index:number}|null>(null);
  const patchRow=(key:string,next:Partial<ImportMaterial>)=>setDraft(previous=>previous?{...previous,materials:previous.materials.map(row=>row.key===key?{...row,...next}:row)}:null);
  /** 删除只改预览草稿；撤销还原原来的名称、克重、匹配和位置。 */
  function deleteRow(row:ImportMaterial,index:number) {
    setDraft(previous=>previous?{...previous,materials:previous.materials.filter(item=>item.key!==row.key)}:null);
    setDeleted({row,index});if(expandedKey===row.key)setExpandedKey(null);
  }
  function undoDelete() {
    if(!deleted)return;
    setDraft(previous=>{if(!previous)return previous;const materials=[...previous.materials];materials.splice(Math.min(deleted.index,materials.length),0,deleted.row);return {...previous,materials};});setDeleted(null);
  }
  if (!draft) return <form className="recognition-input" onSubmit={event=>{event.preventDefault();try{setDraft(recognizeRecipe(text,library));setError('');}catch(error){setError(error instanceof Error?error.message:'暂时无法识别');}}}><div className="recognition-title"><span><IconClipboardText size={28}/></span><div><Dialog.Title>快速识别配方</Dialog.Title><Dialog.Description>粘贴原料与做法，一起转成配方卡片和制作流程。</Dialog.Description></div></div><label className="stacked-field">配方教程<textarea aria-label="配方教程" autoFocus required rows={12} maxLength={12000} value={text} onChange={event=>setText(event.target.value)} placeholder={'配方名称\n面粉 300g、牛奶 186g……\n一发、整形、二发和烘烤步骤'}/></label><div className="recognition-input-footer"><button type="button" className="text-button" onClick={()=>setText(example)}>试用香肠包示例</button><span>{text.length} / 12000</span></div><details className="subtle-help"><summary>支持哪些写法？</summary>支持常见的克重在前/后、分行、加号、逗号和简易表格，识别发酵、整形、烘烤及出炉说明。范围、未识别内容会保留原文；毫升、个数与适量需要补克重。识别在本机完成，确认前不保存。</details>{error?<p role="alert" className="form-error">{error}</p>:null}<div className="dialog-actions"><button className="secondary" type="button" onClick={onCancel}>取消</button><button className="primary" type="submit"><IconScan size={20}/>识别配方</button></div></form>;
  const included=draft.materials.filter(row=>row.included),knownWeight=included.reduce((total,row)=>total+(row.grams??0),0),unknown=included.filter(row=>row.grams===null);
  const mismatch=portionWarning(draft.process,knownWeight);
  return <form className="recognition-preview" onSubmit={async event=>{event.preventDefault();if(busy)return;setError('');setBusy(true);try{await onCreate(draft);}catch(error){setError(error instanceof Error?error.message:'配方保存失败');setBusy(false);}}}>
    <Dialog.Title>校对识别结果</Dialog.Title><Dialog.Description>检查用量和步骤，确认后新建配方。</Dialog.Description>
    <button className="text-button" type="button" disabled={busy} onClick={()=>{setDraft(null);setError('');setDeleted(null);setExpandedKey(null);}}><IconArrowLeft size={18}/>返回原文</button>
    <label className="stacked-field">配方名称<input aria-label="配方名称" value={draft.name} maxLength={40} required onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
    <div className="recognition-summary"><span><b>{included.filter(row=>row.grams!==null).length}</b> 项已识别用量</span><span><b>{number(knownWeight)}</b> g</span>{unknown.length?<span className="recognition-pending">{unknown.length} 项用量待补</span>:null}</div>
    {mismatch?<p className="process-warning" role="status">{mismatch}</p>:null}
    {draft.notices.filter(note=>!note.startsWith('原料合计')).map(note=><p className="process-warning" key={note}>{note}</p>)}
    <div className="recognition-tabs"><button type="button" aria-pressed={section==='materials'} className={section==='materials'?'selected':''} onClick={()=>setSection('materials')}>原料与用量</button><button type="button" aria-pressed={section==='process'} className={section==='process'?'selected':''} onClick={()=>setSection('process')}>制作流程</button></div>
    {section==='materials'?<><div className="recognition-materials">{draft.materials.map((row,index)=><RecognitionMaterialRow key={row.key} row={row} index={index} library={library} usage={usage} expanded={expandedKey===row.key} disabled={busy} onToggle={()=>setExpandedKey(previous=>previous===row.key?null:row.key)} onChange={patch=>patchRow(row.key,patch)} onDelete={()=>deleteRow(row,index)}/>)}</div><button className="text-button" type="button" onClick={()=>setDraft({...draft,materials:[...draft.materials,{key:crypto.randomUUID(),name:'',grams:null,originalAmount:'手动补充',materialId:'',included:true}]})}><IconPlus size={18}/>补充原料</button><p className="recognition-note">未关联原料库且已填克重的材料将作为新原料保存；未填克重的材料列为“用量待补”，暂不计入含水量与成本。</p></>:<ProcessFields showUnweighed={false} value={draft.process} onChange={process=>setDraft({...draft,process})}/>}
    {error?<p role="alert" className="form-error">{error}</p>:null}<div className="dialog-actions">{deleted?<div className="recognition-undo" role="status"><span>已删除 {deleted.row.name||'原料'}</span><button type="button" className="text-button" disabled={busy} onClick={undoDelete}>撤销</button></div>:null}<button className="secondary" type="button" disabled={busy} onClick={onCancel}>取消</button><button className="primary" type="submit" disabled={busy}>{busy?'正在保存…':'确认新建配方'}</button></div>
  </form>;
}
