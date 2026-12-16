import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { IconArrowBackUp, IconTrash } from '@tabler/icons-react';
import { runtime } from './data/runtime';
import { referenceWarning, takeRecord, type Target } from './domain/deletion';
import { removeRow } from './removeRow';
import * as Dialog from '@radix-ui/react-dialog';

/** Ignore the nested picker and navigation between retained workspace pages. */
export function useInlineForm(cancel:()=>void,active=true){
  const ref=useRef<HTMLFormElement>(null);
  useEffect(()=>{
    if(!active)return;
    function outside(e:globalThis.MouseEvent){
      const target=e.target;
      if(!(target instanceof Element)||!ref.current||ref.current.contains(target))return;
      if(target.closest('[role=dialog],.modal-overlay,[popover],.workspace-nav,.drink-toast,.removal-notices,.mobile-back'))return;
      cancel();
    }
    document.addEventListener('click',outside,true);
    return ()=>document.removeEventListener('click',outside,true);
  },[active,cancel]);
  return ref;
}

type Undo={key:string;until:number;restore:ReturnType<typeof takeRecord>};
export type RowActions=ReturnType<typeof useRowActions>['row'];
const scopeNow=()=>runtime.getSnapshot().envelope?.scope;

/** The deadline is checked on click too: background tabs can delay timers. */
export function useRowActions(scope:string|undefined,notify:(text:string,error:boolean)=>void){
  const [armed,setArmed]=useState<{key:string;until:number;button:HTMLButtonElement}|null>(null);
  const [revealed,setRevealed]=useState<{key:string;until:number}|null>(null);
  const [undos,setUndos]=useState<Undo[]>([]);
  const [confirmation,setConfirmation]=useState<{name:string;confirm:()=>void}|null>(null);
  const deleting=useRef(new Set<string>());
  const restoring=useRef(new Set<Undo>());
  useEffect(()=>{setArmed(null);setRevealed(null);setUndos([]);setConfirmation(null);},[scope]);
  useEffect(()=>{
    if(!revealed)return;
    const close=()=>{setRevealed(null);setArmed(null);};
    const outside=(e:Event)=>{
      if((e.target as Element).closest<HTMLElement>('.swipe-row')?.dataset.row!==revealed.key)close();
    };
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};
    const timer=setTimeout(close,Math.max(0,revealed.until-Date.now()));
    document.addEventListener('pointerdown',outside,true);
    window.addEventListener('keydown',escape);
    window.addEventListener('blur',close);
    return ()=>{
      clearTimeout(timer);document.removeEventListener('pointerdown',outside,true);
      window.removeEventListener('keydown',escape);window.removeEventListener('blur',close);
    };
  },[revealed]);
  useEffect(()=>{
    if(!armed)return;
    const clear=()=>setArmed(null);
    const timer=setTimeout(clear,Math.max(0,armed.until-Date.now()));
    const dismiss=(e:KeyboardEvent)=>{if(e.key==='Escape')clear();};
    const outside=(e:Event)=>{if(!(e.target as Element).closest('[data-delete]'))clear();};
    document.addEventListener('click',outside,true);
    window.addEventListener('keydown',dismiss);
    window.addEventListener('blur',clear);
    return ()=>{
      clearTimeout(timer);document.removeEventListener('click',outside,true);
      window.removeEventListener('keydown',dismiss);window.removeEventListener('blur',clear);
    };
  },[armed]);
  useEffect(()=>{
    if(!undos.length)return;
    const timer=setTimeout(()=>setUndos(items=>items.filter(u=>u.until>Date.now())),Math.max(0,undos[0].until-Date.now()));
    return ()=>clearTimeout(timer);
  },[undos]);

  async function undo(entry:Undo){
    if(Date.now()>=entry.until||restoring.current.has(entry)||scope!==scopeNow())return;
    restoring.current.add(entry);
    try{
      await runtime.edit(w=>{
        if(scope!==scopeNow())throw new Error('账户已切换');
        return entry.restore(w);
      });
      setUndos(items=>items.filter(u=>u!==entry));
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(()=>{
        for(const node of document.querySelectorAll<HTMLElement>('[data-row]')){
          if(node.dataset.row!==entry.key)continue;
          const el=node.closest('li')??(getComputedStyle(node).display==='contents'?node.firstElementChild:node);
          if(!(el instanceof HTMLElement)||!el.offsetHeight)continue;
          const from=el.closest('.ingredient-rows,.method-list,.trial-panel')?{marginBottom:`${-el.offsetHeight}px`}:{translate:'0 -6px'};
          el.animate([{...from,opacity:0},{opacity:1}],{duration:300,easing:'ease-out'});
        }
      });
    }catch(error){runtime.report(error);}
    finally{restoring.current.delete(entry);}
  }
  function row(target:Target){
    const key=JSON.stringify([target.collection,'recipeId' in target?target.recipeId:null,target.id]);
    async function remove(event:MouseEvent<HTMLButtonElement>){
      if(deleting.current.has(key)||scope!==scopeNow())return;
      const button=event.currentTarget;
      if(target.collection==='recipes'){
        const recipe=runtime.getSnapshot().envelope?.workspace.recipes.find(r=>r.id===target.id);
        setArmed(null);setRevealed(null);
        if(recipe)setConfirmation({name:recipe.name,confirm:()=>void commit(button)});
        return;
      }
      if(armed?.key!==key||armed.button!==button||armed.until<=Date.now()){
        const until=Date.now()+4000;
        setRevealed(button.matches('.swipe-delete')?{key,until}:null);
        setArmed({key,until,button});return;
      }
      setArmed(null);setRevealed(null);
      await commit(button);
    }
    async function commit(button:HTMLButtonElement){
      if(deleting.current.has(key)||scope!==scopeNow())return;
      const warning=referenceWarning(runtime.getSnapshot().envelope!.workspace,target);
      if(warning){notify(warning,true);return;}
      deleting.current.add(key);
      const element=button.closest('.method-list li')??button.closest<HTMLElement>('[data-row]');
      try{
        await removeRow(element&&getComputedStyle(element).display==='contents'?button.closest('.library-item'):element,async()=>{
          if(scope!==scopeNow())return;
          let restore:Undo['restore']|undefined;
          await runtime.edit(w=>{
            if(scope!==scopeNow())throw new Error('账户已切换');
            restore=takeRecord(w,target);
            return w;
          });
          if(restore&&scope===scopeNow()){
            const entry={key,restore,until:Date.now()+5000};
            setUndos(items=>[...items,entry]);
          }
        });
      }catch(error){runtime.report(error);}
      finally{deleting.current.delete(key);}
    }
    function reveal(open:boolean){
      setArmed(null);
      setRevealed(open?{key,until:Date.now()+5000}:null);
    }
    // Desktop shows the same recipe in both the list and the heading.
    const confirming=armed?.key===key;
    return {props:{'data-row':key,'data-armed':confirming&&!revealed||undefined},
      remove,reveal,open:revealed?.key===key,confirming};
  }
  const feedback=<><Dialog.Root open={!!confirmation} onOpenChange={open=>{if(!open)setConfirmation(null);}}>
    <Dialog.Portal><Dialog.Overlay className="modal-overlay"/>
      <Dialog.Content className="modal-content recipe-confirm" role="alertdialog">
        <Dialog.Title>删除整份配方？</Dialog.Title>
        <Dialog.Description>「{confirmation?.name}」和它的试做记录将一起删除。</Dialog.Description>
        <div className="modal-actions">
          <Dialog.Close className="secondary">取消</Dialog.Close>
          <button className="primary destructive" onClick={()=>{setConfirmation(null);confirmation?.confirm();}}>删除配方</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root><div className="removal-notices" aria-live="polite">
    {armed&&<div key={armed.key}>若要删除请再点一次。</div>}
    {undos.map(u=><div key={u.key+u.until}>可在 5 秒内撤销删除。<button aria-label="撤销" title="撤销" onClick={()=>void undo(u)}><IconArrowBackUp size={21}/></button></div>)}
  </div></>;
  return {row,feedback};
}

/** Lock only horizontal gestures. Vertical scrolling and the step reorder grip stay native. */
export function SwipeRow({name,action,children}:{name:string;action:ReturnType<RowActions>;children:ReactNode}){
  const drag=useRef<{x:number;y:number;id:number}|null>(null);
  const moved=useRef(false);
  const armed=action.open&&action.confirming;
  return <div {...action.props} className="swipe-row" data-open={action.open||undefined} data-armed={armed||undefined} onPointerDown={e=>{
    if(!e.isPrimary||e.button!==0)return;
    moved.current=false;
    if((e.target as Element).closest('.step-grip,[data-delete]'))return;
    drag.current={x:e.clientX,y:e.clientY,id:e.pointerId};
  }} onPointerMove={e=>{
    if(drag.current?.id!==e.pointerId||!e.buttons||moved.current)return;
    const dx=drag.current.x-e.clientX,dy=Math.abs(e.clientY-drag.current.y);
    if(dy>8&&dy>Math.abs(dx)){drag.current=null;return;}
    if(Math.abs(dx)<10)return;
    moved.current=true;e.currentTarget.setPointerCapture(e.pointerId);
  }} onPointerUp={e=>{
    if(drag.current?.id!==e.pointerId)return;
    const dx=drag.current.x-e.clientX;
    drag.current=null;
    if(moved.current&&Math.abs(dx)>=26)action.reveal(dx>0);
  }} onPointerCancel={()=>{drag.current=null;}}
    onClickCapture={e=>{
      if(e.detail&&(moved.current||action.open&&!(e.target as Element).closest('[data-delete]'))){
        e.stopPropagation();e.preventDefault();
        if(!moved.current)action.reveal(false);
      }
    }} onKeyDown={e=>{
      if(e.key==='ArrowLeft'||e.key==='Delete'){e.preventDefault();action.reveal(true);}
      if(e.key==='ArrowRight'&&action.open)action.reveal(false);
    }}>
    {children}
    <button type="button" className="swipe-delete" data-delete disabled={!action.open}
      aria-label={`${armed?'确认删除':'删除'}${name}`} onClick={action.remove}><IconTrash size={20}/></button>
  </div>;
}
