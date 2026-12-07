import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Info, MoveHorizontal } from 'lucide-react'
import { Button, Card, Empty, Eyebrow, PageHeader, cx, fmtDate } from '@/components/ui'
import { CONCERNS, CONCERN_KEYS } from '@/data/concerns'
import { api } from '@/services/api'
import type { ConcernKey, ScanRecord } from '@/lib/types'

const COLORS = ['#d9572b', '#2e5a4c', '#c98a1b', '#15130f', '#7a5ea8', '#3a7bbf', '#b0476b']

function BeforeAfter({ before, after }: { before: string; after: string }) {
  const [pos, setPos] = useState(50)
  return (
    <div className="relative aspect-[4/5] select-none overflow-hidden rounded-2xl bg-ink">
      <img src={after} alt="Second scan" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt="First scan" className="absolute inset-0 size-full object-cover" />
      </div>
      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
        <div className="h-full w-px bg-white" />
        <div className="absolute top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-lg">
          <MoveHorizontal className="size-4" />
        </div>
      </div>
      <span className="absolute left-3 top-3 rounded-full bg-ink/70 px-2 py-0.5 font-mono text-[10px] uppercase text-bone">Earlier</span>
      <span className="absolute right-3 top-3 rounded-full bg-ink/70 px-2 py-0.5 font-mono text-[10px] uppercase text-bone">Later</span>
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(+e.target.value)} className="absolute inset-0 size-full cursor-ew-resize opacity-0" aria-label="Compare scans" />
    </div>
  )
}

export default function Progress() {
  const navigate = useNavigate()
  const [scans, setScans] = useState<ScanRecord[]>([])
  const [disclaimer, setDisclaimer] = useState('')
  const [selected, setSelected] = useState<ConcernKey[]>(['pigmentation', 'pores', 'acne'])
  const [scanAId, setScanAId] = useState('')
  const [scanBId, setScanBId] = useState('')
  const [compareData, setCompareData] = useState<{
    scanA: ScanRecord
    scanB: ScanRecord
    overallDelta: number
    qualityDelta: number
    concernDeltas: Record<string, number>
  } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get<{ scans: ScanRecord[]; disclaimer: string }>('/progress/history')
      .then((res) => {
        const list = res.data.scans ?? []
        setScans(list)
        setDisclaimer(res.data.disclaimer ?? '')
        if (list.length >= 2) {
          setScanAId(list[0].id)
          setScanBId(list[list.length - 1].id)
        }
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!scanAId || !scanBId || scans.length < 2) return
    api
      .get('/progress/compare', { params: { scan_a: scanAId, scan_b: scanBId } })
      .then((res) => setCompareData(res.data))
      .catch(() => {})
  }, [scanAId, scanBId, scans.length])

  if (loading) {
    return <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-muted">Loading progress tracker…</div>
  }

  if (scans.length < 2) {
    return (
      <>
        <PageHeader eyebrow="Skin progress tracking" title="Progress" />
        <Empty
          title="Two scans needed"
          description="Progress tracking and side-by-side comparison unlock after your second saved scan."
          action={
            <Button variant="clay" onClick={() => navigate('/scan')}>
              New scan
            </Button>
          }
        />
      </>
    )
  }

  const first = compareData?.scanA ?? scans[0]
  const last = compareData?.scanB ?? scans[scans.length - 1]
  const data = scans.map((s) => ({
    date: fmtDate(s.createdAt, { month: 'short', day: 'numeric' }),
    overall: s.overall,
    ...s.concerns,
  }))
  const changes = CONCERN_KEYS.map((k) => ({
    k,
    d: (last.concerns[k] ?? 0) - (first.concerns[k] ?? 0),
    v: last.concerns[k] ?? 0,
  })).sort((a, b) => a.d - b.d)
  const days = Math.max(0, Math.round((new Date(last.createdAt).getTime() - new Date(first.createdAt).getTime()) / 86400000))
  const tt = { borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-paper)', fontSize: 12 }

  return (
    <>
      <PageHeader
        eyebrow="Skin progress tracking"
        title={
          <>
            Your skin, <span className="italic">over time</span>
          </>
        }
        description={`${scans.length} scans across ${days} days (${fmtDate(first.createdAt)} to ${fmtDate(last.createdAt)}).`}
      />

      {disclaimer && (
        <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-amber/30 bg-amber-soft/50 p-4 text-xs text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0 text-amber" />
          <p>{disclaimer}</p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        {[
          { l: 'Visual balance index', a: first.overall, b: last.overall, good: true },
          { l: 'Image quality', a: first.quality.score, b: last.quality.score, good: true },
          { l: 'Model confidence', a: Math.round(first.confidence * 100), b: Math.round(last.confidence * 100), good: true },
          { l: 'Top concern load', a: Math.max(...Object.values(first.concerns)), b: Math.max(...Object.values(last.concerns)), good: false },
        ].map((x, i) => {
          const d = x.b - x.a
          const positive = x.good ? d >= 0 : d <= 0
          return (
            <Card key={x.l} delay={i * 0.05}>
              <Eyebrow>{x.l}</Eyebrow>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-serif text-5xl">{x.b}</span>
                <span className="text-sm text-muted">from {x.a}</span>
              </div>
              <div className={cx('mt-1 flex items-center gap-1 text-sm font-medium', positive ? 'text-sage' : 'text-clay')}>
                {d >= 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
                {d > 0 ? '+' : ''}
                {d}
              </div>
            </Card>
          )
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-8" delay={0.15}>
          <Eyebrow>Concern trends</Eyebrow>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {CONCERN_KEYS.map((k, i) => {
              const on = selected.includes(k)
              return (
                <button
                  type="button"
                  key={k}
                  onClick={() => setSelected(on ? selected.filter((x) => x !== k) : [...selected, k])}
                  className={cx('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition', on ? 'border-ink bg-ink text-bone' : 'border-line hover:border-ink/30')}
                >
                  <span className="size-2 rounded-full" style={{ background: COLORS[i] }} />
                  {CONCERNS[k].short}
                </button>
              )
            })}
          </div>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tt} />
                {CONCERN_KEYS.map((k, i) => selected.includes(k) && <Line key={k} dataKey={k} name={CONCERNS[k].short} stroke={COLORS[i]} strokeWidth={2.2} dot={{ r: 3 }} type="monotone" animationDuration={1000} />)}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-4" delay={0.2}>
          <Eyebrow>Compare two scans</Eyebrow>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <select value={scanAId} onChange={(e) => setScanAId(e.target.value)} className="h-9 rounded-xl border border-line bg-paper px-2 text-xs">
              {scans.map((s) => (
                <option key={s.id} value={s.id}>
                  {fmtDate(s.createdAt)}
                </option>
              ))}
            </select>
            <select value={scanBId} onChange={(e) => setScanBId(e.target.value)} className="h-9 rounded-xl border border-line bg-paper px-2 text-xs">
              {scans.map((s) => (
                <option key={s.id} value={s.id}>
                  {fmtDate(s.createdAt)}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-3">
            {first.image && last.image ? (
              <BeforeAfter before={first.image} after={last.image} />
            ) : (
              <div className="grid aspect-[4/5] place-items-center rounded-2xl border border-dashed border-line bg-bone/60 p-6 text-center text-xs text-muted">
                One or both selected scans used privacy-only ephemeral processing without retaining thumbnails. Numeric concern comparisons remain available below.
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-4" delay={0.25}>
        <Eyebrow>Model output delta between selected scans</Eyebrow>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {changes.map((c, i) => (
            <motion.div key={c.k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.04 }} className="flex items-center justify-between rounded-xl border border-line p-3">
              <div>
                <div className="text-sm font-medium">{CONCERNS[c.k].label}</div>
                <div className="text-xs text-muted">Second scan: {c.v}</div>
              </div>
              <span className={cx('rounded-full px-2 py-0.5 font-mono text-xs', c.d < 0 ? 'bg-sage-soft text-sage' : c.d > 0 ? 'bg-clay-soft text-clay' : 'bg-bone-2 text-muted')}>
                {c.d > 0 ? '+' : ''}
                {c.d}
              </span>
            </motion.div>
          ))}
        </div>
      </Card>
    </>
  )
}
