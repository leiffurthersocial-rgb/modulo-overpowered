import type { PowerInput } from '../../../powers/schema';

/** Leap, hang at the apex, then slam down: a radial shockwave launches everything nearby. */
export default {
  id: 'ground_slam',
  name: 'Ground Slam',
  description: 'Leap and slam down, sending a shockwave that launches everything nearby.',
  category: 'kinetic',
  order: 2,
  input: 'tap',
  energyCost: 25,
  cooldown: 2.2,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.3], strength: 15, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'slamming', duration: 4 },
      ],
      feedback: { anim: 'leap', shake: 0.15, vfx: { id: 'dust', at: 'self' }, sfx: 'leap' },
    },
    {
      on: 'apex',
      once: true,
      effects: [{ type: 'impulse', direction: 'down', strength: 48, mode: 'set' }],
      feedback: { fovKick: 10, sfx: 'dive' },
    },
    {
      on: 'land',
      once: true,
      effects: [
        { type: 'area_effect', origin: 'self', radius: 13, force: 18, upward: 9, damage: 40, spin: 6, applies: { status: 'staggered', duration: 1.5 } },
      ],
      feedback: {
        anim: 'land_heavy',
        shake: 0.85,
        hitStop: 0.09,
        fovKick: -6,
        vfx: { id: 'shockwave', at: 'self', scale: 13 },
        decal: { id: 'crack', at: 'self', radius: 4.5, life: 10 },
        flash: 0.2,
        blur: 0.35,
        sfx: 'slam',
        rumble: { strong: 1, weak: 0.8, duration: 0.4 },
      },
    },
  ],
  endOn: ['land'],
  maxDuration: 5,
  presentation: { icon: 'slam', anim: 'none', stats: { damage: '40', radius: '13 m' } },
} satisfies PowerInput;
