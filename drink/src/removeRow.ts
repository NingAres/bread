/** Collapse the measured space, including step padding, without squashing the text. */
export async function removeRow(row:Element|null,commit:()=>Promise<void>){
  if(!row?.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return commit();
  const bottom=parseFloat(getComputedStyle(row).marginBottom);
  const collapse=row.closest('.ingredient-rows,.method-list,.trial-panel');
  const exit=row.animate(collapse?[
    {opacity:1,marginBottom:`${bottom}px`},
    {opacity:0,offset:.46},
    {opacity:0,marginBottom:`${-row.getBoundingClientRect().height}px`}
  ]:[{opacity:1},{opacity:0,scale:'.97'}],{duration:300,easing:'cubic-bezier(.36,0,.22,1)',fill:'forwards'});
  try{
    await exit.finished.catch(()=>{ /* An interrupted transition still commits the confirmed deletion. */ });
    await commit();
  }finally{
    exit.cancel();
  }
}
