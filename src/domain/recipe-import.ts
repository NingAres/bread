import { templates, withCoreIngredients } from '../model.ts';
import type { Ingredient, Category } from '../model.ts';
import { bakingFromText, emptyProcess, minutesFromText, portionWarning, validateProcess } from './recipe-process.ts';
import type { RecipeProcess, TimedStage } from './recipe-process.ts';
import type { Recipe } from './workspace.ts';

export type ImportMaterial = { key: string; name: string; grams: number | null; originalAmount: string; materialId: string; included: boolean };
export type RecipeImport = { name: string; materials: ImportMaterial[]; process: RecipeProcess; notices: string[] };
const aliases: Record<string,string> = {粉:'面粉',高粉:'高筋面粉',低粉:'低筋面粉',蛋液:'全蛋',鸡蛋液:'全蛋',鸡蛋:'全蛋',全蛋液:'全蛋',牛乳:'牛奶',清水:'水',纯净水:'水',食盐:'盐',细砂糖:'糖',白砂糖:'糖',砂糖:'糖',即发干酵母:'干酵母',耐高糖干酵母:'干酵母',酵母粉:'干酵母'};
const units='千克|公斤|毫克|毫升|克|斤|两|kg|mg|g|ml|升|l|个|枚|杯|汤匙|茶匙|%';
const amountRegex=()=>new RegExp(`(-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:/\\d+)?(?:\\s*[-~～至到]\\s*\\d+(?:\\.\\d+)?)?)\\s*(${units})(?![a-z])`,'gi');
const action=/一发|二发|基础发酵|首次发酵|第一次发酵|第二次发酵|最终发酵|醒发|发酵|松弛|静置|分割|切割|切分|整形|揉|搅拌|搓|擀|卷|烘烤|烤箱|烤|出炉|冷却|装饰|刷|撒/;

/** 仅做食材同义词归一化，不剥除品牌或把通用材料绑定到具体采购品牌。 */
export function materialName(text: string): string {
  const name=text.normalize('NFKC').trim().replace(/^[\s\d.、)\-•*#]+/,'').replace(/^(?:原料|材料|配料|面团材料|配方|加入|放入|倒入|使用|准备|用)[：:\s]*/,'').replace(/[：:\s]+$/,'').trim();
  return aliases[name]??name;
}

/** 返回可能的原料分类，无法确定时交给用户选择。 */
export function importCategory(name: string): Category {
  if (/面粉|高筋|低筋|全麦粉|吐司粉|高粉|低粉/.test(name)) return '面粉';
  if (/黄油/.test(name)) return '黄油';
  if (/酵母/.test(name)) return '酵母';
  if (/糖|盐/.test(name)&&!name.includes('糖浆')) return '糖盐';
  if (/奶粉|抹茶|可可|粉$/.test(name)) return '调味粉料';
  if (/水|牛奶|全蛋|蛋白|蛋黄|淡奶油|酸奶|椰浆|炼乳|蜂蜜/.test(name)) return '液体';
  return '其他配料';
}

/** 只有唯一的确切名称/同义词匹配才自动关联采购资料；不自动选品牌。 */
export function matchMaterial(name: string, library: Ingredient[]): string {
  const matches=library.filter(item=>materialName(item.name)===materialName(name));
  return matches.length===1?matches[0].id:'';
}

/** 追加步骤并重新汇总可确定的时长，范围保持未知。 */
function append(stage: TimedStage, text: string) { stage.text=stage.text?`${stage.text}\n${text}`:text; stage.minutes=minutesFromText(stage.text); }
function amountValue(text:string): number {
  if (/^-?(?:\d+(?:\.\d+)?|\.\d+)\/\d+$/.test(text)) {const [numerator,denominator]=text.split('/').map(Number);return denominator?numerator/denominator:NaN;}
  return Number(text);
}
function grams(amount: number, unit: string): number | null {
  const factors:Record<string,number>={g:1,'克':1,kg:1000,'千克':1000,'公斤':1000,mg:0.001,'毫克':0.001,'斤':500,'两':50};
  return factors[unit.toLowerCase()]===undefined||!Number.isFinite(amount)?null:amount*factors[unit.toLowerCase()];
}

/** 将常见中文教程拆成可校对草稿；原文完整保留，未提供用量或不明确的内容不编造。 */
export function recognizeRecipe(text: string, library: Ingredient[]): RecipeImport {
  if (!text.trim()||text.length>12000) throw new Error('请粘贴1至12000字的配方教程');
  const normalized=text.normalize('NFKC').replace(/\\\s*\n/g,'\n').replace(/\r/g,'');
  const lines=normalized.split(/\n+/).map(line=>line.trim()).filter(Boolean);
  const first=lines[0].replace(/^#+\s*/,'');
  const name=!amountRegex().test(first)&&!action.test(first)&&!/^(原料|材料|配方|做法|步骤)[：:]?$/.test(first)?first.slice(0,40):'导入配方';
  const process=emptyProcess(); process.sourceText=text;
  const materials:ImportMaterial[]=[]; const notices:string[]=[];
  const add=(rawName:string, weight:number|null, originalAmount:string)=>{
    const name=materialName(rawName);
    if (!name||name.length>80||/分钟|发酵|份|面团|每个|每只|一只|单个|每份|一份|^个$|^一共$/.test(name)) return;
    const previous=materials.find(item=>item.name===name);
    if (previous) {if(previous.grams===null&&weight!==null){previous.grams=weight;previous.originalAmount=originalAmount;}else if(weight!==null&&previous.grams!==weight) notices.push(`${name}出现不同用量，请核对后合并。`);return;}
    materials.push({key:`recognized-${materials.length}`,name,grams:weight,originalAmount,materialId:matchMaterial(name,library),included:true});
  };
  let current:'preparation'|'firstRise'|'shaping'|'secondRise'|'baking'|'finishing'='preparation';
  const body=lines.filter((_,index)=>!(index===0&&name!=='导入配方'));
  for (const line of body) {
    let recognizedMaterial=false;
    if (!/切割|分割|切分|每份|一份|每个|每只|面团总|烘烤|烤箱|烤/.test(line)) {
      for (const chunk of line.replace(/\|/g,' ').replace(/(?<!\d)\/|\/(?!\d)/g,',').split(/[+＋,，、;；]/)) {
        const amounts=[...chunk.matchAll(amountRegex())];
        if (!amounts.length) continue;
        const prefix=materialName(chunk.slice(0,amounts[0].index));
        const before=Boolean(prefix&&!/^(?:用|取|加入|放入|倒入)$/.test(prefix));
        for(let index=0;index<amounts.length;index++) {
          const amount=amounts[index], start=amount.index!, end=start+amount[0].length;
          const raw=before?chunk.slice(index===0?0:amounts[index-1].index!+amounts[index-1][0].length,start):chunk.slice(end,amounts[index+1]?.index??chunk.length);
          const clean=raw.replace(/(?:加入|放入|倒入|和|与|及|的|混合|备用|揉匀|搅匀|拌匀)+$/,'').trim();
          if (clean&&!action.test(clean)) {add(clean,grams(amountValue(amount[1]),amount[2]),amount[0]);recognizedMaterial=true;}
        }
      }
    }
    if (!recognizedMaterial&&amountRegex().test(line)&&!/切割|分割|切分|每份|一份|每个|每只|烘烤|烤箱|烤/.test(line)) notices.push(`这行的原料用量需要核对：${line}`);
    if (recognizedMaterial&&!action.test(line)) continue;
    for (const part of line.split(/[;；，,。]/).map(value=>value.trim()).filter(Boolean)) {
      if (/^(?:材料|原料|配料|配方|做法|步骤|制作方法)[：:]?$/.test(part)) continue;
      if (/二发|第二次发酵|二次发酵(?!法)|最终发酵|最后发酵|整形后发酵/.test(part)) current='secondRise';
      else if (/免一发|无需一发|一次发酵法|一发法|只发酵一次/.test(part)) {process.fermentation='once';current='preparation';}
      else if (/一发|基础发酵|首次发酵|第一次发酵|一次发酵(?!法)/.test(part)) current='firstRise';
      else if (/出炉|冷却|装饰|脱模/.test(part)) current='finishing';
      else if (/预热/.test(part)) current='preparation';
      else if (/烘烤|烤箱|烤|上火|下火|上\s*\d{2,3}.*下/.test(part)) current='baking';
      else if (/分割|切割|切分|松弛|静置|整形|搓|擀|卷|包入/.test(part)) current='shaping';
      else if (/揉|搅拌|混合|后油|手套膜/.test(part)) current='preparation';
      else if (/发酵|醒发/.test(part)) current=process.fermentation==='once'?'secondRise':current==='shaping'?'secondRise':'firstRise';
      if (/两次发酵|二次发酵法|二发法/.test(part)) process.fermentation='twice';
      const portions=part.match(/(?:分(?:割|切|成)?|切割|切分)\s*(\d+)\s*(?:等份|份|个)/);
      if (portions) process.portions=Number(portions[1]);
      const portion=part.match(/(?:每份|一份|每个|每只|单个)\s*(\d+(?:\.\d+)?)\s*(?:g|克)/i);
      if (portion) process.portionGrams=Number(portion[1]);
      if (current==='preparation'||current==='finishing') process[current]+=(process[current]?'\n':'')+part;
      else append(process[current],part);
    }
  }
  const instructions=body.join('\n');
  const optionalNames=['香肠','烤肠','欧芹碎','番茄酱','沙拉酱','葱花','芝麻','肉松'];
  for (const name of optionalNames) if (instructions.includes(name)||(name==='沙拉酱'&&/沙拉(?!酱)/.test(instructions))) add(name,null,'未提供用量');
  for (const match of instructions.matchAll(/([\p{L}]{1,16})\s*(?:适量|少许)/gu)) add(match[1],null,'适量');
  if (process.firstRise.text&&process.secondRise.text&&process.fermentation!=='once') process.fermentation='twice';
  process.baking=bakingFromText(process.baking.text);
  if (process.portions!==null&&(!Number.isInteger(process.portions)||process.portions<1||process.portions>1e6)) {notices.push('分割份数超出范围，请核对原文。');process.portions=null;}
  process.unweighedMaterials=materials.filter(item=>item.grams===null).map(item=>item.name);
  const mismatch=portionWarning(process,materials.reduce((total,item)=>total+(item.grams??0),0));
  if (mismatch) notices.push(mismatch);
  if (!materials.length) notices.push('未找到明确的原料用量，可手动补充或仅保存制作流程。');
  return {name,materials,process,notices};
}

/** 依据通用食材构造待补采购资料，禁止从任意品牌复制价格或推断毫升密度。 */
function unpricedMaterial(name: string, id: string): Ingredient {
  const category=importCategory(name);
  const baseId:Record<Category,string>={'面粉':'flour','液体':/全蛋|蛋白|蛋黄/.test(name)?'egg':/水/.test(name)?'water':'milk','糖盐':name.includes('盐')?'salt':'sugar','酵母':name.includes('鲜')?'fresh-yeast':'yeast','黄油':'butter','其他配料':'water','调味粉料':'milk-powder'};
  const base=templates.find(item=>item.id===baseId[category])!;
  return {...base,id,name,category,kind:category==='面粉'?'flour':category==='液体'?'liquid':'other',icon:category==='其他配料'?'bowl':base.icon,weight:0,waterPercent:category==='其他配料'?0:base.waterPercent,includeWater:category==='液体',packageGrams:null,packagePrice:null,...(category==='糖盐'?{sugarSalt:name.includes('盐')?'salt' as const:'sugar' as const}:{})};
}

/** 用户确认后生成新配方及需要入库的新材料；调用方在同一事务写入，不覆盖现有配方。 */
export function buildImportedRecipe(draft: RecipeImport, library: Ingredient[], id:()=>string=()=>crypto.randomUUID()): {recipe:Recipe;newMaterials:Ingredient[]} {
  if (!draft.name.trim()||draft.name.length>40) throw new Error('请填写40字以内的配方名称');
  if (draft.materials.length>100) throw new Error('一次最多识别100种原料');
  const process=structuredClone(draft.process), newMaterials:Ingredient[]=[], items:Ingredient[]=[];
  process.unweighedMaterials=[];
  for (const row of draft.materials.filter(item=>item.included)) {
    if (!row.name.trim()||row.name.length>32) throw new Error('请填写1至32字的原料名称');
    if (row.grams===null) {process.unweighedMaterials.push(row.name.trim());continue;}
    if (!Number.isFinite(row.grams)||row.grams<=0||row.grams>1e9) throw new Error(`${row.name}用量须大于0且不超过10亿克`);
    const source=row.materialId?library.find(item=>item.id===row.materialId):undefined;
    if (row.materialId&&!source) throw new Error(`${row.name}对应的原料已不存在，请重新选择`);
    const material=source??newMaterials.find(item=>item.name===row.name.trim())??unpricedMaterial(row.name.trim(),id());
    if (!source&&!newMaterials.some(item=>item.id===material.id)) newMaterials.push(material);
    const previous=items.find(item=>item.id===material.id);
    if (previous) previous.weight+=row.grams;else items.push({...material,weight:row.grams});
  }
  if (!items.length&&!process.firstRise.text&&!process.secondRise.text&&!process.baking.text&&!process.preparation&&!process.finishing&&!process.shaping.text) throw new Error('至少填写一项原料用量或制作步骤');
  validateProcess(process);
  return {recipe:{id:id(),name:draft.name.trim(),items:withCoreIngredients(items),loaves:process.portions??1,target:72,process},newMaterials};
}
