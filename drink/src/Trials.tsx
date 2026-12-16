import { useState } from 'react';
import { IconCheck, IconNotebook, IconPlus, IconStar, IconTrash } from '@tabler/icons-react';
import { brewMetrics, calculate, money, number, snapshot, type Ratings, type Recipe, type Trial } from './model';
import type { Workspace } from './domain/workspace';
import { useInlineForm, type RowActions } from './RowActions';
import { runtime } from './data/runtime';

const dimensions=[['blend','融合度'],['sweetness','甜度'],['texture','口感']] as const;
function Stars({label,value,onPick}:{label:string;value:number;onPick?:(n:number)=>void}){
  return <div className="trial-stars" role="group" aria-label={`${label} ${value} 分`}>
    <span>{label}</span>
    {[1,2,3,4,5].map(n=>{
      const star=<IconStar size={onPick?21:17} stroke={1.5} fill={n<=value?'currentColor':'none'} aria-hidden="true"/>;
      return onPick?<button type="button" key={n} aria-label={`${label} ${n} 分`} aria-pressed={n===value} onClick={()=>onPick(n)}>{star}</button>
        :<span key={n}>{star}</span>;
    })}
  </div>;
}

function localMinute(){
  const now=new Date();
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

function TrialForm({recipe,workspace,close,save}:{recipe:Recipe;workspace:Workspace;close:()=>void;save:(t:Trial)=>Promise<void>}){
  const [when,setWhen]=useState(localMinute);
  const [ratings,setRatings]=useState<Ratings>({blend:0,sweetness:0,texture:0});
  const [improve,setImprove]=useState(false),[busy,setBusy]=useState(false);
  const form=useInlineForm(close,!busy);
  const ready=dimensions.every(([key])=>ratings[key]>0);
  return <form className="trial-card trial-form" ref={form} onKeyDown={e=>{
    if(e.key==='Escape'&&!busy&&!e.nativeEvent.isComposing)close();
    if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault();
  }} onSubmit={async e=>{
    e.preventDefault();
    if(!ready||busy)return;
    const fields=new FormData(e.currentTarget);
    const [date,time]=when.split('T');
    const cost=calculate(recipe,workspace.library,workspace.preRecipes);
    // Keep the original integer field for older readers. New cards show the actual three scores.
    const score=Math.round((ratings.blend+ratings.sweetness+ratings.texture)/3);
    setBusy(true);
    try{
      await save({id:crypto.randomUUID(),date,time,ratings,score,needsImprovement:improve,
        notes:String(fields.get('notes')??'').trim(),changes:improve?String(fields.get('changes')??'').trim():'',
        snapshot:snapshot(recipe,workspace.library,workspace.preRecipes),cost:cost.cost,complete:cost.complete});
      close();
    }catch(error){runtime.report(error);}
    finally{setBusy(false);}
  }}>
    <header><input type="datetime-local" required aria-label="试做日期" value={when} onChange={e=>setWhen(e.target.value)}/>
      <button type="submit" className="icon-button save-tick" disabled={busy||!ready} aria-label="保存试做"><IconCheck size={17}/></button>
    </header>
    {dimensions.map(([key,label])=><Stars key={key} label={label} value={ratings[key]} onPick={n=>setRatings({...ratings,[key]:n})}/>)}
    <label className="improve-choice"><input type="checkbox" checked={improve} onChange={e=>setImprove(e.target.checked)}/>需要改良</label>
    <textarea name="notes" rows={2} aria-label="试做笔记" placeholder="试做笔记（选填）" maxLength={10000}/>
    {improve&&<textarea name="changes" rows={2} aria-label="改良计划" placeholder="下次怎么改？（选填）" maxLength={10000}/>}
  </form>;
}

export function Trials({recipe,workspace,row,save}:{recipe:Recipe;workspace:Workspace;row:RowActions;save:(trial:Trial)=>Promise<void>}){
  const [adding,setAdding]=useState(false);
  return <section className="trial-panel">
    <div className="section-heading"><h2>试做记录</h2>
      {!adding&&<button className="primary" onClick={()=>setAdding(true)}><IconPlus size={17}/>记一次试做</button>}
    </div>
    {adding&&<TrialForm recipe={recipe} workspace={workspace} close={()=>setAdding(false)} save={save}/>}
    {!adding&&!recipe.trials.length&&<div className="journal-empty"><IconNotebook size={42} stroke={1.2}/><h3>暂无试做记录</h3></div>}
    {recipe.trials.map(trial=>{
      const action=row({collection:'trials',recipeId:recipe.id,id:trial.id});
      const when=trial.date+(trial.time?' '+trial.time:'');
      const saved=trial.snapshot;
      return <article className="trial-card" key={trial.id} {...action.props}>
        <header><time dateTime={when.replace(' ','T')}>{when}</time>
          {trial.needsImprovement!==undefined&&<small>{trial.needsImprovement?'需要改良':'无需改良'}</small>}
          <button className="icon-button danger" data-delete aria-label={`删除${when}试做记录`} onClick={action.remove}><IconTrash size={17}/></button>
        </header>
        {trial.ratings?dimensions.map(([key,label])=><Stars key={key} label={label} value={trial.ratings![key]}/>):<Stars label="评分" value={trial.score}/>}
        {trial.notes&&<p>{trial.notes}</p>}
        {trial.changes&&<div className="trial-changes"><strong>下次改良</strong><p>{trial.changes}</p></div>}
        <details className="details"><summary>查看当时的配方快照</summary>
          <p>{saved.name} · {saved.cups} 杯 · {trial.complete?'成本':'已知成本'} {money(trial.cost)}</p>
          {calculate(saved,saved.materials,saved.bases).rows.map(r=><p key={r.part.id}>{r.name} · {number(r.part.amount)} {r.part.unit}</p>)}
          {saved.bases.map(base=>{
            const {ratio}=brewMetrics(base,saved.materials);
            return <p key={base.id}>{base.name} · {ratio===null?'—':`1:${number(ratio)}`} · {base.temperature??'—'}°C · {base.minutes??'—'}min</p>;
          })}
        </details>
      </article>;
    })}
  </section>;
}
