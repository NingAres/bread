import { categories, drinkTypes, units } from '../model.ts';
import type { Ingredient, PreRecipe, Recipe, Part, BasePart, Step, Trial, Unit } from '../model.ts';
export type Workspace = { schema:1; app:'drink'; recipes:Recipe[]; library:Ingredient[]; preRecipes:PreRecipe[]; usage:Record<string,number> };
export const emptyWorkspace = (): Workspace => ({schema:1,app:'drink',recipes:[],library:[],preRecipes:[],usage:{}});
/** 初次使用为空库，示例由用户主动载入，避免将演示配方写入真实账号。 */
export const initialWorkspace = emptyWorkspace;
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical((value as Record<string,unknown>)[key])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
export const same = (a:unknown,b:unknown) => canonical(a) === canonical(b);
function assert(ok:unknown,message:string): asserts ok { if (!ok) throw new Error(message); }
function object(v:unknown): asserts v is Record<string,unknown> { assert(v && typeof v==='object' && !Array.isArray(v),'数据格式无效'); }
function text(v:unknown,label:string,max=120,empty=false): asserts v is string { assert(typeof v==='string' && (empty || v.trim().length>0) && v.length<=max && !['__proto__','constructor','prototype'].includes(v),`${label}无效`); }
function numeric(v:unknown,label:string,min=0,max=1e9): asserts v is number { assert(typeof v==='number' && Number.isFinite(v) && v>=min && v<=max,`${label}超出有效范围`); }
function nullable(v:unknown,label:string,min=0,max=1e9) { if(v!==null) numeric(v,label,min,max); }
function list(v:unknown,label:string,max=500): asserts v is unknown[] { assert(Array.isArray(v) && v.length<=max,`${label}格式无效或数量超限`); }
function unique(v:{id:string}[]) { assert(new Set(v.map(i=>i.id)).size===v.length,'存在重复编号'); }
function unit(v:unknown): asserts v is Unit { assert(units.includes(v as Unit),'计量单位无效'); }
function material(v:unknown): asserts v is Ingredient { object(v);text(v.id,'原料编号');text(v.name,'原料名称',80);assert(categories.includes(v.category as never),'原料分类无效');unit(v.packageUnit);nullable(v.packageAmount,'包装净含量',0.001);nullable(v.packagePrice,'采购价格');nullable(v.density,'g/mL 换算系数',0.00001,100); }
function basePart(v:unknown): asserts v is BasePart { object(v);text(v.ingredientId,'原料引用');numeric(v.amount,'用量',0.001);unit(v.unit); }
function base(v:unknown): asserts v is PreRecipe { object(v);text(v.id,'茶底编号');text(v.name,'茶底名称',80);list(v.parts,'茶底原料',100);for(const p of v.parts)basePart(p);assert(['热泡','冷泡','煮制','萃取','其他'].includes(String(v.method)),'泡制方法无效');nullable(v.temperature,'温度',0,150);nullable(v.minutes,'时长',0,100000);nullable(v.yieldAmount,'实际产量',0.001);unit(v.yieldUnit);nullable(v.density,'茶底换算系数',0.00001,100);text(v.notes,'茶底备注',10000,true);assert(new Set(v.parts.map(p=>(p as BasePart).ingredientId)).size===v.parts.length,'茶底组成原料重复'); }
function part(v:unknown): asserts v is Part { object(v);text(v.id,'组成编号');assert(Boolean(v.ingredientId)!==Boolean(v.preRecipeId),'组成必须引用一种原料或预制配方');if(v.ingredientId!==undefined)text(v.ingredientId,'原料引用');if(v.preRecipeId!==undefined)text(v.preRecipeId,'茶底引用');numeric(v.amount,'用量');unit(v.unit); }
function steps(v:unknown): asserts v is Step[] { list(v,'制作步骤',100);for(const p of v){object(p);text(p.id,'步骤编号');text(p.text,'步骤内容',3000);nullable(p.minutes,'步骤时长',0,100000);nullable(p.temperature,'步骤温度',0,300);}unique(v as Step[]); }
function definition(v:Record<string,unknown>) {text(v.name,'配方名称',80);assert(drinkTypes.includes(v.category as never),'饮品分类无效');numeric(v.cups,'杯数',1,10000);assert(Number.isInteger(v.cups),'杯数应为整数');list(v.items,'配方组成',100);for(const p of v.items)part(p);unique(v.items as Part[]);steps(v.steps);text(v.notes,'配方备注',10000,true);}
/** 在存储、备份、同步和API边界验证；拒绝面包数据、无效计量、伪造快照和悬空引用。 */
export function validateWorkspace(value:unknown): Workspace {
  object(value);assert(value.schema===1 && value.app==='drink','不是支持的饮方数据，请检查应用与版本');list(value.recipes,'配方');list(value.library,'原料');list(value.preRecipes,'预制配方',200);object(value.usage);
  for(const raw of value.library)material(raw);unique(value.library as Ingredient[]);
  const ids=new Set((value.library as Ingredient[]).map(i=>i.id));
  for(const p of value.preRecipes){base(p);assert(p.parts.every(i=>ids.has(i.ingredientId)),'茶底引用的原料不存在');}unique(value.preRecipes as PreRecipe[]);
  for(const r of value.recipes){object(r);text(r.id,'配方编号');definition(r);list(r.trials,'试做记录',1000);
    for(const t of r.trials){object(t);text(t.id,'试做编号');text(t.date,'试做日期',40);assert(/^\d{4}-\d{2}-\d{2}$/.test(t.date)&&!Number.isNaN(Date.parse(t.date)),'试做日期无效');numeric(t.score,'评分',1,5);assert(Number.isInteger(t.score),'评分应为整数');text(t.notes,'试做笔记',10000,true);text(t.changes,'改良记录',10000,true);numeric(t.cost,'历史成本');assert(typeof t.complete==='boolean','历史成本状态无效');object(t.snapshot);definition(t.snapshot);list(t.snapshot.materials,'快照原料');list(t.snapshot.bases,'快照茶底',200);for(const m of t.snapshot.materials)material(m);for(const b of t.snapshot.bases)base(b);}
    // Older trials only have a calendar date and an overall score.
    for(const trial of r.trials as Trial[]){
      if(trial.time!==undefined)assert(typeof trial.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(trial.time),'试做时间无效');
      if(trial.needsImprovement!==undefined)assert(typeof trial.needsImprovement==='boolean','改良状态无效');
      if(trial.ratings!==undefined){
        object(trial.ratings);
        for(const score of [trial.ratings.blend,trial.ratings.sweetness,trial.ratings.texture]){
          numeric(score,'分项评分',1,5);assert(Number.isInteger(score),'评分应为整数');
        }
      }
    }
    unique(r.trials as Trial[]);
    for(const p of r.items as Part[])assert(p.ingredientId ? ids.has(p.ingredientId) : (value.preRecipes as PreRecipe[]).some(b=>b.id===p.preRecipeId),'配方引用的原料或茶底不存在');
  }
  unique(value.recipes as Recipe[]);assert(Object.keys(value.usage).length<=1000,'使用记录超限');for(const [key,count]of Object.entries(value.usage)){text(key,'记录编号');numeric(count,'使用次数',0,Number.MAX_SAFE_INTEGER);}
  return structuredClone(value) as Workspace;
}
