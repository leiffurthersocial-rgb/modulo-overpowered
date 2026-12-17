import type { PowerInput } from '../../../powers/schema';

/** Movement: shoot skyward as a bolt and come down as one: the landing calls a strike on the spot. */
export default {
  id: 'skybolt',
  name: 'Skybolt',
  description: 'Leap skyward in a crack of lightning. Where you land, a bolt follows you down and shocks everything around.',
  category: 'lightning',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 14,
  cooldown: 1.8,
  castTime: 0.04,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.38], strength: 24, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.3 },
        { type: 'area_effect', origin: 'self', radius: 3, force: 8, upward: 5, damage: 8, applies: { status: 'shocked', duration: 0.8 } },
      ],
      feedback: { anim: 'leap', shake: 0.2, fovKick: 7, vfx: { id: 'lightning_strike', at: 'self', scale: 1.6 }, decal: { id: 'scorch', at: 'self', radius: 1.6, life: 6 }, sfx: 'lightning_dash', rumble: { strong: 0.3, weak: 0.3, duration: 0.12 } },
    },
    {
      on: 'land',
      once: true,
      effects: [{ type: 'area_effect', origin: 'self', radius: 6, force: 12, upward: 6, spin: 5, damage: 22, applies: { status: 'shocked', duration: 1.5 } }],
      feedback: {
        anim: 'land_heavy',
        shake: 0.55,
        hitStop: 0.06,
        vfx: { id: 'lightning_strike', at: 'self', scale: 4 },
        decal: { id: 'scorch', at: 'self', radius: 3, life: 8 },
        light: { at: 'self', intensity: 90, radius: 16, duration: 0.25 },
        flash: 0.18,
        sfx: 'thunder',
        rumble: { strong: 0.8, weak: 0.5, duration: 0.25 },
      },
    },
  ],
  endOn: ['land'],
  maxDuration: 4,
  presentation: { icon: 'thunder_strike', anim: 'none', trail: { shape: 'spark', radius: 0.35 }, stats: { damage: '22 on landing', status: 'Shocked' } },
} satisfies PowerInput;
