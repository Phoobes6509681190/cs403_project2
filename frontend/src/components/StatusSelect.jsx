import { useEffect, useRef, useState } from 'react'
import { STATUS } from '../data/statusConfig'
import { StatusPill } from './UI'

// dropdown เลือกสถานะแบบมีสี (select ของเบราว์เซอร์ใส่สีในรายการไม่ได้ โดยเฉพาะบนมือถือ)
// ใช้แทน <select> ในหน้าตรวจนับ — กดปุ่มเพื่อเปิดรายการ, เลือกด้วยเมาส์/นิ้ว หรือคีย์บอร์ด (ลูกศร Enter Esc)
export default function StatusSelect({ value, onChange, options, disabled, placeholder = '— เลือกผลการตรวจ —', ariaLabel = 'ผลการตรวจ', className = '' }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('touchstart', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('touchstart', close)
    }
  }, [open])

  const pick = (key) => {
    onChange(key)
    setOpen(false)
  }
  const onKey = (e) => {
    if (disabled) return
    if (e.key === 'Escape') return setOpen(false)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) setOpen(true)
      const d = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i + d + options.length) % options.length)
    }
    if ((e.key === 'Enter' || e.key === ' ') && open && active >= 0) {
      e.preventDefault()
      pick(options[active])
    }
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => { setOpen((o) => !o); setActive(Math.max(0, options.indexOf(value))) }}
        onKeyDown={onKey}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="min-h-[44px] w-full min-w-[180px] flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 text-[13px] text-left focus:border-brand disabled:opacity-60"
      >
        {value ? <StatusPill status={value} /> : <span className="text-faint">{placeholder}</span>}
        <span aria-hidden="true" className="text-faint text-[10px]">▼</span>
      </button>
      {open && (
        <ul role="listbox" aria-label={ariaLabel} className="absolute z-40 mt-1 w-full min-w-[220px] rounded-xl border border-line bg-surface shadow-card py-1">
          {options.map((key, i) => (
            <li
              key={key}
              role="option"
              aria-selected={key === value}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(key)}
              className={`flex items-center gap-2 px-3 py-2.5 cursor-pointer ${i === active ? 'bg-surface2' : ''}`}
            >
              <StatusPill status={key} />
              {STATUS[key]?.hint && <span className="text-[11px] text-faint truncate">{STATUS[key].hint}</span>}
              {key === value && <span className="ml-auto text-brand text-[12px]">✓</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
