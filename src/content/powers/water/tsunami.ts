import type { PowerInput } from '../../../powers/schema';

const wave = (delay: number, force: number) => ({
  on: 'activate' as const,
  delay,
  effects: [{ type: 'area_effect' as const, origin: 'self' as const, shape: 'cone' as const, coneDeg: 110, radius: 30, force, upward: 7, spin: 6, damage: 20, falloff: 'none' as const, applies: { status: 'wet' as const, magnitude: 1, duration: 8 } }],
  feedback: { shake: 0.5, vfx: { id: 'water_splash' as const, at: 'target' as const, scale: 4 }, sfx: 'force_push' as const },
});

/**
 * Ultimate: you raise your arms and the sea answers. Three walls of water roll out in front of
 * you, washing everything 30 m away, and leave the street flooded for 12 s, ready for a
 * Frost freeze or a Lightning storm.
 */
export default {
  id: 'tsunami',
  name: 'Tsunami',
  description: 'Aim where it lands: three walls of water roll out in front of you and wash everything away, then the street stays flooded for 12 s.',
  category: 'water',
  role: 'ultimate',
  order: 1,
  input: 'aim_release',
  energyCost: 0,
  cooldown: 1,
  recovery: 0.4,
  aim: { range: 30, radius: 13, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'time_scale', scale: 0.4, duration: 0.4 },
        { type: 'zone', origin: 'target', radius: 13, duration: 12, tickInterval: 0.5, damage: 0, applies: { status: 'wet', magnitude: 1, duration: 2 }, style: 'flood' },
      ],
      feedback: {
        anim: 'shove',
        shake: 0.6,
        flash: 0.15,
        decal: { id: 'wet', at: 'target', radius: 14, life: 12 },
        grade: { tint: '#4f8dff', dark: 0.35, desat: 0.25, duration: 2.4, fadeIn: 0.2, fadeOut: 1.2 },
        rumble: { strong: 0.8, weak: 0.8, duration: 0.6 },
      },
    },
    wave(0, 30),
    wave(0.45, 34),
    wave(0.9, 40),
  ],
  maxDuration: 1.3,
  presentation: { icon: 'cat_water', anim: 'none', stats: { damage: '3 × 20 + wet', reach: '30 m', flood: '12 s' } },
} satisfies PowerInput;
