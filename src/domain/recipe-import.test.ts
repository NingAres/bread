import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeRecipe, buildImportedRecipe } from './recipe-import.ts';
import { initialLibrary } from './excel-library.ts';
import { calculate } from '../model.ts';
import { initialWorkspace, validateWorkspace } from './workspace.ts';
import { bakingFromText, emptyProcess, minutesFromText, validateProcess, withOvenTemperature, withStageMinutes } from './recipe-process.ts';

const library=initialLibrary();
const sausageTutorial=`挤挤香肠包
300g粉+186g牛奶+20g蛋液+3g干酵母+3g盐+20g糖+30g黄油
一发40分钟
切割16份，一份28g，松弛15分钟
二发40分钟，香肠切4cm段
上180下190烤18分钟
出炉欧芹碎，沙拉番茄酱`;

test('教程示例提取七项克重、两次发酵、分割松弛、上下火、18分钟和出炉步骤',()=>{
  const draft=recognizeRecipe(sausageTutorial,library);
  assert.equal(draft.name,'挤挤香肠包');
  assert.deepEqual(draft.materials.filter(row=>row.grams!==null).map(row=>[row.name,row.grams]),[['面粉',300],['牛奶',186],['全蛋',20],['干酵母',3],['盐',3],['糖',20],['黄油',30]]);
  assert.equal(draft.process.fermentation,'twice');assert.equal(draft.process.firstRise.minutes,40);assert.equal(draft.process.secondRise.minutes,40);assert.equal(draft.process.shaping.minutes,15);assert.match(draft.process.secondRise.text,/香肠切4cm段/);
  assert.equal(draft.process.portions,16);assert.equal(draft.process.portionGrams,28);
  assert.equal(draft.process.baking.upperTemp,180);assert.equal(draft.process.baking.lowerTemp,190);assert.equal(draft.process.baking.minutes,18);assert.match(draft.process.finishing,/欧芹碎/);
  assert.deepEqual(draft.process.unweighedMaterials,['香肠','欧芹碎','番茄酱','沙拉酱']);assert.ok(draft.notices.some(note=>note.includes('562g')&&note.includes('448g')));
  assert.equal(draft.process.sourceText,sausageTutorial);
});

test('通用粉和黄油不绑定采购品牌，已知别名匹配全蛋，克重保留并联动真实含水率',()=>{
  const draft=recognizeRecipe(sausageTutorial,library);
  assert.equal(draft.materials[0].materialId,'');assert.equal(draft.materials[6].materialId,'');assert.equal(draft.materials[2].materialId,'egg');
  const {recipe,newMaterials}=buildImportedRecipe(draft,library);
  assert.deepEqual(newMaterials.map(row=>row.name),['面粉','黄油']);assert.ok(newMaterials.every(row=>row.packagePrice===null));
  assert.equal(recipe.loaves,16);assert.equal(recipe.items.length,7);
  assert.equal(calculate(recipe.items).dough,562);assert.ok(Math.abs(calculate(recipe.items).hydration!-60.8666666667)<1e-7);
  const workspace=initialWorkspace();workspace.recipes.push(recipe);workspace.library.push(...newMaterials);assert.doesNotThrow(()=>validateWorkspace(workspace));
});

for (const line of ['高筋面粉300克，牛奶186克，鸡蛋液20克','300g高筋面粉+186g牛奶+20g蛋液','高筋面粉 0.3kg 牛奶 186g 全蛋 20g','| 高筋面粉 | 300g |\n| 牛奶 | 186克 |\n| 蛋液 | 20g |','原料：高筋面粉300g；牛奶186g；蛋液20g']) {
  test(`可识别不同格式：${line}`,()=>{
    const draft=recognizeRecipe(`小面包\n${line}`,library);assert.deepEqual(draft.materials.filter(row=>row.grams!==null).map(row=>row.grams),[300,186,20]);
  });
}

test('斤两毫克换算，毫升/个/百分比不冒用克重，步骤里的每份28g不当原料',()=>{
  const draft=recognizeRecipe('小面包\n面粉1斤+糖1两+干酵母3000mg+牛奶200ml+鸡蛋1个\n分割16份，每份28g\n烤180度18分钟',library);
  assert.deepEqual(draft.materials.map(row=>row.grams),[500,50,3,null,null]);assert.equal(draft.process.baking.minutes,18);assert.equal(draft.process.baking.temperature,180);
});

test('免一发与最终醒发归为一次发酵；只有一发记载时次数仍待确认',()=>{
  const once=recognizeRecipe('一发法\n面粉300g\n免一发，整形后发酵40分钟\n上下火180℃烤20分钟',library);
  assert.equal(once.process.fermentation,'once');assert.equal(once.process.secondRise.minutes,40);assert.equal(once.process.baking.temperature,180);assert.equal(once.process.baking.lowerTemp,null);
  const unknown=recognizeRecipe('小面包\n面粉300g\n一发40分钟',library);assert.equal(unknown.process.fermentation,'unknown');
  const alternate=recognizeRecipe('小面包\n面粉300g\n一次发酵40分钟\n整形\n二次发酵45分钟',library);assert.equal(alternate.process.fermentation,'twice');assert.equal(alternate.process.secondRise.minutes,45);
});

test('长时发酵与范围原文保留，不将范围端点当成确定时长',()=>{
  const draft=recognizeRecipe('小面包\n面粉300g\n一发1小时20分钟\n二发30-40分钟\n180-190℃烤18分钟',library);
  assert.equal(draft.process.firstRise.minutes,80);assert.equal(draft.process.secondRise.minutes,null);assert.match(draft.process.secondRise.text,/30-40/);assert.equal(draft.process.baking.minutes,18);assert.equal(draft.process.baking.temperature,null);
});

test('原料范围不能选取某一端为确定克重，无法确定的步骤用量显式提示',()=>{
  const draft=recognizeRecipe('小面包\n面粉300g+黄油20-30g\n刷蛋液20g',library);
  assert.equal(draft.materials.find(row=>row.name==='黄油')!.grams,null);assert.ok(draft.notices.some(note=>note.includes('刷蛋液20g')));
});

test('小数与分数不被截成整数，负数不能被识别成正用量',()=>{
  const draft=recognizeRecipe('小面包\n面粉.3kg/干酵母1/2g/盐-3g',library);
  assert.deepEqual(draft.materials.map(row=>row.grams),[300,0.5,-3]);assert.throws(()=>buildImportedRecipe(draft,library),/用量/);
});

test('重复提及不重复加克重，用量冲突提示；陌生叙述保留原文；取消不写库',()=>{
  const original=structuredClone(library);const draft=recognizeRecipe('试做\n面粉300g+黄油30g\n黄油20g\n冷藏至第二天再操作',library);
  assert.equal(draft.materials.filter(row=>row.name==='黄油').length,1);assert.ok(draft.notices.some(note=>note.includes('不同用量')));assert.match(draft.process.sourceText,/冷藏/);assert.deepEqual(library,original);
});

test('可校正未知用量、品牌、分割数与步骤后确认，不覆盖库记录',()=>{
  const draft=recognizeRecipe(sausageTutorial,library);draft.materials[0].materialId='flour';draft.materials.find(row=>row.name==='香肠')!.grams=100;draft.process.portions=12;
  const {recipe,newMaterials}=buildImportedRecipe(draft,library);assert.equal(recipe.loaves,12);assert.equal(recipe.items[0].id,'flour');assert.equal(recipe.items[0].packagePrice,31.9);assert.ok(newMaterials.some(row=>row.name==='香肠'));assert.ok(!recipe.process!.unweighedMaterials.includes('香肠'));
  assert.equal(library.find(row=>row.id==='flour')!.weight,0);
});

test('识别与保存边界拒绝过长文本、非法数值、无效流程和悬空选择',()=>{
  assert.throws(()=>recognizeRecipe('',library));assert.throws(()=>recognizeRecipe('字'.repeat(12001),library));
  const draft=recognizeRecipe('面包\n粉300g',library);draft.materials[0].grams=-1;assert.throws(()=>buildImportedRecipe(draft,library),/用量/);
  draft.materials[0].grams=300;draft.materials[0].materialId='deleted';assert.throws(()=>buildImportedRecipe(draft,library),/不存在/);
  const process=emptyProcess();process.baking.minutes=Infinity;assert.throws(()=>validateProcess(process),/时长/);
  process.baking.minutes=18;process.baking.temperature=1000;assert.throws(()=>validateProcess(process),/温度/);
  assert.doesNotThrow(()=>validateWorkspace(initialWorkspace()));
});

test('修改烘烤时间与温度后说明同步更新，改文字也能回读参数，原始教程保持独立',()=>{
  const draft=recognizeRecipe(sausageTutorial,library);
  const timed=withStageMinutes(draft.process.baking,19);assert.match(timed.text,/烤19分钟/);assert.equal(timed.minutes,19);
  const hotter=withOvenTemperature(timed,'lowerTemp',200);assert.equal(bakingFromText(hotter.text).lowerTemp,200);assert.equal(bakingFromText(hotter.text).minutes,19);
  const unified=withOvenTemperature(hotter,'temperature',185);assert.equal(bakingFromText(unified.text).temperature,185);assert.equal(bakingFromText(unified.text).upperTemp,null);
  const revised=withOvenTemperature(unified,'temperature',190);assert.ok(!revised.text.includes('上下火185'));assert.equal(bakingFromText(revised.text).temperature,190);
  assert.equal(minutesFromText('冷藏12小时\n回温30分钟'),750);assert.equal(minutesFromText('30-40分钟'),null);
  assert.equal(withStageMinutes({text:'发酵1小时20分钟',minutes:80},60).text,'发酵60分钟');
  assert.equal(draft.process.sourceText,sausageTutorial);
});

test('预热时间不叠加到烘烤时间，炉温范围不变成确定温度',()=>{
  const draft=recognizeRecipe('小面包\n粉300g\n烤箱预热180℃10分钟\n一发40分钟\n二发40分钟\n上180下190烤18分钟',library);
  assert.match(draft.process.preparation,/预热/);assert.equal(draft.process.baking.minutes,18);
  const range=bakingFromText('上180-190下175-185烤18-20分钟');assert.equal(range.minutes,null);assert.equal(range.upperTemp,null);assert.equal(range.lowerTemp,null);assert.equal(range.temperature,null);
  assert.equal(bakingFromText('上下火180-200℃烤18分钟').temperature,null);
});
