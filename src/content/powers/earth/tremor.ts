import type { PowerInput } from '../../../powers/schema';

const quake = (delay: number, scale: number) => ({
  on: 'activate' as const,
  delay,
  feedback: { shake: 0.3, vfx: { id: 'earth_burst' as const, at: 'self' as const, scale }, rumble: { strong: 0.6, weak: 0.4, duration: 0.2 } },
});

/** Stomp three times: the ground bucks under everyone around you. */
export default {
  id: 'tremor',
  name: 'Tremor',
  description: 'Stomp the ground into an earthquake. Everything around you bounces, stumbles and falls over.',
  category: 'earth',
  order: 3,
  input: 'tap',
  energyCost: 26,
  cooldown: 7,
  castTime: 0.15,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'self', radius: 10, duration: 2, tickInterval: 0.5, force: 3, upward: 6, damage: 6, stun: 0.4, applies: { status: 'staggered', duration: 1 }, style: 'none' }],
      feedback: { anim: 'stomp', shake: 0.5, hitStop: 0.06, vfx: { id: 'shockwave', at: 'self', scale: 10 }, decal: { id: 'crack', at: 'self', radius: 4, life: 8 }, sfx: 'slam' },
    },
    quake(0.5, 1.5),
    quake(1, 1.8),
    quake(1.5, 2.2),
  ],
  maxDuration: 2,
  presentation: { icon: 'slam', anim: 'push', stats: { damage: '6 / tick', radius: '10 m' } },
} satisfies PowerInput;
