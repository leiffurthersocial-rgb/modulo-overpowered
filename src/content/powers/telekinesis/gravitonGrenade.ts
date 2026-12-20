import type { PowerInput } from '../../../powers/schema';

/** Lob a dense orb: on landing it drags everything in, then blows it apart. */
export default {
  id: 'graviton_grenade',
  name: 'Rift Grenade',
  description: 'Lob a dense orb. Where it lands it drags everything into a tight knot, then blows the knot apart.',
  category: 'telekinesis',
  order: 7,
  input: 'hold_charge',
  energyCost: 22,
  cooldown: 4,
  castTime: 0.06,
  recovery: 0.2,
  charge: { time: 0.8, min: 0, delay: 0.15 },
  stages: [
    { on: 'charge_start', feedback: { vfx: { id: 'charge', at: 'hand', scale: 0.6 }, sfx: 'gravity_windup' } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 22, chargeScale: 1.6, radius: 0.32, gravity: -14, lifetime: 3, shape: 'orb', color: '#a77bff' }],
      feedback: { anim: 'throw', shake: 0.06, sfx: 'throw' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 7, force: -9, upward: 2.5, falloff: 'none', damage: 4 }],
      feedback: { shake: 0.2, vfx: { id: 'implosion', at: 'impact', scale: 3 }, sfx: 'implosion', fovKick: -2 },
    },
    {
      on: 'impact',
      delay: 0.45,
      effects: [{ type: 'area_effect', origin: 'impact', radius: 5, force: 22, upward: 8, spin: 7, damage: 34, applies: { status: 'staggered', duration: 0.8 } }],
      feedback: {
        shake: 0.55,
        hitStop: 0.07,
        flash: 0.15,
        vfx: { id: 'gravity_pulse', at: 'impact', scale: 5 },
        decal: { id: 'dent', at: 'impact', radius: 3 },
        light: { at: 'impact', intensity: 80, radius: 14, duration: 0.3 },
        sfx: 'crush',
        rumble: { strong: 0.8, weak: 0.5, duration: 0.25 },
      },
    },
  ],
  maxDuration: 4,
  presentation: { icon: 'graviton_grenade', anim: 'throw', stats: { damage: '4 + 34', radius: '7 m pull' } },
} satisfies PowerInput;
