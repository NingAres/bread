import { IconLeaf, IconMilk, IconApple, IconCoffee, IconPlant, IconDroplet, IconBottle, IconBubbleTea, IconMilkshake, IconLemon, IconSeeding, IconSalt } from '@tabler/icons-react';

/** 统一原料行、原料分类卡片与饮品导航的图标，避免同类别出现不同隐喻。 */
export function MaterialIcon({category,size=24}:{category:string;size?:number}) {
  const Icon=category==='茶叶'||category==='纯茶'||category==='预制配方'?IconLeaf
    :category==='奶'?IconMilk
    :category==='奶茶'?IconBubbleTea
    :category==='奶昔'?IconMilkshake
    :category==='果茶'?IconLemon
    :category==='水果'?IconApple
    :category==='风味配料'?IconSalt
    :category==='养生'?IconSeeding
    :category==='咖啡'?IconCoffee
    :category==='豆谷坚果'?IconPlant
    :category==='水与冰'?IconDroplet:IconBottle;
  return <Icon size={size} stroke={1.6} aria-hidden="true"/>;
}
