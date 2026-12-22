import type { PowerInput } from '../../../powers/schema';

/** Hold: a short-range flamethrower cone. Drains energy while held. */
export default {
  id: 'flame_stream',
  name: 'Flame Stream',
  description: 'Hold to pour out a cone of fire. Aim it at the ground in mid-air and ride it like a jet.',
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
        // Recoil: aim down in the air and the stream holds you up like a jet.
        { type: 'impulse', direction: 'recoil', strength: 3.2, mode: 'add', airOnly: true, maxSpeed: 6 },
      ],
      feedback: { vfx: { id: 'flame_cone', at: 'hand' }, shake: 0.04 },
    },
    { on: 'release', feedback: { sfx: 'fire_stream_end' } },
  ],
  maxDuration: 4,
  presentation: { icon: 'flame_stream', anim: 'channel', stats: { damage: '32/s + burn' } },
} satisfies PowerInput;
