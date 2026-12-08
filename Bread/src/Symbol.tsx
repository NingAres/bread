import type { CSSProperties } from 'react';
import { IconBread, IconPaperBag, IconMilk, IconEgg, IconGrain, IconDroplet, IconBowl, IconLeaf, IconNut, IconCherry, IconWheat, IconBowlSpoon, IconCheese, IconBottle, IconApple, IconAvocado, IconLemon, IconSalad, IconMelon, IconCarrot, IconMushroom, IconPepper, IconCandy, IconCoffee, IconMeat, IconFish, IconCookie, IconCake } from '@tabler/icons-react';
const iconMap: Record<string, typeof IconBread> = {
  flour: IconPaperBag, milk: IconMilk, egg: IconEgg, yeast: IconGrain, water: IconDroplet,
  leaf: IconLeaf, nut: IconNut, fruit: IconCherry, powder: IconBowlSpoon, grain: IconGrain,
  wheat: IconWheat, cheese: IconCheese, bottle: IconBottle, apple: IconApple, avocado: IconAvocado,
  lemon: IconLemon, salad: IconSalad, melon: IconMelon, carrot: IconCarrot, mushroom: IconMushroom,
  pepper: IconPepper, candy: IconCandy, coffee: IconCoffee, meat: IconMeat, fish: IconFish,
  cookie: IconCookie, bread: IconBread, cake: IconCake, bowl: IconBowl,
};
const foodIconFiles: Record<string, string> = { butter: 'butter', sugar: 'sugar', salt: 'salt' };

/** 稳定的图标编号直接随原料保存；分组只用于选择，不影响原料分类或计算。 */
export const ingredientIconGroups = [
  { label: '基础与粉料', icons: [{ id: 'flour', label: '面粉' }, { id: 'wheat', label: '麦穗' }, { id: 'grain', label: '谷物' }, { id: 'powder', label: '粉料' }, { id: 'yeast', label: '酵母' }, { id: 'sugar', label: '糖' }, { id: 'salt', label: '盐' }] },
  { label: '乳蛋与液体', icons: [{ id: 'milk', label: '牛奶' }, { id: 'egg', label: '鸡蛋' }, { id: 'butter', label: '黄油' }, { id: 'cheese', label: '奶酪' }, { id: 'water', label: '水' }, { id: 'bottle', label: '瓶装液体' }] },
  { label: '蔬果与坚果', icons: [{ id: 'fruit', label: '樱桃果干' }, { id: 'apple', label: '苹果' }, { id: 'avocado', label: '牛油果' }, { id: 'lemon', label: '柠檬' }, { id: 'salad', label: '蔬菜' }, { id: 'melon', label: '瓜果' }, { id: 'carrot', label: '胡萝卜' }, { id: 'mushroom', label: '蘑菇' }, { id: 'pepper', label: '辣椒' }, { id: 'leaf', label: '茶叶香草' }, { id: 'nut', label: '坚果' }] },
  { label: '风味与其他', icons: [{ id: 'candy', label: '糖果' }, { id: 'coffee', label: '咖啡' }, { id: 'meat', label: '肉类' }, { id: 'fish', label: '鱼类' }, { id: 'cookie', label: '饼干' }, { id: 'bread', label: '面包' }, { id: 'cake', label: '蛋糕' }, { id: 'bowl', label: '通用配料' }] },
] as const;
/** 食材专属图形取自MIT授权IconMind，其余使用Tabler；装饰图标对辅助技术隐藏。 */
export function Symbol({ name, size = 36 }: { name: string; size?: number }) {
  if (foodIconFiles[name]) return <span className={`ingredient-symbol food-${name}`} aria-hidden="true" style={{ '--symbol-size': `${size}px`, '--food-icon': `url("/icons/food/${foodIconFiles[name]}-outline-regular.svg")` } as CSSProperties}/>;
  const Icon = iconMap[name] ?? IconBowl;
  return <Icon size={size} stroke={1.75} aria-hidden="true" />;
}

