import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Cpu,
  ScanFace,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { Badge, Bar, Button, Card, CountUp, Empty, Eyebrow, ScoreRing, fmtDate } from '@/components/ui'
import ProductCard from '@/components/ProductCard'
import { useAuth } from '@/context/AuthContext'
import { CONCERNS, SKIN_TYPES, severityLabel } from '@/data/concerns'
import { api } from '@/services/api'
import type { ConcernKey, RecommendationItem, RoutinePlan, ScanRecord } from '@/lib/types'

export default function Dashboard() {
  const { user, modelStatus } = useAuth()
  const navigate = useNavigate()
  const [scans, setScans] = useState<ScanRecord[]>([])
  const [recs, setRecs] = useState<RecommendationItem[]>([])
  const [routine, setRoutine] = useState<RoutinePlan | null>(null)
  const [doneSteps, setDoneSteps] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [histRes, recRes, routRes] = await Promise.allSettled([
          api.get<{ scans: ScanRecord[] }>('/analysis/history'),
          api.post<{ recommendations: RecommendationItem[] }>('/recommendations/generate', {}),
          api.get<{ routine: RoutinePlan | null; completedToday: string[] }>('/routines'),
        ])
        if (!active) return
        if (histRes.status === 'fulfilled') setScans(histRes.value.data.scans ?? [])
        if (recRes.status === 'fulfilled') setRecs(recRes.value.data.recommendations ?? [])
        if (routRes.status === 'fulfilled') {
          setRoutine(routRes.value.data.routine)
          setDoneSteps(routRes.value.data.completedToday ?? [])
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  const latest = scans[0]
  const prev = scans[1]
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const first = user!.name.split(' ')[0]

  const modelNotConfigured = modelStatus && !modelStatus.configured

  if (loading) {
    return <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-muted">Loading dashboard…</div>
  }

  return (
    <>
      {modelNotConfigured && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber/40 bg-amber-soft/60 p-4 text-sm text-ink">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />
          <div>
            <span className="font-medium">Analysis model is not configured: </span>
            {modelStatus.message} You can still run real OpenCV/MediaPipe image quality validation, explore verified products, and build your profile-based routine.
          </div>
        </div>
      )}

      {!latest ? (
        <>
          <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <Eyebrow>{greet}</Eyebrow>
              <h1 className="mt-2 font-serif text-5xl">Welcome, {first}.</h1>
              <p className="mt-2 text-muted">Your account and skin preferences are ready.</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => navigate('/products')}>
                Explore products
              </Button>
              <Button variant="clay" onClick={() => navigate('/scan')} icon={<ScanFace className="size-4" />}>
                Start scan
              </Button>
            </div>
          </div>

          <Empty
            title="Your first scan awaits"
            description="Upload a clear, front-facing photo or capture via webcam. We validate quality and landmarks before running inference."
            action={
              <Button variant="clay" onClick={() => navigate('/scan')} icon={<ArrowRight className="size-4" />}>
                Start Skin Analysis
              </Button>
            }
          />

          {recs.length > 0 && (
            <div className="mt-10">
              <div className="flex items-end justify-between">
                <div>
                  <Eyebrow>Based on your profile preferences</Eyebrow>
                  <h2 className="mt-1 font-serif text-3xl">Recommended starting products</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/recommendations')} icon={<ArrowRight className="size-3.5" />}>
                  Indian brands & remedies
                </Button>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {recs
                  .filter((r) => !r.excluded)
                  .slice(0, 4)
                  .map((r, i) => (
                    <ProductCard key={r.product.id} rec={r} index={i} />
                  ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Eyebrow>
                {greet} · {fmtDate(new Date().toISOString(), { weekday: 'long', month: 'long', day: 'numeric' })}
              </Eyebrow>
              <h1 className="mt-2 font-serif text-5xl leading-none md:text-6xl">Hello, {first}.</h1>
              <p className="mt-2 text-muted">
                {prev ? (
                  latest.overall - prev.overall >= 0 ? (
                    <>
                      Your latest visual balance index is <span className="font-medium text-sage">+{latest.overall - prev.overall}</span> vs your previous scan.
                    </>
                  ) : (
                    <>
                      Your latest visual balance index changed by <span className="font-medium text-clay">{latest.overall - prev.overall}</span> — review lighting and concerns.
                    </>
                  )
                ) : (
                  'Here is your most recent visual skin assessment.'
                )}
              </p>
            </motion.div>
            <Button variant="clay" size="lg" onClick={() => navigate('/scan')} icon={<ScanFace className="size-4" />}>
              New scan
            </Button>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <Card className="relative overflow-hidden lg:col-span-5" delay={0.05}>
              <div className="flex items-start justify-between">
                <div>
                  <Eyebrow>Visual skin index</Eyebrow>
                  <p className="mt-1 text-sm text-muted">Scanned {fmtDate(latest.createdAt)}</p>
                </div>
                {prev && (
                  <Badge tone={latest.overall - prev.overall >= 0 ? 'sage' : 'clay'}>
                    {latest.overall - prev.overall >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                    {latest.overall - prev.overall >= 0 ? '+' : ''}
                    {latest.overall - prev.overall}
                  </Badge>
                )}
              </div>
              <div className="mt-4 flex items-center gap-6">
                <ScoreRing value={latest.overall} size={168} stroke={10} label="of 100" />
                <div className="flex-1 space-y-3">
                  {[
                    { i: Sparkles, l: 'Profile skin type', v: SKIN_TYPES[user!.skinType]?.label ?? user!.skinType },
                    { i: ShieldCheck, l: 'Quality gate', v: `${latest.quality.score}%` },
                    { i: Cpu, l: 'Model version', v: latest.modelVersion },
                  ].map((x) => (
                    <div key={x.l} className="flex items-center gap-3 border-b border-line/70 pb-2.5 last:border-0">
                      <x.i className="size-4 text-muted" strokeWidth={1.6} />
                      <span className="flex-1 text-sm text-muted">{x.l}</span>
                      <span className="truncate text-sm font-medium">{x.v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <Button variant="outline" size="sm" className="mt-5" onClick={() => navigate(`/analysis/${latest.id}`)} icon={<ArrowUpRight className="size-3.5" />}>
                Open full report
              </Button>
            </Card>

            <Card className="lg:col-span-7" delay={0.1}>
              <div className="flex items-center justify-between">
                <div>
                  <Eyebrow>Trajectory</Eyebrow>
                  <h3 className="mt-1 font-serif text-2xl">{scans.length} saved scan{scans.length === 1 ? '' : 's'}</h3>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/progress')} icon={<ArrowRight className="size-3.5" />}>
                  Progress
                </Button>
              </div>
              <div className="mt-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={[...scans].reverse().map((s) => ({
                      date: fmtDate(s.createdAt, { month: 'short', day: 'numeric' }),
                      score: s.overall,
                    }))}
                    margin={{ left: -24, right: 8, top: 10 }}
                  >
                    <defs>
                      <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-clay)" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="var(--color-clay)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[20, 100]} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-paper)', fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="var(--color-clay)"
                      strokeWidth={2.5}
                      fill="url(#g1)"
                      dot={{ r: 3.5, fill: 'var(--color-paper)', stroke: 'var(--color-clay)', strokeWidth: 2 }}
                      animationDuration={1400}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5" delay={0.15}>
              <Eyebrow>Top visual concerns</Eyebrow>
              <div className="mt-4 space-y-4">
                {(Object.entries(latest.concerns) as [ConcernKey, number][])
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 5)
                  .map(([k, v], i) => (
                    <div key={k}>
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span className="font-medium">{CONCERNS[k]?.label ?? k}</span>
                        <span className="font-mono text-xs text-muted">
                          {severityLabel(v)} · {v}
                        </span>
                      </div>
                      <Bar value={v} delay={0.2 + i * 0.06} />
                    </div>
                  ))}
              </div>
            </Card>

            <Card className="lg:col-span-4" delay={0.2}>
              <div className="flex items-center justify-between">
                <Eyebrow>Today's routine</Eyebrow>
                <CalendarDays className="size-4 text-muted" />
              </div>
              {(() => {
                const am = routine?.am ?? []
                const pm = routine?.pm ?? []
                const total = Math.max(1, am.length + pm.length)
                const done = doneSteps.length
                return (
                  <>
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-serif text-6xl leading-none">
                        <CountUp value={done} />
                      </span>
                      <span className="text-muted">/ {am.length + pm.length} steps</span>
                    </div>
                    <Bar value={(done / total) * 100} tone="sage" className="mt-4 h-2" />
                    <ul className="mt-5 space-y-2 text-sm">
                      {[...am, ...pm].slice(0, 4).map((s) => (
                        <li key={s.id} className="flex items-center gap-2.5">
                          <span className={`size-4 rounded-full border-2 ${doneSteps.includes(s.id) ? 'border-sage bg-sage' : 'border-line'}`} />
                          <span className={doneSteps.includes(s.id) ? 'text-muted line-through' : ''}>
                            {s.id.startsWith('am') ? 'AM' : 'PM'} · {s.title}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <Button variant="outline" size="sm" className="mt-5" onClick={() => navigate('/routine')}>
                      Open routine
                    </Button>
                  </>
                )
              })()}
            </Card>

            <Card className="flex flex-col justify-between bg-ink text-bone lg:col-span-3" delay={0.25}>
              <div>
                <Eyebrow className="text-bone/50">Next scan</Eyebrow>
                <div className="mt-3 font-serif text-5xl leading-none">
                  {Math.max(0, 14 - Math.floor((Date.now() - new Date(latest.createdAt).getTime()) / 86400000))}
                  <span className="text-2xl text-bone/50"> days</span>
                </div>
                <p className="mt-3 text-sm text-bone/60">Scanning in similar natural lighting reduces variability between progress checks.</p>
              </div>
              <Button variant="light" size="sm" className="mt-6 self-start" onClick={() => navigate('/scan')}>
                Scan now
              </Button>
            </Card>
          </div>

          {recs.length > 0 && (
            <>
              <div className="mt-10 flex items-end justify-between">
                <div>
                  <Eyebrow>Picked for your skin</Eyebrow>
                  <h2 className="mt-1 font-serif text-3xl">Top recommendations</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/recommendations')} icon={<ArrowRight className="size-3.5" />}>
                  See all
                </Button>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {recs
                  .filter((r) => !r.excluded)
                  .slice(0, 4)
                  .map((r, i) => (
                    <ProductCard key={r.product.id} rec={r} index={i} />
                  ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}
