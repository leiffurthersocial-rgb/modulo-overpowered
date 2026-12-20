import type { PowerInput } from '../../../powers/schema';

/**
 * Ultimate: one punch, perfectly timed. You cross 20 m in a blink, and on contact the world
 * turns black and red for a split second: time stops, then the hit lands with ten times the
 * force of anything else you have.
 */
export default {
  id: 'black_flash',
  name: 'Black Flash',
  description: 'Cross 20 m in a blink and land one perfect punch: the world flashes black and red, time stops, and the hit lands with devastating force.',
  category: 'kinetic',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.2,
  stages: [
    { on: 'windup', feedback: { anim: 'cast_enter', sfx: 'force_windup', vfx: { id: 'impact_ripple', at: 'hand', scale: 1 } } },
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'aim', strength: 70, mode: 'set', sustain: 0.28, gravity: false, contactRadius: 1.8, assist: { range: 22, coneDeg: 40, stop: 1.2 } },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 1.2 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.4 },
      ],
      feedback: { anim: 'lunge', fovKick: 18, blur: 0.9, sfx: 'lightning_dash' },
    },
    {
      on: 'contact',
      once: true,
      effects: [
        { type: 'time_scale', scale: 0.05, duration: 0.55 },
        { type: 'area_effect', origin: 'contact', radius: 7, force: 60, upward: 14, spin: 16, damage: 110, falloff: 'none', pushFrom: 'caster', applies: { status: 'staggered', magnitude: 1, duration: 2.5 } },
      ],
      feedback: {
        anim: 'hook',
        shake: 1,
        hitStop: 0.2,
        flash: 0.9,
        sfx: 'punch_heavy',
        vfx: { id: 'shockwave', at: 'contact', scale: 10 },
        light: { at: 'contact', intensity: 90, radius: 20, duration: 0.3 },
        grade: { tint: '#ff1830', dark: 0.9, desat: 1, duration: 0.55, fadeIn: 0.02, fadeOut: 0.5 },
        rumble: { strong: 1, weak: 1, duration: 0.5 },
      },
    },
    { on: 'contact', once: true, feedback: { vfx: { id: 'impact_ripple', at: 'contact', scale: 4 }, sfx: 'explosion' } },
  ],
  maxDuration: 1.2,
  presentation: { icon: 'cat_kinetic', anim: 'none', stats: { damage: '110', reach: '20 m dash' } },
} satisfies PowerInput;
