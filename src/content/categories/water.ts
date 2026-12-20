import type { CategoryInput } from '../../powers/schema';

/** Water: push crowds around, soak everything, and set up lightning and frost. */
export default {
  id: 'water',
  name: 'Water',
  description: 'Bend water. Wash crowds away, drown them in whirlpools and leave everything soaked for lightning and frost.',
  element: 'water',
  palette: { primary: '#2f9bff', secondary: '#bfe6ff', emissive: '#1b6dff' },
  icon: 'cat_water',
  sfxBank: 'frost',
  vfxTheme: 'water',
  order: 7,
  passive: {
    name: 'Undertow',
    description: 'Your hits have a 30% chance to soak the target.',
    modifiers: { onHitStatus: { status: 'wet', magnitude: 1, duration: 4, chance: 0.3 } },
  },
} satisfies CategoryInput;
