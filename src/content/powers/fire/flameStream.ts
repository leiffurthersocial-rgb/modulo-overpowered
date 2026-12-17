import type { PowerInput } from '../../../powers/schema';

/** Hold: a short-range flamethrower cone. Drains energy while held. */
export default {
  id: 'flame_stream',
  name: 'Flame Stream',
  description: 'Hold to pour a cone of fire. Drains energy while channeling.',
  category: 'fire',
  order: 2,
  input: 'hold_channel',
  energyCost: 4,
  drainPerSecond: 20,
  cooldown: 0.6,
  channel: { tickInterval: 0.1, maxDuration: 3.5 },
  recovery: 0.15,
  stages: [
    { on: 'activate', feedback: { sfx: 'fire_stream', anim: 'cast_enter' } },
    {
      on: 'tick',
      effects: [
        {
          type: 'area_effect',
          origin: 'hand',
          shape: 'cone',
          coneDeg: 34,
          radius: 10,
          force: 1.6,
          upward: 0.3,
          spin: 0,
          damage: 3.2,
          applies: { status: 'burning', magnitude: 0.25, duration: 3 },
        },
      ],
      feedback: { vfx: { id: 'flame_cone', at: 'hand' }, shake: 0.04 },
    },
    { on: 'release', feedback: { sfx: 'fire_stream_end' } },
  ],
  maxDuration: 4,
  presentation: { icon: 'flame_stream', anim: 'channel', stats: { damage: '32/s + burn' } },
} satisfies PowerInput;
