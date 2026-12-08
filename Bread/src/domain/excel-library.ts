import type { Ingredient, Category } from "../model.ts";
import { templates } from "../model.ts";

/** 原工作簿成本库逐行快照；r34 的33g规格待核实，不能直接用于计价。 */
export const excelCostRows = [
  {
    "row": 4,
    "name": "新良高筋面粉",
    "grams": 1000,
    "price": 14
  },
  {
    "row": 5,
    "name": "王后硬红高筋面粉",
    "grams": 1500,
    "price": 31.9
  },
  {
    "row": 6,
    "name": "王后柔风吐司粉",
    "grams": 2500,
    "price": 54.4
  },
  {
    "row": 7,
    "name": "低筋面粉",
    "grams": 1000,
    "price": 13.8
  },
  {
    "row": 8,
    "name": "水",
    "grams": 500,
    "price": 2
  },
  {
    "row": 9,
    "name": "牛奶",
    "grams": 3000,
    "price": 29.9
  },
  {
    "row": 10,
    "name": "全蛋",
    "grams": 50,
    "price": 1
  },
  {
    "row": 11,
    "name": "总统黄油",
    "grams": 500,
    "price": 62.9
  },
  {
    "row": 12,
    "name": "安佳黄油",
    "grams": 400,
    "price": 45.9
  },
  {
    "row": 13,
    "name": "多美鲜黄油",
    "grams": 454,
    "price": 33.9
  },
  {
    "row": 14,
    "name": "其他黄油",
    "grams": null,
    "price": null
  },
  {
    "row": 15,
    "name": "玉米油",
    "grams": 900,
    "price": 6
  },
  {
    "row": 16,
    "name": "安佳奶粉",
    "grams": 400,
    "price": 24.72
  },
  {
    "row": 17,
    "name": "其他奶粉",
    "grams": 100,
    "price": 6.4
  },
  {
    "row": 18,
    "name": "糖",
    "grams": 400,
    "price": 4.5
  },
  {
    "row": 19,
    "name": "盐",
    "grams": 400,
    "price": 1.5
  },
  {
    "row": 20,
    "name": "开心果酱",
    "grams": 100,
    "price": 24
  },
  {
    "row": 21,
    "name": "草莓酱",
    "grams": 100,
    "price": 9.9
  },
  {
    "row": 23,
    "name": "鲜酵母",
    "grams": 1000,
    "price": 8.8
  },
  {
    "row": 24,
    "name": "干酵母",
    "grams": 5,
    "price": 0.5
  },
  {
    "row": 25,
    "name": "椰浆",
    "grams": 220,
    "price": 5
  },
  {
    "row": 26,
    "name": "炼乳",
    "grams": 220,
    "price": 8
  },
  {
    "row": 27,
    "name": "蜂蜜",
    "grams": 450,
    "price": 10
  },
  {
    "row": 28,
    "name": "Kiri奶油奶酪",
    "grams": 200,
    "price": 23.9
  },
  {
    "row": 29,
    "name": "马斯卡彭",
    "grams": 250,
    "price": 25
  },
  {
    "row": 30,
    "name": "奶油奶酪",
    "grams": null,
    "price": null
  },
  {
    "row": 31,
    "name": "淡奶油",
    "grams": 1000,
    "price": 45.8
  },
  {
    "row": 32,
    "name": "蓝风车淡奶油",
    "grams": 1000,
    "price": 65
  },
  {
    "row": 34,
    "name": "大成烤肠",
    "grams": 33,
    "price": 46.8
  },
  {
    "row": 35,
    "name": "葱花",
    "grams": null,
    "price": null
  },
  {
    "row": 36,
    "name": "马苏里拉芝士",
    "grams": null,
    "price": null
  },
  {
    "row": 37,
    "name": "肉松",
    "grams": 100,
    "price": 11
  },
  {
    "row": 38,
    "name": "南瓜",
    "grams": 300,
    "price": 4.9
  },
  {
    "row": 39,
    "name": "均衡大师抹茶粉",
    "grams": 30,
    "price": 38
  }
] as const;

const baseRows: Record<number, string> = { 5: 'flour', 7: 'cake-flour', 8: 'water', 9: 'milk', 10: 'egg', 18: 'sugar', 19: 'salt', 23: 'fresh-yeast', 24: 'yeast', 31: 'cream' };
const hydration: Record<string, number> = { '水': 100, '牛奶': 90, '全蛋': 76, '椰浆': 78, '炼乳': 42, '蜂蜜': 20, 'Kiri奶油奶酪': 50, '奶油奶酪': 50, '淡奶油': 60, '蓝风车淡奶油': 60, '鲜酵母': 68, '南瓜': 75 };
function categoryFor(name: string): Category {
  if (name.includes('面粉') || name.includes('吐司粉')) return '面粉';
  if (name.includes('黄油')) return '黄油';
  if (name.includes('酵母')) return '酵母';
  if (name === '糖' || name === '盐') return '糖盐';
  if (name.includes('奶粉') || name.includes('抹茶')) return '调味粉料';
  if (['水','牛奶','全蛋','椰浆','炼乳','蜂蜜','淡奶油','蓝风车淡奶油'].includes(name)) return '液体';
  return '其他配料';
}

/** 参考材料优先使用可辨识的食材图形，未匹配项沿用已有或分类默认图标。 */
function sourceIcon(name: string, category: Category, existing?: Ingredient): string {
  if (/奶酪|芝士|马斯卡彭/.test(name)) return 'cheese';
  if (/肉松|烤肠/.test(name)) return 'meat';
  if (name === '玉米油') return 'bottle';
  if (name === '南瓜') return 'melon';
  if (/抹茶|葱花/.test(name)) return 'leaf';
  if (name.includes('果酱')) return 'fruit';
  return existing?.icon ?? (category === '面粉' ? 'flour' : category === '黄油' ? 'butter' : category === '液体' ? 'milk' : category === '调味粉料' ? 'powder' : 'bowl');
}

/** 已发布版本的默认资料，仅用于识别和迁移旧预置项，不能用于新建原料库。 */
export function legacyInitialLibrary(): Ingredient[] {
  const library = templates.map(i => ({ ...i, weight: 0 }));
  // Prototype-only generic butter price had no matching source brand.
  const genericButter = library.find(i => i.id === 'butter')!;
  genericButter.packageGrams = null; genericButter.packagePrice = null;
  const yogurt = library.find(i => i.id === 'yogurt')!; yogurt.waterPercent = 86;
  for (const row of excelCostRows) {
    const existing = library.find(i => i.id === baseRows[row.row] || i.name === row.name);
    const category = categoryFor(row.name);
    const kind = category === '面粉' ? 'flour' : category === '液体' ? 'liquid' : 'other';
    const material: Ingredient = {
      id: existing?.id ?? `excel-cost-${row.row}`, name: row.row === 34 ? `${row.name}（规格待核实）` : row.name,
      weight: 0, category, kind, icon: sourceIcon(row.name, category, existing),
      waterPercent: hydration[row.name] ?? (category === '黄油' ? 16 : existing?.waterPercent ?? 0),
      includeWater: category === '液体' || row.name.includes('奶油奶酪') || row.name === '南瓜',
      packageGrams: row.row === 34 ? null : row.grams, packagePrice: row.row === 34 ? null : row.price,
    };
    if (existing) Object.assign(existing, material); else library.push(material);
  }
  const references: [string,string,number][] = [['pumpkin-puree','南瓜泥',75],['egg-white','蛋白',88],['egg-yolk','蛋黄',48],['plain-yogurt','无糖纯酸奶',86]];
  for (const [id,name,waterPercent] of references) if (!library.some(i => i.name === name)) library.push({ id, name, weight: 0, category: '液体', kind: 'liquid', icon: 'milk', waterPercent, includeWater: true, packageGrams: null, packagePrice: null });
  return library;
}

/** 仅引入指定 Excel 两页的原料；含水页的无盐黄油不冒用任何品牌的采购价。 */
export function initialLibrary(): Ingredient[] {
  const sourceNames = new Set<string>(excelCostRows.map(row => row.row === 34 ? `${row.name}（规格待核实）` : row.name));
  for (const name of ['南瓜泥', '蛋白', '蛋黄', '无糖纯酸奶', '无盐黄油']) sourceNames.add(name);
  return legacyInitialLibrary().map(item => ({ ...item, name: item.id === 'butter' ? '无盐黄油' : item.name, packagePrice: item.packagePrice ?? 0 })).filter(item => sourceNames.has(item.name));
}
