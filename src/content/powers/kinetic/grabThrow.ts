import type { PowerInput } from '../../../powers/schema';

/** Tap: grab the prop/dummy in front of you; tap again to throw it where you aim. */
export default {
  id: 'grab_throw',
  name: 'Grab & Throw',
  description: 'Lift props, cargo blocks and dummies overhead. Tap again to hurl them where you aim.',
  category: 'kinetic',
  order: 1,
  input: 'tap',
  energyCost: 6,
  cooldown: 0.5,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'grab_throw', range: 4.5, coneDeg: 70, maxMass: 2000, holdOffset: [0, 2.08, 0.12], throwSpeed: 40 }],
    },
    {
      on: 'grab',
      feedback: { shake: 0.2, hitStop: 0.03, vfx: { id: 'dust', at: 'contact', scale: 0.8 }, sfx: 'grab', rumble: { strong: 0.3, weak: 0.2, duration: 0.1 } },
    },
    { on: 'throw', feedback: { anim: 'throw', shake: 0.25, fovKick: 4, sfx: 'throw' } },
    {
      on: 'impact',
      once: true,
      effects: [
        { type: 'area_effect', origin: 'impact', radius: 3.5, force: 9, upward: 3, damage: 45, applies: { status: 'staggered', duration: 0.8 } },
      ],
      feedback: {
        shake: 0.45,
        hitStop: 0.06,
        vfx: { id: 'impact_ripple', at: 'impact', scale: 1.2 },
        decal: { id: 'crack', at: 'impact', radius: 1.6 },
        sfx: 'impact_heavy',
        rumble: { strong: 0.7, weak: 0.4, duration: 0.2 },
      },
    },
  ],
  maxDuration: 4,
  presentation: { icon: 'grab', anim: 'throw', stats: { damage: '45 on impact' } },
} satisfies PowerInput;
