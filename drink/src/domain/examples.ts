import type { Workspace } from './workspace.ts';
// Old sample workspaces persisted helper copy in notes. Hide only the untouched
// seed values when reading them; never migrate or overwrite a user's notes.
const oldSampleNotes:Record<string,string>={
  'jasmine-base':'过滤后实测出汤量，作为成本分摊依据。参数仅供示例，请按茶叶和口味调整。',
  'jasmine-milk':'示例配比，可按口味调整甜度与茶奶比例。',
  'mango-shake':'水果用量按可食部计。',
};
export function displayNotes(item:{id:string;notes:string}){
  return oldSampleNotes[item.id]===item.notes?'':item.notes;
}
/** 仅在用户主动载入示例时使用；采购价格全部留空，示例明确标名。 */
export function exampleWorkspace(): Workspace {
  const library:Workspace['library']=[
    ['jasmine','茉莉绿茶','茶叶','g',null],['milk','鲜牛奶','奶','mL',null],['cream','乳基底','乳基底','mL',null],['syrup','糖浆','风味配料','mL',null],['water','饮用水','水与冰','mL',1],['ice','冰块','水与冰','g',null],['mango','芒果','水果','g',null],['coffee','咖啡豆','咖啡','g',null],['soy','黄豆','豆谷坚果','g',null],['sesame','黑芝麻','豆谷坚果','g',null],['matcha','抹茶粉','风味配料','g',null],['coconut','厚椰乳','乳基底','mL',null],
  ].map(([id,name,category,packageUnit,density])=>({id,name,category,packageUnit,density,packageAmount:null,packagePrice:null})) as Workspace['library'];
  const preRecipes:Workspace['preRecipes']=[{id:'jasmine-base',name:'茉莉茶底（示例）',parts:[{ingredientId:'jasmine',amount:10,unit:'g'},{ingredientId:'water',amount:300,unit:'mL'}],method:'热泡',temperature:85,minutes:8,yieldAmount:260,yieldUnit:'mL',density:null,notes:''}];
  const recipes:Workspace['recipes']=[{id:'jasmine-milk',name:'茉莉轻乳茶（示例）',category:'奶茶',cups:1,items:[{id:'tea',preRecipeId:'jasmine-base',amount:180,unit:'mL'},{id:'milk',ingredientId:'milk',amount:120,unit:'mL'},{id:'cream',ingredientId:'cream',amount:30,unit:'mL'},{id:'syrup',ingredientId:'syrup',amount:10,unit:'mL'},{id:'ice',ingredientId:'ice',amount:80,unit:'g'}],steps:[{id:'brew',text:'按茶底配方泡制并过滤，记录实际茶汤产量。',minutes:8,temperature:85},{id:'mix',text:'茶汤、鲜奶、乳基底和糖浆混合，搅拌均匀后加冰。',minutes:null,temperature:null}],notes:'',trials:[]},{id:'mango-shake',name:'芒果奶昔（示例）',category:'奶昔',cups:1,items:[{id:'mango',ingredientId:'mango',amount:150,unit:'g'},{id:'milk',ingredientId:'milk',amount:150,unit:'mL'},{id:'ice',ingredientId:'ice',amount:50,unit:'g'}],steps:[{id:'blend',text:'芒果去皮去核，与牛奶和冰块一起搅打至顺滑。',minutes:1,temperature:null}],notes:'',trials:[]}];
  return {schema:1,app:'drink',library,preRecipes,recipes,usage:{}};
}
