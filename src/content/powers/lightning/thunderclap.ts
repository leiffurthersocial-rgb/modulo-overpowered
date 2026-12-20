import type { PowerInput } from '../../../powers/schema';

/** Clap your hands: a ring of lightning bursts out, stunning and shoving everything close. */
export default {
  id: 'thunderclap',
  name: 'Thunderclap',
  description: 'Clap and release a ring of lightning that stuns everything around you.',
  category: 'lightning',
  order: 6,
  input: 'tap',
  energyCost: 22,
  cooldown: 5,
  castTime: 0.15,
  recovery: 0.2,
  stages: [
    { on: 'windup', feedback: { vfx: { id: 'charge', at: 'hand', scale: 0.8 }, sfx: 'lightning_charge' } },
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'self', radius: 7, force: 11, upward: 3, damage: 16, stun: 1.2, falloff: 'none', applies: { status: 'shocked', duration: 2 } },
      ],
      feedback: {
        anim: 'shove',
        shake: 0.45,
        hitStop: 0.06,
        vfx: { id: 'spark_burst', at: 'self', scale: 2.5 },
        decal: { id: 'char', at: 'self', radius: 4, life: 6 },
        light: { at: 'self', intensity: 70, radius: 12, duration: 0.25 },
        flash: 0.2,
        sfx: 'thunder',
        rumble: { strong: 0.6, weak: 0.6, duration: 0.25 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'tesla_coil', anim: 'push', stats: { damage: '16 + stun', radius: '7 m' } },
} satisfies PowerInput;
