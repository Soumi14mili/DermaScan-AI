import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Info,
  Printer,
  ScanFace,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { Badge, Bar, Button, Card, Empty, Eyebrow, PageHeader, ScoreRing, cx, fmtDate } from '@/components/ui'
import FaceMap, { healthColor } from '@/components/FaceMap'
import HomeRemediesSection from '@/components/HomeRemediesSection'
import ProductCard from '@/components/ProductCard'
import { CONCERNS, severityLabel, severityTone } from '@/data/concerns'
import { api } from '@/services/api'
import type { ConcernKey, HomeRemedy, RecommendationItem, RegionKey, ScanRecord } from '@/lib/types'

export default function Report() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [scans, setScans] = useState<ScanRecord[]>([])
  const [scan, setScan] = useState<ScanRecord | null>(null)
  const [recs, setRecs] = useState<RecommendationItem[]>([])
  const [remedies, setRemedies] = useState<HomeRemedy[]>([])
  const [remedyDisclaimer, setRemedyDisclaimer] = useState('')
  const [recTab, setRecTab] = useState<'india' | 'all'>('india')
  const [region, setRegion] = useState<RegionKey | null>('nose')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        const hist = await api.get<{ scans: ScanRecord[] }>('/analysis/history')
        if (!active) return
        const list = hist.data.scans ?? []
        setScans(list)
        let target: ScanRecord | null = null
        if (id) {
          target = list.find((s) => s.id === id) ?? null
          if (!target) {
            try {
              const single = await api.get<ScanRecord>(`/analysis/${id}`)
              target = single.data
            } catch {
              target = null
            }
          }
        } else {
          target = list[0] ?? null
        }
        if (!active) return
        setScan(target)
        if (target?.regions?.[0]) setRegion(target.regions[0].key)
        if (target) {
          const recRes = await api.post<{
            recommendations: RecommendationItem[]
            homeRemedies?: HomeRemedy[]
            remedyDisclaimer?: string
          }>('/recommendations/generate', {
            scan_id: target.id,
          })
          if (active) {
            setRecs((recRes.data.recommendations ?? []).filter((r) => !r.excluded))
            setRemedies(recRes.data.homeRemedies ?? [])
            setRemedyDisclaimer(recRes.data.remedyDisclaimer ?? '')
          }
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [id])

  if (loading) {
    return <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-muted">Loading skin analysis report…</div>
  }

  if (!scan) {
    return (
      <Empty
        title="No analysis report yet"
        description="Run a scan once the trained model checkpoint is active to generate a region-by-region visual assessment."
        action={
          <Button variant="clay" onClick={() => navigate('/scan')}>
            Start scan
          </Button>
        }
      />
    )
  }

  const idx = scans.findIndex((s) => s.id === scan.id)
  const prev = idx >= 0 ? scans[idx + 1] : undefined
  const delta = prev ? scan.overall - prev.overall : null
  const supportedEntries = (Object.entries(scan.concerns) as [ConcernKey, number][]).filter(([k]) => Boolean(CONCERNS[k]))
  const sorted = [...supportedEntries].sort((a, b) => b[1] - a[1])
  const activeRegion = scan.regions.find((x) => x.key === region) ?? scan.regions[0]
  const radar = supportedEntries.map(([k, v]) => ({ k: CONCERNS[k].short, v }))
  const priorities = sorted.slice(0, 3)

  return (
    <>
      <PageHeader
        eyebrow={`Report · ${fmtDate(scan.createdAt, { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
        title={
          <>
            Skin analysis <span className="italic">report</span>
          </>
        }
        description={`${scan.modelVersion} · Avg. pattern confidence ${Math.round(scan.confidence * 100)}% · via ${scan.source}`}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()} icon={<Printer className="size-4" />}>
              Print
            </Button>
            <Button variant="clay" onClick={() => navigate('/scan')} icon={<ScanFace className="size-4" />}>
              New scan
            </Button>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card className="flex items-center gap-5 md:col-span-2" delay={0}>
          <ScoreRing value={scan.overall} size={120} stroke={8} label="Balance" />
          <div>
            <Eyebrow>Overall visual balance</Eyebrow>
            <div className="mt-1 font-serif text-3xl leading-tight">
              {scan.overall >= 75 ? 'Low concern load' : scan.overall >= 55 ? 'Moderate visible cues' : 'Focused care suggested'}
            </div>
            {delta !== null && (
              <Badge tone={delta >= 0 ? 'sage' : 'clay'} className="mt-2">
                {delta >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                {delta >= 0 ? '+' : ''}
                {delta} vs previous
              </Badge>
            )}
          </div>
        </Card>

        {[
          {
            l: 'Image quality',
            v: `${scan.quality.score}%`,
            d: scan.quality.passed ? 'Passed all CV validation checks' : 'Low quality override used',
            i: ShieldCheck,
          },
          {
            l: 'Supported classes',
            v: `${sorted.length}`,
            d: 'Cosmetic visual concern categories',
            i: ScanFace,
          },
          {
            l: 'Model status',
            v: scan.modelConfigured ? 'Trained' : 'Untrained',
            d: scan.modelVersion,
            i: Cpu,
          },
        ].map((x, i) => (
          <Card key={x.l} delay={0.05 + i * 0.05}>
            <div className="flex items-center justify-between">
              <Eyebrow>{x.l}</Eyebrow>
              <x.i className="size-4 text-muted" />
            </div>
            <div className="mt-2 font-serif text-4xl">{x.v}</div>
            <p className="mt-1 text-xs text-muted">{x.d}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5" delay={0.1}>
          <div className="mb-3 flex items-center justify-between">
            <Eyebrow>Facial region analysis</Eyebrow>
            <span className="font-mono text-[10px] uppercase text-muted">Tap a region</span>
          </div>
          <FaceMap image={scan.image} regions={scan.regions} detections={scan.detections} active={region} onSelect={setRegion} />
          <div className="mt-3 flex items-center gap-4 text-xs text-muted">
            {[
              ['var(--color-sage)', 'Balanced'],
              ['var(--color-amber)', 'Monitor'],
              ['var(--color-clay)', 'Focus'],
            ].map(([c, l]) => (
              <span key={l} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: c }} />
                {l}
              </span>
            ))}
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          {activeRegion && (
            <Card delay={0.15}>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {scan.regions.map((x) => (
                  <button
                    type="button"
                    key={x.key}
                    onClick={() => setRegion(x.key)}
                    className={cx('rounded-xl border p-2.5 text-left transition', region === x.key ? 'border-ink bg-ink text-bone' : 'border-line hover:border-ink/30')}
                  >
                    <div className={cx('truncate text-[11px]', region === x.key ? 'text-bone/60' : 'text-muted')}>{x.label}</div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="size-1.5 rounded-full" style={{ background: healthColor(x.health) }} />
                      <span className="font-serif text-2xl leading-none">{x.health}</span>
                    </div>
                  </button>
                ))}
              </div>
              <motion.div key={activeRegion.key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
                <h3 className="font-serif text-3xl">{activeRegion.label}</h3>
                <p className="text-sm text-muted">{activeRegion.note}</p>
                <div className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {(Object.entries(activeRegion.scores) as [ConcernKey, number][]).map(([k, v], i) => (
                    <div key={k}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{CONCERNS[k]?.short ?? k}</span>
                        <span className="font-mono text-xs text-muted">{v}% pattern</span>
                      </div>
                      <Bar value={v} delay={i * 0.05} />
                    </div>
                  ))}
                </div>
              </motion.div>
            </Card>
          )}

          <Card delay={0.2}>
            <Eyebrow>Summary</Eyebrow>
            <p className="mt-3 font-serif text-2xl leading-snug">
              Top visual pattern cues were observed in{' '}
              {priorities.map(([k], i) => (
                <span key={k} className="italic text-clay">
                  {CONCERNS[k].label.toLowerCase()}
                  {i < priorities.length - 2 ? ', ' : i === priorities.length - 2 ? ' and ' : ''}
                </span>
              ))}
              .
            </p>
            <p className="mt-3 text-xs text-muted">
              Confidence scores indicate model pattern confidence from the visual classifier — not a probability of medical disease.
            </p>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid gap-3 sm:grid-cols-2 lg:col-span-8">
          {sorted.map(([k, v], i) => {
            const conf = scan.confidenceScores?.[k] ?? v / 100
            const pd = prev && prev.concerns[k] !== undefined ? v - prev.concerns[k] : null
            return (
              <Card key={k} delay={0.2 + i * 0.03}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Eyebrow>{CONCERNS[k].short}</Eyebrow>
                    <h3 className="mt-1 text-base font-medium">{CONCERNS[k].label}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {pd !== null && pd !== 0 && (
                      <span className={cx('font-mono text-xs', pd < 0 ? 'text-sage' : 'text-clay')}>
                        {pd > 0 ? '+' : ''}
                        {pd}
                      </span>
                    )}
                    <Badge tone={severityTone(v)}>
                      {severityLabel(v)} · {v}
                    </Badge>
                  </div>
                </div>
                <Bar value={v} delay={0.25 + i * 0.04} className="mt-3 h-2" />
                <p className="mt-2.5 text-xs text-muted">{CONCERNS[k].description}</p>
                <div className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                  Model pattern score: {Math.round(conf * 100)}% (not disease probability)
                </div>
              </Card>
            )
          })}
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card delay={0.3}>
            <Eyebrow>Visual concern radar</Eyebrow>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radar} outerRadius="72%">
                  <PolarGrid stroke="var(--color-line)" />
                  <PolarAngleAxis dataKey="k" tick={{ fontSize: 10, fill: 'var(--color-muted)' }} />
                  <Radar dataKey="v" stroke="var(--color-clay)" fill="var(--color-clay)" fillOpacity={0.2} strokeWidth={2} animationDuration={1200} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card delay={0.35}>
            <div className="flex items-center justify-between">
              <Eyebrow>Image quality</Eyebrow>
              <Badge tone={scan.quality.passed ? 'sage' : 'amber'}>{scan.quality.score}%</Badge>
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              {scan.quality.checks.map((c) => (
                <li key={c.key} className="flex items-center gap-2">
                  {c.status === 'pass' ? (
                    <CheckCircle2 className="size-4 text-sage" />
                  ) : c.status === 'warn' ? (
                    <AlertTriangle className="size-4 text-amber" />
                  ) : (
                    <XCircle className="size-4 text-clay" />
                  )}
                  <span className="flex-1">{c.label}</span>
                  <span className="font-mono text-xs text-muted">{c.value}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {recs.length > 0 && (() => {
        const indianTop = recs.filter((r) => r.product.origin === 'india')
        const shown = (recTab === 'india' && indianTop.length > 0 ? indianTop : recs).slice(0, 3)
        return (
          <>
            <div className="mt-10 flex flex-wrap items-end justify-between gap-3">
              <div>
                <Eyebrow>Based on this report</Eyebrow>
                <h2 className="mt-1 font-serif text-3xl">Recommended for you</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {indianTop.length > 0 && (
                  <div className="inline-flex rounded-full border border-line bg-paper p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setRecTab('india')}
                      className={cx('rounded-full px-3 py-1 transition', recTab === 'india' ? 'bg-ink text-bone' : 'text-ink-2 hover:text-ink')}
                    >
                      Indian brands (₹)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecTab('all')}
                      className={cx('rounded-full px-3 py-1 transition', recTab === 'all' ? 'bg-ink text-bone' : 'text-ink-2 hover:text-ink')}
                    >
                      All brands
                    </button>
                  </div>
                )}
                <Button variant="outline" size="sm" onClick={() => navigate('/routine')}>
                  View routine
                </Button>
                <Button size="sm" onClick={() => navigate('/recommendations')} icon={<ArrowRight className="size-3.5" />}>
                  All recommendations
                </Button>
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {shown.map((rc, i) => (
                <ProductCard key={rc.product.id} rec={rc} index={i} />
              ))}
            </div>
          </>
        )
      })()}

      <HomeRemediesSection remedies={remedies} disclaimer={remedyDisclaimer} title="Home remedies alternatively" eyebrow="Natural kitchen care" />

      <div className="mt-8 flex items-start gap-2.5 rounded-2xl border border-line bg-paper p-4 text-xs text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-clay" />
        <p>{scan.disclaimer}</p>
      </div>
    </>
  )
}
