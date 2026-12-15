import { useId } from 'react';

export type DrinkLayer = { id:string; amount:number; color:string };

/** 颜色只表达材料类别；不根据杯图推测冰块体积或质量与体积的换算。 */
export function compositionColor(category:string,index:number):string {
  const colors:Record<string,string>={'预制配方':'#a8c572','茶叶':'#a8c572','奶':'#f5e5ce','乳基底':'#efcf80','风味配料':'#bc7531','咖啡':'#ae825e','水果':'#ebc179','豆谷坚果':'#d5bf9c','水与冰':'#d7eef0'};
  return colors[category]??['#b9cf85','#fffdf3','#f9efbd','#dfbf7e','#c1d5c8'][index%5];
}

/** 动态透明杯：液体层高按输入体积比例绘制，冰块仅为有冰配方的视觉标记。 */
export function DrinkGlass({layers,hasIce}:{layers:DrinkLayer[];hasIce:boolean}) {
  const id=useId().replace(/:/g,''),total=layers.reduce((sum,layer)=>sum+layer.amount,0);
  // Reserve the curved glass foot below the liquid, including thin syrup layers.
  let bottom=241;
  const positions=layers.map(layer=>{const height=total>0?layer.amount/total*167:0;bottom-=height;return {...layer,y:bottom,height};});
  return <svg className="drink-vessel" viewBox="0 0 180 280" aria-hidden="true" focusable="false">
    <defs>
      <clipPath id={`${id}-interior`}><path d="M24 43 Q90 29 156 43 L143 236 Q141 250 90 253 Q39 250 37 236Z"/></clipPath>
      <linearGradient id={`${id}-glass`} x1="0" x2="1"><stop stopColor="#fff" stopOpacity=".62"/><stop offset=".2" stopColor="#fff" stopOpacity=".08"/><stop offset=".68" stopColor="#eef7eb" stopOpacity=".02"/><stop offset="1" stopColor="#fff" stopOpacity=".55"/></linearGradient>
      <linearGradient id={`${id}-ice`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f9ffff" stopOpacity=".95"/><stop offset=".54" stopColor="#d3eff6" stopOpacity=".78"/><stop offset="1" stopColor="#abdce9" stopOpacity=".65"/></linearGradient>
      <linearGradient id={`${id}-ice-side`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#d6f2f7" stopOpacity=".8"/><stop offset="1" stopColor="#91cddf" stopOpacity=".5"/></linearGradient>
      {positions.map(layer=><linearGradient key={layer.id} id={`${id}-layer-${layer.id}`} x1="0" x2="1"><stop stopColor={layer.color}/><stop offset=".55" stopColor={layer.color} stopOpacity=".86"/><stop offset="1" stopColor={layer.color}/></linearGradient>)}
    </defs>
    <ellipse cx="91" cy="268" rx="49" ry="5" fill="#5c7f65" opacity=".1"/>
    <path className="vessel-back" d="M18 39 Q90 19 162 39 L149 239 Q147 259 90 262 Q33 259 31 239Z" fill="#fff" fillOpacity=".22" stroke="#8da58c" strokeWidth="1.6"/>
    <g clipPath={`url(#${id}-interior)`}>
      {positions.map(layer=><g className="liquid-layer" key={layer.id} data-layer={layer.id} data-amount={layer.amount}>
        <path d={`M20 ${layer.y} Q90 ${layer.y+12} 160 ${layer.y} v${layer.height+.4} Q90 ${layer.y+layer.height+12.4} 20 ${layer.y+layer.height+.4}Z`} fill={`url(#${id}-layer-${layer.id})`}/>
        {layer===positions.at(-1)&&<ellipse cx="90" cy={layer.y} rx="70" ry="6" fill={layer.color}/>}
        <path d={`M20 ${layer.y} Q90 ${layer.y+12} 160 ${layer.y}`} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1"/>
      </g>)}
      {hasIce&&<g className="ice-cubes" strokeLinejoin="round">
        {[[55,67,-18],[98,61,17],[129,82,24],[81,93,-9]].map(([x,y,rotation],index)=><g key={index} transform={`translate(${x} ${y}) rotate(${rotation})`}>
          <path d="M-18 -8 L0 -19 Q3 -20 6 -18 L21 -4 L7 8 L-13 4Z" fill={`url(#${id}-ice)`} stroke="#f8ffff" strokeWidth="1.7"/>
          <path d="M-18 -8 L-13 15 Q-12 18 -8 18 L7 20 L7 8Z" fill={`url(#${id}-ice)`} stroke="#e6f8fc" strokeWidth="1.4"/>
          <path d="M7 8 L21 -4 L22 16 L7 20Z" fill={`url(#${id}-ice-side)`} stroke="#d1edf4" strokeWidth="1.3"/>
          <path d="M-12 -7 L0 -14 L10 -5 M-8 4 L-5 12" fill="none" stroke="#fff" strokeOpacity=".82" strokeWidth="2" strokeLinecap="round"/>
        </g>)}
      </g>}
      <path d="M25 45 L154 45 L143 238 Q141 250 90 253 Q39 250 37 238Z" fill={`url(#${id}-glass)`}/>
      <path d="M34 65 L44 231 Q45 239 52 240" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="5" strokeLinecap="round"/>
      <path d="M148 64 L137 229" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2.3" strokeLinecap="round"/>
    </g>
    <path d="M18 39 L31 239 Q33 259 90 262 Q147 259 149 239 L162 39" fill="none" stroke="#7f9b7b" strokeWidth="1.6"/>
    <path d="M36 239 Q90 260 144 239" fill="none" stroke="#fff" strokeWidth="3" strokeOpacity=".85"/>
    <path d="M34 244 Q90 265 146 244" fill="none" stroke="#a6b9a1" strokeWidth="1"/>
    <ellipse cx="90" cy="39" rx="72" ry="11.5" fill="#fff" fillOpacity=".12" stroke="#759471" strokeWidth="1.8"/>
    <path d="M22 39 Q90 23 158 39" fill="none" stroke="#fff" strokeOpacity=".95" strokeWidth="2"/>
    <path d="M24 42 Q90 57 156 42" fill="none" stroke="#c6d8c0" strokeWidth="1"/>
  </svg>;
}
