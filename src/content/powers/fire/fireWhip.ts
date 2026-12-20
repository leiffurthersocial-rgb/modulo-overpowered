import type { PowerInput } from '../../../powers/schema';

/** Tap: crack a whip of flame at the crosshair; it yanks what it hits toward you, burning. */
export default {
  id: 'fire_whip',
  name: 'Fire Whip',
  description: 'Crack a whip of flame up to 14 m. It sets the target alight and yanks it toward you.',
  category: 'fire',
  order: 7,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.2,
  castTime: 0.08,
  recovery: 0.15,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'beam', range: 14, style: 'flame', width: 0.22, damage: 16, applies: { status: 'burning', magnitude: 1, duration: 3 } }],
      feedback: { anim: 'cross', shake: 0.12, vfx: { id: 'fire_muzzle', at: 'hand' }, sfx: 'fire_cast' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 1.8, force: -16, upward: 5, damage: 0, pushFrom: 'caster', falloff: 'none' }],
      feedback: { shake: 0.2, hitStop: 0.05, vfx: { id: 'fire_burst', at: 'impact', scale: 0.5 }, sfx: 'fire_impact' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'flame_stream', anim: 'cast', stats: { damage: '16 + burning', range: '14 m' } },
} satisfies PowerInput;
