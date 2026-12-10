import { createPref } from '@/lib/devicePref';
export const EFFECT_LEVELS = ['off','subtle','full'] as const;
export type EffectLevel = typeof EFFECT_LEVELS[number];
const accepts = (raw: string): raw is EffectLevel => EFFECT_LEVELS.some(level => level === raw);
export const roadEffectPref = createPref<EffectLevel>('survivor616.road-effects.v1','full',accepts);
export const touchEffectPref = createPref<EffectLevel>('survivor616.touch-effects.v1','full',accepts);
export const effectStrength = (level: EffectLevel): number => level === 'off' ? 0 : level === 'subtle' ? .4 : 1;
