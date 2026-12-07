import type { ConcernKey, RegionKey, SensitivityLevel, SkinType } from '@/lib/types'

export const CONCERNS: Record<ConcernKey, { label: string; short: string; description: string }> = {
  acne: {
    label: 'Acne-like Spots',
    short: 'Acne',
    description: 'Visible papule, pustule, or comedone-like surface blemishes.',
  },
  pigmentation: {
    label: 'Pigmentation & Dark Spots',
    short: 'Pigment',
    description: 'Visible uneven tone, sun-spot patterns, and post-blemish marks.',
  },
  pores: {
    label: 'Enlarged-looking Pores',
    short: 'Pores',
    description: 'Visible follicle openings, commonly concentrated along the T-zone.',
  },
  redness: {
    label: 'Visible Redness',
    short: 'Redness',
    description: 'Localized or diffuse visible redness, often linked with reactive skin.',
  },
  texture: {
    label: 'Uneven Skin Texture',
    short: 'Texture',
    description: 'Surface roughness, bumps, and micro-relief irregularities.',
  },
  dryness: {
    label: 'Dryness Indicators',
    short: 'Dryness',
    description: 'Visible flaking or dull surface indicators (not clinical hydration).',
  },
  darkCircles: {
    label: 'Under-eye Darkness',
    short: 'Circles',
    description: 'Visible periorbital shadowing caused by pigment, vasculature, or shadow.',
  },
}

export const CONCERN_KEYS = Object.keys(CONCERNS) as ConcernKey[]

export const REGIONS: Record<RegionKey, { label: string; box: [number, number, number, number] }> = {
  forehead: { label: 'Forehead', box: [0.34, 0.18, 0.32, 0.11] },
  underEyes: { label: 'Under-eye', box: [0.32, 0.385, 0.36, 0.05] },
  nose: { label: 'Nose / T-zone', box: [0.45, 0.37, 0.1, 0.15] },
  leftCheek: { label: 'Left cheek', box: [0.27, 0.45, 0.15, 0.11] },
  rightCheek: { label: 'Right cheek', box: [0.58, 0.45, 0.15, 0.11] },
  chin: { label: 'Chin & jaw', box: [0.41, 0.585, 0.18, 0.07] },
}

export const REGION_KEYS = Object.keys(REGIONS) as RegionKey[]

export const SKIN_TYPES: Record<SkinType, { label: string; description: string }> = {
  oily: { label: 'Oily', description: 'Self-reported shine across T-zone and cheeks.' },
  dry: { label: 'Dry', description: 'Self-reported tightness, dullness, or dry patches.' },
  combination: { label: 'Combination', description: 'Self-reported oily T-zone with normal or dry cheeks.' },
  normal: { label: 'Normal', description: 'Balanced feel with minimal reactivity.' },
  sensitive: { label: 'Sensitive', description: 'Easily flushed or reactive to active ingredients.' },
}

export const SENSITIVITY_LEVELS: Record<SensitivityLevel, string> = {
  low: 'Low sensitivity',
  moderate: 'Moderate sensitivity',
  high: 'High sensitivity',
}

export const AGE_RANGES = ['18-24', '25-34', '35-44', '45-54', '55+']

export function severityLabel(v: number) {
  if (v < 25) return 'Minimal'
  if (v < 45) return 'Mild'
  if (v < 65) return 'Moderate'
  return 'Pronounced'
}

export function severityTone(v: number) {
  if (v < 25) return 'sage'
  if (v < 45) return 'amber'
  return 'clay'
}
