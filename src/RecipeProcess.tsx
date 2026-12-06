import { IconArrowRight, IconClock, IconFlame, IconListNumbers, IconPencil, IconPlus, IconWheat } from '@tabler/icons-react';
import { calculate, number } from './model';
import type { Recipe } from './domain/workspace';
import { portionWarning } from './domain/recipe-process';
import type { TimedStage } from './domain/recipe-process';
import './recipe-process.css';

const methodLabels={once:'一次发酵',twice:'两次发酵',unknown:'发酵方式待确认'};

/** 将发酵次数、两段发酵和烘烤放在主要位置，其余步骤按制作顺序展示。 */
export function ProcessPanel({recipe,onEdit}:{recipe:Recipe;onEdit:()=>void}) {
  const process=recipe.process;
  if (!process) return <section className="process-empty"><IconListNumbers size={42}/><h2>把制作方法留在配方里</h2><p>记录发酵、整形与烘烤，制作时按顺序查看。</p><button className="primary" onClick={onEdit}><IconPlus size={20}/>添加制作流程</button></section>;
  const warning=portionWarning(process,calculate(recipe.items).dough);
  const stages:[string,TimedStage|string][]=[['准备与揉面',process.preparation],['一发 · 基础发酵',process.firstRise],['分割与整形',process.shaping],[process.fermentation==='once'?'最终发酵':'二发 · 最终发酵',process.secondRise],['烘烤',process.baking],['出炉与装饰',process.finishing]];
  const oven=process.baking.temperature?`${number(process.baking.temperature)}℃`:process.baking.upperTemp||process.baking.lowerTemp?`上火 ${process.baking.upperTemp??'—'}℃ / 下火 ${process.baking.lowerTemp??'—'}℃`:'炉温待补';
  let sequence=0;
  const riseTime=process.fermentation==='once'?(process.secondRise.minutes??process.firstRise.minutes):process.firstRise.minutes;
  return <section className="recipe-process"><div className="section-title"><h2>制作流程</h2><button className="text-button" onClick={onEdit}><IconPencil size={20}/>编辑流程</button></div>
    <div className="process-overview"><div><IconWheat/><span>发酵方式</span><strong>{methodLabels[process.fermentation]}</strong></div><div><IconClock/><span>发酵时间</span><strong>{riseTime?`${number(riseTime)} 分钟`:'待补'}{process.fermentation==='twice'?<><IconArrowRight size={16}/>{process.secondRise.minutes?`${number(process.secondRise.minutes)} 分钟`:'待补'}</>:null}</strong></div><div><IconFlame/><span>烘烤</span><strong>{process.baking.minutes?`${number(process.baking.minutes)} 分钟`:'时间待补'}</strong><small>{oven}</small></div></div>
    {warning?<p className="process-warning" role="status">{warning}</p>:null}
    <ol className="process-timeline">{stages.map(([title,stage],index)=>{const text=typeof stage==='string'?stage:stage.text, minutes=typeof stage==='string'?null:stage.minutes;const required=index===4||(process.fermentation==='twice'&&(index===1||index===3));if(!text&&!minutes&&!required)return null;return <li key={title}><span className="process-step-dot">{++sequence}</span><article className={index===4?'process-step baking-step':'process-step'}><div className="process-step-heading"><h3>{title}</h3>{minutes?<span><IconClock size={17}/>{number(minutes)} 分钟</span>:null}</div>{index===4?<div className="oven-setting"><IconFlame size={20}/>{oven}</div>:null}<p>{text||'待补充步骤'}</p>{index===2&&process.portions?<small>{process.portions} 份{process.portionGrams?` · 每份 ${number(process.portionGrams)} g`:''}</small>:null}</article></li>;})}</ol>
    {process.unweighedMaterials.length?<div className="process-unweighed"><b>用量待补</b><span>{process.unweighedMaterials.join('、')}</span><small>含水量与成本仅计算已填写用量的材料。</small></div>:null}
    {process.notes?<div className="process-notes"><h3>备注</h3><p>{process.notes}</p></div>:null}
    {process.sourceText?<details className="process-source"><summary>查看原始教程</summary><p>{process.sourceText}</p></details>:null}
  </section>;
}

