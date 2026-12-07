import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Glasses,
  ImagePlus,
  Lightbulb,
  Loader2,
  Lock,
  RefreshCw,
  Smile,
  Sparkles,
  Sun,
  Upload,
  XCircle,
} from 'lucide-react'
import hero from '@/assets/hero-face.png'
import { Badge, Button, Card, Eyebrow, PageHeader, Tabs, Toggle, cx } from '@/components/ui'
import FaceMap from '@/components/FaceMap'
import { useAuth } from '@/context/AuthContext'
import { api, extractApiError } from '@/services/api'
import type { QualityReport, RegionKey, RegionResult, ScanRecord } from '@/lib/types'

type Phase = 'capture' | 'quality' | 'analysing' | 'model_unconfigured'

const STAGES = [
  'Uploading encrypted image frame',
  'Validating lighting, blur & facial landmarks',
  'Running PyTorch multi-label skin classifier',
  'Saving cosmetic report',
]

function Webcam({ onCapture }: { onCapture: (file: File, previewUrl: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [state, setState] = useState<'idle' | 'starting' | 'live' | 'error'>('idle')
  const [error, setError] = useState('')
  const [count, setCount] = useState<number | null>(null)

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }, [])

  useEffect(() => stop, [stop])

  const start = async () => {
    setState('starting')
    setError('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1600 } },
        audio: false,
      })
      stream.current = s
      if (video.current) {
        video.current.srcObject = s
        await video.current.play()
      }
      setState('live')
    } catch (e) {
      setState('error')
      setError(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow camera permission in your browser, or upload a photo instead.'
          : 'No camera is available in this environment. Upload a portrait photo instead.',
      )
    }
  }

  const snap = () => {
    let n = 3
    setCount(n)
    const t = setInterval(() => {
      n -= 1
      if (n > 0) return setCount(n)
      clearInterval(t)
      setCount(null)
      const v = video.current
      if (!v) return
      const ratio = 4 / 5
      const vw = v.videoWidth
      const vh = v.videoHeight
      const cw = Math.min(vw, vh * ratio)
      const ch = cw / ratio
      const c = document.createElement('canvas')
      c.width = Math.round(cw)
      c.height = Math.round(ch)
      const ctx = c.getContext('2d')!
      ctx.translate(c.width, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(v, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, c.width, c.height)
      const dataUrl = c.toDataURL('image/jpeg', 0.92)
      c.toBlob(
        (blob) => {
          stop()
          if (blob) {
            const file = new File([blob], `webcam-scan-${Date.now()}.jpg`, { type: 'image/jpeg' })
            onCapture(file, dataUrl)
          }
        },
        'image/jpeg',
        0.92,
      )
    }, 800)
  }

  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-[460px] overflow-hidden rounded-3xl bg-ink">
      <video ref={video} playsInline muted className={cx('absolute inset-0 size-full -scale-x-100 object-cover', state !== 'live' && 'invisible')} />
      {state === 'live' && (
        <>
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <mask id="m">
                <rect width="100" height="100" fill="white" />
                <ellipse cx="50" cy="42" rx="27" ry="29" fill="black" />
              </mask>
            </defs>
            <rect width="100" height="100" fill="rgb(21 19 15 / 0.55)" mask="url(#m)" />
            <ellipse cx="50" cy="42" rx="27" ry="29" fill="none" stroke="#fff" strokeWidth="0.4" strokeDasharray="1.2 1.2" />
          </svg>
          <div className="absolute inset-x-0 top-4 text-center font-mono text-[10px] uppercase tracking-wider text-bone/80">Align your face inside the oval</div>
          <AnimatePresence>
            {count !== null && (
              <motion.div
                key={count}
                initial={{ scale: 1.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 grid place-items-center font-serif text-[120px] text-white"
              >
                {count}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="absolute inset-x-0 bottom-5 flex justify-center">
            <button
              type="button"
              onClick={snap}
              disabled={count !== null}
              className="group grid size-16 place-items-center rounded-full border-4 border-white/70 transition active:scale-95"
              aria-label="Capture"
            >
              <span className="size-11 rounded-full bg-clay transition group-hover:scale-105" />
            </button>
          </div>
        </>
      )}
      {state !== 'live' && (
        <div className="absolute inset-0 grid place-items-center p-8 text-center text-bone">
          <div>
            <div className="mx-auto mb-5 grid size-16 place-items-center rounded-full border border-bone/20">
              {state === 'starting' ? (
                <Loader2 className="size-6 animate-spin" />
              ) : state === 'error' ? (
                <AlertTriangle className="size-6 text-clay" />
              ) : (
                <Camera className="size-6" />
              )}
            </div>
            <h3 className="font-serif text-3xl">{state === 'error' ? 'Camera unavailable' : 'Live face scan'}</h3>
            <p className="mx-auto mt-2 max-w-xs text-sm text-bone/60">
              {state === 'error'
                ? error
                : 'An oval guide helps center your face before a 3-second countdown. Temporary processing only.'}
            </p>
            <Button variant="light" className="mt-6" onClick={start} disabled={state === 'starting'}>
              {state === 'error' ? 'Try again' : 'Enable camera'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Dropzone({ onFile }: { onFile: (file: File, previewUrl: string) => void }) {
  const [drag, setDrag] = useState(false)
  const [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const handle = (f?: File) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)/.test(f.type)) {
      return setErr('Unsupported file format. Please select a JPG, PNG, or WEBP image.')
    }
    if (f.size > 15 * 1024 * 1024) return setErr('Image must be smaller than 15 MB.')
    setErr('')
    const r = new FileReader()
    r.onload = () => onFile(f, r.result as string)
    r.readAsDataURL(f)
  }

  const useSamplePortrait = async () => {
    try {
      const resp = await fetch(hero)
      const blob = await resp.blob()
      const file = new File([blob], 'sample-portrait.png', { type: blob.type || 'image/png' })
      onFile(file, hero)
    } catch {
      setErr('Unable to load sample portrait.')
    }
  }

  return (
    <div className="mx-auto w-full max-w-[460px]">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          handle(e.dataTransfer.files[0])
        }}
        onClick={() => input.current?.click()}
        className={cx(
          'relative grid aspect-[4/5] cursor-pointer place-items-center overflow-hidden rounded-3xl border-2 border-dashed p-8 text-center transition-all',
          drag ? 'scale-[1.01] border-clay bg-clay-soft/40' : 'border-line bg-paper hover:border-ink/30',
        )}
      >
        <svg className="pointer-events-none absolute inset-0 size-full opacity-60" viewBox="0 0 100 100" preserveAspectRatio="none">
          <ellipse cx="50" cy="42" rx="27" ry="29" fill="none" stroke="var(--color-line)" strokeWidth="0.4" strokeDasharray="1.2 1.2" />
        </svg>
        <div className="relative">
          <motion.div animate={{ y: drag ? -6 : 0 }} className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-ink text-bone">
            <Upload className="size-6" />
          </motion.div>
          <h3 className="font-serif text-3xl">Drop a portrait here</h3>
          <p className="mt-2 text-sm text-muted">or click to browse · JPG, PNG, WEBP up to 15 MB</p>
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handle(e.target.files?.[0])} />
      </div>
      {err && <p className="mt-3 text-center text-sm text-clay">{err}</p>}
      <button
        type="button"
        onClick={useSamplePortrait}
        className="mx-auto mt-4 flex items-center gap-1.5 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        <ImagePlus className="size-4" /> Test quality & landmarks with sample portrait
      </button>
    </div>
  )
}

const STATUS_ICON = {
  pass: <CheckCircle2 className="size-4 text-sage" />,
  warn: <AlertTriangle className="size-4 text-amber" />,
  fail: <XCircle className="size-4 text-clay" />,
}

export default function ScanPage() {
  const { modelStatus } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'upload' | 'webcam'>('upload')
  const [phase, setPhase] = useState<Phase>('capture')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [quality, setQuality] = useState<QualityReport | null>(null)
  const [mappedRegions, setMappedRegions] = useState<RegionResult[]>([])
  const [validating, setValidating] = useState(false)
  const [stageIndex, setStageIndex] = useState(0)
  const [error, setError] = useState('')
  const [unconfiguredMsg, setUnconfiguredMsg] = useState('')
  const [processingConsent, setProcessingConsent] = useState(false)
  const [retainImageConsent, setRetainImageConsent] = useState(false)

  const onImageSelected = async (file: File, preview: string) => {
    setError('')
    setUnconfiguredMsg('')
    setSelectedFile(file)
    setPreviewUrl(preview)
    setPhase('quality')
    setQuality(null)
    setMappedRegions([])
    setValidating(true)

    try {
      const fd = new FormData()
      fd.append('file', file)
      const { data } = await api.post<{
        quality: QualityReport
        regions: Record<RegionKey, { x: number; y: number; w: number; h: number }>
      }>('/analysis/validate-quality', fd)

      setQuality(data.quality)
      const regionList: RegionResult[] = Object.entries(data.regions || {}).map(([k, box]) => ({
        key: k as RegionKey,
        label: k,
        box,
        scores: {},
        health: 75,
        note: 'Region extracted from detected face landmarks.',
      }))
      setMappedRegions(regionList)
    } catch (err) {
      setError(extractApiError(err, 'Quality validation failed.'))
      setPhase('capture')
    } finally {
      setValidating(false)
    }
  }

  const reset = () => {
    setPhase('capture')
    setSelectedFile(null)
    setPreviewUrl('')
    setQuality(null)
    setMappedRegions([])
    setError('')
    setUnconfiguredMsg('')
  }

  const runAnalysis = async () => {
    if (!selectedFile || !quality) return
    if (!quality.faceDetected) {
      setError('No usable face was detected. Please retake with your face clearly visible.')
      return
    }
    if (!processingConsent) {
      setError('Please check the image processing consent box before running analysis.')
      return
    }

    setError('')
    setPhase('analysing')
    setStageIndex(1)

    try {
      const fd = new FormData()
      fd.append('file', selectedFile)
      fd.append('source', mode)
      fd.append('processing_consent', 'true')
      fd.append('retain_image_consent', retainImageConsent ? 'true' : 'false')
      fd.append('allow_low_quality', quality.passed ? 'false' : 'true')

      setStageIndex(2)
      const { data } = await api.post<ScanRecord>('/analysis/scan', fd)
      setStageIndex(4)
      navigate(`/analysis/${data.id}`)
    } catch (err: unknown) {
      const axErr = err as { response?: { status?: number; data?: { detail?: { code?: string; message?: string } } } }
      const detail = axErr?.response?.data?.detail
      if (axErr?.response?.status === 503 && detail && typeof detail === 'object' && detail.code === 'MODEL_NOT_CONFIGURED') {
        setUnconfiguredMsg(detail.message || 'The trained skin analysis model is not configured.')
        setPhase('model_unconfigured')
        return
      }
      setError(extractApiError(err, 'Unable to complete skin analysis.'))
      setPhase('quality')
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Face scanning"
        title={
          <>
            New <span className="italic">skin scan</span>
          </>
        }
        description="Capture a clear, front-facing image. OpenCV & MediaPipe validate lighting, blur, and facial landmarks before inference."
        actions={
          phase === 'capture' ? (
            <Tabs
              value={mode}
              onChange={setMode}
              items={[
                { value: 'upload', label: 'Upload photo' },
                { value: 'webcam', label: 'Use webcam' },
              ]}
            />
          ) : undefined
        }
      />

      {modelStatus && !modelStatus.configured && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber/40 bg-amber-soft/60 p-4 text-sm">
          <Cpu className="mt-0.5 size-4 shrink-0 text-amber" />
          <div>
            <span className="font-medium">Analysis model not configured: </span>
            {modelStatus.message} Quality validation & facial region detection remain fully operational.
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <AnimatePresence mode="wait">
            {phase === 'capture' ? (
              <motion.div key={mode} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                {mode === 'upload' ? <Dropzone onFile={onImageSelected} /> : <Webcam onCapture={onImageSelected} />}
                {error && <p className="mt-3 text-center text-sm text-clay">{error}</p>}
              </motion.div>
            ) : (
              <motion.div key="preview" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto max-w-[460px]">
                <FaceMap
                  image={previewUrl}
                  regions={mappedRegions.length ? mappedRegions : undefined}
                  scanning={validating || phase === 'analysing'}
                  showRegions={!validating && mappedRegions.length > 0}
                  className="rounded-3xl"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="lg:col-span-5">
          <AnimatePresence mode="wait">
            {phase === 'capture' && (
              <motion.div key="tips" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Card>
                  <Eyebrow>Scanning instructions</Eyebrow>
                  <ul className="mt-4 space-y-4">
                    {[
                      { i: Sun, t: 'Face soft, natural light', d: 'Face the camera directly near even daylight and avoid excessive shadows.' },
                      { i: Smile, t: 'Neutral expression, bare skin', d: 'Remove heavy makeup and filters, and keep a relaxed neutral expression.' },
                      { i: Glasses, t: 'Keep your face unobstructed', d: 'Remove glasses and pull hair back from your forehead and cheeks.' },
                      { i: Lightbulb, t: 'Keep conditions consistent', d: 'Similar lighting and framing reduce scan-to-scan variability.' },
                    ].map((x) => (
                      <li key={x.t} className="flex gap-3">
                        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-bone-2">
                          <x.i className="size-4" strokeWidth={1.6} />
                        </div>
                        <div>
                          <div className="text-sm font-medium">{x.t}</div>
                          <div className="text-sm text-muted">{x.d}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>
                <p className="mt-4 flex items-start gap-2 px-1 text-xs text-muted">
                  <Lock className="mt-0.5 size-3.5 shrink-0" />
                  Facial images are processed temporarily and never retained permanently unless you explicitly opt in below.
                </p>
              </motion.div>
            )}

            {phase === 'quality' && (
              <motion.div key="quality" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                <Card>
                  <div className="flex items-center justify-between">
                    <Eyebrow>Image quality validation</Eyebrow>
                    {!validating && quality && (
                      <Badge tone={quality.passed ? 'sage' : 'clay'}>
                        {quality.score}% · {!quality.faceDetected ? 'No face detected' : quality.passed ? 'Ready' : 'Retake advised'}
                      </Badge>
                    )}
                  </div>

                  {validating ? (
                    <div className="flex items-center gap-3 py-10 text-sm text-muted">
                      <Loader2 className="size-5 animate-spin text-clay" />
                      Validating resolution, blur, exposure, and facial landmarks…
                    </div>
                  ) : (
                    quality && (
                      <>
                        <div className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                          Detector: {quality.detector}
                        </div>
                        <ul className="mt-3 divide-y divide-line/70">
                          {quality.checks.map((c) => (
                            <li key={c.key} className="flex items-start gap-3 py-3">
                              <div className="mt-0.5">{STATUS_ICON[c.status]}</div>
                              <div className="flex-1">
                                <div className="flex items-center justify-between text-sm">
                                  <span className="font-medium">{c.label}</span>
                                  <span className="font-mono text-xs text-muted">{c.value}</span>
                                </div>
                                <p className="text-xs text-muted">{c.detail}</p>
                              </div>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-4 space-y-3 rounded-xl border border-line bg-bone/50 p-3.5 text-xs">
                          <label className="flex cursor-pointer items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={processingConsent}
                              onChange={(e) => setProcessingConsent(e.target.checked)}
                              className="mt-0.5 size-4 accent-clay"
                            />
                            <span className="text-ink-2">
                              I consent to temporary facial image processing for cosmetic skin assessment (not stored by default, never used for model training).
                            </span>
                          </label>
                          <div className="flex items-center justify-between gap-3 border-t border-line/70 pt-2.5">
                            <span className="text-muted">Opt in to save resized thumbnail in Scan History & Progress</span>
                            <Toggle checked={retainImageConsent} onChange={setRetainImageConsent} label="Retain scan thumbnail" />
                          </div>
                        </div>

                        {error && <p className="mt-3 rounded-xl bg-clay-soft px-3 py-2 text-xs text-clay">{error}</p>}

                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button
                            variant={quality.passed ? 'clay' : 'outline'}
                            onClick={runAnalysis}
                            disabled={!quality.faceDetected || !processingConsent}
                            icon={<Sparkles className="size-4" />}
                          >
                            {quality.passed ? 'Run skin analysis' : 'Analyse anyway'}
                          </Button>
                          <Button variant={quality.passed ? 'ghost' : 'primary'} onClick={reset} icon={<RefreshCw className="size-4" />}>
                            Retake
                          </Button>
                        </div>

                        {!quality.faceDetected && (
                          <p className="mt-3 text-xs font-medium text-clay">
                            Upload rejected: no usable front-facing face was detected. Please upload a clear portrait facing the camera.
                          </p>
                        )}
                      </>
                    )
                  )}
                </Card>
              </motion.div>
            )}

            {phase === 'analysing' && (
              <motion.div key="analysing" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}>
                <Card className="bg-ink text-bone">
                  <Eyebrow className="text-bone/50">{modelStatus?.model_version ?? 'DermaScan Backend'}</Eyebrow>
                  <h3 className="mt-2 font-serif text-4xl">Processing scan…</h3>
                  <div className="mt-5 h-1 overflow-hidden rounded-full bg-bone/10">
                    <motion.div className="h-full bg-clay" animate={{ width: `${(stageIndex / STAGES.length) * 100}%` }} transition={{ duration: 0.4 }} />
                  </div>
                  <ul className="mt-6 space-y-3">
                    {STAGES.map((s, i) => (
                      <li key={s} className={cx('flex items-center gap-3 text-sm transition-colors duration-300', i < stageIndex ? 'text-bone' : i === stageIndex ? 'text-bone' : 'text-bone/35')}>
                        {i < stageIndex ? (
                          <CheckCircle2 className="size-4 text-clay" />
                        ) : i === stageIndex ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <span className="size-4 rounded-full border border-bone/25" />
                        )}
                        {s}
                      </li>
                    ))}
                  </ul>
                </Card>
              </motion.div>
            )}

            {phase === 'model_unconfigured' && (
              <motion.div key="unconfigured" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}>
                <Card className="border-amber/40 bg-paper">
                  <div className="flex items-center gap-2 text-amber">
                    <AlertTriangle className="size-5" />
                    <Eyebrow className="text-amber">Analysis model not configured</Eyebrow>
                  </div>
                  <h3 className="mt-2 font-serif text-3xl">Quality passed — ML checkpoint missing</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{unconfiguredMsg}</p>
                  <div className="mt-4 rounded-xl border border-line bg-bone p-3.5 font-mono text-xs text-ink-2">
                    <div>1. Prepare a verified facial skin dataset (see ml/README.md)</div>
                    <div>2. Train & evaluate via ml/training/train.py</div>
                    <div>3. Save checkpoint to ml/checkpoints/dermascan_classifier.pt</div>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button variant="primary" onClick={() => navigate('/recommendations')}>
                      View profile recommendations
                    </Button>
                    <Button variant="outline" onClick={reset} icon={<RefreshCw className="size-4" />}>
                      Try another image
                    </Button>
                  </div>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </>
  )
}
