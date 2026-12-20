import type { CategoryInput } from '../../powers/schema';

/** Stone and soil: heavy, slow, unstoppable. Lock enemies in rock, then break them with it. */
export default {
  id: 'earth',
  name: 'Earth',
  description: 'Command stone. Hurl boulders, lock enemies in rock and shake the ground until everything falls over.',
  element: 'earth',
  palette: { primary: '#8fbf4f', secondary: '#e2d3a8', emissive: '#6fd02a' },
  icon: 'cat_earth',
  sfxBank: 'kinetic',
  vfxTheme: 'earth',
  order: 6,
  passive: {
    name: 'Bedrock',
    description: 'You take less knockback.',
    modifiers: { knockbackTaken: 0.6 },
  },
} satisfies CategoryInput;
