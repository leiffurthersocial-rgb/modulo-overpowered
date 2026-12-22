import type { PowerInput } from '../../../powers/schema';

/** Hold: a high-pressure jet that hoses enemies back and leaves them soaked. */
export default {
  id: 'water_jet',
  name: 'Water Jet',
  description: 'Hold to blast a pressure jet that drives enemies back and drenches them. Jump, aim it down, and it lifts you like a jetpack.',
  category: 'water',
  order: 1,
  input: 'hold_channel',
  energyCost: 4,
  drainPerSecond: 16,
  cooldown: 0.5,
  channel: { tickInterval: 0.1, maxDuration: 4 },
  recovery: 0.15,
  stages: [
    { on: 'activate', feedback: { anim: 'cast_enter', sfx: 'frost_cast' } },
    {
      on: 'tick',
      effects: [{ type: 'area_effect', origin: 'hand', shape: 'cone', coneDeg: 16, radius: 15, force: 4.5, upward: 0.6, spin: 0, damage: 2, applies: { status: 'wet', magnitude: 1, duration: 6 } }, { type: 'impulse', direction: 'recoil', strength: 4, mode: 'add', airOnly: true, maxSpeed: 11 }],
      feedback: { vfx: { id: 'water_stream', at: 'hand' }, shake: 0.03 },
    },
  ],
  maxDuration: 4.5,
  presentation: { icon: 'drop', anim: 'channel', stats: { damage: '20/s + wet', range: '15 m' } },
} satisfies PowerInput;
