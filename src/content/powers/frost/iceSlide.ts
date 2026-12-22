import type { PowerInput } from '../../../powers/schema';

/** One more stretch of the ice road, laid where you are `delay` s into the slide. */
const sheet = (delay: number) => ({
  on: 'activate' as const,
  delay,
  effects: [{ type: 'zone' as const, origin: 'self' as const, radius: 2.4, duration: 4, tickInterval: 0.4, style: 'frost_field' as const, applies: { status: 'chilled' as const, magnitude: 0.35, duration: 2 } }],
  feedback: { decal: { id: 'frost' as const, at: 'self' as const, radius: 2.6, life: 6 } },
});

/**
 * Movement: surf across the ground on a fresh sheet of ice. Bowls targets over and
 * leaves a frost field behind that chills anything walking through it.
 */
export default {
  id: 'ice_slide',
  name: 'Ice Slide',
  description: 'Surf 20 m across the ground on a road of ice you lay as you go. It bowls targets over, and chills whatever steps on it for 4 s.',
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
    ...[0.15, 0.3, 0.45].map(sheet),
    { on: 'end', effects: [{ type: 'zone', origin: 'self', radius: 2.6, duration: 4, tickInterval: 0.4, style: 'frost_field', applies: { status: 'chilled', magnitude: 0.35, duration: 2 } }], feedback: { vfx: { id: 'ice_burst', at: 'self', scale: 0.7 }, decal: { id: 'frost', at: 'self', radius: 2.4, life: 6 } } },
  ],
  maxDuration: 1.2,
  presentation: { icon: 'ice_slide', anim: 'none', trail: { shape: 'shard', radius: 0.35 }, stats: { damage: '14 + chill per target', status: 'Chilled' } },
} satisfies PowerInput;
