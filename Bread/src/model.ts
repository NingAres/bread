/** 配方数据与纯计算；持久化和云同步由独立数据层负责。 */
export type Kind = 'flour' | 'liquid' | 'other' | 'preRecipe';
export const categories = ['面粉', '液体', '糖盐', '酵母', '黄油', '其他配料', '调味粉料'] as const;
export type Category = typeof categories[number];
export type PreRecipe = { id: string; name: string; parts: { ingredientId: string; weight: number }[] };
export type CoreSlot = 'flour' | 'liquid' | 'sugar' | 'butter' | 'salt' | 'yeast';
export const coreLabels: Record<CoreSlot,string> = {flour:'面粉',liquid:'液体',sugar:'糖',butter:'黄油',salt:'盐',yeast:'酵母'};
export type Ingredient = {
  id: string; name: string; coreSlot?: CoreSlot; sugarSalt?: 'sugar'|'salt'; addedAt?: number; category: Category; preRecipeId?: string; components?: Ingredient[]; kind: Kind; icon: string; weight: number;
  waterPercent: number; includeWater: boolean;
  packageGrams: number | null; packagePrice: number | null;
};
export const templates: Ingredient[] = [
  { id: 'flour', category: '面粉', name: '高筋面粉', kind: 'flour', icon: 'flour', weight: 250, waterPercent: 0, includeWater: false, packageGrams: 1500, packagePrice: 31.9 },
  { id: 'milk', category: '液体', name: '牛奶', kind: 'liquid', icon: 'milk', weight: 150, waterPercent: 90, includeWater: true, packageGrams: 250, packagePrice: 6 },
  { id: 'egg', category: '液体', name: '全蛋', kind: 'liquid', icon: 'egg', weight: 50, waterPercent: 76, includeWater: true, packageGrams: 250, packagePrice: 5 },
  { id: 'sugar', category: '糖盐', name: '糖', kind: 'other', icon: 'sugar', weight: 25, waterPercent: 0, includeWater: false, packageGrams: 800, packagePrice: 9 },
  { id: 'butter', category: '黄油', name: '黄油', kind: 'other', icon: 'butter', weight: 25, waterPercent: 16, includeWater: false, packageGrams: 500, packagePrice: 84 },
  { id: 'yeast', category: '酵母', name: '即发干酵母', kind: 'other', icon: 'yeast', weight: 3, waterPercent: 5, includeWater: false, packageGrams: 100, packagePrice: 5.5 },
  { id: 'salt', category: '糖盐', name: '盐', kind: 'other', icon: 'salt', weight: 3, waterPercent: 0, includeWater: false, packageGrams: 500, packagePrice: 2.5 },
  { id: 'water', category: '液体', name: '水', kind: 'liquid', icon: 'water', weight: 0, waterPercent: 100, includeWater: true, packageGrams: 1000, packagePrice: 0 },
];

/** 返回独立的示例配方原料，仅供首次初始化使用。 */
export function initialIngredients(): Ingredient[] { return templates.slice(0, 7).map(i => ({ ...i })); }

/** 预食谱按组成原料逐项求和；普通原料按含水率计算，返回克重。 */
export function split(i: Ingredient): { flour: number; water: number } {
  if (i.kind === 'flour') return { flour: i.weight, water: 0 };
  if (i.kind === 'preRecipe') {
    const total = calculate(i.components ?? []);
    return { flour: total.flour, water: total.water };
  }
  return { flour: 0, water: i.includeWater ? i.weight * i.waterPercent / 100 : 0 };
}

/** 未填价或零价默认不计成本；正价缺包装净重返回 null，不在行级取整。 */
export function ingredientCost(i: Ingredient): number | null {
  if (i.weight === 0) return 0;
  if (i.kind === 'preRecipe') { const total = calculate(i.components ?? []); return total.missingPrices ? null : total.cost; }
  if (i.packagePrice === null || i.packagePrice === 0) return 0;
  if (i.packageGrams === null || i.packageGrams <= 0) return null;
  return i.weight * i.packagePrice / i.packageGrams;
}

/** 图表使用已知部分成本，避免预食谱有一项缺价就隐藏其他已知费用。 */
export function knownCost(i: Ingredient): number {
 return i.kind === 'preRecipe' ? calculate(i.components ?? []).cost : ingredientCost(i) ?? 0;
}

/** 根据同一原料集合汇总分母、水量及已知成本，零面粉的比率为 null。 */
export function calculate(items: Ingredient[]) {
  let flour = 0, water = 0, dough = 0, cost = 0, missingPrices = 0;
  for (const i of items) {
    const part = split(i); flour += part.flour; water += part.water; dough += i.weight;
    const amount = ingredientCost(i);
    if (i.kind === 'preRecipe') { const detail = calculate(i.components ?? []); missingPrices += detail.missingPrices; cost += detail.cost; }
    else if (amount === null) missingPrices++; else cost += amount;
  }
  return { flour, water, dough, cost, missingPrices, hydration: flour > 0 ? water / flour * 100 : null };
}
/** 输入草稿暂为空时显示破折号，避免把 NaN/Infinity 暴露到界面。 */
export const number = (v: number, digits = 1) => Number.isFinite(v) ? new Intl.NumberFormat('zh-CN', { maximumFractionDigits: digits }).format(v) : '—';
export const money = (v: number) => Number.isFinite(v) ? new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', currencyDisplay: 'narrowSymbol' }).format(v) : '—';

/** 常用材料仅预置参考含水率；未采购材料留空价格。 */
const extras: [string, string, Category, Kind, string, number, boolean][] = [
 ['bread-flour','日式吐司粉','面粉','flour','flour',0,false],
 ['all-purpose','中筋面粉','面粉','flour','flour',0,false],
 ['cake-flour','低筋面粉','面粉','flour','flour',0,false],
 ['whole-wheat','全麦粉','面粉','flour','flour',0,false],
 ['rye','黑麦粉','面粉','flour','flour',0,false],
 ['cream','淡奶油','液体','liquid','milk',60,true],
 ['yogurt','原味酸奶','液体','liquid','milk',85,true],
 ['brown-sugar','红糖','糖盐','other','sugar',0,false],
 ['fresh-yeast','鲜酵母','酵母','other','yeast',68,false],
 ['salted-butter','有盐黄油','黄油','other','butter',16,false],
 ['raisin','葡萄干','其他配料','other','fruit',15,false],
 ['cranberry','蔓越莓干','其他配料','other','fruit',15,false],
 ['walnut','核桃仁','其他配料','other','nut',4,false],
 ['almond','杏仁片','其他配料','other','nut',4,false],
 ['sesame','黑芝麻','其他配料','other','grain',5,false],
 ['milk-powder','奶粉','调味粉料','other','powder',3,false],
 ['matcha','抹茶粉','调味粉料','other','leaf',5,false],
 ['cocoa','可可粉','调味粉料','other','powder',5,false],
 ['cinnamon','肉桂粉','调味粉料','other','powder',5,false],
];
for (const [id,name,category,kind,icon,waterPercent,includeWater] of extras) templates.push({id,name,category,kind,icon,waterPercent,includeWater,weight:0,packagePrice:null,packageGrams:null});
export const initialPreRecipes: PreRecipe[] = [{ id:'zhongzhong', name:'中种', parts:[{ingredientId:'flour',weight:100},{ingredientId:'water',weight:60}] }];

/** 按所用总质量缩放预食谱，动态读取材料库的含水率和价格；不允许嵌套。 */
export function preRecipeUse(pre: PreRecipe, library: Ingredient[], weight?: number): Ingredient {
 const base = pre.parts.reduce((sum,p)=>sum+p.weight,0);
 const amount = weight ?? base;
 return {id:pre.id,preRecipeId:pre.id,name:pre.name,kind:'preRecipe',category:'其他配料',icon:'bowl',weight:amount,waterPercent:0,includeWater:true,packagePrice:null,packageGrams:null,
 components:pre.parts.map(p=>{const raw=library.find(i=>i.id===p.ingredientId); if(!raw) throw new Error('预食谱原料不存在'); return {...raw,weight:base>0?p.weight*amount/base:0};})};
}
/** 图标与采购价取原料库当前资料；保留配方用量和计水设置，预食谱按源组成重新解析。 */
export function resolveItems(items: Ingredient[], library: Ingredient[], pres: PreRecipe[]): Ingredient[] {
 return items.map(i=>{
  if(i.preRecipeId) { const pre=pres.find(p=>p.id===i.preRecipeId); return pre?preRecipeUse(pre,library,i.weight):i; }
  const source=library.find(raw=>raw.id===i.id);
  return source?{...i,icon:source.icon,packageGrams:source.packageGrams,packagePrice:source.packagePrice}:i;
 });
}

export type UsageCounts = Record<string, number>;
/** 分类内按已确认的使用次数降序，再按添加时间降序；内置材料无历史时间，保持稳定顺序。 */
export function sortIngredients(items: Ingredient[], usage: UsageCounts): Ingredient[] {
 return [...items].sort((a,b)=>(usage[b.id]??0)-(usage[a.id]??0)||(b.addedAt??0)-(a.addedAt??0));
}
/** 示例的初始使用次数取自实际配方和预食谱引用，不编造历史点击。 */
export function initialUsage(): UsageCounts {
 const counts: UsageCounts = {};
 for(const item of initialIngredients()) counts[item.id]=(counts[item.id]??0)+1;
 for(const pre of initialPreRecipes) for(const part of pre.parts) counts[part.ingredientId]=(counts[part.ingredientId]??0)+1;
 return counts;
}

/** 新配方的六个基础槽位仅代表类别，不预选库中品牌；重置时也使用相同占位数据。 */
export function newRecipeIngredients(_library: Ingredient[]): Ingredient[] {
 const ids = ['flour','water','sugar','butter','salt','yeast'];
 const slots: CoreSlot[] = ['flour','liquid','sugar','butter','salt','yeast'];
 return ids.map((id,index)=>({...templates.find(i=>i.id===id)!,id:`core-${slots[index]}`,name:coreLabels[slots[index]],coreSlot:slots[index],weight:0,packageGrams:null,packagePrice:null}));
}

/** 移除基础项时原位恢复待填写卡片；额外原料直接移除，其他项目的顺序与数据不变。 */
export function removeRecipeIngredient(items: Ingredient[], item: Ingredient): Ingredient[] {
 return item.coreSlot ? items.map(current=>current.coreSlot===item.coreSlot ? newRecipeIngredients([]).find(placeholder=>placeholder.coreSlot===item.coreSlot)! : current) : items.filter(current=>current.id!==item.id);
}

/** 兼容早期没有槽位标记的已存配方；保留已填数据，缺项补占位，额外原料排在六项之后。 */
export function withCoreIngredients(items: Ingredient[]): Ingredient[] {
 const remaining = [...items];
 const core = newRecipeIngredients([]).map(placeholder=>{
  const slot=placeholder.coreSlot!;
  let index=remaining.findIndex(item=>item.coreSlot===slot);
  if(index<0) index=remaining.findIndex(item=>!item.coreSlot&&coreMaterials(slot,[item]).length>0);
  if(index<0) return placeholder;
  const [item]=remaining.splice(index,1);
  return item.weight===0?placeholder:{...item,coreSlot:slot};
 });
 return [...core,...remaining];
}
/** 基础材料只开放对应分类；糖和盐在同一大类下分别选取。 */
export function coreMaterials(slot: CoreSlot, library: Ingredient[]): Ingredient[] {
 const category: Record<CoreSlot,Category> = {flour:'面粉',liquid:'液体',sugar:'糖盐',salt:'糖盐',butter:'黄油',yeast:'酵母'};
 return library.filter(i=>i.category===category[slot]&&(!(slot==='sugar'||slot==='salt')||(i.sugarSalt??(i.id==='salt'?'salt':'sugar'))===slot));
}
