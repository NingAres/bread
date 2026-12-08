import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { bakingFromText, emptyProcess, minutesFromText, validateProcess, withOvenTemperature, withStageMinutes } from './domain/recipe-process';
import type { RecipeProcess } from './domain/recipe-process';
import './recipe-process.css';

type ProcessProps={value:RecipeProcess;onChange:(process:RecipeProcess)=>void;showUnweighed?:boolean};

/** 空数值保持未提供状态；表单提交前统一验证，不把0分钟当作已知时长。 */
function ProcessNumber({label,value,onChange,unit,max=10080,integer=false}:{label:string;value:number|null;onChange:(value:number|null)=>void;unit:string;max?:number;integer?:boolean}) {
  return <label className="stacked-field">{label}<span className="input-unit"><input aria-label={label} type="number" step={integer?1:'any'} min={integer?1:0.001} max={max} value={value??''} placeholder="未提供" onChange={event=>onChange(event.target.value===''?null:event.target.valueAsNumber)}/><span>{unit}</span></span></label>;
}

/** 识别预览与手动补录共用流程字段，保留未知值和原始步骤。 */
export function ProcessFields({value,onChange,showUnweighed=true}:ProcessProps) {
  const patch=(next:Partial<RecipeProcess>)=>onChange({...value,...next});
  const stage=(key:'firstRise'|'shaping'|'secondRise',label:string)=><section className="process-field-section" key={key}><h3>{label}</h3><label className="stacked-field">{label}步骤<textarea aria-label={`${label}步骤`} rows={3} maxLength={4000} value={value[key].text} onChange={event=>patch({[key]:{...value[key],text:event.target.value,minutes:minutesFromText(event.target.value)}})}/></label><ProcessNumber label={`${label}时间`} value={value[key].minutes} onChange={minutes=>patch({[key]:withStageMinutes(value[key],minutes)})} unit="分钟"/></section>;
  return <div className="process-fields">
    <label className="stacked-field">发酵方式<select aria-label="发酵方式" value={value.fermentation} onChange={event=>patch({fermentation:event.target.value as RecipeProcess['fermentation']})}><option value="unknown">待确认</option><option value="once">一次发酵</option><option value="twice">两次发酵</option></select></label>
    <label className="stacked-field">准备与揉面<textarea aria-label="准备与揉面" rows={3} maxLength={4000} placeholder="混合、揉面、加入黄油等步骤" value={value.preparation} onChange={event=>patch({preparation:event.target.value})}/></label>
    {stage('firstRise','一发')}{stage('shaping','分割与整形')}{stage('secondRise',value.fermentation==='once'?'最终发酵':'二发')}
    <section className="process-field-section"><h3>烘烤</h3><div className="process-number-grid"><ProcessNumber label="烘烤时间" value={value.baking.minutes} onChange={minutes=>patch({baking:withStageMinutes(value.baking,minutes)})} unit="分钟"/><ProcessNumber label="统一炉温" value={value.baking.temperature} onChange={temperature=>patch({baking:withOvenTemperature(value.baking,'temperature',temperature)})} unit="℃" max={500}/><ProcessNumber label="上火温度" value={value.baking.upperTemp} onChange={upperTemp=>patch({baking:withOvenTemperature(value.baking,'upperTemp',upperTemp)})} unit="℃" max={500}/><ProcessNumber label="下火温度" value={value.baking.lowerTemp} onChange={lowerTemp=>patch({baking:withOvenTemperature(value.baking,'lowerTemp',lowerTemp)})} unit="℃" max={500}/></div><label className="stacked-field">烘烤说明<textarea aria-label="烘烤说明" maxLength={4000} rows={2} value={value.baking.text} onChange={event=>patch({baking:bakingFromText(event.target.value)})}/></label></section>
    <label className="stacked-field">出炉与装饰<textarea aria-label="出炉与装饰" rows={3} maxLength={4000} value={value.finishing} onChange={event=>patch({finishing:event.target.value})}/></label>
    <section className="process-field-section"><h3>分割份量</h3><div className="field-pair"><ProcessNumber label="分割份数" value={value.portions} onChange={portions=>patch({portions})} unit="份" max={1e6} integer/><ProcessNumber label="每份面团" value={value.portionGrams} onChange={portionGrams=>patch({portionGrams})} unit="g" max={1e9}/></div></section>
    {showUnweighed?<label className="stacked-field">待补用量的材料<textarea aria-label="待补用量的材料" rows={2} placeholder="每行一种；补齐用量后可移除" value={value.unweighedMaterials.join('\n')} onChange={event=>patch({unweighedMaterials:event.target.value.split('\n').map(name=>name.trim()).filter(Boolean)})}/></label>:null}
    <label className="stacked-field">补充备注<textarea aria-label="补充备注" rows={2} maxLength={4000} value={value.notes} onChange={event=>patch({notes:event.target.value})}/></label>
  </div>;
}

/** 流程修改只在提交后保存；取消不改变已识别步骤或原料。 */
export function ProcessEditor({process,onSave,onCancel}:{process?:RecipeProcess;onSave:(process:RecipeProcess)=>void;onCancel:()=>void}) {
  const [draft,setDraft]=useState(()=>structuredClone(process??emptyProcess())),[error,setError]=useState('');
  return <form className="process-editor" onSubmit={event=>{event.preventDefault();try{validateProcess(draft);onSave(draft);}catch(error){setError(error instanceof Error?error.message:'流程保存失败');}}}><Dialog.Title>编辑制作流程</Dialog.Title><Dialog.Description>记录发酵方式、每一步的做法与烘烤参数。</Dialog.Description><ProcessFields value={draft} onChange={setDraft}/>{error?<p role="alert" className="form-error">{error}</p>:null}<div className="dialog-actions"><button type="button" className="secondary" onClick={onCancel}>取消</button><button type="submit" className="primary">保存流程</button></div></form>;
}
