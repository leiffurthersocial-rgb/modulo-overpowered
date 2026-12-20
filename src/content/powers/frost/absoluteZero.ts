import type { PowerInput } from '../../../powers/schema';

/**
 * Ultimate: you exhale and the whole plaza stops. Time slows, colour drains to blue-white,
 * and everything within 26 m freezes solid where it stands, ready to be shattered.
 */
export default {
  id: 'absolute_zero',
  name: 'Absolute Zero',
  description: 'Freeze everything within 26 m solid in one breath. Time slows while the cold spreads; then shatter the statues.',
  category: 'frost',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.5,
  stages: [
    { on: 'windup', feedback: { anim: 'cast_enter', sfx: 'frost_windup', vfx: { id: 'frost_nova', at: 'self', scale: 2 } } },
    {
      on: 'activate',
      effects: [
        { type: 'time_scale', scale: 0.2, duration: 0.9 },
        { type: 'area_effect', origin: 'self', radius: 26, force: 2, upward: 0, damage: 30, falloff: 'none', applies: { status: 'frozen', magnitude: 1, duration: 6 } },
        { type: 'zone', origin: 'self', radius: 20, duration: 6, tickInterval: 0.5, force: 0, damage: 0, applies: { status: 'chilled', magnitude: 0.4, duration: 2 }, style: 'frost_field' },
      ],
      feedback: {
        anim: 'stomp',
        shake: 0.6,
        hitStop: 0.1,
        flash: 0.45,
        sfx: 'frost_nova',
        vfx: { id: 'frost_nova', at: 'self', scale: 8 },
        decal: { id: 'frost', at: 'self', radius: 22, life: 10 },
        grade: { tint: '#bfe6ff', dark: 0.15, desat: 0.75, duration: 5, fadeIn: 0.15, fadeOut: 1.5 },
        rumble: { strong: 0.8, weak: 0.9, duration: 0.5 },
      },
    },
    { on: 'activate', delay: 0.3, feedback: { vfx: { id: 'ice_burst', at: 'self', scale: 5 }, sfx: 'ice_wall' } },
  ],
  maxDuration: 1.5,
  presentation: { icon: 'cat_frost', anim: 'none', stats: { radius: '26 m', effect: 'frozen 6 s' } },
} satisfies PowerInput;
