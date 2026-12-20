import type { PowerInput } from '../../../powers/schema';

/** Aim and release: a blizzard settles on the spot, chilling everything until it freezes. */
export default {
  id: 'blizzard',
  name: 'Blizzard',
  description: 'Call a blizzard onto a spot. Anything caught inside slows, then freezes solid.',
  category: 'frost',
  order: 6,
  input: 'aim_release',
  energyCost: 28,
  cooldown: 8,
  recovery: 0.3,
  aim: { range: 30, radius: 6, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'zone', origin: 'target', radius: 6, duration: 4, tickInterval: 0.4, damage: 3, force: -1.5, applies: { status: 'chilled', magnitude: 0.5, duration: 1.5 }, style: 'frost_field' },
      ],
      feedback: { anim: 'cast', vfx: { id: 'frost_nova', at: 'target', scale: 6 }, decal: { id: 'frost', at: 'target', radius: 6, life: 8 }, sfx: 'frost_nova' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'frost_nova', anim: 'cast', stats: { damage: '3 / tick + freeze', duration: '4 s' } },
} satisfies PowerInput;
