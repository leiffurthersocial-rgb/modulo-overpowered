import type { PowerInput } from '../../../powers/schema';

/** One pillar of the ridge, `n` steps out along where you aim. */
const pillar = (n: number) => ({
  on: 'activate' as const,
  delay: n * 0.09,
  effects: [
    { type: 'summon_prop' as const, archetype: 'stone_pillar', origin: 'self' as const, along: 3 + n * 3.2, lifetime: 8, orient: 'face_player' as const },
    { type: 'area_effect' as const, origin: 'impact' as const, radius: 2.6, force: 4, upward: 13, damage: 12, applies: { status: 'staggered' as const, duration: 1.2 } },
  ],
  feedback: { shake: 0.18, vfx: { id: 'earth_burst' as const, at: 'impact' as const, scale: 1.3 }, decal: { id: 'crack' as const, at: 'impact' as const, radius: 2.4, life: 8 }, sfx: 'slam' as const },
});

/**
 * Tear the street open: a ridge of stone pillars bursts up one after another along your aim,
 * launching everything on the line. The ridge stays for 8 s: climb it, hide behind it, or
 * wall-run along it.
 */
export default {
  id: 'fissure',
  name: 'Fissure',
  description: 'Rip a crack down the street: five stone pillars burst up in a line, launching everything on it. The ridge stays for 8 s, so climb it or take cover.',
  category: 'earth',
  order: 3,
  input: 'tap',
  energyCost: 26,
  cooldown: 6,
  castTime: 0.15,
  stages: [
    { on: 'activate', feedback: { anim: 'stomp', shake: 0.35, hitStop: 0.05, rumble: { strong: 0.7, weak: 0.5, duration: 0.35 } } },
    pillar(0),
    pillar(1),
    pillar(2),
    pillar(3),
    pillar(4),
  ],
  maxDuration: 0.6,
  presentation: { icon: 'fissure', anim: 'push', stats: { damage: '12 per pillar', range: '16 m' } },
} satisfies PowerInput;
