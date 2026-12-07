import { AnimatePresence, motion } from 'motion/react'
import type { DetectionBox, RegionKey, RegionResult } from '@/lib/types'
import { REGIONS, REGION_KEYS } from '@/data/concerns'
import { cx } from './ui'

const LANDMARKS: [number, number][] = [
  [0.4, 0.36], [0.6, 0.36], [0.5, 0.46], [0.44, 0.55], [0.56, 0.55], [0.5, 0.63], [0.33, 0.48], [0.67, 0.48],
  [0.36, 0.3], [0.64, 0.3], [0.5, 0.22], [0.3, 0.42], [0.7, 0.42], [0.42, 0.6], [0.58, 0.6], [0.5, 0.4],
]

export function healthColor(h: number) {
  return h >= 70 ? 'var(--color-sage)' : h >= 52 ? 'var(--color-amber)' : 'var(--color-clay)'
}

export default function FaceMap({
  image,
  regions,
  detections,
  active,
  onSelect,
  scanning = false,
  showRegions = true,
  className,
}: {
  image?: string | null
  regions?: RegionResult[]
  detections?: DetectionBox[]
  active?: RegionKey | null
  onSelect?: (k: RegionKey | null) => void
  scanning?: boolean
  showRegions?: boolean
  className?: string
}) {
  return (
    <div className={cx('relative overflow-hidden rounded-2xl bg-ink', className)}>
      {image ? (
        <img src={image} alt="Face scan" className="block h-auto w-full select-none" draggable={false} />
      ) : (
        <div className="grid aspect-[4/5] w-full place-items-center bg-bone-2 p-6 text-center">
          <div>
            <div className="mx-auto mb-3 grid size-14 place-items-center rounded-full border border-line bg-paper text-muted">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5">
                <ellipse cx="12" cy="12" rx="6.5" ry="8.5" />
                <path d="M5.5 12h13" strokeDasharray="1.5 2" />
              </svg>
            </div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted">Image not retained (privacy mode)</p>
            <p className="mt-1 text-xs text-muted">Region overlays reflect extracted facial geometry.</p>
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/30 via-transparent to-transparent" />

      {scanning && (
        <>
          <div className="pointer-events-none absolute inset-0 grid-lines opacity-60 mix-blend-overlay" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[10%] animate-scan bg-gradient-to-b from-transparent via-clay/40 to-transparent">
            <div className="absolute bottom-1/2 h-px w-full bg-clay shadow-[0_0_18px_4px_rgba(217,87,43,0.6)]" />
          </div>
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {LANDMARKS.map(([x, y], i) => (
              <motion.circle
                key={i}
                cx={x * 100}
                cy={y * 100}
                r="0.7"
                fill="#fff"
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: [0, 1, 0.6], scale: 1 }}
                transition={{ delay: 0.3 + i * 0.08, duration: 0.6 }}
              />
            ))}
            <motion.ellipse
              cx="50"
              cy="42"
              rx="26"
              ry="28"
              fill="none"
              stroke="#fff"
              strokeWidth="0.25"
              strokeDasharray="1 1.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.6 }}
            />
          </svg>
        </>
      )}

      {showRegions && regions && (
        <div className="absolute inset-0">
          {REGION_KEYS.map((k, i) => {
            const r = regions.find((x) => x.key === k)
            if (!r) return null
            const box = r.box ? [r.box.x, r.box.y, r.box.w, r.box.h] : REGIONS[k].box
            const [x, y, w, h] = box
            const isActive = active === k
            const color = healthColor(r.health)
            return (
              <motion.button
                key={k}
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 + i * 0.08, duration: 0.5 }}
                onMouseEnter={() => onSelect?.(k)}
                onClick={() => onSelect?.(isActive ? null : k)}
                className="group absolute rounded-[40%] transition-all duration-300"
                style={{
                  left: `${x * 100}%`,
                  top: `${y * 100}%`,
                  width: `${w * 100}%`,
                  height: `${h * 100}%`,
                  border: `1.5px ${isActive ? 'solid' : 'dashed'} ${color}`,
                  background: isActive ? `color-mix(in oklab, ${color} 28%, transparent)` : `color-mix(in oklab, ${color} 10%, transparent)`,
                  boxShadow: isActive ? `0 0 0 4px color-mix(in oklab, ${color} 25%, transparent)` : 'none',
                }}
              >
                <span className="absolute -top-2 left-1/2 size-1.5 -translate-x-1/2 rounded-full" style={{ background: color }} />
                <AnimatePresence>
                  {isActive && (
                    <motion.span
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-bone"
                    >
                      {r.label} · {r.health}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            )
          })}
          {detections?.map((d, idx) => (
            <div
              key={idx}
              title={`${d.label} (${Math.round(d.confidence * 100)}%)`}
              className="pointer-events-none absolute rounded-sm border border-clay/90 bg-clay/15"
              style={{
                left: `${d.bbox[0] * 100}%`,
                top: `${d.bbox[1] * 100}%`,
                width: `${d.bbox[2] * 100}%`,
                height: `${d.bbox[3] * 100}%`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
