import type { PowerInput } from '../../../powers/schema';

/** Movement: launch forward on a column of smoke, light as a shadow. */
export default {
  id: 'night_leap',
  name: 'Night Leap',
  description: 'Launch forward and up on a plume of shadow. You float a moment at the top.',
  category: 'shadow',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.2,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 0.85, 1], strength: 22, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.5 },
      ],
      feedback: { anim: 'leap', shake: 0.12, fovKick: 8, vfx: { id: 'shadow_burst', at: 'self', scale: 0.8 }, sfx: 'leap' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'cat_shadow', anim: 'none', trail: { shape: 'force', radius: 0.45 }, stats: {} },
} satisfies PowerInput;
