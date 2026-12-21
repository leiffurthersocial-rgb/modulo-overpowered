import type { PowerInput } from '../../../powers/schema';

/** Hold: a freezing beam that chills, then freezes, whatever it stays on. */
export default {
  id: 'cryo_beam',
  name: 'Cryo Beam',
  description: 'Hold to pour a freezing beam. Whatever stays in it is chilled, then frozen solid.',
  category: 'frost',
  order: 5,
  input: 'hold_channel',
  energyCost: 4,
  drainPerSecond: 22,
  cooldown: 0.8,
  channel: { tickInterval: 0.1, maxDuration: 3 },
  recovery: 0.15,
  stages: [
    { on: 'activate', feedback: { sfx: 'frost_cast', anim: 'cast_enter' } },
    {
      on: 'tick',
      effects: [{ type: 'beam', range: 22, style: 'frost', width: 0.16, damage: 2.2, applies: { status: 'chilled', magnitude: 0.14, duration: 3 } }],
      feedback: { shake: 0.04 },
    },
    { on: 'impact', feedback: { decal: { id: 'frost', at: 'impact', radius: 0.6 } } },
    { on: 'release', feedback: { vfx: { id: 'ice_muzzle', at: 'hand', scale: 0.6 } } },
  ],
  maxDuration: 3.5,
  presentation: { icon: 'cryo_beam', anim: 'channel', stats: { damage: '22/s + chill → freeze', range: '22 m' } },
} satisfies PowerInput;
