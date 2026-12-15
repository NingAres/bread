import type { Category, DrinkType, Ingredient, Part, Step, Unit } from '../model.ts';
import type { Workspace } from './workspace.ts';

export type Row = {
  name:string; amount:string; unit:Unit; category:Category; categoryChosen?:boolean;
  source?:{ingredientId:string}|{preRecipeId:string};
};

export function classify(name:string):Category {
  if(/糖|粉|蜂蜜/.test(name))return '风味配料';
  if(/冰块|冰水|^冰$|水$/.test(name))return '水与冰';
  if(/咖啡|浓缩/.test(name))return '咖啡';
  if(/厚椰乳|椰浆|乳基底|咖奶/.test(name))return '乳基底';
  if(/奶|乳/.test(name))return '奶';
  if(/茶|乌龙|普洱/.test(name))return '茶叶';
  if(/豆|芝麻|花生|核桃|燕麦/.test(name))return '豆谷坚果';
  if(/果|汁|石榴|桃|橙|莓|柠檬|葡萄|西瓜|香蕉|荔枝/.test(name))return '水果';
  return '风味配料';
}

const heading=/^(?:制作方法|制作步骤|制作流程|操作流程|操作步骤|做法|步骤|流程|方法|操作)(?:\s*[:：]\s*|$)/;
const ordinal=/^(?:第[一二三四五六七八九十\d]+步|步骤\s*\d+|[①-⑩]|\d+[、)）]|[一二三四五六七八九十]+、|\d+\.(?!\d))\s*[:：]?\s*/;
const action=/^(?:先|再|然后|最后|将|把|用|加入|倒入|放入|取|加冰|搅拌|摇匀|混合|雪克|过滤|捣|泡茶|冲泡|冷藏|装杯|出杯|煮)/;

/** 复杂时长和范围只保留原话，不把其中一段当成整步的参数。 */
export function parseSteps(text:string):Step[] {
  return text.split(/[\n;；。→]+|\s+(?=\d+[、)）]|\d+\.(?!\d))/).map(s=>s.trim().replace(heading,'').replace(ordinal,'')).filter(Boolean).map(text=>{
    const times=[...text.matchAll(/(\d+(?:\.\d+)?)\s*(分钟|分|秒|小时|min|s\b)/gi)];
    const temps=[...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:℃|°\s*C?|度)/gi)];
    const range=/\d\s*[-–—~～至到]\s*\d/.test(text);
    const time=times.length===1&&!range?times[0]:null;
    const minutes=time?Number(time[1])*(time[2]==='小时'?60:/秒|^s$/i.test(time[2])?1/60:1):null;
    const temperature=temps.length===1&&!range?Number(temps[0][1]):null;
    return {id:crypto.randomUUID(),text,minutes,temperature};
  });
}

function readAmount(token:string) {
  if(token.length>110||/\d\s*(?:[-~～至到]|kg|千克|公斤|斤|升|L|勺|颗|片|个|杯|分钟|秒|℃|°)/i.test(token))return null;
  const before=token.match(/^(\d+(?:\.\d+)?)\s*(毫升|克|ml|cc|g)?\s*(.+)$/i);
  const after=token.match(/^(.+?)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(毫升|克|ml|cc|g)?$/i);
  if(!before&&!after)return null;
  const [name,amount,suffix]=before?[before[3],before[1],before[2]]:[after![1],after![2],after![3]];
  if(!/[^\d\s.]/.test(name)||/^(?:秒|分钟|度|℃|°|杯|勺|颗|片|个|kg|升|到|至|[-~～])|[-~～至到]$/i.test(name))return null;
  const unit:Unit=/^(ml|毫升)$/i.test(suffix)?'mL':/^cc$/i.test(suffix)?'cc':'g';
  return {name:name.trim(),amount,unit};
}

export function recognize(text:string,workspace:Workspace) {
  const rows:Row[]=[], instructions:string[]=[], skipped:string[]=[];
  let name='',inSteps=false;
  const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  for(const [index,line] of lines.entries()){
    const material=line.replace(/^(?:原料|配料|材料|配方|用料)(?:\s*[:：]\s*|$)/,'');
    if(!material)continue;
    const body=material.replace(ordinal,'');
    if(inSteps||heading.test(line)||action.test(body)||/\d\s*(?:℃|°|度|秒|分钟)/.test(body)||
      (rows.length>0&&(body!==material&&!readAmount(body)||/搅拌|捣碎|摇匀|倒入|放入|加入|混匀|打碎/.test(body)))){
      inSteps=true;instructions.push(line);continue;
    }
    const tokens=body.split(/[+＋、,，;；]/).map(s=>s.trim()).filter(Boolean);
    if(index===0&&tokens.length===1&&!readAmount(body)&&material===line){
      name=line.replace(/^(?:名称|饮品名|配方名称)\s*[:：]\s*/,'');continue;
    }
    for(const token of tokens){
      const value=readAmount(token);
      if(!value){skipped.push(token);continue;}
      const raw=workspace.library.filter(i=>i.name===value.name);
      const bases=workspace.preRecipes.filter(i=>i.name===value.name);
      const source=raw.length+bases.length!==1?undefined:raw.length?{ingredientId:raw[0].id}:{preRecipeId:bases[0].id};
      rows.push({...value,source,category:classify(value.name)});
    }
  }
  const has=(category:Category)=>rows.some(r=>r.category===category);
  const category:DrinkType=/奶昔/.test(name)?'奶昔':/咖啡|拿铁/.test(name)||has('咖啡')?'咖啡':
    /奶茶/.test(name)?'奶茶':has('水果')?'果茶':has('豆谷坚果')?'养生':has('奶')||has('乳基底')?'奶茶':'纯茶';
  return {name,category,rows,steps:parseSteps(instructions.join('\n')),skipped};
}

/** 仅确认时生成采购条目，同一原料分次加入仍共用一份采购资料。 */
export function resolveRows(rows:Row[],workspace:Workspace) {
  const additions:Ingredient[]=[];
  const items:Part[]=rows.map(row=>{
    const part={id:crypto.randomUUID(),amount:Number(row.amount),unit:row.unit};
    if(row.source)return {...part,...row.source};
    const name=row.name.trim();
    if(!name)throw new Error('请填写原料名称');
    const existing=workspace.library.filter(i=>i.name.trim()===name);
    const bases=workspace.preRecipes.filter(i=>i.name.trim()===name);
    if(existing.length+bases.length>1)throw new Error(`「${name}」有多个同名材料，请选择具体原料或茶底`);
    if(bases.length)return {...part,preRecipeId:bases[0].id};
    let raw=existing[0]??additions.find(i=>i.name===name);
    if(!raw){
      raw={id:crypto.randomUUID(),name,category:row.category,packageUnit:row.unit,packagePrice:null,packageAmount:null,density:null};
      additions.push(raw);
    }
    return {...part,ingredientId:raw.id};
  });
  return {items,additions};
}
