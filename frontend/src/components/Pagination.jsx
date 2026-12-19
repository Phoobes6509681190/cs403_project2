import { useEffect, useState } from 'react'
import Icon from './icon'
import { nf } from '../utils/format'

// เลขหน้าที่จะแสดง: หน้าแรก หน้าสุดท้าย และรอบ ๆ หน้าปัจจุบัน ที่เหลือย่อเป็น "…"
function pageList(page, pages) {
  const set = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter((p) => p >= 1 && p <= pages))
  const list = [...set].sort((a, b) => a - b)
  const out = []
  list.forEach((p, i) => {
    if (i && p - list[i - 1] > 1) out.push('…' + p)
    out.push(p)
  })
  return out
}

// แบ่งหน้า: กดเลขหน้า / ก่อนหน้า-ถัดไป / พิมพ์เลขหน้าแล้วกด Enter เพื่อกระโดดไปหน้านั้น
export default function Pagination({ page, pages, onChange }) {
  const [jump, setJump] = useState(String(page))
  useEffect(() => setJump(String(page)), [page])
  if (pages <= 1) return null

  const go = (p) => {
    const n = Math.min(pages, Math.max(1, Math.round(Number(p)) || page))
    if (n !== page) onChange(n)
    setJump(String(n))
  }
  const btn = 'min-w-[36px] h-9 px-2 rounded-lg border text-[13px] tabular-nums'

  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 mt-4 text-[13px] print:hidden" aria-label="เลือกหน้า">
      <span className="text-faint">หน้า {nf(page)} จาก {nf(pages)}</span>
      <div className="flex flex-wrap items-center gap-1">
        <button disabled={page === 1} onClick={() => go(page - 1)} className={`${btn} border-line disabled:opacity-40`} aria-label="หน้าก่อนหน้า">
          <Icon name="left" />
        </button>
        {pageList(page, pages).map((p) =>
          typeof p === 'string' ? (
            <span key={p} className="px-1 text-faint">…</span>
          ) : (
            <button
              key={p}
              onClick={() => go(p)}
              aria-current={p === page ? 'page' : undefined}
              className={`${btn} ${p === page ? 'border-brand bg-brand text-white font-semibold' : 'border-line hover:bg-surface2'}`}
            >
              {nf(p)}
            </button>
          )
        )}
        <button disabled={page === pages} onClick={() => go(page + 1)} className={`${btn} border-line disabled:opacity-40`} aria-label="หน้าถัดไป">
          <Icon name="right" />
        </button>
        <form
          onSubmit={(e) => { e.preventDefault(); go(jump) }}
          className="flex items-center gap-1 ml-2 text-muted"
        >
          ไปหน้า
          <input
            type="number"
            min={1}
            max={pages}
            value={jump}
            onChange={(e) => setJump(e.target.value)}
            onBlur={() => go(jump)}
            className="w-16 h-9 rounded-lg border border-line bg-surface px-2 text-center tabular-nums"
            aria-label="พิมพ์เลขหน้า"
          />
        </form>
      </div>
    </nav>
  )
}
