import type { PowerInput } from '../../../powers/schema';

/** Tap: a fast bolt of darkness that bursts into ink and leaves the target in dread. */
export default {
  id: 'shadow_bolt',
  name: 'Shadow Bolt',
  description: 'Hurl a bolt of darkness. It bursts into ink and fills everything nearby with dread.',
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
      effects: [{ type: 'projectile', speed: 40, radius: 0.28, gravity: 0, lifetime: 2 }],
      feedback: { anim: 'cast', shake: 0.06, vfx: { id: 'shadow_burst', at: 'hand', scale: 0.3 }, sfx: 'gravity_windup' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 2.6, force: 9, upward: 3, damage: 18, applies: { status: 'dread', magnitude: 1, duration: 3 } }],
      feedback: { shake: 0.2, hitStop: 0.04, vfx: { id: 'shadow_burst', at: 'impact', scale: 1.2 }, sfx: 'implosion' },
    },
  ],
  maxDuration: 2.2,
  presentation: { icon: 'dread', anim: 'cast', trail: { shape: 'force', radius: 0.4 }, stats: { damage: '18 + dread', radius: '2.6 m' } },
} satisfies PowerInput;
