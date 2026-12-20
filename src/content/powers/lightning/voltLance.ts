import type { PowerInput } from '../../../powers/schema';

/**
 * Hold: lightning gathers in your hand, crackling louder the longer you charge.
 * Release: rocket forward hand-first, pierce through targets and chain the shock on.
 */
export default {
  id: 'volt_lance',
  name: 'Volt Lance',
  description: 'Charge lightning in your hand, then rocket forward and pierce straight through your target. The shock chains on.',
  category: 'lightning',
  order: 2,
  input: 'hold_charge',
  energyCost: 16,
  energyCostCharged: 14,
  cooldown: 3,
  recovery: 0.25,
  charge: { time: 0.9, min: 0.15 },
  stages: [
    { on: 'charge_start', feedback: { vfx: { id: 'charge', at: 'hand', scale: 0.7 }, sfx: 'volt_lance_charge', rumble: { strong: 0, weak: 0.25, duration: 0.3 } } },
    {
      on: 'activate',
      effects: [
        // Lunge assist: steers toward the target in front, then carries on through it.
        { type: 'impulse', direction: 'forward', strength: 30, chargeScale: 1.5, mode: 'set', sustain: 0.3, gravity: false, contactRadius: 1.7, assist: { range: 16, coneDeg: 50, stop: 0 } },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.32 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.35 },
      ],
      feedback: { anim: 'lunge', shake: 0.2, fovKick: 14, blur: 0.7, vfx: { id: 'dash_burst', at: 'self', scale: 1.2 }, sfx: 'lightning_dash', rumble: { strong: 0.3, weak: 0.5, duration: 0.15 } },
    },
    {
      on: 'contact',
      effects: [
        { type: 'area_effect', origin: 'contact', radius: 2.2, force: 16, chargeScale: 1.6, upward: 6, spin: 8, damage: 26, stun: 1.2, applies: { status: 'shocked', magnitude: 1, duration: 2 } },
        { type: 'chain', jumps: 3, radius: 7, falloff: 0.7, damage: 12, applies: { status: 'shocked', duration: 1.2 } },
      ],
      feedback: {
        shake: 0.45,
        hitStop: 0.09,
        flash: 0.14,
        vfx: { id: 'spark_burst', at: 'contact', scale: 1.6 },
        decal: { id: 'char', at: 'contact', radius: 2 },
        light: { at: 'contact', intensity: 60, radius: 10, duration: 0.3 },
        sfx: 'lightning_impact',
        rumble: { strong: 0.8, weak: 0.6, duration: 0.2 },
      },
    },
    { on: 'contact', once: true, effects: [{ type: 'time_scale', scale: 0.3, duration: 0.35 }] },
  ],
  maxDuration: 3,
  presentation: { icon: 'volt_lance', anim: 'charge', stats: { damage: '26–42 + chain ×3', status: 'Shocked' } },
} satisfies PowerInput;
