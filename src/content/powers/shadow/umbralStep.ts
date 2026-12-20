import type { PowerInput } from '../../../powers/schema';

/** Dash: melt into your shadow and re-emerge ahead; everything you passed through is left in dread. */
export default {
  id: 'umbral_step',
  name: 'Umbral Step',
  description: 'Sink into the shadows and re-emerge 12 m away. Anything you pass through is left in dread.',
  category: 'shadow',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 0.9,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'teleport', direction: 'move', distance: 12, pathRadius: 1.5, exitSpeed: 8, force: 6, upward: 2, style: 'force', width: 0.5, damage: 10, applies: { status: 'dread', magnitude: 1, duration: 2.5 } },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.25 },
      ],
      feedback: { anim: 'dash', shake: 0.12, fovKick: 10, blur: 0.4, vfx: { id: 'shadow_burst', at: 'self', scale: 0.7 }, sfx: 'zero_g' },
    },
    { on: 'impact', feedback: { vfx: { id: 'shadow_burst', at: 'impact', scale: 0.9 } } },
    { on: 'hit', feedback: { shake: 0.2, hitStop: 0.04, sfx: 'implosion' } },
  ],
  maxDuration: 0.4,
  presentation: { icon: 'cat_shadow', anim: 'none', stats: { damage: '10 + dread', range: '12 m' } },
} satisfies PowerInput;
