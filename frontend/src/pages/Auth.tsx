import { AnimatePresence, motion } from 'motion/react'
import { useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Plus, X } from 'lucide-react'
import hero from '@/assets/hero-face.png'
import { Badge, Button, Logo, cx } from '@/components/ui'
import { useAuth } from '@/context/AuthContext'
import { AGE_RANGES, CONCERNS, CONCERN_KEYS, SENSITIVITY_LEVELS, SKIN_TYPES } from '@/data/concerns'
import type { Budget, ConcernKey, SensitivityLevel, SkinType } from '@/lib/types'

export function Field({
  label,
  error,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</span>
      <input
        {...rest}
        className={cx(
          'h-11 w-full rounded-xl border bg-paper px-3.5 text-[15px] outline-none transition placeholder:text-muted/60 focus:border-ink focus:ring-4 focus:ring-ink/5',
          error ? 'border-clay' : 'border-line',
          className,
        )}
      />
      {error && <span className="mt-1 block text-xs text-clay">{error}</span>}
    </label>
  )
}

export default function Auth({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [show, setShow] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [allergyInput, setAllergyInput] = useState('')
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    age: '28',
    ageRange: '25-34',
    skinType: 'combination' as SkinType,
    sensitivity: 'low' as SensitivityLevel,
    budget: 'mid' as Budget,
    allergies: [] as string[],
    goals: [] as ConcernKey[],
  })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  const submitLogin = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const r = await login(form.email, form.password)
    setSubmitting(false)
    if (!r.ok) return setError(r.error)
    navigate(r.user.role === 'admin' ? '/admin' : '/dashboard')
  }

  const nextStep = (e: FormEvent) => {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (form.name.trim().length < 2) er.name = 'Please enter your name.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) er.email = 'Enter a valid email address.'
    if (form.password.length < 8) er.password = 'Use at least 8 characters.'
    setErrs(er)
    if (Object.keys(er).length === 0) setStep(1)
  }

  const submitRegister = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const age = parseInt(form.age, 10)
    if (!age || age < 13 || age > 100) return setErrs({ age: 'Enter an age between 13 and 100.' })
    setSubmitting(true)
    const r = await register({
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      age,
      ageRange: form.ageRange,
      skinType: form.skinType,
      sensitivity: form.sensitivity,
      budget: form.budget,
      allergies: form.allergies,
      goals: form.goals,
    })
    setSubmitting(false)
    if (!r.ok) {
      setStep(0)
      setError(r.error)
      return setErrs({ email: r.error })
    }
    navigate('/scan')
  }

  const addAllergy = () => {
    const val = allergyInput.trim()
    if (val && !form.allergies.some((a) => a.toLowerCase() === val.toLowerCase())) {
      set('allergies', [...form.allergies, val])
    }
    setAllergyInput('')
  }

  return (
    <div className="grid min-h-screen bg-bone lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <motion.img
          src={hero}
          alt=""
          initial={{ scale: 1.08 }}
          animate={{ scale: 1 }}
          transition={{ duration: 2.4, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 size-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-ink/40" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[10%] animate-scan bg-gradient-to-b from-transparent via-clay/25 to-transparent">
          <div className="absolute bottom-1/2 h-px w-full bg-clay/80" />
        </div>
        <div className="relative flex h-full flex-col justify-between p-10">
          <button type="button" onClick={() => navigate('/')} className="self-start">
            <Logo light />
          </button>
          <div className="max-w-md text-bone">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-bone/60">DermaScan AI · Cosmetic Imaging</div>
            <p className="mt-4 font-serif text-4xl leading-[1.05]">
              “Understand Your Skin. Discover Your Routine.”
            </p>
            <p className="mt-4 text-sm text-bone/70">
              Your profile filters allergens, calibrates routines, and keeps facial images temporary unless you explicitly opt in.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col px-6 py-8 md:px-14">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('/')} className="lg:hidden">
            <Logo />
          </button>
          <button type="button" onClick={() => navigate('/')} className="ml-auto inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
            <ArrowLeft className="size-4" /> Back to site
          </button>
        </div>

        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-10">
          <AnimatePresence mode="wait">
            <motion.div key={mode + step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.35 }}>
              {mode === 'login' ? (
                <>
                  <h1 className="font-serif text-5xl">Welcome back.</h1>
                  <p className="mt-2 text-muted">Sign in to access your skin reports, routine, and recommendations.</p>
                  <form onSubmit={submitLogin} className="mt-8 space-y-4">
                    <Field
                      label="Email"
                      type="email"
                      value={form.email}
                      onChange={(e) => set('email', e.target.value)}
                      placeholder="you@email.com"
                      required
                    />
                    <div className="relative">
                      <Field
                        label="Password"
                        type={show ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => set('password', e.target.value)}
                        placeholder="••••••••"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShow(!show)}
                        className="absolute right-3 top-[34px] text-muted"
                        aria-label="Toggle password"
                      >
                        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    <div className="flex justify-end">
                      <Link to="/forgot-password" className="text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
                        Forgot password?
                      </Link>
                    </div>
                    {error && (
                      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl bg-clay-soft px-3 py-2 text-sm text-clay">
                        {error}
                      </motion.p>
                    )}
                    <Button type="submit" size="lg" className="w-full" disabled={submitting} icon={<ArrowRight className="size-4" />}>
                      {submitting ? 'Signing in…' : 'Sign in'}
                    </Button>
                  </form>
                  <p className="mt-6 text-center text-sm text-muted">
                    New here?{' '}
                    <button type="button" onClick={() => navigate('/register')} className="font-medium text-ink underline-offset-4 hover:underline">
                      Create an account
                    </button>
                  </p>
                </>
              ) : step === 0 ? (
                <>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-muted">Step 1 of 2</div>
                  <h1 className="mt-2 font-serif text-5xl">Create your account.</h1>
                  <p className="mt-2 text-muted">Start your skin assessment with privacy-first image handling.</p>
                  <form onSubmit={nextStep} className="mt-8 space-y-4" noValidate>
                    <Field label="Full name" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Aria Chen" error={errs.name} />
                    <Field label="Email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@email.com" error={errs.email} />
                    <Field
                      label="Password"
                      type="password"
                      value={form.password}
                      onChange={(e) => set('password', e.target.value)}
                      placeholder="At least 8 characters"
                      error={errs.password}
                    />
                    <div className="flex gap-1">
                      {[0, 1, 2, 3].map((i) => (
                        <span
                          key={i}
                          className={cx(
                            'h-1 flex-1 rounded-full transition-colors',
                            form.password.length > i * 3 + 2 ? (form.password.length >= 10 ? 'bg-sage' : 'bg-amber') : 'bg-line',
                          )}
                        />
                      ))}
                    </div>
                    {error && <p className="rounded-xl bg-clay-soft px-3 py-2 text-sm text-clay">{error}</p>}
                    <Button type="submit" size="lg" className="w-full" icon={<ArrowRight className="size-4" />}>
                      Continue
                    </Button>
                  </form>
                  <p className="mt-6 text-center text-sm text-muted">
                    Already have an account?{' '}
                    <button type="button" onClick={() => navigate('/login')} className="font-medium text-ink underline-offset-4 hover:underline">
                      Sign in
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-muted">Step 2 of 2</div>
                  <h1 className="mt-2 font-serif text-5xl">Tell us about your skin.</h1>
                  <p className="mt-2 text-muted">Used to filter incompatible products and allergen ingredients. Editable anytime.</p>
                  <form onSubmit={submitRegister} className="mt-6 space-y-5">
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Age" type="number" value={form.age} onChange={(e) => set('age', e.target.value)} error={errs.age} />
                      <label className="block">
                        <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Age range</span>
                        <select
                          value={form.ageRange}
                          onChange={(e) => set('ageRange', e.target.value)}
                          className="h-11 w-full rounded-xl border border-line bg-paper px-3 text-[15px] outline-none focus:border-ink"
                        >
                          {AGE_RANGES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div>
                      <span className="mb-2 block text-[13px] font-medium text-ink-2">Self-reported skin type (optional)</span>
                      <div className="grid grid-cols-3 gap-2">
                        {(Object.keys(SKIN_TYPES) as SkinType[]).map((t) => (
                          <button
                            type="button"
                            key={t}
                            onClick={() => set('skinType', t)}
                            className={cx(
                              'rounded-xl border px-3 py-2 text-sm transition',
                              form.skinType === t ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30',
                            )}
                          >
                            {SKIN_TYPES[t].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="mb-2 block text-[13px] font-medium text-ink-2">Skin sensitivity</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(Object.keys(SENSITIVITY_LEVELS) as SensitivityLevel[]).map((s) => (
                            <button
                              type="button"
                              key={s}
                              onClick={() => set('sensitivity', s)}
                              className={cx(
                                'rounded-xl border px-2.5 py-1.5 text-xs capitalize transition',
                                form.sensitivity === s ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30',
                              )}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <span className="mb-2 block text-[13px] font-medium text-ink-2">Product budget</span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { v: 'low' as const, l: '< $30' },
                            { v: 'mid' as const, l: '$30–$55' },
                            { v: 'high' as const, l: 'Any' },
                          ].map((b) => (
                            <button
                              type="button"
                              key={b.v}
                              onClick={() => set('budget', b.v)}
                              className={cx(
                                'rounded-xl border px-2.5 py-1.5 text-xs transition',
                                form.budget === b.v ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30',
                              )}
                            >
                              {b.l}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="mb-2 block text-[13px] font-medium text-ink-2">Known ingredient allergies</span>
                      <div className="flex gap-2">
                        <input
                          value={allergyInput}
                          onChange={(e) => setAllergyInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              addAllergy()
                            }
                          }}
                          placeholder="e.g. Salicylic, Fragrance, Retinol"
                          className="h-10 flex-1 rounded-xl border border-line bg-paper px-3 text-sm outline-none focus:border-ink"
                        />
                        <Button type="button" variant="outline" size="sm" onClick={addAllergy} icon={<Plus className="size-3.5" />}>
                          Add
                        </Button>
                      </div>
                      {form.allergies.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {form.allergies.map((a) => (
                            <Badge key={a} tone="clay" className="py-1">
                              {a}
                              <button type="button" onClick={() => set('allergies', form.allergies.filter((x) => x !== a))} aria-label={`Remove ${a}`}>
                                <X className="size-3" />
                              </button>
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="mb-2 block text-[13px] font-medium text-ink-2">
                        Skincare goals <span className="text-muted">(pick any)</span>
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {CONCERN_KEYS.map((c) => {
                          const on = form.goals.includes(c)
                          return (
                            <button
                              type="button"
                              key={c}
                              onClick={() => set('goals', on ? form.goals.filter((g) => g !== c) : [...form.goals, c])}
                              className={cx(
                                'rounded-full border px-3 py-1.5 text-[13px] transition',
                                on ? 'border-clay bg-clay text-white' : 'border-line bg-paper hover:border-ink/30',
                              )}
                            >
                              {CONCERNS[c].short}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button type="button" variant="outline" size="lg" onClick={() => setStep(0)}>
                        <ArrowLeft className="size-4" />
                      </Button>
                      <Button type="submit" size="lg" className="flex-1" disabled={submitting} icon={<ArrowRight className="size-4" />}>
                        {submitting ? 'Creating account…' : 'Create account & scan'}
                      </Button>
                    </div>
                  </form>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
