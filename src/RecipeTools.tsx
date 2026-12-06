import { useState } from 'react';
import type { FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconDroplet, IconRefresh } from '@tabler/icons-react';
import { calculate, number } from './model';
import type { Ingredient } from './model';
import type { Recipe } from './domain/workspace';
import { batchPlan, equivalentLiquid, requiredLiquid, waterGap } from './domain/recipe-tools';

/** 有限数字与空草稿分开显示；保存约束由表单与纯计算校验共同处理。 */
function Field({ label, ariaLabel = label, value, onChange, unit = 'g', min = 0, max = 1e9, step = 'any' }: { label: string; ariaLabel?: string; value: number; onChange: (value: number) => void; unit?: string; min?: number; max?: number; step?: string | number }) {
  return <label className="field-row"><span>{label}</span><span className="input-unit"><input aria-label={ariaLabel} type="number" required min={min} max={max} step={step} value={Number.isFinite(value) ? value : ''} onChange={e => onChange(e.target.valueAsNumber)}/><span>{unit}</span></span></label>;
}

/** 按数量或面粉量缩放全部原料，数量保持正整数；取消不改变配方。 */
export function BatchEditor({ recipe, onSave, onCancel }: { recipe: Recipe; onSave: (factor: number, count: number) => void; onCancel: () => void }) {
  const [mode, setMode] = useState<'count' | 'flour'>('count');
  const [count, setCount] = useState(recipe.loaves);
  const [flour, setFlour] = useState(calculate(recipe.items).flour);
  const plan = batchPlan(recipe.items, recipe.loaves, count, mode === 'flour' ? flour : undefined);
  return <form onSubmit={e => { e.preventDefault(); if (plan) onSave(plan.factor, count); }}>
    <Dialog.Title>调整制作份量</Dialog.Title><Dialog.Description>按比例调整全部原料，保持含水量不变。</Dialog.Description>
    <div className="segmented"><button type="button" aria-pressed={mode === 'count'} className={mode === 'count' ? 'selected' : ''} onClick={() => setMode('count')}>按数量</button><button type="button" aria-pressed={mode === 'flour'} className={mode === 'flour' ? 'selected' : ''} onClick={() => setMode('flour')}>按面粉量</button></div>
    <Field label="制作数量" value={count} onChange={setCount} unit="个" min={1} max={1e6} step={1}/>
    {mode === 'flour' ? <Field label="面粉总量" value={flour} onChange={setFlour} min={0.001}/> : null}
    <div className="editor-preview" aria-live="polite">{plan ? `面团 ${number(plan.dough)} g · 每个 ${number(plan.perLoaf)} g` : '请填写有效的数量和面粉量'}</div>
    {mode === 'flour' && calculate(recipe.items).flour <= 0 ? <p className="form-error">请先添加面粉，再按面粉量缩放。</p> : null}
    <div className="dialog-actions"><button type="button" className="secondary" onClick={onCancel}>取消</button><button className="primary" type="submit" disabled={!plan}>应用调整</button></div>
  </form>;
}

/** 保存目标或按草稿目标直接补水；原配方中已有水分始终先扣除。 */
export function TargetEditor({ target, flour, water, onSave, onCancel, onApply }: { target: number; flour: number; water: number; onSave: (target: number) => void; onCancel: () => void; onApply: (target: number) => void }) {
  const [value, setValue] = useState(target);
  const gap = waterGap(flour, water, value);
  const validTarget = Number.isFinite(value) && value >= 0 && value <= 200;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validTarget) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.name === 'apply') { if (gap !== null && gap > 0) onApply(value); }
    else onSave(value);
  }
  return <form onSubmit={submit}>
    <Dialog.Title>目标含水率</Dialog.Title><Dialog.Description>以总面粉为基数，扣除已加入原料的水分。</Dialog.Description>
    <Field label="目标" ariaLabel="目标含水率" value={value} onChange={setValue} unit="%" max={200}/>
    <input className="target-range" aria-label="调整目标含水率" type="range" min={45} max={100} step={0.1} value={Number.isFinite(value) ? Math.min(100, Math.max(45, value)) : 45} onChange={e => setValue(e.target.valueAsNumber)}/>
    <div className="editor-preview" aria-live="polite">{!validTarget ? '请输入 0–200% 的目标' : gap === null ? '先添加面粉' : gap >= 0 ? `还需加水 ${number(gap)} g` : `现有水量超出 ${number(-gap)} g`}</div>
    <div className="dialog-actions"><button className="secondary" type="button" onClick={onCancel}>取消</button><button className="primary" type="submit" disabled={!validTarget}>保存目标</button></div>
    {gap !== null && gap > 0 ? <button className="text-button full-width" type="submit" name="apply">保存目标并补水 {number(gap)} g</button> : null}
  </form>;
}

/** 原表两种独立换算工具，输入留空或非法时不展示貌似有效的结果。 */
export function Converters({ recipe, library, onTarget }: { recipe: Recipe; library: Ingredient[]; onTarget: () => void }) {
  const liquids = library.filter(i => i.kind === 'liquid' && i.waterPercent > 0);
  const [source, setSource] = useState('water'), [dest, setDest] = useState('milk'), [weight, setWeight] = useState(50);
  const [target, setTarget] = useState(recipe.target), [flour, setFlour] = useState(calculate(recipe.items).flour), [liquid, setLiquid] = useState('water');
  const from = liquids.find(i => i.id === source) ?? liquids[0], to = liquids.find(i => i.id === dest) ?? liquids[0], chosen = liquids.find(i => i.id === liquid) ?? liquids[0];
  if (!from || !to || !chosen) return <div className="empty-state"><h2>还没有可换算的含水原料</h2><p>请先在原料库中添加含水率大于 0 的液体。</p></div>;
  const equivalent = equivalentLiquid(weight, from.waterPercent, to.waterPercent), required = requiredLiquid(flour, target, chosen.waterPercent);
  return <div className="tools-grid"><section className="tool-card">
    <span className="tool-icon"><IconRefresh size={30} aria-hidden="true"/></span><h2>等水量替换</h2><p className="quiet">更换原料，保持带入水分不变。</p>
    <label className="field-row"><span>源原料</span><select value={from.id} onChange={e => setSource(e.target.value)}>{liquids.map(i => <option key={i.id} value={i.id}>{i.name} · {i.waterPercent}%</option>)}</select></label>
    <Field label="用量" ariaLabel="源原料用量" value={weight} onChange={setWeight}/>
    <label className="field-row"><span>替换为</span><select value={to.id} onChange={e => setDest(e.target.value)}>{liquids.map(i => <option key={i.id} value={i.id}>{i.name} · {i.waterPercent}%</option>)}</select></label>
    <div className="tool-result" aria-live="polite"><span>需要{to.name}</span><strong>{equivalent === null ? '—' : number(equivalent)} <small>g</small></strong><p>{equivalent === null ? '请填写有效用量' : `等量带水 ${number(weight * from.waterPercent / 100)} g`}</p></div>
  </section><section className="tool-card">
    <span className="tool-icon"><IconDroplet size={30} aria-hidden="true"/></span><h2>目标含水率换算</h2><p className="quiet">单独使用一种液体时的总用量。</p>
    <Field label="面粉量" ariaLabel="换算面粉量" value={flour} onChange={setFlour} min={0.001}/><Field label="目标含水率" ariaLabel="换算目标含水率" value={target} onChange={setTarget} unit="%" max={200}/>
    <label className="field-row"><span>使用液体</span><select value={chosen.id} onChange={e => setLiquid(e.target.value)}>{liquids.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
    <div className="tool-result" aria-live="polite"><span>共需{chosen.name}</span><strong>{required === null ? '—' : number(required)} <small>g</small></strong><button className="text-button" onClick={onTarget}>已有配方？计算额外补水</button></div>
  </section></div>;
}
