import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Clock, Flame, Moon, RefreshCw, ShieldAlert, Sun } from 'lucide-react'
import { Badge, Button, Card, CATEGORY_LABEL, CountUp, Eyebrow, PageHeader, ProductVisual, cx } from '@/components/ui'
import { api } from '@/services/api'
import type { RoutinePlan, RoutineStep } from '@/lib/types'

function Step({ step, i, done, onToggle }: { step: RoutineStep; i: number; done: boolean; onToggle: () => void }) {
  const p = step.product
  return (
    <motion.li initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="relative pl-12">
      <span className="absolute left-[19px] top-10 h-[calc(100%-16px)] w-px bg-line" />
      <button
        type="button"
        onClick={onToggle}
        className={cx(
          'absolute left-0 top-1 grid size-10 place-items-center rounded-full border-2 transition-all duration-300',
          done ? 'border-sage bg-sage text-white' : 'border-line bg-paper hover:border-ink/40',
        )}
        aria-label={`Mark ${step.title} done`}
      >
        <AnimatePresence mode="wait">
          {done ? (
            <motion.span key="c" initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }}>
              <Check className="size-4" />
            </motion.span>
          ) : (
            <motion.span key="n" className="font-mono text-xs">
              {String(i + 1).padStart(2, '0')}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <div className={cx('mb-4 flex gap-4 rounded-2xl border border-line bg-paper p-3.5 transition-opacity', done && 'opacity-60')}>
        {p && <ProductVisual product={p} className="size-20 shrink-0" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
              {step.title} · {CATEGORY_LABEL[step.category] ?? step.category}
            </span>
            <span className="flex items-center gap-1 text-[11px] text-muted">
              <Clock className="size-3" />
              {step.minutes}m
            </span>
          </div>
          <div className={cx('mt-0.5 font-medium', done && 'line-through')}>{p ? p.name : 'Gentle compatible option'}</div>
          {p && (
            <div className="text-xs text-muted">
              {p.brand} · ${p.price.toFixed(2)} · {step.frequency}
            </div>
          )}
          <p className="mt-1.5 text-xs text-ink-2">{step.purpose}</p>
          <p className="mt-1 text-xs text-muted">{step.instruction}</p>
          <p className="mt-1 text-[11px] text-amber">Safety: {step.safetyNote}</p>
        </div>
      </div>
    </motion.li>
  )
}

export default function Routine() {
  const [routine, setRoutine] = useState<RoutinePlan | null>(null)
  const [completedToday, setCompletedToday] = useState<string[]>([])
  const [routineLog, setRoutineLog] = useState<Record<string, string[]>>({})
  const [loading, setLoading] = useState(true)
  const [regenerating, setRegenerating] = useState(false)

  useEffect(() => {
    api
      .get<{ routine: RoutinePlan; completedToday: string[]; routineLog: Record<string, string[]> }>('/routines')
      .then((res) => {
        setRoutine(res.data.routine)
        setCompletedToday(res.data.completedToday ?? [])
        setRoutineLog(res.data.routineLog ?? {})
      })
      .finally(() => setLoading(false))
  }, [])

  const toggleStep = async (stepId: string) => {
    if (!routine?.id) return
    const { data } = await api.put(`/routines/${routine.id}`, { toggleStepId: stepId })
    setRoutine(data.routine)
    setCompletedToday(data.completedToday ?? [])
    setRoutineLog(data.routineLog ?? {})
  }

  const regenerate = async () => {
    setRegenerating(true)
    try {
      const { data } = await api.post('/routines/generate', {})
      setRoutine(data.routine)
      setCompletedToday(data.completedToday ?? [])
      setRoutineLog(data.routineLog ?? {})
    } finally {
      setRegenerating(false)
    }
  }

  if (loading || !routine) {
    return <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-muted">Loading skincare routine…</div>
  }

  const total = Math.max(1, routine.am.length + routine.pm.length)
  const pct = Math.round((completedToday.filter((s) => !s.startsWith('wk')).length / total) * 100)
  const todayKey = new Date().toISOString().slice(0, 10)

  let streak = 0
  for (let d = 0; d < 60; d++) {
    const key = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10)
    if ((routineLog[key]?.length ?? 0) > 0) streak++
    else if (d > 0) break
  }

  const week = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(Date.now() - (6 - i) * 86400000)
    const key = dt.toISOString().slice(0, 10)
    return { key, label: dt.toLocaleDateString('en-US', { weekday: 'narrow' }), n: routineLog[key]?.length ?? 0 }
  })

  return (
    <>
      <PageHeader
        eyebrow="Personalised skincare routine"
        title={
          <>
            Your daily <span className="italic">ritual</span>
          </>
        }
        description="Simple AM & PM routines introducing actives gradually and separating incompatible ingredients."
        actions={
          <Button variant="outline" onClick={regenerate} disabled={regenerating} icon={<RefreshCw className="size-4" />}>
            {regenerating ? 'Refreshing…' : 'Regenerate routine'}
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card>
          <Eyebrow>Today</Eyebrow>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-serif text-5xl">
              <CountUp value={pct} />
            </span>
            <span className="text-muted">% complete</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-bone-2">
            <motion.div className="h-full rounded-full bg-sage" animate={{ width: `${pct}%` }} transition={{ type: 'spring', bounce: 0.2 }} />
          </div>
        </Card>
        <Card delay={0.05}>
          <Eyebrow>Streak</Eyebrow>
          <div className="mt-2 flex items-center gap-2">
            <Flame className={cx('size-7', streak > 0 ? 'text-clay' : 'text-line')} />
            <span className="font-serif text-5xl">{streak}</span>
            <span className="text-muted">day{streak === 1 ? '' : 's'}</span>
          </div>
        </Card>
        <Card delay={0.1}>
          <Eyebrow>Last 7 days</Eyebrow>
          <div className="mt-3 flex h-14 items-end gap-2">
            {week.map((d, i) => (
              <div key={d.key} className="flex flex-1 flex-col items-center gap-1">
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(8, (d.n / total) * 100)}%` }}
                  transition={{ delay: i * 0.05 }}
                  className={cx('w-full rounded-md', d.key === todayKey ? 'bg-clay' : d.n ? 'bg-sage' : 'bg-bone-2')}
                />
                <span className="text-[10px] text-muted">{d.label}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {routine.conflictsSeparated.length > 0 && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber/30 bg-amber-soft/60 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />
          <div>
            <span className="font-medium">Separated for safety: </span>
            {routine.conflictsSeparated.join(', ')} are separated between morning and evening or recovery nights to minimize irritation.
          </div>
        </div>
      )}

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-line bg-paper p-4 text-sm">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-sage" />
        <div>
          <span className="font-medium">Patch-testing guidance: </span>
          <span className="text-muted">{routine.patchTestGuidance}</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {[
          { t: 'Morning', icon: Sun, steps: routine.am, tone: 'bg-amber-soft text-amber' },
          { t: 'Evening', icon: Moon, steps: routine.pm, tone: 'bg-ink text-bone' },
        ].map((g, gi) => (
          <Card key={g.t} delay={0.1 + gi * 0.05}>
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={cx('grid size-10 place-items-center rounded-full', g.tone)}>
                  <g.icon className="size-5" />
                </div>
                <div>
                  <h3 className="font-serif text-3xl leading-none">{g.t}</h3>
                  <span className="text-xs text-muted">
                    {g.steps.length} steps · ~{g.steps.reduce((a, s) => a + s.minutes, 0)} min
                  </span>
                </div>
              </div>
              <Badge tone="neutral">
                {g.steps.filter((s) => completedToday.includes(s.id)).length}/{g.steps.length}
              </Badge>
            </div>
            <ul>
              {g.steps.map((s, i) => (
                <Step key={s.id} step={s} i={i} done={completedToday.includes(s.id)} onToggle={() => toggleStep(s.id)} />
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  )
}
