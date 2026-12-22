import type { PowerInput } from '../../../powers/schema';

const pulse = (delay: number) => ({
  on: 'activate' as const,
  delay,
  effects: [{ type: 'area_effect' as const, origin: 'self' as const, radius: 18, force: -3, upward: 0, damage: 6, applies: { status: 'dread' as const, magnitude: 2, duration: 4 } }],
  feedback: { shake: 0.12, vfx: { id: 'shadow_burst' as const, at: 'self' as const, scale: 3 } },
});

/**
 * Ultimate (domain): night falls on the whole district. The sky goes black and violet, every
 * enemy within 18 m is drowned in dread over and over, and you move twice as fast as a shade
 * that can't be hurt. Then the light comes back.
 */
export default {
  id: 'eternal_night',
  name: 'Eternal Night',
  description: 'Domain: night falls for 8 s. Claws tear out of the ground around you and drown everyone in dread, while you move as an untouchable, doubled-speed shade.',
  category: 'shadow',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.4,
  stages: [
    {
      on: 'windup',
      feedback: { anim: 'cast_enter', sfx: 'gravity_windup', vfx: { id: 'shadow_burst', at: 'self', scale: 1.5 }, shake: 0.2 },
    },
    {
      on: 'activate',
      effects: [
        { type: 'time_scale', scale: 0.25, duration: 0.45 },
        { type: 'status_effect', target: 'self', status: 'haste', duration: 8 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 8 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 8 },
        { type: 'zone', origin: 'self', radius: 12, duration: 8, tickInterval: 0.5, force: -1.5, damage: 2, applies: { status: 'dread', magnitude: 0.5, duration: 2 }, style: 'shadow_claws', follow: true },
        { type: 'area_effect', origin: 'self', radius: 22, force: 14, upward: 6, damage: 25, applies: { status: 'dread', magnitude: 2, duration: 6 } },
      ],
      feedback: {
        anim: 'stomp',
        shake: 0.9,
        hitStop: 0.12,
        flash: 0.3,
        sfx: 'implosion',
        vfx: { id: 'shadow_burst', at: 'self', scale: 7 },
        decal: { id: 'char', at: 'self', radius: 14, life: 10 },
        grade: { tint: '#6a4aa8', dark: 0.8, desat: 0.7, duration: 8, fadeIn: 0.25, fadeOut: 1.5 },
        rumble: { strong: 1, weak: 0.8, duration: 0.6 },
      },
    },
    pulse(1.5),
    pulse(3),
    pulse(4.5),
    pulse(6),
    pulse(7.5),
  ],
  maxDuration: 8.2,
  presentation: { icon: 'cat_shadow', anim: 'none', stats: { duration: '8 s domain', damage: '25 + 6 per pulse' } },
} satisfies PowerInput;
