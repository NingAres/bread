import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProcess, processStepDescription } from './recipe-process.ts';

test('制作步骤不重复单一时长，但保留分割、松弛、香肠与发酵条件',()=>{
  assert.equal(processStepDescription({text:'一发40分钟',minutes:40},'firstRise'),'');
  assert.equal(processStepDescription({text:'切割16份\n一份28g\n松弛15分钟',minutes:15},'shaping'),'切割16份\n一份28g\n松弛');
  assert.equal(processStepDescription({text:'二发40分钟\n香肠切4cm段',minutes:40},'secondRise'),'香肠切4cm段');
  assert.equal(processStepDescription({text:'一发40分钟，至两倍大',minutes:40},'firstRise'),'至两倍大');
  assert.equal(processStepDescription({text:'基础发酵1小时20分钟',minutes:80},'firstRise'),'');
});

test('正文隐藏与数值区相同的炉温和时间，烘烤操作要求仍保留',()=>{
  const baking={...emptyProcess().baking,text:'上180下190烤18分钟\n中层，盖锡纸',upperTemp:180,lowerTemp:190,minutes:18};
  const original=structuredClone(baking);
  assert.equal(processStepDescription(baking,'baking',baking),'中层，盖锡纸');
  assert.deepEqual(baking,original);
  const unified={...emptyProcess().baking,text:'上下火180℃烤20分钟',temperature:180,minutes:20};
  assert.equal(processStepDescription(unified,'baking',unified),'');
});

test('范围、至少时长、多段时间和与数值不一致的说明不会被误删',()=>{
  assert.match(processStepDescription({text:'一发30-40分钟',minutes:null},'firstRise'),/30-40分钟/);
  assert.match(processStepDescription({text:'至少发酵40分钟',minutes:40},'firstRise'),/40分钟/);
  assert.match(processStepDescription({text:'发酵至少40分钟',minutes:40},'firstRise'),/至少40分钟/);
  assert.match(processStepDescription({text:'一发60分钟',minutes:40},'firstRise'),/60分钟/);
  const multi={...emptyProcess().baking,text:'先180℃烤15分钟，再160℃烤5分钟',temperature:180,minutes:20};
  assert.equal(processStepDescription(multi,'baking',multi),multi.text);
});
