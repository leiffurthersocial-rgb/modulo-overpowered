import type { PowerInput } from '../../../powers/schema';

/**
 * Movement: melt into shadow. For 2.5 s you pass through walls, props and enemies, can't be hurt
 * and walk on air at the height you started; when you re-emerge, everything around you is
 * filled with dread. Walk straight through a building and come out of its far wall.
 */
export default {
  id: 'shadow_form',
  name: 'Shadow Form',
  description: 'Become a shadow for 2.5 s: walk through walls, props and enemies untouchable. Re-emerging fills everything nearby with dread.',
  category: 'shadow',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 18,
  cooldown: 5,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'status_effect', target: 'self', status: 'phased', duration: 2.5 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 2.6 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 2.5 },
      ],
      feedback: { anim: 'dash', shake: 0.15, fovKick: 6, vfx: { id: 'shadow_burst', at: 'self', scale: 1.2 }, sfx: 'zero_g' },
    },
    {
      on: 'activate',
      delay: 2.5,
      effects: [{ type: 'area_effect', origin: 'self', radius: 5, force: 10, upward: 4, damage: 14, applies: { status: 'dread', magnitude: 1, duration: 3 } }],
      feedback: { shake: 0.35, hitStop: 0.05, vfx: { id: 'shadow_burst', at: 'self', scale: 2 }, sfx: 'implosion' },
    },
  ],
  maxDuration: 2.7,
  presentation: { icon: 'cat_shadow', anim: 'none', trail: { shape: 'force', radius: 0.5 }, stats: { duration: '2.5 s' } },
} satisfies PowerInput;
