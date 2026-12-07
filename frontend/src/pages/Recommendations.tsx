import { AnimatePresence } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Columns3, FlaskConical, Info, Search } from 'lucide-react'
import { Badge, Button, Card, CATEGORY_LABEL, Eyebrow, PageHeader, Toggle, cx } from '@/components/ui'
import HomeRemediesSection from '@/components/HomeRemediesSection'
import ProductCard from '@/components/ProductCard'
import { useAuth } from '@/context/AuthContext'
import { CONCERNS } from '@/data/concerns'
import { api } from '@/services/api'
import type { ConcernKey, HomeRemedy, IngredientFallback, ProductCategory, RecommendationItem } from '@/lib/types'

export default function Recommendations() {
  const { user, updateProfile } = useAuth()
  const navigate = useNavigate()
  const [recs, setRecs] = useState<RecommendationItem[]>([])
  const [fallbacks, setFallbacks] = useState<IngredientFallback[]>([])
  const [remedies, setRemedies] = useState<HomeRemedy[]>([])
  const [remedyDisclaimer, setRemedyDisclaimer] = useState('')
  const [basedOn, setBasedOn] = useState('')
  const [note, setNote] = useState('')
  const [concerns, setConcerns] = useState<Record<string, number>>({})
  const [cat, setCat] = useState<ProductCategory | 'all' | 'saved'>('all')
  const [origin, setOrigin] = useState<'all' | 'india' | 'global'>('all')
  const [sort, setSort] = useState<'match' | 'price' | 'rating'>('match')
  const [q, setQ] = useState('')
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('dermascan.saved') || '[]')
    } catch {
      return []
    }
  })
  const [compareIds, setCompareIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('dermascan.compare') || '["prod_ordinary_niacinamide","prod_lrp_toleriane_double_repair"]')
    } catch {
      return []
    }
  })
  const [loading, setLoading] = useState(true)

  const loadRecommendations = async () => {
    setLoading(true)
    try {
      const { data } = await api.post('/recommendations/generate', {})
      setRecs(data.recommendations ?? [])
      setFallbacks(data.ingredientFallbacks ?? [])
      setRemedies(data.homeRemedies ?? [])
      setRemedyDisclaimer(data.remedyDisclaimer ?? '')
      setBasedOn(data.basedOn ?? '')
      setNote(data.note ?? '')
      setConcerns(data.concerns ?? {})
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRecommendations()
  }, [user?.fragranceFree, user?.vegan, user?.budget, user?.skinType, user?.sensitivity])

  const toggleSave = (pid: string) => {
    setSavedIds((cur) => {
      const next = cur.includes(pid) ? cur.filter((x) => x !== pid) : [...cur, pid]
      localStorage.setItem('dermascan.saved', JSON.stringify(next))
      return next
    })
  }

  const toggleCompare = (pid: string) => {
    setCompareIds((cur) => {
      const next = cur.includes(pid) ? cur.filter((x) => x !== pid) : [...cur, pid].slice(-4)
      localStorage.setItem('dermascan.compare', JSON.stringify(next))
      return next
    })
  }

  const topConcerns = (Object.entries(concerns) as [ConcernKey, number][])
    .filter(([k]) => Boolean(CONCERNS[k]))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)

  const list = useMemo(() => {
    let r = [...recs]
    if (origin !== 'all') r = r.filter((x) => (x.product.origin ?? 'global') === origin)
    if (cat === 'saved') r = r.filter((x) => savedIds.includes(x.product.id))
    else if (cat !== 'all') r = r.filter((x) => x.product.category === cat)
    if (q) {
      const term = q.toLowerCase()
      r = r.filter((x) => `${x.product.name} ${x.product.brand} ${x.product.ingredients.join(' ')}`.toLowerCase().includes(term))
    }
    if (sort === 'price') r.sort((a, b) => a.product.price - b.product.price)
    if (sort === 'rating') r.sort((a, b) => b.product.rating - a.product.rating)
    return r
  }, [recs, cat, origin, sort, q, savedIds])

  const eligibleCount = recs.filter((r) => !r.excluded).length
  const cats: (ProductCategory | 'all' | 'saved')[] = ['all', 'saved', 'cleanser', 'serum', 'exfoliant', 'treatment', 'moisturizer', 'sunscreen', 'eye']

  return (
    <>
      <PageHeader
        eyebrow="AI product recommendation"
        title={
          <>
            Matched <span className="italic">for you</span>
          </>
        }
        description={
          basedOn === 'latest_scan'
            ? 'Ranked transparently against your latest visual scan, skin type, sensitivity, allergies, and budget.'
            : 'No saved skin scan yet — showing matches ranked against your profile goals and allergen exclusions.'
        }
        actions={
          <Button variant="outline" onClick={() => navigate('/compare')} icon={<Columns3 className="size-4" />}>
            Compare ({compareIds.length})
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 rounded-2xl border border-line bg-paper p-4 md:grid-cols-[1fr_auto] md:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <Eyebrow className="mr-1">Optimising for</Eyebrow>
          {topConcerns.map(([k, v]) => (
            <Badge key={k} tone="clay">
              {CONCERNS[k].short} · {v}
            </Badge>
          ))}
          <Badge tone="ink">{user?.skinType} skin</Badge>
          <Badge tone="neutral">{user?.budget} budget</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            Fragrance-free
            <Toggle checked={Boolean(user?.fragranceFree)} onChange={(v) => updateProfile({ fragranceFree: v })} label="Fragrance-free filter" />
          </label>
          <label className="flex items-center gap-2">
            Vegan
            <Toggle checked={Boolean(user?.vegan)} onChange={(v) => updateProfile({ vegan: v })} label="Vegan filter" />
          </label>
        </div>
      </div>

      {note && (
        <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-line bg-paper/70 p-3.5 text-xs text-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-sage" />
          <span>{note}</span>
        </div>
      )}

      {eligibleCount === 0 && fallbacks.length > 0 && (
        <Card className="mb-6">
          <Eyebrow>Ingredient-level recommendations</Eyebrow>
          <p className="mt-1 text-sm text-muted">
            Because strict allergen/budget/sensitivity rules excluded catalog products, consider looking for formulations centered around these compatible active ingredients:
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fallbacks.map((fb) => (
              <div key={fb.ingredientId} className="rounded-xl border border-line bg-bone/50 p-3">
                <div className="flex items-center gap-2 font-medium">
                  <FlaskConical className="size-4 text-sage" />
                  {fb.name}
                </div>
                <p className="mt-1 text-xs text-muted">{fb.reason}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="scrollbar-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {cats.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setCat(c)}
              className={cx('shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] transition', cat === c ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30')}
            >
              {c === 'all' ? 'All' : c === 'saved' ? `Saved (${savedIds.length})` : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-line bg-paper p-0.5 text-xs">
            {(
              [
                ['all', 'All origins'],
                ['india', 'Indian brands (₹)'],
                ['global', 'Global brands'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setOrigin(k)}
                className={cx('rounded-full px-3 py-1.5 transition', origin === k ? 'bg-ink text-bone' : 'text-ink-2 hover:text-ink')}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search products or actives"
              className="h-10 w-60 rounded-full border border-line bg-paper pl-9 pr-3 text-sm outline-none focus:border-ink"
            />
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-10 rounded-full border border-line bg-paper px-3 text-sm outline-none">
            <option value="match">Best match</option>
            <option value="price">Lowest price</option>
            <option value="rating">Top rated</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center font-mono text-xs uppercase tracking-wider text-muted">Ranking products…</div>
      ) : list.length === 0 ? (
        <p className="py-16 text-center text-muted">No products match these filters.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {list.map((r, i) => (
              <ProductCard
                key={r.product.id}
                rec={r}
                index={i}
                isSaved={savedIds.includes(r.product.id)}
                onToggleSave={toggleSave}
                onCompare={() => toggleCompare(r.product.id)}
                comparing={compareIds.includes(r.product.id)}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      <HomeRemediesSection remedies={remedies} disclaimer={remedyDisclaimer} title="Home remedies alternatively" eyebrow="Natural kitchen care" />
    </>
  )
}
