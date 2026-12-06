export type Fermentation = 'once' | 'twice' | 'unknown';
export type TimedStage = { text: string; minutes: number | null };
export type RecipeProcess = {
  fermentation: Fermentation;
  preparation: string;
  firstRise: TimedStage;
  shaping: TimedStage;
  secondRise: TimedStage;
  baking: TimedStage & { temperature: number | null; upperTemp: number | null; lowerTemp: number | null };
  finishing: string;
  portions: number | null;
  portionGrams: number | null;
  unweighedMaterials: string[];
  notes: string;
  sourceText: string;
};

/** 旧配方按需补录流程，不替用户猜测发酵次数、时间或温度。 */
export function emptyProcess(): RecipeProcess {
  return { fermentation:'unknown', preparation:'', firstRise:{text:'',minutes:null}, shaping:{text:'',minutes:null}, secondRise:{text:'',minutes:null}, baking:{text:'',minutes:null,temperature:null,upperTemp:null,lowerTemp:null}, finishing:'', portions:null, portionGrams:null, unweighedMaterials:[], notes:'', sourceText:'' };
}

const timePattern=()=>/(\d+(?:\.\d+)?(?:\s*[-~～至到]\s*\d+(?:\.\d+)?)?)\s*(小时|h(?:ours?)?\b|分钟|分(?!割)|min(?:utes?)?\b)/gi;

/** 从步骤中的时间单位求分钟；遇到时间范围仍保持待确认。 */
export function minutesFromText(text: string): number | null {
  let total=0;
  for(const match of text.matchAll(timePattern())) {
    const value=Number(match[1]);
    if(!Number.isFinite(value)) return null;
    total+=value*(/小时|^h/i.test(match[2])?60:1);
  }
  return total||null;
}

/** 修改一个明确的时长时同步步骤里的数字；多段独立计时不擅自分配总时长。 */
export function withStageMinutes<T extends TimedStage>(stage:T, minutes:number|null): T {
  const times=[...stage.text.matchAll(timePattern())];
  let text=stage.text;
  if(times.length) {
    const start=times[0].index!,end=times[times.length-1].index!+times[times.length-1][0].length;
    const consecutive=times.slice(1).every((match,index)=>stage.text.slice(times[index].index!+times[index][0].length,match.index).trim()==='');
    if(consecutive) text=text.slice(0,start)+(minutes===null?'':`${minutes}分钟`)+text.slice(end);
  }
  return {...stage,text,minutes};
}

/** 从烘烤说明读回时长和炉温，统一炉温与上下火分别处理。 */
export function bakingFromText(text:string): RecipeProcess['baking'] {
  const baking={text,minutes:minutesFromText(text),temperature:null as number|null,upperTemp:null as number|null,lowerTemp:null as number|null};
  const range='\\d+(?:\\.\\d+)?\\s*[-~～至到]\\s*\\d+';
  if (/上下火/.test(text)) baking.temperature=new RegExp(`上下火\\s*${range}`).test(text)?null:Number(text.match(/上下火\s*(\d+(?:\.\d+)?)/)?.[1])||null;
  else {
    const upperRange=new RegExp(`上(?:火|管)?\\s*${range}`).test(text),lowerRange=new RegExp(`下(?:火|管)?\\s*${range}`).test(text);
    baking.upperTemp=upperRange?null:Number(text.match(/上(?:火|管)?\s*(\d+(?:\.\d+)?)/)?.[1])||null;
    baking.lowerTemp=lowerRange?null:Number(text.match(/下(?:火|管)?\s*(\d+(?:\.\d+)?)/)?.[1])||null;
    if(!upperRange&&!lowerRange&&!baking.upperTemp&&!baking.lowerTemp&&!/\d\s*[-~～至到]\s*\d+\s*(?:°\s*C|℃|度)/i.test(text)) baking.temperature=Number(text.match(/(\d+(?:\.\d+)?)\s*(?:°\s*C|℃|度)/i)?.[1])||null;
  }
  return baking;
}

/** 修改炉温时同步说明中的对应温度，防止概览与步骤继续显示不同数值。 */
export function withOvenTemperature(baking:RecipeProcess['baking'],key:'temperature'|'upperTemp'|'lowerTemp',value:number|null): RecipeProcess['baking'] {
  let text=baking.text;
  const unified=/(?:上下火\s*)?\d+(?:\s*[-~～至到]\s*\d+)?\s*(?:°\s*C|℃|度)/gi;
  if(key==='temperature') {
    text=text.replace(/上下火\s*\d{2,3}\s*(?:°\s*C|℃|度)?/gi,'').replace(/(?:上|下)(?:火|管)?\s*\d{2,3}\s*(?:°\s*C|℃|度)?/gi,'').replace(unified,'').trim();
    if(value!==null) text+=`${text?'\n':''}上下火${value}℃`;
    return {...baking,text,temperature:value,upperTemp:null,lowerTemp:null};
  }
  if(baking.temperature!==null) text=text.replace(unified,'').trim();
  const label=key==='upperTemp'?'上':'下',pattern=new RegExp(`${label}(?:火|管)?\\s*\\d{2,3}\\s*(?:°\\s*C|℃|度)?`,'gi');
  if(pattern.test(text)) text=text.replace(pattern,value===null?'':`${label}火${value}℃`);
  else if(value!==null) text+=`${text?'\n':''}${label}火${value}℃`;
  return {...baking,text,[key]:value,temperature:null};
}

/** 展示时去除已由数值区表达的单一时长/炉温；范围、多段计时和不同值仍保留，原数据不变。 */
export function processStepDescription(stage:TimedStage, kind:'firstRise'|'shaping'|'secondRise'|'baking', baking?:RecipeProcess['baking']): string {
  let text=stage.text;
  const times=[...text.matchAll(timePattern())];
  const consecutive=times.length>0&&times.slice(1).every((match,index)=>text.slice(times[index].index!+times[index][0].length,match.index).trim()==='');
  const qualified=times.length>0&&/(?:至少|至多|最多|最少|大约|约|不超过|不少于)[^\d，,。;；\n]{0,8}$|在\s*$/.test(text.slice(0,times[0].index));
  if(stage.minutes!==null&&consecutive&&!qualified&&minutesFromText(text)===stage.minutes) {
    const start=times[0].index!,end=times[times.length-1].index!+times[times.length-1][0].length;
    text=text.slice(0,start)+text.slice(end);
  }
  if(kind==='baking'&&baking&&(times.length===0||consecutive)) {
    const known=new Set([baking.temperature,baking.upperTemp,baking.lowerTemp].filter(value=>value!==null));
    const temperatures=[...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:℃|°\s*C|度)/gi)];
    if(temperatures.every(match=>known.has(Number(match[1])))) {
      const digits=(value:number)=>String(value).replace('.','\\.');
      if(baking.temperature!==null) text=text.replace(new RegExp(`(?:上下火\\s*)?(?<![\\d.])${digits(baking.temperature)}\\s*(?:℃|°\\s*C|度)`,'gi'),'');
      for(const [prefix,value] of [['上',baking.upperTemp],['下',baking.lowerTemp]] as const) if(value!==null) text=text.replace(new RegExp(`${prefix}(?:火|管)?\\s*${digits(value)}(?![\\d.])\\s*(?:℃|°\\s*C|度)?`,'gi'),'');
    }
  }
  const phase=kind==='firstRise'?/^(?:第一次发酵|首次发酵|基础发酵|一发|发酵)/:kind==='secondRise'?/^(?:第二次发酵|最终发酵|二发|醒发|发酵)/:kind==='baking'?/^(?:烤箱)?(?:烘烤|烤|烘焙)/:null;
  return text.split('\n').map(line=>{
    let result=line.replace(/\(\s*\)|（\s*）/g,'').trim();
    if(phase) result=result.replace(phase,'');
    return result.replace(/^[\s，,。;；：:]+|[\s，,。;；：:]+$/g,'');
  }).filter(Boolean).join('\n');
}

/** 校验流程的可选数值和文字边界；在本机、备份和 API 入口共用。 */
export function validateProcess(value: unknown): asserts value is RecipeProcess {
  const object = (v: unknown): v is Record<string, unknown> => typeof v==='object'&&v!==null&&!Array.isArray(v);
  const string = (v: unknown, max=4000) => typeof v==='string'&&v.length<=max;
  const numeric = (v: unknown, max: number, integer=false) => v===null||(typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=max&&(!integer||Number.isInteger(v)));
  if (!object(value)||!['once','twice','unknown'].includes(String(value.fermentation))) throw new Error('发酵方式无效');
  if (!string(value.preparation)||!string(value.finishing)||!string(value.notes)||!string(value.sourceText,12000)) throw new Error('制作流程文字过长或格式无效');
  for (const key of ['firstRise','shaping','secondRise','baking']) {
    const stage=value[key];
    if (!object(stage)||!string(stage.text)||!numeric(stage.minutes,10080)) throw new Error('制作步骤或时长无效');
  }
  const baking=value.baking as Record<string, unknown>;
  for (const key of ['temperature','upperTemp','lowerTemp']) if (!numeric(baking[key],500)) throw new Error('烘烤温度须大于0且不超过500℃');
  if (!numeric(value.portions,1e6,true)||!numeric(value.portionGrams,1e9)) throw new Error('分割份数或每份克重无效');
  if (!Array.isArray(value.unweighedMaterials)||value.unweighedMaterials.length>100||value.unweighedMaterials.some(name=>!string(name,80)||!(name as string).trim())) throw new Error('待补用量原料无效');
}

/** 只提示实际存在的份量矛盾，不用原文分割数反推或覆盖原料用量。 */
export function portionWarning(process: RecipeProcess, doughGrams: number): string | null {
  if (!process.portions||!process.portionGrams||!doughGrams) return null;
  const portionTotal=process.portions*process.portionGrams;
  return Math.abs(portionTotal-doughGrams)>Math.max(1,doughGrams*0.01) ? `原料合计 ${Number(doughGrams.toFixed(2))}g，${process.portions}份 × ${process.portionGrams}g = ${Number(portionTotal.toFixed(2))}g，请核对分割份量。` : null;
}
