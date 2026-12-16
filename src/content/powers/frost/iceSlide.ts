import type { PowerInput } from '../../../powers/schema';

/** Movement: a fast ground slide on a trail of ice that chills and bowls targets over. */
export default {
  id: 'ice_slide',
  name: 'Ice Slide',
  description: 'Slide across the ground on a sheet of ice, chilling and knocking aside anything in your path.',
  category: 'frost',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.2,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 26, mode: 'set', sustain: 0.42, gravity: true, contactRadius: 1.4 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.42 },
      ],
      feedback: { shake: 0.1, fovKick: 8, blur: 0.35, vfx: { id: 'ice_muzzle', at: 'self', scale: 1.2 }, decal: { id: 'frost', at: 'self', radius: 1.6, life: 6 }, sfx: 'ice_slide' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 1.9, force: 10, upward: 3, damage: 8, applies: { status: 'chilled', magnitude: 0.6, duration: 3 } }],
      feedback: { shake: 0.18, hitStop: 0.03, vfx: { id: 'ice_burst', at: 'contact', scale: 0.6 }, sfx: 'frost_impact' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'ice_slide', anim: 'none', stats: { damage: '8 + chill per target' } },
} satisfies PowerInput;
