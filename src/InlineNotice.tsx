import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import './InlineNotice.css';

/** 按需显示提示：支持悬停、键盘聚焦、点击固定，以及 Escape/外部点击关闭。 */
export function InlineNotice({ message, variant = 'warning' }: { message: string; variant?: 'dot' | 'warning' }) {
  const [open, setOpen] = useState(false), [pinned, setPinned] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open) return;
    const align = () => {
      const node = tooltip.current;
      if (!node) return;
      node.style.translate = '0px';
      const bounds = node.getBoundingClientRect();
      const correction = bounds.left < 12 ? 12 - bounds.left : bounds.right > window.innerWidth - 12 ? window.innerWidth - 12 - bounds.right : 0;
      node.style.translate = `${correction}px`;
    };
    align();
    window.addEventListener('resize', align);
    return () => window.removeEventListener('resize', align);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(false); setPinned(false); };
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <span ref={root} className={`inline-notice ${variant}`} onMouseEnter={() => setOpen(true)} onMouseLeave={() => { if (!pinned) setOpen(false); }}>
    <button type="button" className="notice-trigger" aria-label="查看缺价说明" aria-describedby={open ? id : undefined} aria-expanded={open} onFocus={() => setOpen(true)} onBlur={() => { if (!pinned) setOpen(false); }} onClick={() => { setPinned(!pinned); setOpen(!pinned); }}>
      {variant === 'dot' ? <span className="notice-dot" aria-hidden="true"/> : <IconAlertTriangle size={21} aria-hidden="true"/>}
    </button>
    {open ? <span ref={tooltip} id={id} role="tooltip" className="notice-tooltip">{message}</span> : null}
  </span>;
}
