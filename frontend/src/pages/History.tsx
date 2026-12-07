import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Camera, EyeOff, Grid2x2, List, Trash2, Upload } from 'lucide-react'
import { Badge, Button, Empty, PageHeader, Tabs, cx, fmtDate } from '@/components/ui'
import { healthColor } from '@/components/FaceMap'
import { CONCERNS } from '@/data/concerns'
import { api } from '@/services/api'
import type { ConcernKey, ScanRecord } from '@/lib/types'

export default function HistoryPage() {
  const navigate = useNavigate()
  const [scans, setScans] = useState<ScanRecord[]>([])
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [confirm, setConfirm] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get<{ scans: ScanRecord[] }>('/analysis/history')
      .then((res) => setScans(res.data.scans ?? []))
      .finally(() => setLoading(false))
  }, [])

  const deleteScan = async (scanId: string) => {
    await api.delete(`/analysis/${scanId}`)
    setScans((cur) => cur.filter((s) => s.id !== scanId))
    setConfirm(null)
  }

  const topConcern = (c: Record<string, number>) => {
    const entries = Object.entries(c)
    if (!entries.length) return ['acne', 0] as [ConcernKey, number]
    return entries.sort((a, b) => b[1] - a[1])[0] as [ConcernKey, number]
  }

  if (loading) {
    return <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-muted">Loading scan history…</div>
  }

  return (
    <>
      <PageHeader
        eyebrow="Scan history"
        title={
          <>
            Every <span className="italic">scan</span>, archived
          </>
        }
        description={`${scans.length} scan${scans.length === 1 ? '' : 's'} on record. You can permanently delete any report and stored image anytime.`}
        actions={
          <Tabs
            value={view}
            onChange={setView}
            items={[
              { value: 'grid', label: <Grid2x2 className="size-4" /> },
              { value: 'list', label: <List className="size-4" /> },
            ]}
          />
        }
      />

      {scans.length === 0 ? (
        <Empty
          title="No scans yet"
          description="Completed visual assessments appear here when saved."
          action={
            <Button variant="clay" onClick={() => navigate('/scan')}>
              Start scan
            </Button>
          }
        />
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence>
            {scans.map((s, i) => {
              const [tk, tv] = topConcern(s.concerns)
              return (
                <motion.div layout key={s.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ delay: i * 0.04 }} className="group overflow-hidden rounded-2xl border border-line bg-paper">
                  <button type="button" onClick={() => navigate(`/analysis/${s.id}`)} className="relative block w-full overflow-hidden">
                    {s.image ? (
                      <img src={s.image} alt="" className="aspect-[4/5] w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    ) : (
                      <div className="grid aspect-[4/5] place-items-center bg-bone-2 p-6 text-center text-muted">
                        <div>
                          <EyeOff className="mx-auto mb-2 size-6" />
                          <div className="font-mono text-[10px] uppercase tracking-wider">Image not stored</div>
                        </div>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent" />
                    {i === 0 && (
                      <Badge tone="clay" className="absolute left-3 top-3">
                        Latest
                      </Badge>
                    )}
                    <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-bone">
                      <div>
                        <div className="font-serif text-5xl leading-none">{s.overall}</div>
                        <div className="text-xs text-bone/70">Visual balance</div>
                      </div>
                      <span className="grid size-9 place-items-center rounded-full bg-bone/20 backdrop-blur transition group-hover:bg-clay">
                        <ArrowUpRight className="size-4" />
                      </span>
                    </div>
                  </button>
                  <div className="flex items-center justify-between p-3">
                    <div>
                      <div className="text-sm font-medium">{fmtDate(s.createdAt)}</div>
                      <div className="flex items-center gap-1 text-xs text-muted">
                        {s.source === 'webcam' ? <Camera className="size-3" /> : <Upload className="size-3" />}
                        {CONCERNS[tk]?.short ?? tk} {tv} · {s.quality.score}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => (confirm === s.id ? deleteScan(s.id) : setConfirm(s.id))}
                      onMouseLeave={() => setConfirm(null)}
                      className={cx('grid h-8 place-items-center rounded-full px-2 text-xs transition', confirm === s.id ? 'bg-clay text-white' : 'text-muted hover:bg-bone-2')}
                      aria-label="Delete scan"
                    >
                      {confirm === s.id ? 'Confirm' : <Trash2 className="size-4" />}
                    </button>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-paper">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-bone/50 text-left font-mono text-[10px] uppercase tracking-wider text-muted">
              <tr>
                <th className="p-3">Scan</th>
                <th className="p-3">Balance</th>
                <th className="hidden p-3 md:table-cell">Top cue</th>
                <th className="hidden p-3 sm:table-cell">Quality</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {scans.map((s, i) => {
                const [tk, tv] = topConcern(s.concerns)
                return (
                  <motion.tr key={s.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b border-line/60 last:border-0 hover:bg-bone/40">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        {s.image && <img src={s.image} alt="" className="size-10 rounded-lg object-cover" />}
                        <div>
                          <div className="font-medium">{fmtDate(s.createdAt)}</div>
                          <div className="text-xs capitalize text-muted">
                            {s.source} · {s.imageRetained ? 'Thumbnail retained' : 'Ephemeral'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="flex items-center gap-2">
                        <span className="size-2 rounded-full" style={{ background: healthColor(s.overall) }} />
                        <span className="font-serif text-2xl">{s.overall}</span>
                      </span>
                    </td>
                    <td className="hidden p-3 md:table-cell">
                      {CONCERNS[tk]?.label ?? tk} · {tv}
                    </td>
                    <td className="hidden p-3 sm:table-cell">
                      <Badge tone={s.quality.passed ? 'sage' : 'amber'}>{s.quality.score}%</Badge>
                    </td>
                    <td className="p-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => navigate(`/analysis/${s.id}`)}>
                        Open
                      </Button>
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
