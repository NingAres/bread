import test from 'node:test';
import assert from 'node:assert/strict';
import { recognize, resolveRows, parseSteps } from './recognition.ts';
import { emptyWorkspace, validateWorkspace } from './workspace.ts';
import { exampleWorkspace } from './examples.ts';

test('满杯红玉石榴保留合量、缺单位默认克，确认后可整份存储',()=>{
  const notes='满杯红玉石榴\n\n80g石榴汁+70g茉莉绿茶+250g冰块和水+20冰糖糖浆+50g石榴';
  const w=emptyWorkspace();
  const {name,category,rows,steps}=recognize(notes,w);
  assert.equal(name,'满杯红玉石榴');
  assert.equal(category,'果茶');
  assert.deepEqual(steps,[]);
  assert.deepEqual(rows.map(r=>r.name),['石榴汁','茉莉绿茶','冰块和水','冰糖糖浆','石榴']);
  assert.equal(rows[3].unit,'g');
  const {items,additions,newBases}=resolveRows(rows,w);
  assert.equal(w.library.length,0);
  assert.deepEqual(items.map(p=>p.amount),[80,70,250,20,50]);
  assert.ok(additions.every(i=>i.packagePrice===null&&i.density===null));
  assert.deepEqual(newBases.map(b=>b.name),['茉莉绿茶']);
  assert.equal(items[1].preRecipeId,newBases[0].id);
  assert.equal(additions.length,4);
  validateWorkspace({...w,library:additions,preRecipes:newBases,recipes:[{id:'sample',name,category,steps,notes,items,cups:1,trials:[]}]});
});

test('先找近似原料和茶底，明确干茶仍取原料，茶底分次添加只建一次',()=>{
  const w=exampleWorkspace();
  const draft=recognize('奶茶\n牛奶90ml+茉莉绿茶70g+干茶茉莉绿茶2g+乌龙100ml+乌龙茶汤10ml',w);
  assert.deepEqual(draft.rows[0].source,{ingredientId:'milk'});
  assert.deepEqual(draft.rows[1].source,{preRecipeId:'jasmine-base'});
  const {items,newBases,additions}=resolveRows(draft.rows,w);
  assert.equal(items[2].ingredientId,'jasmine');
  assert.deepEqual(additions,[]);
  assert.equal(newBases.length,1);
  assert.equal(items[3].preRecipeId,items[4].preRecipeId);
  assert.equal(newBases[0].temperature,null);
  assert.equal(w.preRecipes.length,1);
});

test('近似项并列时需指定，完全同名优先',()=>{
  const w=exampleWorkspace();
  const milk=w.library.find(i=>i.id==='milk')!;
  w.library.push({...milk,id:'milk2',name:'纯牛奶'});
  assert.throws(()=>resolveRows(recognize('牛奶50g',w).rows,w),/相近/);
  assert.deepEqual(recognize('鲜牛奶50g',w).rows[0].source,{ingredientId:'milk'});
});

test('连写水果按各自用量或各字拆分，合量只计一次；品种和果汁不混用',()=>{
  const w=emptyWorkspace();
  const d=recognize('双柠\n香水柠檬10g黄柠檬20g+30g香水柠檬黄柠檬+苹果香蕉各5g+10g石榴20g石榴汁',w);
  assert.deepEqual(d.rows.map(r=>[r.name,r.amount]),[
    ['香水柠檬','10'],['黄柠檬','20'],['香水柠檬、黄柠檬','30'],['苹果','5'],['香蕉','5'],['石榴','10'],['石榴汁','20'],
  ]);
  assert.equal(resolveRows(d.rows,w).additions.length,7);
  assert.ok(d.rows.every(r=>r.category==='水果'));
  const hot=recognize('热饮\n燕麦20g+黄豆30g+红豆10g+绿豆5g',w);
  assert.ok(hot.rows.every(r=>r.category==='豆谷坚果'));
});

test('复用同名茶底和原料，分次使用同一新增原料，保留体积单位与步骤',()=>{
  const w=exampleWorkspace();
  const d=recognize('茉莉奶茶\n材料：茉莉茶底（示例） 70毫升＋鲜牛奶：30cc、2.5克蜂蜜、蜂蜜5g\n做法：\n1. 85℃泡茶 5 分钟\n2. 加冰摇匀15秒',w);
  const {items,additions}=resolveRows(d.rows,w);
  assert.equal(items[0].preRecipeId,'jasmine-base');
  assert.equal(items[1].ingredientId,'milk');
  assert.deepEqual(items.map(p=>p.unit),['mL','cc','g','g']);
  assert.equal(additions.length,1);
  assert.equal(items[2].ingredientId,items[3].ingredientId);
  assert.deepEqual(d.steps.map(s=>[s.temperature,s.minutes]),[[85,5],[null,0.25]]);
});

test('手填与校对改名在保存时复用库内原料、茶底，分次添加只入库一次',()=>{
  const w=exampleWorkspace();
  const rows=[' 鲜牛奶 ','茉莉茶底（示例）','红石榴','红石榴'].map(name=>({
    name,amount:'15',unit:'g' as const,category:'水果' as const,
  }));
  const {items,additions}=resolveRows(rows,w);
  assert.deepEqual(additions.map(i=>i.name),['红石榴']);
  assert.equal(items[0].ingredientId,'milk');
  assert.equal(items[1].preRecipeId,'jasmine-base');
  assert.equal(items[2].ingredientId,additions[0].id);
  assert.equal(items[3].ingredientId,additions[0].id);
  assert.ok(!w.library.some(i=>i.name==='红石榴'));
  w.library.push({...w.library.find(i=>i.id==='milk')!,id:'another-milk'});
  assert.throws(()=>resolveRows(rows,w),/同名/);
});

test('不把数量范围、未知单位和复合计时当成确切数值',()=>{
  const d=recognize('果茶\n80g橙汁+2片柠檬+糖浆10-20g+冰适量\n1、捣碎果肉\n2、倒入80g橙汁',emptyWorkspace());
  assert.equal(d.rows.length,1);
  assert.deepEqual(d.skipped,['2片柠檬','糖浆10-20g','冰适量']);
  assert.equal(d.steps.length,2);
  assert.deepEqual(parseSteps('浸泡3至5分钟；煮2分钟，焖3分钟；冷藏1.5小时').map(s=>s.minutes),[null,null,90]);
});
