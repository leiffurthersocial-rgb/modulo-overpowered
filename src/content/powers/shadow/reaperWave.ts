import type { PowerInput } from '../../../powers/schema';

/**
 * A scythe of darkness flies out and reaps the whole line. Dread is what it feeds on: anyone
 * already in dread takes more than double and is hurled away (Night Snare sets that up).
 */
export default {
  id: 'reaper_wave',
  name: 'Reaper Wave',
  description: 'Send a scythe of darkness flying through up to 12 targets. Anyone already in dread takes more than double damage and is hurled away.',
  category: 'shadow',
  order: 3,
  input: 'tap',
  energyCost: 20,
  cooldown: 2.5,
  castTime: 0.12,
  recovery: 0.2,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 34, radius: 1.7, lifetime: 0.75, pierce: 12, shape: 'crescent' }],
      feedback: { anim: 'hook', shake: 0.25, fovKick: 4, vfx: { id: 'shadow_burst', at: 'hand', scale: 0.6 }, sfx: 'scythe', rumble: { strong: 0.3, weak: 0.5, duration: 0.12 } },
    },
    {
      on: 'impact',
      effects: [
        { type: 'area_effect', origin: 'impact', single: true, radius: 3, falloff: 'none', requiresStatus: 'dread', consumesStatus: true, pushFrom: 'caster', force: 26, upward: 9, spin: 10, damage: 30 },
        { type: 'area_effect', origin: 'impact', single: true, radius: 3, falloff: 'none', pushFrom: 'caster', force: 5, upward: 3, damage: 22, applies: { status: 'dread', magnitude: 1, duration: 3 } },
      ],
      feedback: { shake: 0.16, hitStop: 0.03, vfx: { id: 'shadow_burst', at: 'impact', scale: 0.7 }, sfx: 'hit' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'cleave', anim: 'none', stats: { damage: '22, 52 with dread', range: '25 m' } },
} satisfies PowerInput;
