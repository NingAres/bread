import { useId } from 'react';

export type DrinkLayer = { id:string; amount:number; color:string };

type Art='mango'|'lemon'|'lime'|'pearl'|'sago'|'taro'|'strawberry';
type Preset={color:string;art?:Art;sinks?:boolean};
const teas:[RegExp,string][]=[
  [/茉莉|香片/,'#c6da91'],[/抹茶/,'#88ad62'],[/龙井|碧螺春|绿茶/,'#adc979'],
  [/白茶|白毫|寿眉/,'#e6dca3'],[/铁观音|四季春|青茶/,'#cbbb69'],
  [/大红袍|岩茶|炭焙|焙火/,'#aa572d'],[/乌龙|单丛|单枞|鸭屎香/,'#ca7840'],
  [/普洱|黑茶/,'#87452e'],[/红茶|伯爵|正山小种|金骏眉|滇红|阿萨姆|锡兰/,'#b54e30'],
];
const ingredients:[RegExp,Preset][]=[
  [/珍珠|波霸|黑糖粉圆/,{color:'#54312a',art:'pearl',sinks:true}],
  [/西米/,{color:'#c9ddd1',art:'sago',sinks:true}],
  [/芋泥|香芋泥/,{color:'#bb91c6',art:'taro',sinks:true}],
  [/芒果|杧果/,{color:'#ffb531',art:'mango'}],
  [/香水柠檬|青柠/,{color:'#b6d466',art:'lime'}],[/柠檬/,{color:'#f6d859',art:'lemon'}],
  [/草莓/,{color:'#ef8185',art:'strawberry'}],[/石榴|西瓜/,{color:'#df626b'}],
  [/蓝莓|葡萄|桑葚/,{color:'#9779b2'}],[/橙|柑|橘/,{color:'#f7a044'}],
  [/百香果|菠萝|凤梨/,{color:'#f3c34d'}],[/桃|荔枝/,{color:'#f3b4a3'}],
  [/抹茶/,{color:'#88ad62'}],
];

/** 杯图和图例共用配色，果汁和糖浆只着色，不额外画果肉。 */
export function glassPreset(name:string,category:string,index:number):Preset {
  if(category==='预制配方'||category==='茶叶'){
    const tea=teas.find(([pattern])=>pattern.test(name));
    if(tea)return {color:tea[1]};
  }
  const preset=ingredients.find(([pattern])=>pattern.test(name))?.[1];
  if(preset)return /汁|糖浆|浓缩液|粉$/.test(name)?{color:preset.color}:preset;
  const colors:Record<string,string>={'预制配方':'#a8c572','茶叶':'#a8c572','奶':'#f5e5ce','乳基底':'#efcf80','风味配料':'#bc7531','咖啡':'#ae825e','水果':'#ebc179','豆谷坚果':'#d5bf9c','水与冰':'#d7eef0'};
  return {color:colors[category]??['#b9cf85','#fffdf3','#f9efbd','#dfbf7e','#c1d5c8'][index%5]};
}

function Garnish({kind}:{kind:Art}){
  if(kind==='lemon'||kind==='lime')return <>
    <circle r="24" fill="#fffae1" stroke={kind==='lime'?'#89b446':'#edb82e'} strokeWidth="4"/>
    {Array.from({length:8},(_,i)=><path key={i} transform={`rotate(${i*45})`} d="M2-5Q0-2-2-5L-6-17Q-6-21 0-20Q6-21 6-17Z" fill={kind==='lime'?'#c7e274':'#ffe269'}/>)}
  </>;
  if(kind==='mango')return <g>{[[-13,5,-16],[4,-9,12],[14,9,27]].map(([x,y,a])=>
    <g key={x} transform={`translate(${x} ${y}) rotate(${a})`}>
      <rect x="-10" y="-9" width="21" height="20" rx="5" fill="#ec8c14"/>
      <rect x="-10" y="-10" width="18" height="16" rx="4" fill="#ffc63e"/>
      <path d="M-7-2Q-8-7-2-7" stroke="#fff09a" fill="none" strokeWidth="2.5" strokeLinecap="round"/>
    </g>)}</g>;
  if(kind==='strawberry')return <>
    <path d="M0-15C-28-25-21 8-3 21Q0 24 3 21C21 8 28-25 0-15Z" fill="#e8585a"/>
    <path d="M0-15l-12-6 6 8-6 5 12-4 11 4-5-6 6-7Z" fill="#719947"/>
    <path d="M-10-4v2M1-5v2M10-4v2M-5 4v2M5 4v2M0 12v2" stroke="#ffe2a3" strokeWidth="2" strokeLinecap="round"/>
  </>;
  if(kind==='taro')return <>
    <path d="M-54 16Q-52-7-36-5Q-19-25-5-12Q12-24 26-8Q49-13 55 17Q1 28-54 16Z" fill="#b184c1"/>
    <path d="M-50 8Q-38-14-20-5Q-3-21 10-8Q27-14 40 2Q26-2 10 6T-21 7Q-35 1-50 8" fill="#dab8df"/>
    <path d="M-32 12l5 1m10-17 4-2M8 11l5-2m13-8 4 1" stroke="#9466a1" strokeWidth="2.5" strokeLinecap="round"/>
  </>;
  const pearl=kind==='pearl',r=pearl?8:4,columns=pearl?6:12;
  return <>{Array.from({length:columns*(pearl?2:4)},(_,i)=>{
    const col=i%columns,row=Math.floor(i/columns);
    return <g key={i} transform={`translate(${(col-columns/2+.5)*r*2+(row%2?3:-3)} ${14-row*r*1.75-Math.abs(col-columns/2)*.9+Math.sin(i*9)*2})`}>
      <circle r={r} fill={pearl?'#482925':'#ecfaf4'} stroke={pearl?'#311d1b':'#aac9c2'} strokeWidth=".9"/>
      <ellipse cx={-r*.32} cy={-r*.38} rx={r*.32} ry={r*.2} fill={pearl?'#b98368':'white'} transform="rotate(-28)"/>
    </g>;
  })}</>;
}

/** 动态透明杯：液体层高按输入体积比例绘制，冰块仅为有冰配方的视觉标记。 */
export function DrinkGlass({layers,hasIce,art}:{layers:DrinkLayer[];hasIce:boolean;art:Art[]}) {
  const unique=[...new Set(art)];
  const toppings:Art[]=unique.filter(k=>k==='taro'||k==='pearl'||k==='sago');
  const fruits=unique.filter(k=>!toppings.includes(k));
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
      {toppings.map((kind,i)=><g key={kind} data-art={kind} transform={`translate(90 ${222-i*31})`}><Garnish kind={kind}/></g>)}
      {fruits.map((kind,i)=>{
        const floor=213-toppings.length*31;
        const y=total===0?floor-Math.floor(i/2)*40:fruits.length===1?Math.min(134,floor):109+i*(floor-109)/(fruits.length-1);
        return <g key={kind} data-art={kind} transform={`translate(${i%2?115:65} ${y}) rotate(${i%2?19:-18}) scale(${fruits.length>2 ? .72 : 1})`}><Garnish kind={kind}/></g>;
      })}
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
