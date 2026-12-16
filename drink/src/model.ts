/** 饮品计量、泡制与成本；质量和体积分别汇总，转换依赖显式密度。 */
export const units = ['g', 'mL', 'cc'] as const;
export type Unit = typeof units[number];
export const categories = ['茶叶', '奶', '乳基底', '水果', '风味配料', '咖啡', '豆谷坚果', '水与冰'] as const;
export type Category = typeof categories[number];
export const drinkTypes = ['纯茶', '奶茶', '奶昔', '果茶', '咖啡', '养生'] as const;
export type DrinkType = typeof drinkTypes[number];
export type Ingredient = { id: string; name: string; category: Category; packageAmount: number | null; packageUnit: Unit; packagePrice: number | null; density: number | null };
export type Part = { id: string; ingredientId?: string; preRecipeId?: string; amount: number; unit: Unit };
export type BasePart = { ingredientId: string; amount: number; unit: Unit };
export type PreRecipe = { id: string; name: string; parts: BasePart[]; method: '热泡'|'冷泡'|'煮制'|'萃取'|'其他'; temperature: number | null; minutes: number | null; yieldAmount: number | null; yieldUnit: Unit; density: number | null; notes: string };
export type Step = { id: string; text: string; minutes: number | null; temperature: number | null };
export type RecipeSnapshot = { name: string; category: DrinkType; cups: number; items: Part[]; steps: Step[]; notes: string; materials: Ingredient[]; bases: PreRecipe[] };
export type Ratings = {blend:number;sweetness:number;texture:number};
export type Trial = { id: string; date: string; time?:string; score: number; ratings?:Ratings; needsImprovement?:boolean; notes: string; changes: string; snapshot: RecipeSnapshot; cost: number; complete: boolean };
export type Recipe = { id: string; name: string; category: DrinkType; cups: number; items: Part[]; steps: Step[]; notes: string; trials: Trial[] };
export const money = (value: number) => new Intl.NumberFormat('zh-CN', { style:'currency', currency:'CNY', currencyDisplay:'narrowSymbol' }).format(value);
export const number = (value: number, digits = 2) => Number.isFinite(value) ? new Intl.NumberFormat('zh-CN', { maximumFractionDigits:digits }).format(value) : '—';

/** cc 与 mL 等价；跨质量／体积时缺密度返回 null，不假设牛奶或糖浆等同于水。 */
export function convert(amount: number, from: Unit, to: Unit, density: number | null): number | null {
  if ((from === 'g') === (to === 'g')) return amount;
  if (density === null || density <= 0 || !Number.isFinite(density)) return null;
  return from === 'g' ? amount / density : amount * density;
}
export type Cost = { cost: number; issues: string[] };
/** 采购成本按净含量分摊，缺价或缺换算信息保留可见问题，不伪造完整成本。 */
export function materialCost(raw: Ingredient, amount: number, unit: Unit): Cost {
  if (amount === 0) return { cost:0, issues:[] };
  if (raw.packagePrice === null) return { cost:0, issues:[`${raw.name}：待补采购价格`] };
  if (raw.packagePrice === 0) return { cost:0, issues:[] };
  if (!raw.packageAmount) return { cost:0, issues:[`${raw.name}：待补包装净含量`] };
  const converted = convert(amount, unit, raw.packageUnit, raw.density);
  if (converted === null) return { cost:0, issues:[`${raw.name}：待补 g/mL 换算系数`] };
  return { cost:converted * raw.packagePrice / raw.packageAmount, issues:[] };
}
/** 计算传入的原料明细。茶底先按本次用量展开，其他预制品按整批计价。 */
export function baseCost(base: PreRecipe, library: Ingredient[]): Cost {
  const result: Cost = { cost:0, issues:base.parts.length?[]:[`${base.name}：待补投入原料`] };
  for (const part of base.parts) {
    const raw = library.find(item => item.id === part.ingredientId);
    const value = raw ? materialCost(raw, part.amount, part.unit) : { cost:0, issues:['预制配方原料已不存在'] };
    result.cost += value.cost; result.issues.push(...value.issues);
  }
  return result;
}
/** 返回配方已知成本、缺失资料、分别录入的质量／体积和每行成本。 */
export function calculate(recipe: Pick<Recipe,'items'|'cups'>, library: Ingredient[], bases: PreRecipe[]) {
  const result = { cost:0, issues:[] as string[], volume:0, mass:0, rows:[] as (Cost & { part:Part; name:string; category:string })[], complete:true };
  for (const part of recipe.items) {
    let value: Cost, name:string, category:string;
    if (part.preRecipeId) {
      const base = bases.find(item => item.id === part.preRecipeId);
      name = base?.name ?? '已删除的茶底'; category = '预制配方';
      if (!base) value = {cost:0,issues:[`${name}不存在`]};
      else if (part.amount === 0) value = {cost:0,issues:[]};
      else if (brewMetrics(base,library).ratio!==null) {
        const volume=convert(part.amount,part.unit,'mL',base.density);
        value=volume===null?{cost:0,issues:[`${base.name}：请使用 mL 或 cc`]}
          :baseCost({...base,parts:brewParts(base,library,volume)},library);
      } else {
        const amount = convert(part.amount, part.unit, base.yieldUnit, base.density);
        const batch = baseCost(base, library);
        if (!base.yieldAmount) value = {cost:0,issues:[...batch.issues,`${base.name}：待补实际产量`]};
        else if (amount === null) value = {cost:0,issues:[...batch.issues,`${base.name}：待补 g/mL 换算系数`]};
        else value = {cost:batch.cost * amount / base.yieldAmount,issues:batch.issues};
      }
    } else {
      const raw = library.find(item => item.id === part.ingredientId);
      name = raw?.name ?? '已删除的原料'; category = raw?.category ?? '';
      value = raw ? materialCost(raw,part.amount,part.unit) : {cost:0,issues:[`${name}不存在`]};
    }
    result.cost += value.cost; result.issues.push(...value.issues);
    if (part.unit === 'g') result.mass += part.amount; else result.volume += part.amount;
    result.rows.push({...value,part,name,category});
  }
  result.issues = [...new Set(result.issues)]; result.complete = result.issues.length === 0;
  return { ...result, perCup:result.cost / recipe.cups };
}
/** 制作杯数缩放只修改原料量；茶底定义与历史试做快照保持原样。 */
export function scaleRecipe(recipe: Recipe, cups: number): Recipe {
  if (!Number.isInteger(cups) || cups < 1 || cups > 10000) throw new Error('杯数应为 1–10000 的整数');
  return {...recipe,cups,items:recipe.items.map(item=>({...item,amount:item.amount * cups / recipe.cups}))};
}
/** 返回茶水比（g:mL）及同量纲出汤差额，缺少必要计量时不推测。 */
export function brewMetrics(base: PreRecipe, library: Ingredient[]) {
  let tea = 0, water = 0;
  for (const part of base.parts) {
    const raw = library.find(item=>item.id===part.ingredientId); if (!raw) continue;
    if (raw.category === '茶叶') tea += convert(part.amount,part.unit,'g',raw.density) ?? 0;
    if (raw.category === '水与冰') water += convert(part.amount,part.unit,'mL',raw.density) ?? 0;
  }
  const output = base.yieldAmount === null ? null : convert(base.yieldAmount,base.yieldUnit,'mL',base.density);
  return { ratio:tea > 0 && water > 0 ? water / tea : null, water, loss:output !== null && water > 0 ? Math.max(0,water-output) : null };
}

/** 茶水比按 g:mL，配方中的茶底体积就是备水量；不将旧批次的出汤率再叠加一次。 */
export function brewParts(base:PreRecipe,library:Ingredient[],volume:number):BasePart[]{
  const {water,ratio}=brewMetrics(base,library);
  if(ratio===null)throw new Error('请填写茶水比');
  return base.parts.map(p=>({...p,amount:p.amount*volume/water}));
}

/** 仅调整茶叶比例，保留拼配中各茶叶的相对用量和历史采购引用。 */
export function setTeaRatio(base:PreRecipe,library:Ingredient[],ratio:number):PreRecipe{
  if(!Number.isFinite(ratio)||ratio<=0)throw new Error('茶水比应大于 0');
  const previous=brewMetrics(base,library).ratio;
  if(previous===null)throw new Error('缺少茶叶或水');
  return {...base,parts:base.parts.map(p=>library.find(i=>i.id===p.ingredientId)?.category==='茶叶'
    ?{...p,amount:p.amount*previous/ratio}:p)};
}
/** 试做保留当时配方、原料资料和茶底，独立于后续改配比或改采购价格。 */
export function snapshot(recipe: Recipe, library: Ingredient[], bases: PreRecipe[]): RecipeSnapshot {
  const {trials:_,id:__,...definition} = recipe;
  const baseIds=new Set(recipe.items.flatMap(part=>part.preRecipeId?[part.preRecipeId]:[]));
  const usedBases=bases.filter(base=>baseIds.has(base.id));
  const rawIds=new Set([...recipe.items.flatMap(part=>part.ingredientId?[part.ingredientId]:[]),...usedBases.flatMap(base=>base.parts.map(part=>part.ingredientId))]);
  return structuredClone({...definition,materials:library.filter(raw=>rawIds.has(raw.id)),bases:usedBases});
}
