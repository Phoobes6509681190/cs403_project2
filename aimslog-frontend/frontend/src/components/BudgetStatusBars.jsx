import { STATUS } from '../data/statusConfig'
import { nf, pct } from '../utils/format'

// กราฟแท่งแนวนอนแบบซ้อน: แต่ละงบประมาณ 1 แท่ง แบ่งสีตามสถานะ 4 กลุ่มของรายงาน
// (ตัวเลขทุกค่ามีในตารางสรุปด้านบนอยู่แล้ว — กราฟนี้ไว้ดูสัดส่วนเร็ว ๆ)
const KEYS = ['ok', 'broken', 'unneeded', 'missing']

export default function BudgetStatusBars({ groups }) {
  const rows = groups.filter((g) => g.total > 0)
  const max = Math.max(1, ...rows.map((g) => g.total))
  if (!rows.length) return <p className="text-[13px] text-muted">ไม่มีข้อมูล</p>
  return (
    <div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted mb-3" aria-label="คำอธิบายสี">
        {KEYS.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: STATUS[k].dot }} />
            {STATUS[k].label}
          </li>
        ))}
      </ul>
      <div className="space-y-3">
        {rows.map((g) => (
          <div key={g.budget} className="grid grid-cols-[minmax(90px,180px)_1fr_auto] items-center gap-3 text-[13px] break-inside-avoid">
            <span className="truncate" title={g.budget}>
              {g.budget}
              {!g.active && <span className="text-[11px] text-faint"> (งบเดิม)</span>}
            </span>
            <div className="flex h-4 gap-[2px]" style={{ width: `${(g.total / max) * 100}%`, minWidth: 4 }}>
              {KEYS.filter((k) => g[k] > 0).map((k, i, arr) => (
                <span
                  key={k}
                  title={`${g.budget} · ${STATUS[k].label} ${nf(g[k])} ชิ้น (${pct(g[k], g.total)}%)`}
                  className={`h-full ${i === 0 ? 'rounded-l' : ''} ${i === arr.length - 1 ? 'rounded-r' : ''}`}
                  style={{ flex: g[k], background: STATUS[k].dot }}
                />
              ))}
            </div>
            <span className="tabular-nums font-medium">{nf(g.total)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
