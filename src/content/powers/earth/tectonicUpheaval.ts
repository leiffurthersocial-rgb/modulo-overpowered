import type { PowerInput } from '../../../powers/schema';

const pillar = (n: number) => ({
  on: 'activate' as const,
  delay: 0.25 + n * 0.07,
  effects: [
    { type: 'summon_prop' as const, archetype: 'stone_pillar', origin: 'self' as const, along: 4 + n * 3, lifetime: 12, orient: 'face_player' as const },
    { type: 'area_effect' as const, origin: 'impact' as const, radius: 3.4, force: 6, upward: 18, damage: 24, applies: { status: 'staggered' as const, duration: 1.5 } },
  ],
  feedback: { shake: 0.25, vfx: { id: 'earth_burst' as const, at: 'impact' as const, scale: 2 }, decal: { id: 'crack' as const, at: 'impact' as const, radius: 3.5, life: 12 }, sfx: 'slam' as const },
});

/**
 * Ultimate: you punch the ground and the district breaks. The earth bucks under everything
 * around you, then a 30 m wall of stone tears up along your aim, launching everything on it.
 * The ridge stays for 12 s.
 */
export default {
  id: 'tectonic_upheaval',
  name: 'Tectonic Upheaval',
  description: 'Punch the ground and break the district: everything around you is thrown into the air, then a 30 m ridge of stone tears up along your aim.',
  category: 'earth',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.3,
  stages: [
    { on: 'windup', feedback: { anim: 'leap', sfx: 'leap' } },
    {
      on: 'activate',
      effects: [
        { type: 'time_scale', scale: 0.3, duration: 0.4 },
        { type: 'area_effect', origin: 'self', radius: 18, force: 6, upward: 16, spin: 8, damage: 30, applies: { status: 'staggered', magnitude: 1, duration: 2 } },
      ],
      feedback: {
        anim: 'land_heavy',
        shake: 1,
        hitStop: 0.14,
        flash: 0.2,
        sfx: 'slam',
        vfx: { id: 'shockwave', at: 'self', scale: 18 },
        decal: { id: 'crack', at: 'self', radius: 10, life: 12 },
        grade: { tint: '#d6a86a', dark: 0.3, desat: 0.35, duration: 2, fadeIn: 0.1, fadeOut: 1 },
        rumble: { strong: 1, weak: 1, duration: 0.8 },
      },
    },
    { on: 'activate', delay: 0.08, feedback: { vfx: { id: 'rock_spikes', at: 'self', scale: 12 } } },
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(pillar),
  ],
  maxDuration: 1.2,
  presentation: { icon: 'cat_earth', anim: 'none', stats: { damage: '30 + 24 per pillar', ridge: '30 m' } },
} satisfies PowerInput;
