import type { PowerInput } from '../../../powers/schema';

/** Tap: a clot of darkness that hunts. It bends toward whoever is in front of you. */
export default {
  id: 'shadow_bolt',
  name: 'Shadow Bolt',
  description: 'Release a clot of darkness that hunts down the nearest target in front of you, curving around to reach it, and fills everything nearby with dread.',
  category: 'shadow',
  order: 1,
  input: 'tap',
  energyCost: 10,
  cooldown: 0.4,
  castTime: 0.06,
  recovery: 0.1,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 30, radius: 0.3, lifetime: 2.2, homing: 190, shape: 'void' }],
      feedback: { anim: 'cast', shake: 0.06, vfx: { id: 'shadow_burst', at: 'hand', scale: 0.3 }, sfx: 'shadow_cast' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 2.6, force: 9, upward: 3, damage: 22, applies: { status: 'dread', magnitude: 1, duration: 3 } }],
      feedback: { shake: 0.2, hitStop: 0.04, vfx: { id: 'shadow_burst', at: 'impact', scale: 1.2 }, sfx: 'implosion' },
    },
  ],
  maxDuration: 2.5,
  presentation: { icon: 'dread', anim: 'cast', stats: { damage: '22 + dread', homing: 'Yes' } },
} satisfies PowerInput;
