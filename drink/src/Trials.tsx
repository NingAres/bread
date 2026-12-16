import { useState } from 'react';
import { IconCheck, IconNotebook, IconPlus, IconStar, IconTrash } from '@tabler/icons-react';
import { brewMetrics, calculate, snapshot, type Ratings, type Recipe, type RecipeSnapshot, type Trial } from './model';
import type { Workspace } from './domain/workspace';
import { useInlineForm, type RowActions } from './RowActions';
import { runtime } from './data/runtime';

const dimensions=[['blend','融合度'],['sweetness','甜度'],['texture','口感']] as const;
function Stars({label,value,onPick}:{label:string;value:number;onPick?:(n:number)=>void}){
  return <div className="trial-stars" role="group" aria-label={`${label} ${value} 分`}>
    <span>{label}</span>
    {[1,2,3,4,5].map(n=>{
      const star=<IconStar size={onPick?21:17} stroke={1.5} fill={n<=value?'currentColor':'transparent'} aria-hidden="true"/>;
      return onPick?<button type="button" key={n} aria-label={`${label} ${n} 分`} aria-pressed={n===value} onClick={()=>onPick(n)}>{star}</button>
        :<span key={n}>{star}</span>;
    })}
  </div>;
}

function localMinute(){
  const now=new Date();
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

type TrialProps={recipe:Recipe;workspace:Workspace;save:(t:Trial,editing:boolean)=>Promise<void>};
function TrialForm({recipe,workspace,close,save,trial}:TrialProps&{close:()=>void;trial?:Trial}){
  const [when,setWhen]=useState(()=>trial?trial.date+(trial.time?'T'+trial.time:''):localMinute());
  const [ratings,setRatings]=useState<Ratings>(trial?.ratings??{blend:0,sweetness:0,texture:0});
  const [overall,setOverall]=useState(trial?.score??0);
  const legacy=trial&&!trial.ratings;
  const [improve,setImprove]=useState(trial?.needsImprovement??!!trial?.changes),[busy,setBusy]=useState(false);
  const form=useInlineForm(close,!busy);
  const ready=legacy||dimensions.every(([key])=>ratings[key]>0);
  return <form className="trial-card trial-form" ref={form} onKeyDown={e=>{
    if(e.key==='Escape'&&!busy&&!e.nativeEvent.isComposing)close();
    if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault();
  }} onSubmit={async e=>{
    e.preventDefault();
    if(!ready||busy)return;
    const fields=new FormData(e.currentTarget);
    const [date,time]=when.split('T');
    // Keep the original integer field for older readers. New cards show the actual three scores.
    const score=legacy?overall:Math.round((ratings.blend+ratings.sweetness+ratings.texture)/3);
    setBusy(true);
    try{
      const values={date,...(time?{time}:{}),...(legacy?{}:{ratings}),score,needsImprovement:improve,
        notes:String(fields.get('notes')??'').trim(),changes:improve?String(fields.get('changes')??'').trim():''};
      if(trial)await save({...trial,...values},true);
      else{
        const cost=calculate(recipe,workspace.library,workspace.preRecipes);
        await save({id:crypto.randomUUID(),...values,snapshot:snapshot(recipe,workspace.library,workspace.preRecipes),
          cost:cost.cost,complete:cost.complete},false);
      }
      close();
    }catch(error){runtime.report(error);}
    finally{setBusy(false);}
  }}>
    <header><input type={trial&&!trial.time?'date':'datetime-local'} required aria-label="试做日期" value={when} onChange={e=>setWhen(e.target.value)}/>
      <button type="submit" className="icon-button save-tick" disabled={busy||!ready} aria-label="保存试做"><IconCheck size={17}/></button>
    </header>
    {legacy?<Stars label="评分" value={overall} onPick={setOverall}/>:dimensions.map(([key,label])=><Stars key={key} label={label} value={ratings[key]} onPick={n=>setRatings({...ratings,[key]:n})}/>)}
    <label className="improve-choice"><input type="checkbox" checked={improve} onChange={e=>setImprove(e.target.checked)}/>需要改良</label>
    <textarea name="notes" defaultValue={trial?.notes} rows={2} aria-label="试做笔记" placeholder="试做笔记（选填）" maxLength={10000}/>
    <textarea hidden={!improve} defaultValue={trial?.changes} name="changes" rows={2} aria-label="改良计划" placeholder="下次怎么改？（选填）" maxLength={10000}/>
  </form>;
}

// Compare what the recipe displays, ignoring regenerated IDs and library order.
function displayed(recipe:Recipe|RecipeSnapshot,library:Workspace['library'],bases:Workspace['preRecipes']){
  const result=calculate(recipe,library,bases);
  return JSON.stringify([recipe.name,recipe.category,recipe.cups,result.complete,result.cost.toFixed(2),result.perCup.toFixed(2),
    result.rows.map(({name,category,part})=>{
      const base=bases.find(b=>b.id===part.preRecipeId);
      return [name,category,part.amount,part.unit,base&&[brewMetrics(base,library).ratio,base.temperature,base.minutes],
        part.unit==='g'&&category==='水与冰'&&library.find(i=>i.id===part.ingredientId)?.density];
    }),recipe.steps.map(s=>[s.text,s.temperature,s.minutes])]);
}

export function Trials({recipe,workspace,row,save,showSnapshot}:TrialProps&{row:RowActions;showSnapshot:(s:RecipeSnapshot)=>void}){
  const [editing,setEditing]=useState<string|null>(null);
  const adding=editing==='';
  const current=displayed(recipe,workspace.library,workspace.preRecipes);
  return <section className="trial-panel">
    <div className="section-heading"><h2>试做记录</h2>
      {!adding&&<button className="primary" onClick={()=>setEditing('')}><IconPlus size={17}/>记一次试做</button>}
    </div>
    {adding&&<TrialForm recipe={recipe} workspace={workspace} close={()=>setEditing(null)} save={save}/>}
    {!adding&&!recipe.trials.length&&<div className="journal-empty"><IconNotebook size={42} stroke={1.2}/><h3>暂无试做记录</h3></div>}
    {recipe.trials.map(trial=>{
      if(editing===trial.id)return <TrialForm key={trial.id} trial={trial} recipe={recipe} workspace={workspace} close={()=>setEditing(null)} save={save}/>;
      const action=row({collection:'trials',recipeId:recipe.id,id:trial.id});
      const when=trial.date+(trial.time?' '+trial.time:'');
      const saved=trial.snapshot;
      return <article className="trial-card" key={trial.id} {...action.props}>
        <button className="trial-edit-hit" aria-label={`编辑${when}试做记录`} onClick={()=>setEditing(trial.id)}/>
        <header><time dateTime={when.replace(' ','T')}>{when}</time>
          {trial.needsImprovement!==undefined&&<small>{trial.needsImprovement?'需要改良':'无需改良'}</small>}
          <button className="icon-button danger" data-delete aria-label={`删除${when}试做记录`} onClick={action.remove}><IconTrash size={17}/></button>
        </header>
        {trial.ratings?dimensions.map(([key,label])=><Stars key={key} label={label} value={trial.ratings![key]}/>):<Stars label="评分" value={trial.score}/>}
        {trial.notes&&<p>{trial.notes}</p>}
        {trial.changes&&<div className="trial-changes"><strong>下次改良</strong><p>{trial.changes}</p></div>}
        {current!==displayed(saved,saved.materials,saved.bases)&&<button className="text-button snapshot-link" onClick={()=>showSnapshot(saved)}>查看配方快照</button>}
      </article>;
    })}
  </section>;
}
