import { AnimatePresence } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Columns3, ExternalLink, Search, Star } from 'lucide-react'
import { Badge, Button, CATEGORY_LABEL, Logo, PageHeader, ProductVisual, cx } from '@/components/ui'
import { useAuth } from '@/context/AuthContext'
import { CONCERNS } from '@/data/concerns'
import AppShell from '@/layouts/AppShell'
import { api } from '@/services/api'
import type { Product, ProductCategory } from '@/lib/types'

export default function ProductsCatalog() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [products, setProducts] = useState<Product[]>([])
  const [cat, setCat] = useState<ProductCategory | 'all'>('all')
  const [origin, setOrigin] = useState<'all' | 'india' | 'global'>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'rating' | 'price'>('rating')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get<{ products: Product[] }>('/products')
      .then((res) => setProducts(res.data.products ?? []))
      .finally(() => setLoading(false))
  }, [])

  const list = useMemo(() => {
    let items = [...products]
    if (origin !== 'all') items = items.filter((p) => (p.origin ?? 'global') === origin)
    if (cat !== 'all') items = items.filter((p) => p.category === cat)
    if (q.trim()) {
      const term = q.toLowerCase()
      items = items.filter((p) => `${p.name} ${p.brand} ${p.ingredients.join(' ')} ${p.description}`.toLowerCase().includes(term))
    }
    if (sort === 'price') items.sort((a, b) => a.price - b.price)
    else items.sort((a, b) => b.rating - a.rating)
    return items
  }, [products, cat, origin, q, sort])

  const cats: (ProductCategory | 'all')[] = ['all', 'cleanser', 'moisturizer', 'sunscreen', 'serum', 'exfoliant', 'treatment', 'eye']

  const inner = (
    <>
      <PageHeader
        eyebrow="Verified skincare catalogue"
        title={
          <>
            Curated <span className="italic">products</span>
          </>
        }
        description="Real, verified skincare formulations with full INCI actives, target concerns, and official manufacturer links."
        actions={
          user ? (
            <Button variant="outline" onClick={() => navigate('/recommendations')} icon={<Columns3 className="size-4" />}>
              Personalised matches
            </Button>
          ) : (
            <Button variant="clay" onClick={() => navigate('/register')}>
              Start Skin Analysis
            </Button>
          )
        }
      />

      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="scrollbar-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {cats.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setCat(c)}
              className={cx('shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] transition', cat === c ? 'border-ink bg-ink text-bone' : 'border-line bg-paper hover:border-ink/30')}
            >
              {c === 'all' ? 'All' : CATEGORY_LABEL[c]}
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
          <select value={sort} onChange={(e) => setSort(e.target.value as 'rating' | 'price')} className="h-10 rounded-full border border-line bg-paper px-3 text-sm outline-none">
            <option value="rating">Top rated</option>
            <option value="price">Lowest price</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center font-mono text-xs uppercase tracking-wider text-muted">Loading verified catalog…</div>
      ) : list.length === 0 ? (
        <p className="py-16 text-center text-muted">No verified products match these filters.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {list.map((p) => (
              <div key={p.id} className="group flex flex-col rounded-2xl border border-line/80 bg-paper p-3 transition-shadow hover:shadow-[0_18px_40px_-22px_rgba(21,19,15,0.35)]">
                <Link to={`/products/${p.id}`} className="relative block">
                  <ProductVisual product={p} className="aspect-[4/3]" />
                  <div className="absolute left-2 top-2 flex gap-1">
                    {p.verified && <Badge tone="sage">Verified</Badge>}
                    {p.origin === 'india' && <Badge tone="amber">India</Badge>}
                  </div>
                </Link>
                <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
                    <span>{p.brand}</span>
                    <span>{CATEGORY_LABEL[p.category] ?? p.category}</span>
                  </div>
                  <Link to={`/products/${p.id}`} className="mt-1 text-[15px] font-medium leading-snug hover:text-clay">
                    {p.name}
                  </Link>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted">
                    <span className="inline-flex items-center gap-0.5 text-ink">
                      <Star className="size-3 fill-amber text-amber" />
                      {p.rating.toFixed(1)}
                    </span>
                    <span>·</span>
                    <span>{p.size}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {p.targets.slice(0, 3).map((t) => (
                      <span key={t} className="rounded-full bg-bone-2 px-2 py-0.5 text-[11px]">
                        {CONCERNS[t]?.short ?? t}
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <div>
                      <span className="text-lg font-medium">${p.price.toFixed(2)}</span>
                      {p.priceInr && <span className="ml-1.5 font-mono text-xs text-muted">₹{p.priceInr}</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="grid size-7 place-items-center rounded-full border border-line text-muted hover:text-ink" title="Brand site">
                        <ExternalLink className="size-3" />
                      </a>
                      <Button size="sm" variant="outline" onClick={() => navigate(`/products/${p.id}`)}>
                        Details
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </>
  )

  if (user) return <AppShell>{inner}</AppShell>

  return (
    <div className="min-h-screen bg-bone">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bone/85 px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => navigate('/')} icon={<ArrowLeft className="size-3.5" />}>
              Home
            </Button>
            <Button size="sm" onClick={() => navigate('/login')}>
              Sign in
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 py-8 md:px-8 md:py-10">{inner}</main>
    </div>
  )
}
