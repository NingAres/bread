import type { Category, Ingredient, PreRecipe } from '../model.ts';

export type EntryCategory=Category|'茶底';
type Source={ingredientId:string}|{preRecipeId:string};
type Match={source?:Source;ambiguous?:boolean};

const clean=(name:string)=>name.normalize('NFKC').toLowerCase()
  .replace(/\(示例\)|[\s·、_-]/g,'').replace(/\d+(?:\.\d+)?(?:ml|克|g|毫升)$/,'');
const teaKey=(name:string)=>clean(name).replace(/(?:茶底|茶汤|茶水|茶液)$/,'茶')
  .replace(/茶茶$/,'茶').replace(/^茉莉(?:花)?绿茶$/,'茉莉茶')
  .replace(/^茉莉花茶$/,'茉莉茶').replace(/茶$/,'');

// 最长品名优先；香水柠檬、黄柠檬各自是完整品种，不按“柠檬”泛化。
const fruits=/香水柠檬|黄柠檬|青柠檬|青柠|柠檬|红石榴|石榴|苹果|橙子|甜橙|鲜橙|香蕉|草莓|蓝莓|芒果|百香果|火龙果|猕猴桃|奇异果|牛油果|鳄梨|荔枝|龙眼|桂圆|西瓜|哈密瓜|蜜瓜|葡萄柚|葡萄|提子|西柚|柚子|水蜜桃|蜜桃|黄桃|白桃|桃子|菠萝|凤梨|雪梨|梨子|樱桃|车厘子|金桔|金橘|杨梅|桑葚|山楂|椰子|青提|红提/g;
const fruitProducts=new RegExp(`(?:${fruits.source})(?:原汁|果汁|汁|果肉|果粒|切片|片|块|果泥|泥)?`,'g');
export const fruitNames=(name:string)=>name.match(fruitProducts)??[];

export function classify(name:string):EntryCategory {
  if(/糖|粉|蜂蜜/.test(name))return '风味配料';
  if(/茶叶|干茶|茶包|茶袋|茶末|茶饼/.test(name))return '茶叶';
  if(/奶茶|茶味/.test(name))return '风味配料';
  if(/茶|乌龙|普洱|铁观音|大红袍|四季春|龙井|碧螺春|金骏眉|正山小种|单丛|单枞|鸭屎香|伯爵|滇红/.test(name))return '茶底';
  if(/冰块|冰水|^冰$|水$/.test(name))return '水与冰';
  if(/咖啡|浓缩/.test(name))return '咖啡';
  if(/厚椰乳|椰浆|乳基底|咖奶/.test(name))return '乳基底';
  if(/奶|乳/.test(name))return '奶';
  if(/豆|芝麻|花生|核桃|燕麦|薏米|黑米|小米|糯米|杏仁|腰果/.test(name))return '豆谷坚果';
  if(fruitNames(name).length||/果|汁|桃|橙|莓|梨|柑|橘/.test(name))return '水果';
  return '风味配料';
}

function productKey(name:string){
  return clean(name).replace(/^(?:新鲜|鲜切|鲜榨|冷冻|干茶)/,'').replace(/茶叶$/,'茶').replace(/茶茶$/,'茶')
    .replace(/(?:纯牛奶|鲜牛奶|鲜奶)$/,'牛奶').replace(/(?:橙子|甜橙|鲜橙)$/,'橙')
    .replace(/凤梨/g,'菠萝').replace(/奇异果/g,'猕猴桃').replace(/车厘子/g,'樱桃')
    .replace(/^饮用水$|^纯净水$/,'水').replace(/^冰$/,'冰块');
}

/** 只自动选唯一最高分。商品前缀可省略，果肉、果汁、糖浆和不同柠檬品种不可互换。 */
function rawScore(query:string,target:string){
  const a=productKey(query),b=productKey(target);
  if(!a||!b)return 0;
  if(a===b)return 3;
  if(Math.min(a.length,b.length)<2)return 0;
  if(fruitNames(a).length>1||fruitNames(b).length>1)return 0;
  if(/柠檬|青柠/.test(a+b)&&a.match(/香水柠檬|黄柠檬|青柠檬|青柠|柠檬/)?.[0]!==b.match(/香水柠檬|黄柠檬|青柠檬|青柠|柠檬/)?.[0])return 0;
  if(a.endsWith(b)||b.endsWith(a)){
    const shorter=a.length<b.length?a:b;
    const prefix=(a.length>b.length?a:b).slice(0,-shorter.length);
    if(/^(豆浆|牛奶|酸奶)$/.test(shorter)&&/椰|燕麦|豆|酸奶|草莓|香蕉|巧克力/.test(prefix))return 0;
    if(shorter==='果汁'||shorter==='糖浆')return 0;
    return 2;
  }
  if(a.replace(/(?:果肉|果粒|切片|片|块)$/,'')===b.replace(/(?:果肉|果粒|切片|片|块)$/,''))return 1;
  return 0;
}

export function matchMaterial(name:string,category:EntryCategory,library:Ingredient[],bases:PreRecipe[]):Match{
  const key=clean(name);
  if(!key)return {};
  let best=0,result:Match={};
  function consider(score:number,source:Source){
    if(score>best){best=score;result={source};}
    else if(score&&score===best)result={ambiguous:true};
  }
  if(category==='茶底'){
    const tea=teaKey(name);
    for(const base of bases){
      const exact=clean(base.name)===key;
      const leaf=base.parts.some(p=>library.some(i=>i.id===p.ingredientId&&i.category==='茶叶'&&teaKey(i.name)===tea));
      consider(exact?5:tea&&teaKey(base.name)===tea?4:tea&&leaf?3:0,{preRecipeId:base.id});
    }
  }else{
    for(const raw of library){
      const score=clean(raw.name)===key?5:raw.category===category?rawScore(name,raw.name):0;
      consider(score,{ingredientId:raw.id});
    }
    if(category!=='茶叶')for(const base of bases)if(clean(base.name)===key)consider(5,{preRecipeId:base.id});
  }
  return result;
}
