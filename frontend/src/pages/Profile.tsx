import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Trash2, X } from 'lucide-react'
import { Badge, Button, Card, Eyebrow, PageHeader, Toggle, cx, fmtDate } from '@/components/ui'
import { Field } from '@/pages/Auth'
import { useAuth } from '@/context/AuthContext'
import { AGE_RANGES, CONCERNS, CONCERN_KEYS, SENSITIVITY_LEVELS, SKIN_TYPES } from '@/data/concerns'
import { api } from '@/services/api'
import type { Budget, SensitivityLevel, SkinType, UserProfile } from '@/lib/types'

export default function Profile() {
  const { user, updateProfile, logout } = useAuth()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<UserProfile>(user!)
  const [allergy, setAllergy] = useState('')
  const [savedFlash, setSavedFlash] = useState(false)
  const [saving, setSaving] = useState(false)
  const [scanCount, setScanCount] = useState(0)
  const [latestOverall, setLatestOverall] = useState<number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (user) setDraft(user)
  }, [user])

  useEffect(() => {
    api
      .get('/analysis/history')
      .then((res) => {
        const list = res.data?.scans ?? []
        setScanCount(list.length)
        if (list[0]?.overall !== undefined) setLatestOverall(list[0].overall)
      })
      .catch(() => {})
  }, [])

  const set = <K extends keyof UserProfile>(k: K, v: UserProfile[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const dirty = JSON.stringify(draft) !== JSON.stringify(user)

  const save = async () => {
    setError('')
    setSaving(true)
    const res = await updateProfile({
      name: draft.name.trim() || user!.name,
      ageRange: draft.ageRange,
      age: Math.min(100, Math.max(13, draft.age || user!.age)),
      skinType: draft.skinType,
      sensitivity: draft.sensitivity,
      goals: draft.goals,
      climate: draft.climate,
      budget: draft.budget,
      fragranceFree: draft.fragranceFree,
      vegan: draft.vegan,
      notifications: draft.notifications,
      allergies: draft.allergies,
    })
    setSaving(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setSavedFlash(true)
    setTimeout(() => setSavedFlash(false), 1800)
  }

  const deleteAccount = async () => {
    await api.delete('/auth/me')
    await logout()
    navigate('/')
  }

  const Choice = <T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) => (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          type="button"
          key={o.v}
          onClick={() => onChange(o.v)}
          className={cx('rounded-xl border px-3.5 py-2 text-sm transition', value === o.v ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30')}
        >
          {o.l}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <PageHeader
        eyebrow="User profile & preferences"
        title={
          <>
            Your <span className="italic">profile</span>
          </>
        }
        actions={
          <AnimatePresence mode="wait">
            {savedFlash ? (
              <motion.span key="s" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-sage-soft px-4 text-sm font-medium text-sage">
                <Check className="size-4" /> Saved
              </motion.span>
            ) : (
              <motion.div key="b">
                <Button onClick={save} disabled={!dirty || saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        }
      />

      {error && <p className="mb-4 rounded-xl bg-clay-soft px-4 py-2 text-sm text-clay">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <Card>
            <Eyebrow>Account</Eyebrow>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Full name" value={draft.name} onChange={(e) => set('name', e.target.value)} />
              <Field label="Email" value={draft.email} disabled className="opacity-60" />
              <Field label="Age" type="number" value={String(draft.age)} onChange={(e) => set('age', parseInt(e.target.value, 10) || 0)} />
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Age range</span>
                <select
                  value={draft.ageRange}
                  onChange={(e) => set('ageRange', e.target.value)}
                  className="h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-[15px] outline-none focus:border-ink"
                >
                  {AGE_RANGES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </Card>

          <Card delay={0.05}>
            <Eyebrow>Skin profile</Eyebrow>
            <div className="mt-4 space-y-5">
              <div>
                <div className="mb-2 text-[13px] font-medium text-ink-2">Self-reported skin type</div>
                <Choice
                  value={draft.skinType}
                  onChange={(v) => set('skinType', v)}
                  options={(Object.keys(SKIN_TYPES) as SkinType[]).map((t) => ({ v: t, l: SKIN_TYPES[t].label }))}
                />
              </div>
              <div>
                <div className="mb-2 text-[13px] font-medium text-ink-2">Skin sensitivity</div>
                <Choice
                  value={draft.sensitivity}
                  onChange={(v) => set('sensitivity', v)}
                  options={(Object.keys(SENSITIVITY_LEVELS) as SensitivityLevel[]).map((s) => ({ v: s, l: SENSITIVITY_LEVELS[s] }))}
                />
              </div>
              <div>
                <div className="mb-2 text-[13px] font-medium text-ink-2">Skincare goals</div>
                <div className="flex flex-wrap gap-2">
                  {CONCERN_KEYS.map((c) => {
                    const on = draft.goals.includes(c)
                    return (
                      <button
                        type="button"
                        key={c}
                        onClick={() => set('goals', on ? draft.goals.filter((g) => g !== c) : [...draft.goals, c])}
                        className={cx('rounded-full border px-3 py-1.5 text-[13px] transition', on ? 'border-clay bg-clay text-white' : 'border-line bg-paper hover:border-ink/30')}
                      >
                        {CONCERNS[c].short}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <div className="mb-2 text-[13px] font-medium text-ink-2">Climate</div>
                <Choice
                  value={draft.climate}
                  onChange={(v) => set('climate', v)}
                  options={[
                    { v: 'humid', l: 'Humid' },
                    { v: 'temperate', l: 'Temperate' },
                    { v: 'dry', l: 'Dry' },
                  ]}
                />
              </div>
            </div>
          </Card>

          <Card delay={0.1}>
            <Eyebrow>Product preferences</Eyebrow>
            <div className="mt-4 space-y-5">
              <div>
                <div className="mb-2 text-[13px] font-medium text-ink-2">Budget per product</div>
                <Choice<Budget>
                  value={draft.budget}
                  onChange={(v) => set('budget', v)}
                  options={[
                    { v: 'low', l: 'Under $30' },
                    { v: 'mid', l: '$30 – $55' },
                    { v: 'high', l: 'No limit' },
                  ]}
                />
              </div>
              {[
                { k: 'fragranceFree' as const, l: 'Fragrance-free only', d: 'Hide products containing added fragrance.' },
                { k: 'vegan' as const, l: 'Vegan only', d: 'Exclude products with animal-derived ingredients.' },
                { k: 'notifications' as const, l: 'Scan reminders', d: 'Get nudged every two weeks to rescan.' },
              ].map((x) => (
                <div key={x.k} className="flex items-center justify-between gap-4 border-t border-line/70 pt-4">
                  <div>
                    <div className="text-sm font-medium">{x.l}</div>
                    <div className="text-xs text-muted">{x.d}</div>
                  </div>
                  <Toggle checked={draft[x.k]} onChange={(v) => set(x.k, v)} />
                </div>
              ))}
              <div className="border-t border-line/70 pt-4">
                <div className="mb-2 text-sm font-medium">Known ingredient allergies</div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.allergies.map((a) => (
                    <Badge key={a} tone="clay" className="py-1">
                      {a}
                      <button type="button" onClick={() => set('allergies', draft.allergies.filter((x) => x !== a))} aria-label={`Remove ${a}`}>
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                  {draft.allergies.length === 0 && <span className="text-xs text-muted">None added</span>}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (allergy.trim() && !draft.allergies.includes(allergy.trim())) {
                      set('allergies', [...draft.allergies, allergy.trim()])
                    }
                    setAllergy('')
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input
                    value={allergy}
                    onChange={(e) => setAllergy(e.target.value)}
                    placeholder="e.g. Salicylic, Retinol, Fragrance"
                    className="h-10 flex-1 rounded-xl border border-line bg-paper px-3 text-sm outline-none focus:border-ink"
                  />
                  <Button type="submit" variant="outline">
                    Add
                  </Button>
                </form>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card className="bg-ink text-bone" delay={0.05}>
            <div className="grid size-16 place-items-center rounded-full bg-clay font-serif text-3xl">{user!.name[0]}</div>
            <div className="mt-4 font-serif text-3xl">{user!.name}</div>
            <div className="text-sm text-bone/60">Member since {fmtDate(user!.createdAt, { month: 'long', year: 'numeric' })}</div>
            <div className="mt-6 grid grid-cols-3 gap-2 border-t border-bone/10 pt-4 text-center">
              {[
                [scanCount, 'Scans'],
                [user!.allergies.length, 'Allergies'],
                [latestOverall ?? '—', 'Index'],
              ].map(([v, l]) => (
                <div key={l as string}>
                  <div className="font-serif text-3xl">{v}</div>
                  <div className="text-[11px] text-bone/50">{l}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card delay={0.1}>
            <Eyebrow>Data & privacy</Eyebrow>
            <p className="mt-2 text-sm text-muted">
              Facial images are processed temporarily unless you explicitly consent to storing a scan thumbnail. You can delete individual scans in Scan History or erase your entire account below.
            </p>
            {confirmDelete ? (
              <div className="mt-4 flex gap-2">
                <Button variant="clay" size="sm" onClick={deleteAccount} icon={<Trash2 className="size-3.5" />}>
                  Confirm delete
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" className="mt-4" onClick={() => setConfirmDelete(true)} icon={<Trash2 className="size-3.5" />}>
                Delete account & data
              </Button>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
