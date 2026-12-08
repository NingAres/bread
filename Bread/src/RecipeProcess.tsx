import { IconArrowRight, IconClock, IconFlame, IconListNumbers, IconPencil, IconPlus, IconWheat } from '@tabler/icons-react';
import { calculate, number } from './model';
import type { Recipe } from './domain/workspace';
import { portionWarning, processStepDescription } from './domain/recipe-process';
import type { RecipeProcess, TimedStage } from './domain/recipe-process';
import './recipe-process.css';

const methodLabels={once:'一次发酵',twice:'两次发酵',unknown:'发酵方式待确认'};

/** 炉温和时间使用相同的数值层级；步骤卡的时间由右侧主体单独显示。 */
function BakingMetrics({baking,includeTime=false}:{baking:RecipeProcess['baking'];includeTime?:boolean}) {
  const temperatures=baking.temperature!==null?[['炉温',baking.temperature] as const]:[['上火',baking.upperTemp] as const,['下火',baking.lowerTemp] as const];
  return <div className="process-bake-metrics">{temperatures.map(([label,value])=><div className="process-value" key={label}><span className="process-metric-label">{label}</span><strong>{value===null?'—':number(value)}<small>℃</small></strong></div>)}{includeTime?<div className="process-value"><span className="process-metric-label">时间</span><strong>{baking.minutes===null?'—':number(baking.minutes)}<small>分钟</small></strong></div>:null}</div>;
}

/** 时间作为右侧主数值；左侧仅呈现操作，展示去重不修改保存的步骤和原始教程。 */
export function ProcessPanel({recipe,onEdit}:{recipe:Recipe;onEdit:()=>void}) {
  const process=recipe.process;
  if (!process) return <section className="process-empty"><IconListNumbers size={42}/><h2>把制作方法留在配方里</h2><p>记录发酵、整形与烘烤，制作时按顺序查看。</p><button className="primary" onClick={onEdit}><IconPlus size={20}/>添加制作流程</button></section>;
  const warning=portionWarning(process,calculate(recipe.items).dough);
  const stages:[string,TimedStage|string][]=[['准备与揉面',process.preparation],['一发 · 基础发酵',process.firstRise],['分割与整形',process.shaping],[process.fermentation==='once'?'最终发酵':'二发 · 最终发酵',process.secondRise],['烘烤',process.baking],['出炉与装饰',process.finishing]];
  const kinds=['preparation','firstRise','shaping','secondRise','baking','finishing'] as const;
  const riseTime=process.fermentation==='once'?(process.secondRise.minutes??process.firstRise.minutes):process.firstRise.minutes;
  let sequence=0;
  return <section className="recipe-process"><div className="section-title"><h2>制作流程</h2><button className="text-button" onClick={onEdit}><IconPencil size={20}/>编辑流程</button></div>
    <div className="process-overview"><div><IconWheat/><span>发酵方式</span><strong>{methodLabels[process.fermentation]}</strong></div><div><IconClock/><span>发酵时间</span><strong>{riseTime?`${number(riseTime)} 分钟`:'待补'}{process.fermentation==='twice'?<><IconArrowRight size={16}/>{process.secondRise.minutes?`${number(process.secondRise.minutes)} 分钟`:'待补'}</>:null}</strong></div><div className="process-oven-overview"><IconFlame/><span>烘烤</span><BakingMetrics baking={process.baking} includeTime/></div></div>
    {warning?<p className="process-warning" role="status">{warning}</p>:null}
    <ol className="process-timeline">{stages.map(([title,stage],index)=>{
      const rawText=typeof stage==='string'?stage:stage.text,minutes=typeof stage==='string'?null:stage.minutes,kind=kinds[index];
      const required=index===4||(process.fermentation==='twice'&&(index===1||index===3));
      if(!rawText&&!minutes&&!required)return null;
      const text=typeof stage==='string'?stage:processStepDescription(stage,kind as 'firstRise'|'shaping'|'secondRise'|'baking',index===4?process.baking:undefined);
      const compact=text.replace(/\s/g,'');
      const portionFacts=index===2?[process.portions&&!compact.includes(`${process.portions}份`)?`${process.portions} 份`:'',process.portionGrams&&!compact.includes(`${process.portionGrams}g`)&&!compact.includes(`${process.portionGrams}克`)?`每份 ${number(process.portionGrams)} g`:''].filter(Boolean):[];
      return <li key={title}><span className="process-step-dot">{++sequence}</span><article className={`process-step ${minutes?'has-duration':''} ${index===4?'baking-step':''}`}><div className="process-step-copy"><h3>{title}</h3>{index===4?<BakingMetrics baking={process.baking}/>:null}{text?<p className="process-step-description">{text}</p>:!rawText&&!minutes?<p>待补充步骤</p>:null}{portionFacts.length?<small>{portionFacts.join(' · ')}</small>:null}</div>{minutes?<div className="process-step-duration" aria-label={`${number(minutes)} 分钟`}><strong>{number(minutes)}<small>分钟</small></strong></div>:null}</article></li>;
    })}</ol>
    {process.unweighedMaterials.length?<div className="process-unweighed"><b>用量待补</b><span>{process.unweighedMaterials.join('、')}</span><small>含水量与成本仅计算已填写用量的材料。</small></div>:null}
    {process.notes?<div className="process-notes"><h3>备注</h3><p>{process.notes}</p></div>:null}
    {process.sourceText?<details className="process-source"><summary>查看原始教程</summary><p>{process.sourceText}</p></details>:null}
  </section>;
}
