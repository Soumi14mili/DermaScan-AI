import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Check, ExternalLink, FlaskConical, Star, X } from 'lucide-react'
import { Badge, Button, Card, CATEGORY_LABEL, Eyebrow, Logo, ProductVisual } from '@/components/ui'
import { useAuth } from '@/context/AuthContext'
import { CONCERNS, SKIN_TYPES } from '@/data/concerns'
import AppShell from '@/layouts/AppShell'
import { api } from '@/services/api'
import type { IngredientInfo, Product } from '@/lib/types'

export default function ProductDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [product, setProduct] = useState<Product | null>(null)
  const [ingredients, setIngredients] = useState<IngredientInfo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    api
      .get<{ product: Product; ingredientDetails: IngredientInfo[] }>(`/products/${id}`)
      .then((res) => {
        setProduct(res.data.product)
        setIngredients(res.data.ingredientDetails ?? [])
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false))
  }, [id])

  const body = loading ? (
    <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-muted">Loading product details…</div>
  ) : !product ? (
    <div className="rounded-2xl border border-line bg-paper p-8 text-center">
      <h1 className="font-serif text-3xl">Product not found</h1>
      <Button className="mt-4" onClick={() => navigate('/products')}>
        Back to catalogue
      </Button>
    </div>
  ) : (
    <>
      <button type="button" onClick={() => navigate(-1)} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Back
      </button>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <ProductVisual product={product} className="aspect-[4/3]" />
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-1 text-ink">
              <Star className="size-4 fill-amber text-amber" /> {product.rating.toFixed(1)} ({product.reviews.toLocaleString()} reviews)
            </span>
            <span className="font-mono text-xs text-muted">{product.size}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone={product.fragranceFree ? 'sage' : 'clay'}>
              {product.fragranceFree ? <Check className="size-3" /> : <X className="size-3" />} Fragrance-free
            </Badge>
            <Badge tone={product.vegan ? 'sage' : 'neutral'}>
              {product.vegan ? <Check className="size-3" /> : <X className="size-3" />} Vegan
            </Badge>
            <Badge tone="neutral">{product.texture}</Badge>
            {product.origin === 'india' && <Badge tone="amber">Indian formulation</Badge>}
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          <Card>
            <Eyebrow>
              {product.brand} · {CATEGORY_LABEL[product.category] ?? product.category}
            </Eyebrow>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4">
              <h1 className="font-serif text-4xl leading-tight">{product.name}</h1>
              <div className="text-right">
                <span className="font-serif text-4xl">${product.price.toFixed(2)}</span>
                {product.priceInr && <div className="font-mono text-xs text-muted">MRP ₹{product.priceInr}</div>}
              </div>
            </div>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-2">{product.description}</p>

            <div className="mt-6 grid gap-4 border-t border-line/70 pt-4 sm:grid-cols-2">
              <div>
                <Eyebrow>Target visual concerns</Eyebrow>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {product.targets.map((t) => (
                    <Badge key={t} tone="clay">
                      {CONCERNS[t]?.label ?? t}
                    </Badge>
                  ))}
                </div>
              </div>
              <div>
                <Eyebrow>Suitable skin types</Eyebrow>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {product.skinTypes.map((st) => (
                    <Badge key={st} tone="sage">
                      {SKIN_TYPES[st]?.label ?? st}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-line/70 pt-4">
              <Eyebrow>Usage instructions</Eyebrow>
              <p className="mt-1.5 text-sm text-ink-2">{product.usageInstructions}</p>
            </div>

            {product.incompatibilities.length > 0 && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-soft/70 p-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />
                <div>
                  <span className="font-medium">Layering caution: </span>
                  Avoid combining directly in the same routine step with: {product.incompatibilities.join(', ')}.
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              <a
                href={product.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-bone hover:bg-ink-2"
              >
                Official product site <ExternalLink className="size-3.5" />
              </a>
              <Button variant="outline" onClick={() => navigate('/compare')}>
                Compare products
              </Button>
            </div>
          </Card>

          <Card>
            <Eyebrow>Key active ingredients</Eyebrow>
            <div className="mt-3 space-y-3">
              {ingredients.map((ing) => (
                <div key={ing.id} className="rounded-xl border border-line bg-bone/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <FlaskConical className="size-3.5 text-sage" /> {ing.name}
                    </span>
                    <Badge tone={ing.irritation === 'low' ? 'sage' : ing.irritation === 'medium' ? 'amber' : 'clay'}>
                      {ing.irritation} irritation
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">{ing.description}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  )

  if (user) return <AppShell>{body}</AppShell>

  return (
    <div className="min-h-screen bg-bone">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bone/85 px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between">
          <Link to="/">
            <Logo />
          </Link>
          <Button size="sm" onClick={() => navigate('/login')}>
            Sign in
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 py-8 md:px-8 md:py-10">{body}</main>
    </div>
  )
}
