import type { PowerInput } from '../../../powers/schema';

/** Dash: melt into your shadow and re-emerge ahead; everything you passed through is left in dread. */
export default {
  id: 'umbral_step',
  name: 'Umbral Step',
  description: 'Sink into the shadows and re-emerge up to 18 m away where you look, straight through walls. Anything you pass through is filled with deep dread.',
  category: 'shadow',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.5,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'teleport', direction: 'aim', distance: 18, throughWalls: true, pathRadius: 1.5, exitSpeed: 6, force: 3, upward: 1, style: 'force', width: 0.5, damage: 0, applies: { status: 'dread', magnitude: 2, duration: 3 } },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.15 },
      ],
      feedback: { anim: 'dash', shake: 0.12, fovKick: 10, blur: 0.4, vfx: { id: 'shadow_burst', at: 'self', scale: 0.7 }, sfx: 'zero_g' },
    },
    { on: 'impact', feedback: { vfx: { id: 'shadow_burst', at: 'impact', scale: 0.9 } } },
    { on: 'hit', feedback: { shake: 0.2, hitStop: 0.04, sfx: 'implosion' } },
  ],
  maxDuration: 0.4,
  presentation: { icon: 'cat_shadow', anim: 'none', trail: { shape: 'void', radius: 0.4 }, stats: { damage: 'deep dread', range: '18 m' } },
} satisfies PowerInput;
