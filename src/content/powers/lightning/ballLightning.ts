import type { PowerInput } from '../../../powers/schema';

/** Tap: a slow orb of lightning that bursts into a crackling field, shocking everything inside. */
export default {
  id: 'ball_lightning',
  name: 'Ball Lightning',
  description: 'Launch a slow orb that bursts into a crackling field, shocking anything that stays inside.',
  category: 'lightning',
  order: 3,
  input: 'tap',
  energyCost: 18,
  cooldown: 2.5,
  castTime: 0.12,
  recovery: 0.15,
  stages: [
    { on: 'windup', feedback: { vfx: { id: 'charge', at: 'hand', scale: 0.6 }, sfx: 'lightning_charge' } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 15, radius: 0.5, gravity: 0, lifetime: 3, shape: 'orb' }],
      feedback: { shake: 0.08, vfx: { id: 'spark_burst', at: 'hand', scale: 0.4 }, sfx: 'ball_lightning' },
    },
    {
      on: 'impact',
      effects: [
        { type: 'area_effect', origin: 'impact', radius: 3.5, force: 6, upward: 3, damage: 12, applies: { status: 'shocked', duration: 1 } },
        { type: 'zone', origin: 'impact', radius: 4.5, duration: 3.5, tickInterval: 0.35, damage: 4, stun: 0.2, force: 1.5, upward: 1, style: 'static_field', applies: { status: 'shocked', magnitude: 0.8, duration: 0.8 } },
      ],
      feedback: {
        shake: 0.25,
        hitStop: 0.04,
        vfx: { id: 'spark_burst', at: 'impact', scale: 1.3 },
        decal: { id: 'char', at: 'impact', radius: 2.5 },
        light: { at: 'impact', intensity: 45, radius: 10, duration: 0.4 },
        flash: 0.08,
        sfx: 'lightning_impact',
      },
    },
  ],
  maxDuration: 4,
  presentation: { icon: 'ball_lightning', anim: 'cast', stats: { damage: '12 + 4/tick' } },
} satisfies PowerInput;
