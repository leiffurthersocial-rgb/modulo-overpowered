import type { PowerInput } from '../../../powers/schema';

const fireStep = (delay: number) => ({
  on: 'activate' as const,
  delay,
  effects: [{ type: 'zone' as const, origin: 'self' as const, radius: 1.6, duration: 2.5, tickInterval: 0.5, damage: 3, style: 'fire_ground' as const, applies: { status: 'burning' as const, magnitude: 0.4, duration: 2 } }],
});

/** Dash: burst forward as a streak of fire, leaving a burning trail and igniting what you pass. */
export default {
  id: 'blaze_dash',
  name: 'Blaze Dash',
  description: 'Dash in a blaze and draw a line of fire across the street. Anything you touch catches fire, and so does whoever crosses the line.',
  category: 'fire',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 38, mode: 'set', sustain: 0.24, gravity: false, contactRadius: 1.6 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.35 },
        { type: 'zone', origin: 'self', radius: 1.8, duration: 2.5, tickInterval: 0.5, damage: 3, style: 'fire_ground', applies: { status: 'burning', magnitude: 0.4, duration: 2 } },
      ],
      feedback: { anim: 'dash', shake: 0.14, fovKick: 12, blur: 0.5, vfx: { id: 'fire_burst', at: 'self', scale: 0.5 }, decal: { id: 'scorch', at: 'self', radius: 1.6, life: 6 }, sfx: 'flare_jump' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2, force: 13, upward: 5, spin: 6, damage: 12, applies: { status: 'burning', magnitude: 0.7, duration: 3 } }],
      feedback: { shake: 0.25, hitStop: 0.04, vfx: { id: 'fire_burst', at: 'contact', scale: 0.6 }, sfx: 'fire_impact' },
    },
    // The line of fire: one patch every few metres of the dash.
    ...[0.08, 0.16].map(fireStep),
    { on: 'end', effects: [{ type: 'zone', origin: 'self', radius: 1.8, duration: 2.5, tickInterval: 0.5, damage: 3, style: 'fire_ground', applies: { status: 'burning', magnitude: 0.4, duration: 2 } }] },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'flare_jump', anim: 'none', trail: { shape: 'fireball', radius: 0.4 }, stats: { damage: '12 + burning' } },
} satisfies PowerInput;
