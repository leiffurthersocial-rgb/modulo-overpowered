import type { PowerInput } from '../../../powers/schema';

/**
 * Aim and release: suck the air out of a spot for a second, dragging everything into a
 * tight knot, then the pressure snaps back and blows the knot apart.
 */
export default {
  id: 'pressure_drop',
  name: 'Pressure Drop',
  description: 'Rip the air out of a spot: everything nearby is sucked into a knot, then the pressure snaps back and blasts it apart.',
  category: 'air',
  order: 5,
  input: 'aim_release',
  energyCost: 24,
  cooldown: 6,
  recovery: 0.25,
  aim: { range: 30, radius: 7, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 9, duration: 1.1, tickInterval: 0.15, force: -11, damage: 0, applies: { status: 'staggered', duration: 0.4 }, style: 'none' }],
      feedback: { anim: 'cast', shake: 0.15, vfx: { id: 'wind_gust', at: 'target', scale: 2.5 }, sfx: 'implosion' },
    },
    {
      on: 'activate',
      delay: 1.1,
      effects: [{ type: 'area_effect', origin: 'target', radius: 7, force: 30, upward: 10, damage: 22, spin: 8, applies: { status: 'staggered', duration: 1.2 } }],
      feedback: { shake: 0.55, hitStop: 0.08, flash: 0.08, vfx: { id: 'wind_gust', at: 'target', scale: 3.5 }, sfx: 'slam', rumble: { strong: 0.7, weak: 0.5, duration: 0.25 } },
    },
  ],
  maxDuration: 1.4,
  presentation: { icon: 'pressure_drop', anim: 'cast', stats: { damage: '22', radius: '9 m pull, 7 m blast' } },
} satisfies PowerInput;
