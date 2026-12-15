import test from 'node:test';
import assert from 'node:assert/strict';
import { recognize, resolveRows, parseSteps } from './recognition.ts';
import { emptyWorkspace, validateWorkspace } from './workspace.ts';
import { exampleWorkspace } from './examples.ts';

test('满杯红玉石榴保留合量、提示缺失单位，确认后可整份存储',()=>{
  const notes='满杯红玉石榴\n\n80g石榴汁+70g茉莉绿茶+250g冰块和水+20冰糖糖浆+50g石榴';
  const w=emptyWorkspace();
  const {name,category,rows,steps}=recognize(notes,w);
  assert.equal(name,'满杯红玉石榴');
  assert.equal(category,'果茶');
  assert.deepEqual(steps,[]);
  assert.deepEqual(rows.map(r=>r.name),['石榴汁','茉莉绿茶','冰块和水','冰糖糖浆','石榴']);
  assert.deepEqual(rows.filter(r=>r.inferred).map(r=>r.name),['冰糖糖浆']);
  const {items,additions}=resolveRows(rows);
  assert.equal(w.library.length,0);
  assert.deepEqual(items.map(p=>p.amount),[80,70,250,20,50]);
  assert.ok(additions.every(i=>i.packagePrice===null&&i.density===null));
  validateWorkspace({...w,library:additions,recipes:[{id:'sample',name,category,steps,notes,items,cups:1,trials:[]}]});
});

test('复用同名茶底和原料，分次使用同一新增原料，保留体积单位与步骤',()=>{
  const w=exampleWorkspace();
  const d=recognize('茉莉奶茶\n材料：茉莉茶底（示例） 70毫升＋鲜牛奶：30cc、2.5克蜂蜜、蜂蜜5g\n做法：\n1. 85℃泡茶 5 分钟\n2. 加冰摇匀15秒',w);
  const {items,additions}=resolveRows(d.rows);
  assert.equal(items[0].preRecipeId,'jasmine-base');
  assert.equal(items[1].ingredientId,'milk');
  assert.deepEqual(items.map(p=>p.unit),['mL','cc','g','g']);
  assert.equal(additions.length,1);
  assert.equal(items[2].ingredientId,items[3].ingredientId);
  assert.deepEqual(d.steps.map(s=>[s.temperature,s.minutes]),[[85,5],[null,0.25]]);
});

test('不把数量范围、未知单位和复合计时当成确切数值',()=>{
  const d=recognize('果茶\n80g橙汁+2片柠檬+糖浆10-20g+冰适量\n1、捣碎果肉\n2、倒入80g橙汁',emptyWorkspace());
  assert.equal(d.rows.length,1);
  assert.deepEqual(d.skipped,['2片柠檬','糖浆10-20g','冰适量']);
  assert.equal(d.steps.length,2);
  assert.deepEqual(parseSteps('浸泡3至5分钟；煮2分钟，焖3分钟；冷藏1.5小时').map(s=>s.minutes),[null,null,90]);
});
