// SPDX-License-Identifier: AGPL-3.0-only
// VFX asset'inin adından / açıklamasından Niagara davranışı, flipbook hareketi ve karışım kipi
import type { VfxBehavior } from './types'
import { L } from './i18n'

export type VfxMotion = 'grow_fade' | 'rise_fade' | 'flicker' | 'pulse' | 'spin' | 'dissolve' | 'none'

export interface VfxProfile {
  behavior: VfxBehavior
  motion: VfxMotion
  blend: 'additive' | 'translucent'
}

/** Sıra önemli: "ateş patlaması" patlama, "büyü çemberi" çember sayılır */
const RULES: [RegExp, VfxProfile][] = [
  [/\b(rain|snow|drizzle)|yağmur|yagmur|kar yağ|kar tane|sulu sepken/i, { behavior: 'weather', motion: 'none', blend: 'translucent' }],
  [/explo|patla|blast|impact|çarpma|carpma|\bhit\b|vuruş|vurus|burst|şok dalga|shockwave/i, { behavior: 'burst', motion: 'grow_fade', blend: 'additive' }],
  [/spark|kıvılcım|kivilcim|(?<!\p{L})embers?(?!\p{L})|(?<!\p{L})köz(?!\p{L})/iu, { behavior: 'sparks', motion: 'grow_fade', blend: 'additive' }],
  [/blood|\bkan\b|splash|sıçra|sicra|spray|fışkır|fiskir/i, { behavior: 'directional', motion: 'grow_fade', blend: 'translucent' }],
  [/smoke|duman|steam|buhar|puff/i, { behavior: 'burst', motion: 'grow_fade', blend: 'translucent' }],
  [/fire|ateş|ates|alev|flame|torch|meşale|mesale|campfire|kamp ateşi|candle|mum\b/i, { behavior: 'loop', motion: 'flicker', blend: 'additive' }],
  [/circle|rune|sigil|çember|cember|rün|run\b|mühür|muhur/i, { behavior: 'loop', motion: 'spin', blend: 'additive' }],
  [/aura|portal|glow|ışıltı|isilti|parıltı|parilti|energy|enerji|shield|kalkan|halo/i, { behavior: 'loop', motion: 'pulse', blend: 'additive' }],
  [/vanish|disappear|dissolve|teleport|ışınlan|isinlan|kaybol|yok ol/i, { behavior: 'burst', motion: 'dissolve', blend: 'additive' }],
  [/dust|toz|motes|pollen|polen|fog|\bsis\b|mist|pus\b|ash|kül|kul\b/i, { behavior: 'ambient', motion: 'pulse', blend: 'translucent' }],
  [/magic|büyü|buyu|spell|heal|iyileş|iyiles/i, { behavior: 'burst', motion: 'rise_fade', blend: 'additive' }],
  [/water|\bsu\b|bubble|kabarcık|kabarcik|debris|enkaz|leaf|yaprak/i, { behavior: 'burst', motion: 'grow_fade', blend: 'translucent' }]
]

const DEFAULT: VfxProfile = { behavior: 'burst', motion: 'grow_fade', blend: 'additive' }

export function vfxProfile(text: string): VfxProfile {
  for (const [re, p] of RULES) if (re.test(text)) return { ...p }
  return { ...DEFAULT }
}

export const BEHAVIOR_LABEL: Record<VfxBehavior, string> = {
  loop: L('yerinde döngü', 'looping in place', '原地循环'),
  burst: L('tek patlama', 'single burst', '单次爆发'),
  sparks: L('kıvılcım saçılması', 'spark spray', '火花喷射'),
  ambient: L('havada asılı', 'floating', '悬浮'),
  weather: L('hava durumu', 'weather', '天气'),
  directional: L('yönlü fışkırma', 'directional spurt', '定向喷射')
}

/** Niagara emitter şablonları (UE 5.x motor içeriği) */
export const NIAGARA_TEMPLATE: Record<VfxBehavior, string> = {
  loop: '/Niagara/DefaultAssets/Templates/Emitters/SingleLoopingParticle.SingleLoopingParticle',
  burst: '/Niagara/DefaultAssets/Templates/Emitters/SimpleSpriteBurst.SimpleSpriteBurst',
  sparks: '/Niagara/DefaultAssets/Templates/Emitters/OmnidirectionalBurst.OmnidirectionalBurst',
  ambient: '/Niagara/DefaultAssets/Templates/Emitters/HangingParticulates.HangingParticulates',
  weather: '/Niagara/DefaultAssets/Templates/Emitters/RecycleParticlesInView.RecycleParticlesInView',
  directional: '/Niagara/DefaultAssets/Templates/Emitters/DirectionalBurst.DirectionalBurst'
}

export const isLooping = (b: VfxBehavior) => b === 'loop' || b === 'ambient' || b === 'weather'
