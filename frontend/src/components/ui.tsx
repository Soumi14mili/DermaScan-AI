import { animate, motion, useInView, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import type { Product, ProductCategory } from '@/lib/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const CATEGORY_LABEL: Record<ProductCategory, string> = {
  cleanser: 'Cleanser',
  toner: 'Toner',
  serum: 'Serum',
  exfoliant: 'Exfoliant',
  treatment: 'Spot / Treatment',
  moisturizer: 'Moisturiser',
  sunscreen: 'Sunscreen',
  eye: 'Eye care',
  mask: 'Mask',
}

export function Logo({ className = '', light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <span className={cx('relative grid size-8 place-items-center rounded-full', light ? 'bg-bone text-ink' : 'bg-ink text-bone')}>
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6">
          <ellipse cx="12" cy="12" rx="6.5" ry="8.5" />
          <path d="M5.5 12h13" strokeDasharray="1.5 2" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </svg>
        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-clay ring-2 ring-bone" />
      </span>
      <span className={cx('text-[17px] font-medium tracking-tight', light ? 'text-bone' : 'text-ink')}>
        DermaScan<span className="font-serif text-[19px] italic text-clay"> ai</span>
      </span>
    </span>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'clay' | 'outline' | 'ghost' | 'light'
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
}

export function Button({ variant = 'primary', size = 'md', icon, className, children, ...rest }: BtnProps) {
  const v = {
    primary: 'bg-ink text-bone hover:bg-ink-2',
    clay: 'bg-clay text-white hover:brightness-110',
    outline: 'border border-ink/15 bg-transparent text-ink hover:border-ink/40 hover:bg-ink/[0.03]',
    ghost: 'text-ink-2 hover:bg-ink/5',
    light: 'bg-bone text-ink hover:bg-white',
  }[variant]
  const s = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-[15px] gap-2.5' }[size]
  return (
    <button
      className={cx(
        'group inline-flex shrink-0 items-center justify-center rounded-full font-medium transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45',
        v,
        s,
        className,
      )}
      {...rest}
    >
      {children}
      {icon && <span className="transition-transform duration-200 group-hover:translate-x-0.5">{icon}</span>}
    </button>
  )
}

export function Card({ className, children, delay = 0 }: { className?: string; children: ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cx('rounded-2xl border border-line/80 bg-paper p-5', className)}
    >
      {children}
    </motion.div>
  )
}

const tones = {
  sage: 'bg-sage-soft text-sage',
  clay: 'bg-clay-soft text-clay',
  amber: 'bg-amber-soft text-amber',
  ink: 'bg-ink text-bone',
  neutral: 'bg-bone-2 text-ink-2',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: keyof typeof tones | string; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', tones[tone as keyof typeof tones] ?? tones.neutral, className)}>
      {children}
    </span>
  )
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('font-mono text-[11px] uppercase tracking-[0.14em] text-muted', className)}>{children}</div>
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
    >
      <div>
        {eyebrow && <Eyebrow className="mb-2">{eyebrow}</Eyebrow>}
        <h1 className="font-serif text-4xl leading-[1.05] tracking-tight md:text-[44px]">{title}</h1>
        {description && <p className="mt-2 max-w-xl text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </motion.div>
  )
}

export function CountUp({ value, duration = 1.2, decimals = 0, className, style }: { value: number; duration?: number; decimals?: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => v.toFixed(decimals))
  useEffect(() => {
    if (!inView) return
    const c = animate(mv, value, { duration, ease: [0.22, 1, 0.36, 1] })
    return () => c.stop()
  }, [inView, value, duration, mv])
  return <motion.span ref={ref} className={className} style={style}>{text}</motion.span>
}

export function ScoreRing({ value, size = 140, stroke = 8, label, sub, color = 'var(--color-clay)' }: { value: number; size?: number; stroke?: number; label?: string; sub?: string; color?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-line)" strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (value / 100) * c }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <CountUp value={value} className="block font-serif leading-none" style={{ fontSize: size * 0.32 }} />
          {label && <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted">{label}</div>}
          {sub && <div className="text-[11px] text-muted">{sub}</div>}
        </div>
      </div>
    </div>
  )
}

export function Bar({ value, tone, delay = 0, className }: { value: number; tone?: 'sage' | 'amber' | 'clay' | 'ink'; delay?: number; className?: string }) {
  const t = tone ?? (value < 25 ? 'sage' : value < 45 ? 'amber' : 'clay')
  const color = { sage: 'bg-sage', amber: 'bg-amber', clay: 'bg-clay', ink: 'bg-ink' }[t]
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-bone-2', className)}>
      <motion.div
        className={cx('h-full rounded-full', color)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        transition={{ duration: 1, delay, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  )
}

export function ProductVisual({ product, className }: { product: Pick<Product, 'category' | 'tone' | 'imageUrl' | 'name'>; className?: string }) {
  const shape = product.category
  return (
    <div className={cx('relative grid place-items-center overflow-hidden rounded-xl', className)} style={{ background: `linear-gradient(160deg, ${product.tone || '#efe6d8'} 0%, #fbf9f5 100%)` }}>
      <div className="absolute inset-x-6 bottom-4 h-3 rounded-full bg-ink/10 blur-md" />
      {shape === 'serum' || shape === 'treatment' || shape === 'exfoliant' ? (
        <div className="relative flex flex-col items-center transition-transform duration-500 group-hover:-translate-y-1.5">
          <div className="h-4 w-3 rounded-t-sm bg-ink/80" />
          <div className="h-3 w-6 rounded-sm bg-ink/85" />
          <div className="h-16 w-11 rounded-md border border-white/60 bg-gradient-to-br from-[#a8642f] to-[#5c2f12] shadow-inner">
            <div className="mx-auto mt-4 h-5 w-7 rounded-sm bg-bone/85" />
          </div>
        </div>
      ) : shape === 'moisturizer' || shape === 'mask' ? (
        <div className="relative flex flex-col items-center transition-transform duration-500 group-hover:-translate-y-1.5">
          <div className="h-4 w-20 rounded-t-md bg-ink/80" />
          <div className="h-10 w-20 rounded-b-xl border border-white/70 bg-white/80 shadow-sm">
            <div className="mx-auto mt-2 h-3 w-10 rounded-sm bg-ink/10" />
          </div>
        </div>
      ) : shape === 'eye' ? (
        <div className="relative flex flex-col items-center transition-transform duration-500 group-hover:-translate-y-1.5">
          <div className="h-3 w-3 rounded-full bg-ink/80" />
          <div className="h-20 w-6 rounded-md border border-white/60 bg-white/80 shadow-sm" />
        </div>
      ) : (
        <div className="relative flex flex-col items-center transition-transform duration-500 group-hover:-translate-y-1.5">
          <div className="h-3 w-5 rounded-t bg-ink/80" />
          <div className="h-20 w-12 rounded-xl border border-white/70 bg-white/75 shadow-sm">
            <div className="mx-auto mt-6 h-6 w-8 rounded-sm" style={{ background: product.tone || '#efe6d8' }} />
          </div>
        </div>
      )}
    </div>
  )
}

export function Empty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-line bg-paper/60 px-6 py-16 text-center">
      <div className="mb-4 grid size-12 place-items-center rounded-full border border-line">
        <div className="size-2 animate-pulse-dot rounded-full bg-clay" />
      </div>
      <h3 className="font-serif text-2xl">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[] }) {
  return (
    <div className="inline-flex rounded-full border border-line bg-paper p-1">
      {items.map((it) => (
        <button key={it.value} type="button" onClick={() => onChange(it.value)} className={cx('relative rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors', value === it.value ? 'text-bone' : 'text-ink-2 hover:text-ink')}>
          {value === it.value && <motion.span layoutId={`tab-${items.map((i) => i.value).join('')}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }} />}
          <span className="relative">{it.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-sage' : 'bg-line')}
      aria-pressed={checked}
      aria-label={label}
    >
      <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 32 }} className={cx('absolute top-0.5 size-5 rounded-full bg-white shadow', checked ? 'right-0.5' : 'left-0.5')} />
    </button>
  )
}

export function useMounted() {
  const [m, setM] = useState(false)
  useEffect(() => setM(true), [])
  return m
}

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Date(iso).toLocaleDateString('en-US', opts)
