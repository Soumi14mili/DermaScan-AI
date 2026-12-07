import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Minus, Plus, Star, Trophy, X } from 'lucide-react'
import { Badge, Button, CATEGORY_LABEL, Empty, PageHeader, ProductVisual, cx } from '@/components/ui'
import { useAuth } from '@/context/AuthContext'
import { CONCERNS } from '@/data/concerns'
import { api } from '@/services/api'
import type { Product } from '@/lib/types'

interface ComparedItem {
  product: Product
  match: number
  excluded?: string | null
  pricePerUnit: number | null
  potentialIrritants: string[]
  ingredientNames: string[]
}

export default function Compare() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [allProducts, setAllProducts] = useState<Product[]>([])
  const [compareIds, setCompareIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('dermascan.compare') || '["prod_ordinary_niacinamide","prod_lrp_toleriane_double_repair"]')
    } catch {
      return []
    }
  })
  const [items, setItems] = useState<ComparedItem[]>([])
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    api.get<{ products: Product[] }>('/products').then((res) => setAllProducts(res.data.products ?? []))
  }, [])

  useEffect(() => {
    localStorage.setItem('dermascan.compare', JSON.stringify(compareIds))
    if (compareIds.length === 0) {
      setItems([])
      return
    }
    api
      .post<{ items: ComparedItem[] }>('/products/compare', { productIds: compareIds })
      .then((res) => setItems(res.data.items ?? []))
      .catch(() => setItems([]))
  }, [compareIds])

  const toggleCompare = (pid: string) => {
    setCompareIds((c) => (c.includes(pid) ? c.filter((x) => x !== pid) : [...c, pid].slice(-4)))
  }

  const best = items.length ? items.reduce((a, b) => (b.match > a.match ? b : a)) : null
  const ppms = items.map((i) => i.pricePerUnit).filter((v): v is number => v !== null)
  const minPpm = ppms.length ? Math.min(...ppms) : null

  const rows: { label: string; render: (i: ComparedItem) => React.ReactNode }[] = [
    { label: 'Match score', render: (i) => <span className="font-serif text-3xl">{i.match}%</span> },
    {
      label: 'Price',
      render: (i) => (
        <span className="font-medium">
          ${i.product.price.toFixed(2)}
          {i.product.priceInr && <span className="ml-1 font-mono text-xs text-muted">(₹{i.product.priceInr})</span>}{' '}
          <span className="text-xs text-muted">/ {i.product.size}</span>
        </span>
      ),
    },
    {
      label: 'Origin',
      render: (i) => (
        <Badge tone={i.product.origin === 'india' ? 'sage' : 'neutral'}>
          {i.product.origin === 'india' ? 'India (₹)' : 'Global'}
        </Badge>
      ),
    },
    {
      label: 'Price per unit',
      render: (i) =>
        i.pricePerUnit !== null ? (
          <span className={cx('font-mono text-sm', i.pricePerUnit === minPpm && 'text-sage')}>
            ${i.pricePerUnit.toFixed(2)}
            {i.pricePerUnit === minPpm && ' ✓'}
          </span>
        ) : (
          '—'
        ),
    },
    {
      label: 'Rating',
      render: (i) => (
        <span className="inline-flex items-center gap-1">
          <Star className="size-3.5 fill-amber text-amber" />
          {i.product.rating.toFixed(1)} <span className="text-xs text-muted">({i.product.reviews.toLocaleString()})</span>
        </span>
      ),
    },
    { label: 'Category', render: (i) => CATEGORY_LABEL[i.product.category] ?? i.product.category },
    { label: 'Texture', render: (i) => i.product.texture },
    {
      label: `Suits ${user?.skinType ?? 'your'} skin`,
      render: (i) => (user && i.product.skinTypes.includes(user.skinType) ? <Check className="size-4 text-sage" /> : <Minus className="size-4 text-muted" />),
    },
    {
      label: 'Target concerns',
      render: (i) => (
        <div className="flex flex-wrap gap-1">
          {i.product.targets.map((t) => (
            <Badge key={t} tone="neutral">
              {CONCERNS[t]?.short ?? t}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      label: 'Key actives',
      render: (i) => (
        <div className="flex flex-wrap gap-1">
          {i.ingredientNames.map((name) => (
            <button key={name} type="button" onClick={() => navigate('/ingredients')} className="rounded-full border border-line px-2 py-0.5 text-[11px] hover:border-ink/40">
              {name}
            </button>
          ))}
        </div>
      ),
    },
    {
      label: 'Potential irritants',
      render: (i) =>
        i.potentialIrritants.length ? (
          <div className="flex flex-wrap gap-1">
            {i.potentialIrritants.map((ir) => (
              <Badge key={ir} tone="amber">
                {ir}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-xs text-sage">Low-irritation profile</span>
        ),
    },
    { label: 'Usage', render: (i) => <span className="text-xs text-ink-2">{i.product.usageInstructions}</span> },
    { label: 'Fragrance-free', render: (i) => (i.product.fragranceFree ? <Check className="size-4 text-sage" /> : <X className="size-4 text-clay" />) },
    { label: 'Vegan', render: (i) => (i.product.vegan ? <Check className="size-4 text-sage" /> : <X className="size-4 text-clay" />) },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Product comparison"
        title={
          <>
            Side by <span className="italic">side</span>
          </>
        }
        description="Compare up to four verified products on ingredients, price, suitability, usage, and potential irritants."
        actions={
          <Button variant="outline" onClick={() => setPicking(!picking)} icon={<Plus className="size-4" />}>
            Add product
          </Button>
        }
      />

      <AnimatePresence>
        {picking && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mb-6 overflow-hidden">
            <div className="flex flex-wrap gap-2 rounded-2xl border border-line bg-paper p-4">
              {allProducts.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => toggleCompare(p.id)}
                  className={cx('rounded-full border px-3 py-1.5 text-xs transition', compareIds.includes(p.id) ? 'border-clay bg-clay text-white' : 'border-line hover:border-ink/40')}
                >
                  {p.brand} · {p.name}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {items.length === 0 ? (
        <Empty
          title="Nothing to compare"
          description="Select products from Recommendations or use Add product above."
          action={<Button onClick={() => navigate('/recommendations')}>Browse recommendations</Button>}
        />
      ) : (
        <div className="scrollbar-thin overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[720px] table-fixed text-sm">
            <thead>
              <tr>
                <th className="w-44 p-4" />
                {items.map((i) => (
                  <th key={i.product.id} className="p-4 text-left align-top font-normal">
                    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="group relative">
                      <button type="button" onClick={() => toggleCompare(i.product.id)} className="absolute right-1 top-1 z-10 grid size-7 place-items-center rounded-full bg-white/80 text-muted hover:text-ink" aria-label="Remove">
                        <X className="size-3.5" />
                      </button>
                      {best?.product.id === i.product.id && items.length > 1 && (
                        <Badge tone="ink" className="absolute left-1 top-1 z-10">
                          <Trophy className="size-3" /> Best fit
                        </Badge>
                      )}
                      <ProductVisual product={i.product} className="aspect-[4/3]" />
                      <div className="mt-3 font-mono text-[10px] uppercase tracking-wider text-muted">{i.product.brand}</div>
                      <div className="font-medium leading-snug">{i.product.name}</div>
                    </motion.div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-t border-line/70">
                  <td className="p-4 font-mono text-[11px] uppercase tracking-wider text-muted">{r.label}</td>
                  {items.map((i) => (
                    <td key={i.product.id} className="p-4 align-middle">
                      {r.render(i)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
