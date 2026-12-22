import type { PowerInput } from '../../../powers/schema';

/** A rising uppercut: whatever is in front of you goes straight up, and so do you, a little. */
export default {
  id: 'skyward_uppercut',
  name: 'Skyward Uppercut',
  description: 'Uppercut everything in front of you into the sky and go up with it. Time slows at the top, so hit them again before they fall.',
  category: 'kinetic',
  order: 3,
  input: 'tap',
  energyCost: 18,
  cooldown: 2.5,
  castTime: 0.1,
  recovery: 0.2,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 70, radius: 4.5, force: 2, upward: 14, damage: 24, spin: 4, falloff: 'none', applies: { status: 'weightless', magnitude: 1, duration: 1.6 } },
        { type: 'impulse', direction: [0, 1, 0.12], strength: 15, mode: 'set' },
      ],
      feedback: {
        anim: 'hook',
        shake: 0.4,
        hitStop: 0.08,
        fovKick: -4,
        vfx: { id: 'impact_ripple', at: 'hand', scale: 1.2 },
        sfx: 'punch_heavy',
        rumble: { strong: 0.7, weak: 0.4, duration: 0.15 },
      },
    },
    // Connecting slows the moment you hang in the air together: time for one more hit.
    { on: 'hit', delay: 0.22, effects: [{ type: 'time_scale', scale: 0.4, duration: 0.6 }] },
  ],
  maxDuration: 1,
  presentation: { icon: 'uplift', anim: 'push', stats: { damage: '24', launch: '17 m/s up' } },
} satisfies PowerInput;
