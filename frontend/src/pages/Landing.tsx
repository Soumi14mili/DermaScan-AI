import { motion, useScroll, useTransform } from 'motion/react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Columns3,
  Cpu,
  EyeOff,
  FileText,
  FlaskConical,
  History,
  LineChart,
  Lock,
  ScanFace,
  Shield,
  Sparkles,
  Sun,
} from 'lucide-react'
import hero from '@/assets/hero-face.png'
import still from '@/assets/products.png'
import { Button, CountUp, Logo, cx } from '@/components/ui'
import FaceMap, { healthColor } from '@/components/FaceMap'
import { CONCERNS, REGIONS, REGION_KEYS } from '@/data/concerns'
import { useAuth } from '@/context/AuthContext'
import type { RegionKey, RegionResult } from '@/lib/types'

const ease = [0.22, 1, 0.36, 1] as const

const PREVIEW_REGIONS: RegionResult[] = REGION_KEYS.map((key) => {
  const scoresByKey: Record<RegionKey, Record<string, number>> = {
    forehead: { texture: 34, pigmentation: 28, acne: 30 },
    underEyes: { darkCircles: 46, dryness: 30 },
    nose: { pores: 64, redness: 34, acne: 28 },
    leftCheek: { redness: 30, pigmentation: 44, pores: 38, acne: 18, dryness: 26, texture: 30 },
    rightCheek: { redness: 26, pigmentation: 36, pores: 34, acne: 16, dryness: 28, texture: 28 },
    chin: { acne: 40, texture: 32, pigmentation: 22 },
  }
  const scores = scoresByKey[key]
  const vals = Object.values(scores)
  const health = Math.max(20, Math.min(98, Math.round(100 - (vals.reduce((a, b) => a + b, 0) / vals.length) * 0.9)))
  return {
    key,
    label: REGIONS[key].label,
    scores,
    health,
    note: 'Sample visual mapping preview.',
  }
})

const CALLOUTS = [
  { label: 'T-zone', metric: 'Pores', value: 64, x: 50, y: 45, side: 'right' as const, delay: 1.2 },
  { label: 'L-cheek', metric: 'Pigment', value: 44, x: 34, y: 50, side: 'left' as const, delay: 1.6 },
  { label: 'Periorbital', metric: 'Circles', value: 46, x: 61, y: 39, side: 'right' as const, delay: 2.0 },
  { label: 'Forehead', metric: 'Texture', value: 34, x: 44, y: 23, side: 'left' as const, delay: 2.4 },
]

function Nav() {
  const { user } = useAuth()
  const navigate = useNavigate()
  return (
    <motion.header initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease }} className="fixed inset-x-0 top-0 z-50">
      <div className="mx-auto mt-3 flex max-w-[1320px] items-center justify-between rounded-full border border-line/70 bg-bone/80 px-3 py-2 pl-5 backdrop-blur-md md:mx-6 xl:mx-auto">
        <button type="button" onClick={() => navigate('/')} className="text-left">
          <Logo />
        </button>
        <nav className="hidden items-center gap-7 text-[13.5px] text-ink-2 md:flex">
          {[
            ['Method', '#method'],
            ['Regions', '#regions'],
            ['Platform', '#platform'],
            ['Ingredients', '#ingredients'],
            ['Privacy', '#privacy'],
          ].map(([l, h]) => (
            <a
              key={l}
              href={h}
              onClick={(e) => {
                e.preventDefault()
                document.querySelector(h)?.scrollIntoView({ behavior: 'smooth' })
              }}
              className="transition hover:text-clay"
            >
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          {user ? (
            <Button size="sm" onClick={() => navigate('/dashboard')} icon={<ArrowRight className="size-3.5" />}>
              Open dashboard
            </Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={() => navigate('/login')} className="hidden sm:inline-flex">
                Sign in
              </Button>
              <Button size="sm" onClick={() => navigate('/register')} icon={<ArrowRight className="size-3.5" />}>
                Start Skin Analysis
              </Button>
            </>
          )}
        </div>
      </div>
    </motion.header>
  )
}

function Line({ children, delay }: { children: React.ReactNode; delay: number }) {
  return (
    <span className="block overflow-hidden pb-[0.08em]">
      <motion.span className="block" initial={{ y: '105%' }} animate={{ y: 0 }} transition={{ duration: 1, delay, ease }}>
        {children}
      </motion.span>
    </span>
  )
}

function RotatingBadge() {
  const text = 'SCAN · VALIDATE · ANALYSE · ROUTINE · '
  return (
    <div className="relative size-28">
      <svg viewBox="0 0 100 100" className="size-full animate-spin-slow">
        <defs>
          <path id="circ" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
        </defs>
        <text className="fill-ink font-mono text-[8.4px] tracking-[0.18em]">
          <textPath href="#circ">{text}</textPath>
        </text>
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="grid size-11 place-items-center rounded-full bg-clay text-white">
          <ScanFace className="size-5" />
        </div>
      </div>
    </div>
  )
}

function Hero() {
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { user, modelStatus } = useAuth()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const imgY = useTransform(scrollYProgress, [0, 1], [0, 80])
  const now = new Date()
  const modelReady = Boolean(modelStatus?.configured && modelStatus?.trained)

  return (
    <section ref={ref} className="relative overflow-hidden pt-28 md:pt-32">
      <div className="pointer-events-none absolute inset-0 grid-lines [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
      <div className="relative mx-auto grid max-w-[1320px] gap-10 px-5 md:px-8 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7 lg:pt-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted"
          >
            <span className="text-ink">[ DermaScan AI ]</span>
            <span>Understand Your Skin. Discover Your Routine.</span>
            <span className="flex items-center gap-1.5">
              <span className={cx('size-1.5 rounded-full', modelReady ? 'animate-pulse-dot bg-sage' : 'bg-amber')} />
              {modelReady ? `Model online · ${modelStatus?.model_version}` : 'CV quality online · ML checkpoint unconfigured'}
            </span>
          </motion.div>

          <h1 className="font-serif text-[clamp(48px,7.5vw,112px)] leading-[0.92] tracking-[-0.02em]">
            <Line delay={0.25}>Your Skin Deserves</Line>
            <Line delay={0.38}>
              a <span className="italic text-clay">Smarter Approach.</span>
            </Line>
          </h1>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 0.8, ease }}
            className="mt-10 grid max-w-2xl gap-8 md:grid-cols-[1fr_auto] md:items-end"
          >
            <div>
              <p className="text-[17px] leading-relaxed text-ink-2">
                Discover visible skin concerns, understand your skin better and get personalized skincare recommendations powered by AI.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button size="lg" variant="clay" onClick={() => navigate(user ? '/scan' : '/register')} icon={<ArrowRight className="size-4" />}>
                  Start Skin Analysis
                </Button>
                <Button size="lg" variant="outline" onClick={() => navigate('/products')}>
                  Explore Products
                </Button>
              </div>
            </div>
            <div className="hidden md:block">
              <RotatingBadge />
            </div>
          </motion.div>

          <motion.dl initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="mt-14 grid max-w-xl grid-cols-3 border-t border-line pt-5">
            {[
              [7, 'visible concerns evaluated'],
              [6, 'facial regions mapped'],
              [6, 'CV image quality gates'],
            ].map(([n, l]) => (
              <div key={l as string}>
                <dt className="font-serif text-4xl">
                  <CountUp value={n as number} />
                </dt>
                <dd className="mt-1 text-xs text-muted">{l}</dd>
              </div>
            ))}
          </motion.dl>
        </div>

        <div className="relative lg:col-span-5">
          <motion.div style={{ y: imgY }} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2, ease }} className="relative mx-auto max-w-[480px]">
            <div className="relative overflow-hidden rounded-t-[999px] rounded-b-[28px] border border-line bg-bone-2">
              <img src={hero} alt="Sample portrait layout illustrating DermaScan AI facial region mapping" className="block aspect-[4/5] w-full object-cover" />
              <div className="pointer-events-none absolute inset-0 grid-lines opacity-50 mix-blend-multiply" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[12%] animate-scan bg-gradient-to-b from-transparent via-clay/25 to-transparent">
                <div className="absolute bottom-1/2 h-px w-full bg-clay shadow-[0_0_16px_3px_rgba(217,87,43,0.55)]" />
              </div>
              <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                <motion.ellipse
                  cx="50"
                  cy="42"
                  rx="26"
                  ry="28"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="0.3"
                  strokeDasharray="0.8 1.2"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 2, delay: 0.6 }}
                />
                {[
                  [40, 36],
                  [60, 36],
                  [50, 46],
                  [44, 55],
                  [56, 55],
                  [50, 63],
                  [33, 48],
                  [67, 48],
                  [50, 22],
                ].map(([x, y], i) => (
                  <motion.circle key={i} cx={x} cy={y} r="0.6" fill="#fff" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.7] }} transition={{ delay: 0.9 + i * 0.07 }} />
                ))}
              </svg>
              {CALLOUTS.map((c) => (
                <motion.div key={c.label} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: c.delay, duration: 0.5 }} className="absolute" style={{ left: `${c.x}%`, top: `${c.y}%` }}>
                  <span className="absolute -translate-x-1/2 -translate-y-1/2 size-2.5 rounded-full border-2 border-white bg-clay" />
                  <motion.span
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ delay: c.delay + 0.1, duration: 0.5, ease }}
                    className={cx('absolute top-0 h-px w-12 bg-white', c.side === 'right' ? 'left-1 origin-left' : 'right-1 origin-right')}
                  />
                  <motion.div
                    initial={{ opacity: 0, x: c.side === 'right' ? -6 : 6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: c.delay + 0.35 }}
                    className={cx('absolute -top-4 whitespace-nowrap rounded-md bg-ink/85 px-2 py-1 font-mono text-[9.5px] uppercase leading-tight tracking-wider text-bone backdrop-blur', c.side === 'right' ? 'left-14' : 'right-14')}
                  >
                    <div className="text-bone/60">{c.label}</div>
                    <div>
                      {c.metric} <span className="text-clay">{c.value}</span>
                    </div>
                  </motion.div>
                </motion.div>
              ))}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-ink/70 to-transparent px-5 pb-4 pt-10 font-mono text-[10px] uppercase tracking-wider text-bone/90">
                <span>PREVIEW ● {now.toLocaleTimeString('en-GB')}</span>
                <span>SAMPLE UI · 1024×1280</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}

function Marquee() {
  const items = Object.values(CONCERNS).map((c) => c.label)
  return (
    <div className="mt-24 overflow-hidden border-y border-line bg-paper py-5">
      <div className="flex w-max animate-marquee">
        {[...items, ...items].map((t, i) => (
          <span key={i} className="flex items-center gap-8 pr-8 font-serif text-3xl italic text-ink-2 md:text-4xl">
            {t}
            <span className="font-mono text-[11px] not-italic tracking-widest text-clay">✳ {String((i % items.length) + 1).padStart(2, '0')}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.8, ease },
}

function Method() {
  const steps = [
    {
      n: '01',
      t: 'Capture',
      d: 'Upload a portrait or scan live with your webcam. An oval guide helps standardize lighting and angle.',
      icon: Camera,
    },
    {
      n: '02',
      t: 'Validate',
      d: 'OpenCV and MediaPipe verify resolution, blur/sharpness, exposure, contrast, symmetry, and face detection.',
      icon: CheckCircle2,
    },
    {
      n: '03',
      t: 'Analyse',
      d: 'A trained PyTorch EfficientNet-B0 / MobileNetV3 model evaluates 7 visible cosmetic concern patterns across 6 facial regions.',
      icon: Cpu,
    },
    {
      n: '04',
      t: 'Prescribe',
      d: 'Transparent rule-based matching filters allergies, sensitivity, and budget to build safe AM/PM skincare routines.',
      icon: Sparkles,
    },
  ]
  return (
    <section id="method" className="relative bg-ink py-28 text-bone">
      <div className="pointer-events-none absolute inset-0 grain opacity-[0.06]" />
      <div className="relative mx-auto max-w-[1320px] px-5 md:px-8">
        <motion.div {...reveal} className="grid gap-6 md:grid-cols-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-bone/50 md:col-span-3">§ 01 — How it works & AI</div>
          <h2 className="font-serif text-5xl leading-[0.95] md:col-span-9 md:text-7xl">
            From pixels to a <span className="italic text-clay">skincare plan</span>, in four transparent steps.
          </h2>
        </motion.div>
        <div className="mt-20 grid gap-px overflow-hidden rounded-3xl bg-bone/10 md:grid-cols-4">
          {steps.map((s, i) => (
            <motion.div key={s.n} {...reveal} transition={{ ...reveal.transition, delay: i * 0.1 }} className="group relative bg-ink p-7 transition-colors hover:bg-[#1d1a15]">
              <div className="flex items-start justify-between">
                <span className="font-serif text-7xl text-bone/15 transition-colors duration-500 group-hover:text-clay">{s.n}</span>
                <s.icon className="size-5 text-bone/50" strokeWidth={1.5} />
              </div>
              <h3 className="mt-10 text-xl font-medium">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-bone/60">{s.d}</p>
              <div className="absolute inset-x-7 bottom-0 h-px origin-left scale-x-0 bg-clay transition-transform duration-500 group-hover:scale-x-100" />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

const REGION_COPY: Record<RegionKey, string> = {
  forehead: 'Texture irregularities, visible pigmentation, and surface blemishes.',
  underEyes: 'Periorbital darkness and dryness indicators around the lower orbital rim.',
  nose: 'Enlarged-looking pores, localized redness, and congestion cues.',
  leftCheek: 'Visible redness, dark spots, pore visibility, and texture.',
  rightCheek: 'Evaluated symmetrically against the left cheek for visible tone differences.',
  chin: 'Blemish-like spots, surface texture, and post-spot marks.',
}

function Regions() {
  const [active, setActive] = useState<RegionKey | null>('nose')
  const r = PREVIEW_REGIONS.find((x) => x.key === active) ?? PREVIEW_REGIONS[2]
  return (
    <section id="regions" className="mx-auto max-w-[1320px] px-5 py-28 md:px-8">
      <motion.div {...reveal} className="grid gap-6 md:grid-cols-12">
        <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted md:col-span-3">§ 02 — Facial regions (Preview)</div>
        <h2 className="font-serif text-5xl leading-[0.95] md:col-span-9 md:text-7xl">
          Every face is <span className="italic">six</span> distinct zones.
        </h2>
      </motion.div>
      <div className="mt-16 grid items-center gap-10 lg:grid-cols-12">
        <motion.div {...reveal} className="lg:col-span-5">
          <FaceMap image={hero} regions={PREVIEW_REGIONS} active={active} onSelect={setActive} className="mx-auto max-w-[440px] rounded-[28px]" />
          <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-wider text-muted">Hover or tap a region · Illustrative layout preview</p>
        </motion.div>
        <div className="lg:col-span-7">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PREVIEW_REGIONS.map((x) => (
              <button
                key={x.key}
                type="button"
                onMouseEnter={() => setActive(x.key)}
                onClick={() => setActive(x.key)}
                className={cx('rounded-2xl border p-4 text-left transition-all', active === x.key ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30')}
              >
                <div className={cx('font-mono text-[10px] uppercase tracking-wider', active === x.key ? 'text-bone/60' : 'text-muted')}>{REGIONS[x.key].label}</div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="font-serif text-4xl">{x.health}</span>
                  <span className="text-xs opacity-60">zone index</span>
                </div>
              </button>
            ))}
          </div>
          <motion.div key={r.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mt-4 rounded-2xl border border-line bg-paper p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-3xl">{r.label}</h3>
              <span className="rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white" style={{ background: healthColor(r.health) }}>
                Sample {r.health}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">{REGION_COPY[r.key]}</p>
            <div className="mt-5 space-y-3">
              {Object.entries(r.scores).map(([k, v], i) => (
                <div key={k} className="grid grid-cols-[120px_1fr_36px] items-center gap-3 text-sm">
                  <span className="text-ink-2">{CONCERNS[k as keyof typeof CONCERNS]?.short ?? k}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-bone-2">
                    <motion.div className="h-full rounded-full bg-ink" initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ duration: 0.8, delay: i * 0.05, ease }} />
                  </div>
                  <span className="text-right font-mono text-xs">{v}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}

function Platform() {
  const mods = [
    { t: 'Skin analysis report', d: 'Region-by-region visual outputs with calibrated confidence and plain-language explanations.', icon: FileText, span: 'md:col-span-2 md:row-span-2', big: true },
    { t: 'AI recommendations', d: 'Verified formulas filtered by allergies, sensitivity, skin type, and budget.', icon: Sparkles },
    { t: 'Personal routine', d: 'AM, PM, and weekly steps with active-conflict separation and patch-test guidance.', icon: Sun },
    { t: 'Progress tracking', d: 'Compare historical reports and account for lighting or camera variability.', icon: LineChart, span: 'md:col-span-2' },
    { t: 'Scan history', d: 'Saved only with explicit user consent and deletable anytime.', icon: History },
    { t: 'Product comparison', d: 'Side-by-side actives, price per ml, incompatibilities, and fit.', icon: Columns3 },
    { t: 'Ingredient library', d: 'What each active targets, irritation risk, and layering rules.', icon: FlaskConical },
    { t: 'Admin console', d: 'Aggregate stats, verified catalog CRUD, and live model health.', icon: Shield },
  ]
  return (
    <section id="platform" className="border-t border-line bg-paper py-28">
      <div className="mx-auto max-w-[1320px] px-5 md:px-8">
        <motion.div {...reveal} className="grid gap-6 md:grid-cols-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted md:col-span-3">§ 03 — Platform</div>
          <h2 className="font-serif text-5xl leading-[0.95] md:col-span-9 md:text-7xl">
            One scan. A complete <span className="italic text-sage">skincare system.</span>
          </h2>
        </motion.div>
        <div className="mt-16 grid auto-rows-[minmax(190px,auto)] gap-3 md:grid-cols-4">
          {mods.map((m, i) => (
            <motion.div
              key={m.t}
              {...reveal}
              transition={{ ...reveal.transition, delay: (i % 4) * 0.07 }}
              className={cx('group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-line bg-bone p-6 transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(21,19,15,0.35)]', m.span)}
            >
              <div className="flex items-start justify-between">
                <div className="grid size-10 place-items-center rounded-full border border-line bg-paper transition-colors duration-300 group-hover:border-clay group-hover:bg-clay group-hover:text-white">
                  <m.icon className="size-[18px]" strokeWidth={1.6} />
                </div>
                <ArrowUpRight className="size-5 text-muted opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
              </div>
              {m.big && (
                <div className="my-6 space-y-2.5">
                  {(['pigmentation', 'pores', 'darkCircles', 'redness', 'acne'] as const).map((k, j) => {
                    const v = [44, 58, 46, 36, 30][j]
                    return (
                      <div key={k} className="grid grid-cols-[110px_1fr_30px] items-center gap-3 text-[13px]">
                        <span className="text-ink-2">{CONCERNS[k].short}</span>
                        <div className="h-2 overflow-hidden rounded-full bg-bone-2">
                          <motion.div className={cx('h-full rounded-full', v > 45 ? 'bg-clay' : 'bg-amber')} initial={{ width: 0 }} whileInView={{ width: `${v}%` }} viewport={{ once: true }} transition={{ duration: 1.1, delay: 0.3 + j * 0.08, ease }} />
                        </div>
                        <span className="font-mono text-xs">{v}</span>
                      </div>
                    )
                  })}
                </div>
              )}
              {m.span === 'md:col-span-2' && (
                <svg viewBox="0 0 300 60" className="my-4 h-14 w-full">
                  <motion.path d="M0 50 C 40 48, 60 40, 90 38 S 150 30, 180 24 S 250 14, 300 8" fill="none" stroke="var(--color-sage)" strokeWidth="2" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, ease }} />
                  <motion.path d="M0 20 C 40 22, 60 30, 90 32 S 150 40, 180 44 S 250 50, 300 54" fill="none" stroke="var(--color-clay)" strokeWidth="2" strokeDasharray="4 4" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, delay: 0.2, ease }} />
                </svg>
              )}
              <div>
                <h3 className={cx('font-medium', m.big ? 'font-serif text-4xl font-normal' : 'text-lg')}>{m.t}</h3>
                <p className="mt-1 text-sm text-muted">{m.d}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

function IngredientsSection() {
  const chips = [
    { t: 'Niacinamide', x: '8%', y: '14%' },
    { t: 'Ceramide NP', x: '58%', y: '8%' },
    { t: 'Azelaic Acid', x: '64%', y: '70%' },
    { t: 'Salicylic Acid', x: '6%', y: '74%' },
  ]
  return (
    <section id="ingredients" className="mx-auto max-w-[1320px] px-5 py-28 md:px-8">
      <div className="grid items-center gap-14 lg:grid-cols-2">
        <motion.div {...reveal} className="relative">
          <img src={still} alt="Skincare formulations displayed on stone" className="aspect-[4/3] w-full rounded-[28px] object-cover" />
          {chips.map((c, i) => (
            <motion.div key={c.t} initial={{ opacity: 0, scale: 0.8 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.4 + i * 0.15, type: 'spring', bounce: 0.4 }} className="absolute" style={{ left: c.x, top: c.y }}>
              <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 4 + i, repeat: Infinity, ease: 'easeInOut' }} className="flex items-center gap-2 rounded-full border border-white/60 bg-paper/90 px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur">
                <FlaskConical className="size-3.5 text-sage" /> {c.t}
              </motion.div>
            </motion.div>
          ))}
        </motion.div>
        <motion.div {...reveal}>
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">§ 04 — Recommendations & Safety</div>
          <h2 className="mt-5 font-serif text-5xl leading-[0.95] md:text-6xl">
            Matched on chemistry, <span className="italic">not commission.</span>
          </h2>
          <p className="mt-6 max-w-lg text-[16px] leading-relaxed text-ink-2">
            Every recommendation starts with verified catalog products and transparent rule-based filtering. Known allergens are strictly excluded, budgets are respected, and ingredient-level guidance is shown whenever no exact match qualifies.
          </p>
          <div className="mt-8 grid max-w-lg grid-cols-2 gap-3">
            {[
              ['16', 'Actives profiled'],
              ['Verified', 'Real product catalog'],
              ['AM/PM', 'Conflict-aware routines'],
              ['0', 'Allergens bypassed'],
            ].map(([a, b]) => (
              <div key={b} className="rounded-2xl border border-line bg-paper p-4">
                <div className="font-serif text-3xl">{a}</div>
                <div className="text-xs text-muted">{b}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  )
}

function PrivacyAndClosing() {
  const navigate = useNavigate()
  return (
    <section id="privacy" className="px-3 pb-3 md:px-6 md:pb-6">
      <div className="mx-auto mb-8 max-w-[1320px] rounded-3xl border border-line bg-paper p-8 md:p-12">
        <div className="grid gap-8 md:grid-cols-12 md:items-center">
          <div className="md:col-span-5">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">§ 05 — Privacy & Security</div>
            <h2 className="mt-3 font-serif text-4xl leading-[1.02] md:text-5xl">
              Your face is <span className="italic text-clay">ephemeral</span> by default.
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3 md:col-span-7">
            {[
              { icon: EyeOff, title: 'No forced image retention', desc: 'Uploaded photos are processed temporarily in memory and discarded unless you explicitly opt in.' },
              { icon: Lock, title: 'JWT & Argon2 security', desc: 'Hashed credentials, rate-limited endpoints, and instant scan & image deletion anytime.' },
              { icon: Shield, title: 'Cosmetic scope only', desc: 'Assesses visible patterns only—never diagnoses medical conditions or replaces a dermatologist.' },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-line bg-bone p-4">
                <item.icon className="size-4 text-sage" />
                <div className="mt-3 text-sm font-medium">{item.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[36px] bg-clay px-6 py-24 text-center text-white md:py-32">
        <div className="pointer-events-none absolute inset-0 grain opacity-[0.12]" />
        <motion.div
          aria-hidden
          initial={{ scale: 0.6, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.4, ease }}
          className="pointer-events-none absolute left-1/2 top-1/2 size-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20"
        >
          <div className="absolute inset-16 rounded-full border border-white/15" />
          <div className="absolute inset-32 rounded-full border border-white/10" />
        </motion.div>
        <motion.div {...reveal} className="relative">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/70">Understand Your Skin. Discover Your Routine.</div>
          <h2 className="mx-auto mt-6 max-w-4xl font-serif text-6xl leading-[0.92] md:text-8xl">
            Meet your skin, <span className="italic">properly.</span>
          </h2>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button size="lg" variant="light" onClick={() => navigate('/register')} icon={<ArrowRight className="size-4" />}>
              Start Skin Analysis
            </Button>
            <Button size="lg" variant="outline" className="border-white/40 text-white hover:border-white hover:bg-white/10" onClick={() => navigate('/products')}>
              Explore Products
            </Button>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-white/80">
            <span className="flex items-center gap-1.5">
              <Lock className="size-3.5" /> Temporary image processing
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5" /> Transparent ML availability
            </span>
            <span className="flex items-center gap-1.5">
              <Shield className="size-3.5" /> Not a medical diagnosis
            </span>
          </div>
        </motion.div>
      </div>

      <footer className="mx-auto flex max-w-[1320px] flex-col items-start justify-between gap-4 px-3 py-8 text-sm text-muted md:flex-row md:items-center">
        <Logo />
        <p className="max-w-md text-xs">
          DermaScan AI identifies visible cosmetic patterns only. It does not diagnose medical conditions or replace professional dermatological advice.
        </p>
        <span className="font-mono text-[11px] uppercase tracking-wider">© {new Date().getFullYear()} DermaScan AI</span>
      </footer>
    </section>
  )
}

export default function Landing() {
  return (
    <div className="bg-bone">
      <Nav />
      <Hero />
      <Marquee />
      <Method />
      <Regions />
      <Platform />
      <IngredientsSection />
      <PrivacyAndClosing />
    </div>
  )
}
