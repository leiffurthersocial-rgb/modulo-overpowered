import type { PowerInput } from '../../../powers/schema';

/** One of the three walls, each wider and faster than the last. */
const wave = (n: number) => ({
  on: 'activate' as const,
  delay: n * 0.55,
  effects: [
    {
      type: 'zone' as const,
      origin: 'self' as const,
      radius: 2,
      width: 16 + n * 4,
      travel: 17 + n * 2,
      duration: 2,
      tickInterval: 0.1,
      force: 5 + n,
      upward: 1.1,
      damage: 5,
      stun: 0.4,
      applies: { status: 'wet' as const, magnitude: 1, duration: 8 },
      style: 'wave' as const,
    },
  ],
  feedback: { anim: 'shove', shake: 0.45 + n * 0.15, sfx: 'wave_roll' as const, rumble: { strong: 0.6, weak: 0.6, duration: 0.5 } },
});
/** Ultimate: the sea comes in. Three walls of water, each bigger, then the street stays under. */
export default {
  id: 'tsunami',
  name: 'Tsunami',
  description: 'Bring in the sea: three walls of water, up to 24 m wide, roll away from you one after another and take everything with them. The street around you stays flooded for 10 s.',
  category: 'water',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.35,
  recovery: 0.4,
  stages: [
    { on: 'windup', feedback: { anim: 'cast_enter', sfx: 'force_windup', vfx: { id: 'water_splash', at: 'self', scale: 2 }, grade: { tint: '#cfe2ff', dark: 0.12, desat: 0.1, duration: 3.4, fadeIn: 0.3, fadeOut: 1.2 } } },
    {
      on: 'activate',
      effects: [
        { type: 'time_scale', scale: 0.4, duration: 0.5 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 2.5 },
        { type: 'zone', origin: 'self', radius: 12, duration: 10, tickInterval: 0.5, damage: 0, applies: { status: 'wet', magnitude: 1, duration: 2 }, style: 'flood' },
      ],
      feedback: { flash: 0.15, decal: { id: 'wet', at: 'self', radius: 13, life: 10 } },
    },
    wave(0),
    wave(1),
    wave(2),
  ],
  maxDuration: 3.4,
  presentation: { icon: 'cat_water', anim: 'none', stats: { damage: '3 waves, 50/s each', reach: '40 m', flood: '10 s' } },
} satisfies PowerInput;
