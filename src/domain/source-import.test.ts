import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { excelCostRows, initialLibrary } from './excel-library.ts';
import { initialWorkspace, validateWorkspace } from './workspace.ts';

test('every source cost-library material is represented without inventing the suspicious package size', () => {
  const source = JSON.parse(readFileSync(new URL('../../Docs/excel-source.json', import.meta.url), 'utf8'));
  const cells = new Map(source.sheets[1].cells.map((cell: { cell: string; value: unknown }) => [cell.cell, cell.value]));
  const library = initialLibrary();
  for (const row of excelCostRows) {
    assert.equal(row.name, cells.get(`N${row.row}`));
    const item = library.find(i => i.name === row.name || i.name === `${row.name}（规格待核实）`);
    assert.ok(item, `missing material at row ${row.row}`);
    if (row.row === 34) { assert.equal(item.packageGrams, null); assert.equal(item.packagePrice, null); }
    else { assert.equal(item.packageGrams, cells.get(`O${row.row}`) ?? null); assert.equal(item.packagePrice, cells.get(`P${row.row}`) ?? null); }
  }
  assert.equal(library.find(i => i.id === 'sugar')!.packagePrice, 4.5);
  assert.equal(library.find(i => i.id === 'plain-yogurt')!.waterPercent, 86);
  assert.equal(library.find(i => i.id === 'butter')!.packagePrice, null);
  assert.doesNotThrow(() => validateWorkspace(initialWorkspace()));
});

test('the initial library contains only materials from the two requested Excel sheets', () => {
  const references = ['南瓜泥', '蛋白', '蛋黄', '无糖纯酸奶', '无盐黄油'];
  const names = new Set([...excelCostRows.map(row => row.row === 34 ? `${row.name}（规格待核实）` : row.name), ...references]);
  const library = initialLibrary();
  assert.deepEqual(new Set(library.map(item => item.name)), names);
  assert.equal(library.filter(item => item.category === '黄油' && item.packagePrice !== null).length, 3);
  assert.equal(library.some(item => item.name === '有盐黄油'), false);
});
