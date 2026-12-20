import type { CategoryInput } from '../../powers/schema';

/** Living darkness: strike from the shadows, drag enemies into it, fill them with dread. */
export default {
  id: 'shadow',
  name: 'Shadow',
  description: 'Bend darkness. Step through shadow, drag enemies into the dark and fill them with dread so every hit sends them flying.',
  element: 'shadow',
  palette: { primary: '#9b5cff', secondary: '#d9c4ff', emissive: '#6a1fff' },
  icon: 'cat_shadow',
  sfxBank: 'gravity',
  vfxTheme: 'shadow',
  order: 5,
  passive: {
    name: 'Creeping Dark',
    description: 'Your hits have a 25% chance to fill the target with dread.',
    modifiers: { onHitStatus: { status: 'dread', magnitude: 0.5, duration: 3, chance: 0.25 } },
  },
} satisfies CategoryInput;
