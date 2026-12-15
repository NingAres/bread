import { IconLeaf, IconMilk, IconApple, IconCoffee, IconPlant, IconDroplet, IconBottle, IconBubbleTea, IconMilkshake, IconLemon, IconSeeding, IconSalt, IconCherry, IconAvocado, IconMelon, IconBasket, IconLayoutGrid, IconCube } from '@tabler/icons-react';

// Fruit names resolve only inside the fruit category. The basket represents the category itself.
const fruits:[RegExp,string][]=[
  [/芒果|杧果|mango/i,'M14 6c6-1 8 5 6 10-2 6-11 7-16 2-2-2-1-5 2-6 4-1 4-5 8-6Z M14 6c0-2-1-3-2-4 M13 5Q8 1 5 5q4 3 8 0 M8 17q4 3 8 0'],
  [/草莓|strawberry/i,'M12 8C0 3 3 16 10 21q2 2 4 0C21 16 24 3 12 8Z M7 3l5 4 5-4 M12 7V2 M8 11v.6 M16 11v.6 M12 13v.6 M12 17v.6'],
  [/香蕉|banana/i,'M16 3h3v4C23 17 12 24 4 19l-1-3C13 17 18 9 16 3Z M5 19q11 0 14-10'],
  [/葡萄柚|西柚|橙|柑|橘|orange/i,'M3 14a9 8 0 1 0 18 0 9 8 0 1 0-18 0 M12 6Q13 1 19 2q-2 4-7 4 M12 6 9 2 M7 13q0-2 2-3'],
  [/葡萄|提子|grape/i,'M5 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M11 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M8 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M14 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M11 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M11 7q0-4 4-5 M11 6Q9 1 4 2q1 4 7 4'],
  [/蓝莓|blueberry/i,'M3 13a9 9 0 1 0 18 0 9 9 0 1 0-18 0 M12 7l2 2 3 1-2 2v3l-3-1-3 1v-3l-2-2 3-1Z'],
  [/桃子|蜜桃|黄桃|白桃|油桃|peach/i,'M12 8C2 2-1 18 12 22 25 18 22 2 12 8Z M12 8q5 6 0 14 M12 7q-1-5-7-5 2 5 7 5 M12 7l3-5'],
  [/菠萝|凤梨|pineapple/i,'M5 14a7 8 0 1 0 14 0 7 8 0 1 0-14 0 M8 7 6 2l5 3 1-4 2 4 4-3-2 5 M6 12l9 9 M10 8l8 8 M6 16l8-8 M9 21l9-9'],
  [/(?<!鳄)梨|pear/i,'M9 7a3 3 0 0 1 6 0c0 4 5 5 5 9 0 8-16 8-16 0 0-4 5-5 5-9Z M12 4l2-3 M12 4Q8 0 5 3q3 3 7 1'],
];

/** 统一原料行、原料分类卡片与饮品导航的图标，避免同类别出现不同隐喻。 */
export function MaterialIcon({category,name='',size=24}:{category:string;name?:string;size?:number}) {
  const fruit=category==='水果'&&fruits.find(([pattern])=>pattern.test(name));
  if(fruit)return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={fruit[1]}/></svg>;
  const Icon=category==='全部'?IconLayoutGrid
    :category==='茶叶'||category==='纯茶'||category==='预制配方'?IconLeaf
    :category==='奶'?IconMilk
    :category==='奶茶'?IconBubbleTea
    :category==='奶昔'?IconMilkshake
    :category==='果茶'?IconLemon
    :category==='水果'?(/苹果|apple/i.test(name)?IconApple:/柠檬|青柠|lemon|lime/i.test(name)?IconLemon:/樱桃|车厘子|cherry/i.test(name)?IconCherry:/牛油果|鳄梨|avocado/i.test(name)?IconAvocado:/西瓜|蜜瓜|melon/i.test(name)?IconMelon:IconBasket)
    :category==='风味配料'?IconSalt
    :category==='养生'?IconSeeding
    :category==='咖啡'?IconCoffee
    :category==='豆谷坚果'?IconPlant
    :category==='水与冰'?(/冰/.test(name)?IconCube:IconDroplet):IconBottle;
  return <Icon size={size} stroke={1.6} aria-hidden="true"/>;
}
