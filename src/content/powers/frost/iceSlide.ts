import type { PowerInput } from '../../../powers/schema';

/**
 * Movement: surf across the ground on a fresh sheet of ice. Bowls targets over and
 * leaves a frost field behind that chills anything walking through it.
 */
export default {
  id: 'ice_slide',
  name: 'Ice Slide',
  description: 'Surf across the ground on a sheet of ice, bowling over and chilling anything in your path. Leaves a frost trail.',
  category: 'frost',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.4,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 34, mode: 'set', sustain: 0.6, gravity: true, contactRadius: 1.8 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.55 },
        { type: 'zone', origin: 'self', radius: 2.4, duration: 4, tickInterval: 0.4, style: 'frost_field', applies: { status: 'chilled', magnitude: 0.35, duration: 2 } },
      ],
      feedback: { anim: 'slide', animDuration: 0.6, shake: 0.14, fovKick: 10, blur: 0.45, vfx: { id: 'ice_burst', at: 'self', scale: 0.9 }, decal: { id: 'frost', at: 'self', radius: 2.2, life: 6 }, sfx: 'ice_slide', rumble: { strong: 0.2, weak: 0.4, duration: 0.2 } },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2.4, force: 16, upward: 6, spin: 6, damage: 14, stun: 0.6, applies: { status: 'chilled', magnitude: 0.7, duration: 3.5 } }],
      feedback: { shake: 0.28, hitStop: 0.05, vfx: { id: 'ice_burst', at: 'contact', scale: 1 }, decal: { id: 'frost', at: 'contact', radius: 1.8, life: 6 }, sfx: 'frost_impact', rumble: { strong: 0.4, weak: 0.3, duration: 0.12 } },
    },
    { on: 'end', effects: [{ type: 'zone', origin: 'self', radius: 2.6, duration: 4, tickInterval: 0.4, style: 'frost_field', applies: { status: 'chilled', magnitude: 0.35, duration: 2 } }], feedback: { vfx: { id: 'ice_burst', at: 'self', scale: 0.7 }, decal: { id: 'frost', at: 'self', radius: 2.4, life: 6 } } },
  ],
  maxDuration: 1.2,
  presentation: { icon: 'ice_slide', anim: 'none', trail: { shape: 'shard', radius: 0.35 }, stats: { damage: '14 + chill per target', status: 'Chilled' } },
} satisfies PowerInput;
