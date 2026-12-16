import type { CategoryInput } from '../../powers/schema';

export default {
  id: 'gravity',
  name: 'Gravity',
  description: 'Bend weight itself. Pull things into a black hole, float them, then crush them down.',
  element: 'gravity',
  palette: { primary: '#ff5fb4', secondary: '#ffe3f2', emissive: '#e0369a' },
  icon: 'cat_gravity',
  sfxBank: 'gravity',
  vfxTheme: 'gravity',
  order: 4,
  passive: {
    name: 'Event Horizon',
    description: 'Your hits have a 15% chance to make the target weightless for a moment.',
    modifiers: { onHitStatus: { status: 'weightless', magnitude: 1, duration: 1.5, chance: 0.15 } },
  },
} satisfies CategoryInput;
