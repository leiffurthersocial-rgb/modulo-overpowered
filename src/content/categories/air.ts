import type { CategoryInput } from '../../powers/schema';

/** Air: the fastest category. Huge knockback, tornadoes and the best mobility in the game. */
export default {
  id: 'air',
  name: 'Air',
  description: 'Ride the wind. Blast enemies across the street, spin up tornadoes and move faster than anything else.',
  element: 'air',
  palette: { primary: '#7fe8c8', secondary: '#f2fffa', emissive: '#3fffc0' },
  icon: 'cat_air',
  sfxBank: 'kinetic',
  vfxTheme: 'air',
  order: 8,
  passive: {
    name: 'Tailwind',
    description: 'You move faster.',
    modifiers: { moveSpeed: 1.12 },
  },
} satisfies CategoryInput;
