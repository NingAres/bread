import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, convert, brewMetrics, brewParts, setTeaRatio, scaleRecipe, snapshot } from '../model.ts';
import { exampleWorkspace } from './examples.ts';
import { emptyWorkspace, validateWorkspace } from './workspace.ts';
import { mergeWorkspaces } from './merge.ts';

test('cc 与 mL 等价，g 与体积转换必须有具体原料密度',()=>{
  assert.equal(convert(100,'cc','mL',null),100);assert.equal(convert(100,'g','mL',null),null);assert.equal(convert(103,'g','cc',1.03),100);assert.equal(convert(100,'mL','g',1.03),103);
});
test('茶底按配方体积和茶水比计算茶叶、水与成本，缩放不改动来源',()=>{
  const w=exampleWorkspace();for(const raw of w.library){raw.packagePrice=0;raw.packageAmount=1000;}const tea=w.library.find(i=>i.id==='jasmine')!;tea.packagePrice=100;tea.packageAmount=100;
  const r=w.recipes[0],result=calculate(r,w.library,w.preRecipes);assert.equal(result.cost,6);assert.equal(result.complete,true);assert.equal(result.volume,340);assert.equal(result.mass,80);
  assert.deepEqual(brewParts(w.preRecipes[0],w.library,180).map(p=>p.amount),[6,180]);
  const changed=setTeaRatio(w.preRecipes[0],w.library,20);
  assert.deepEqual(brewParts(changed,w.library,180).map(p=>p.amount),[9,180]);
  assert.equal(calculate(r,w.library,[changed]).cost,9);
  assert.equal(brewMetrics(w.preRecipes[0],w.library).ratio,30);
  assert.throws(()=>setTeaRatio(changed,w.library,0),/茶水比/);
  const scaled=scaleRecipe(r,3);assert.equal(calculate(scaled,w.library,w.preRecipes).perCup,result.perCup);assert.equal(r.cups,1);assert.equal(w.preRecipes[0].yieldAmount,260);assert.equal(brewMetrics(w.preRecipes[0],w.library).loss,40);
});
test('茶底无须产量，其他预制品沿用原批次计价；质量和体积不混算',()=>{
  const w=exampleWorkspace();assert.equal(calculate(w.recipes[0],w.library,w.preRecipes).complete,false);w.preRecipes[0].yieldAmount=null;
  assert.doesNotMatch(calculate(w.recipes[0],w.library,w.preRecipes).issues.join(','),/实际产量/);
  w.preRecipes[0].parts=[{ingredientId:'milk',amount:100,unit:'mL'}];
  assert.match(calculate(w.recipes[0],w.library,w.preRecipes).issues.join(','),/实际产量/);
  const raw=w.library.find(i=>i.id==='milk')!;raw.packagePrice=10;raw.packageAmount=1000;w.recipes[0].items=[{id:'m',ingredientId:'milk',amount:100,unit:'g'}];assert.match(calculate(w.recipes[0],w.library,[]).issues[0],/换算/);raw.packagePrice=0;assert.equal(calculate(w.recipes[0],w.library,[]).complete,true);
});
test('试做快照保留当时采购价、配方和茶底；后续更改源定义不回写',()=>{
  const w=exampleWorkspace(),r=w.recipes[0],saved=snapshot(r,w.library,w.preRecipes);r.items[0].amount=300;w.preRecipes[0].minutes=15;w.library[0].packagePrice=99;assert.equal(saved.items[0].amount,180);assert.equal(saved.bases[0].minutes,8);assert.equal(saved.materials[0].packagePrice,null);
});
test('饮品数据校验拒绝面包工作区、悬空引用、负用量和非法试做评分',()=>{
  assert.throws(()=>validateWorkspace({schema:1,recipes:[],library:[],preRecipes:[],usage:{}}),/饮方/);const w=exampleWorkspace();assert.doesNotThrow(()=>validateWorkspace(w));w.recipes[0].items[0].amount=-1;assert.throws(()=>validateWorkspace(w),/用量/);w.recipes[0].items[0].amount=1;w.preRecipes=[];assert.throws(()=>validateWorkspace(w),/不存在/);
});
test('空库保持为空；并发试做修改保留冲突双方，跨设备删改恢复原料依赖',()=>{
  assert.deepEqual(emptyWorkspace().recipes,[]);const base=exampleWorkspace(),left=structuredClone(base),right=structuredClone(base);left.recipes[0].notes='本机改良';right.recipes[0].notes='另一台改良';right.library=right.library.filter(i=>i.id!=='milk');const merged=mergeWorkspaces(base,left,right);assert.equal(merged.conflicts.length,1);assert.equal(merged.workspace.library.some(i=>i.id==='milk'),true);assert.doesNotThrow(()=>validateWorkspace(merged.workspace));
});
