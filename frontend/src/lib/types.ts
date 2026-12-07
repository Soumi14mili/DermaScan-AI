export type SkinType = 'oily' | 'dry' | 'combination' | 'normal' | 'sensitive'
export type SensitivityLevel = 'low' | 'moderate' | 'high'

export type ConcernKey =
  | 'acne'
  | 'pigmentation'
  | 'pores'
  | 'redness'
  | 'texture'
  | 'dryness'
  | 'darkCircles'

export type RegionKey = 'forehead' | 'leftCheek' | 'rightCheek' | 'nose' | 'chin' | 'underEyes'

export type Budget = 'low' | 'mid' | 'high'

export interface UserProfile {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  status: 'active' | 'suspended'
  createdAt: string
  ageRange: string
  age: number
  skinType: SkinType
  sensitivity: SensitivityLevel
  goals: ConcernKey[]
  budget: Budget
  allergies: string[]
  fragranceFree: boolean
  vegan: boolean
  notifications: boolean
  climate: 'humid' | 'dry' | 'temperate'
}

export type CheckStatus = 'pass' | 'warn' | 'fail'

export interface QualityCheck {
  key: string
  label: string
  status: CheckStatus
  value: string
  detail: string
}

export interface QualityReport {
  score: number
  passed: boolean
  faceDetected: boolean
  detector: string
  checks: QualityCheck[]
}

export interface RegionBox {
  x: number
  y: number
  w: number
  h: number
}

export interface RegionResult {
  key: RegionKey
  label: string
  box?: RegionBox
  scores: Partial<Record<ConcernKey, number>>
  health: number
  note: string
}

export interface DetectionBox {
  label: string
  confidence: number
  bbox: [number, number, number, number] // normalized x, y, w, h
}

export interface ScanRecord {
  id: string
  userId: string
  createdAt: string
  image: string | null
  imageRetained: boolean
  source: 'upload' | 'webcam'
  quality: QualityReport
  overall: number
  concerns: Record<ConcernKey, number>
  confidenceScores: Record<ConcernKey, number>
  confidence: number
  regions: RegionResult[]
  detections: DetectionBox[]
  modelVersion: string
  modelConfigured: boolean
  disclaimer: string
}

export interface ModelStatus {
  configured: boolean
  trained: boolean
  status: 'ready' | 'not_configured' | string
  model_version: string
  backbone: string
  supported_concerns: ConcernKey[]
  yolo_spot_detector_configured: boolean
  message: string
  evaluation_metrics?: Record<string, unknown> | null
}

export type ProductCategory =
  | 'cleanser'
  | 'toner'
  | 'serum'
  | 'exfoliant'
  | 'treatment'
  | 'moisturizer'
  | 'sunscreen'
  | 'eye'
  | 'mask'

export interface Product {
  id: string
  name: string
  brand: string
  category: ProductCategory
  imageUrl?: string | null
  tone: string
  size: string
  rating: number
  reviews: number
  targets: ConcernKey[]
  skinTypes: SkinType[]
  ingredients: string[]
  incompatibilities: string[]
  fragranceFree: boolean
  vegan: boolean
  price: number
  priceInr?: number | null
  origin?: 'india' | 'global'
  texture: string
  description: string
  usageInstructions: string
  sourceUrl: string
  verified: boolean
  active: boolean
}

export interface RecommendationItem {
  product: Product
  match: number
  reasons: string[]
  excluded?: string | null
}

export interface IngredientFallback {
  ingredientId: string
  name: string
  targets: ConcernKey[]
  reason: string
}

export interface HomeRemedy {
  id: string
  title: string
  targets: ConcernKey[]
  matchedConcerns: ConcernKey[]
  ingredients: string[]
  sensitivitySafe: 'high' | 'moderate' | 'low'
  preparation: string
  application: string
  frequency: string
  avoidWarning: string
}

export interface RecommendationBundle {
  scanId?: string | null
  recommendations: RecommendationItem[]
  ingredientFallbacks: IngredientFallback[]
  homeRemedies?: HomeRemedy[]
  remedyDisclaimer?: string
  note: string
}

export interface RoutineStep {
  id: string
  title: string
  category: ProductCategory
  product?: Product | null
  match?: number | null
  purpose: string
  instruction: string
  frequency: string
  safetyNote: string
  minutes: number
}

export interface RoutinePlan {
  id?: string
  scanId?: string | null
  am: RoutineStep[]
  pm: RoutineStep[]
  weekly: RoutineStep[]
  conflictsSeparated: string[]
  patchTestGuidance: string
}

export interface IngredientInfo {
  id: string
  name: string
  aka?: string
  type: string
  benefits: string[]
  targets: ConcernKey[]
  goodFor: SkinType[]
  caution?: string
  comedogenic: number
  irritation: 'low' | 'medium' | 'high'
  pregnancySafe: boolean
  bestTime: 'AM' | 'PM' | 'AM/PM'
  description: string
  avoidWith?: string[]
}
