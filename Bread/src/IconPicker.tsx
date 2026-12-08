import { useRef } from 'react';
import { IconCheck, IconChevronDown } from '@tabler/icons-react';
import { ingredientIconGroups, Symbol } from './Symbol';
import './IconPicker.css';

/** 折叠选择原料图标；点击只更新表单草稿，随表单保存或取消。 */
export function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const details = useRef<HTMLDetailsElement>(null);
  const selected = ingredientIconGroups.flatMap(group => [...group.icons]).find(icon => icon.id === value);
  function choose(icon: string) {
    onChange(icon);
    if (details.current) { details.current.open = false; details.current.querySelector('summary')?.focus(); }
  }
  return <details ref={details} className="ingredient-icon-picker">
    <summary><span className="icon-picker-current"><Symbol name={value} size={25}/><span>原料图标<small>{selected?.label ?? '通用配料'}</small></span></span><span className="icon-picker-change">更换<IconChevronDown size={17}/></span></summary>
    <div className="ingredient-icon-options">{ingredientIconGroups.map(group => <div className="icon-preset-group" role="group" aria-label={`${group.label}图标`} key={group.label}><span className="icon-group-label">{group.label}</span><div className="icon-preset-grid">{group.icons.map(icon => <button type="button" key={icon.id} aria-label={`选择图标：${icon.label}`} aria-pressed={value === icon.id} className={`icon-preset ${value === icon.id ? 'selected' : ''}`} onClick={() => choose(icon.id)}><Symbol name={icon.id} size={27}/><span>{icon.label}</span>{value === icon.id ? <IconCheck className="icon-preset-check" size={13} aria-hidden="true"/> : null}</button>)}</div></div>)}</div>
  </details>;
}
