import type { CategoryInput } from '../../powers/schema';

/** Psychic control of objects: rip things out of the world, float them, hurl them. */
export default {
  id: 'telekinesis',
  name: 'Telekinesis',
  description: 'Move the world with your mind. Rip objects loose from across the street, float everything around you and hurl it where you look.',
  // Internally the 'gravity' element: statuses, VFX and SFX banks are shared with it.
  element: 'gravity',
  palette: { primary: '#ff5fb4', secondary: '#ffe3f2', emissive: '#e0369a' },
  icon: 'cat_gravity',
  sfxBank: 'telekinesis',
  vfxTheme: 'gravity',
  order: 4,
  passive: {
    name: 'Loose Grip',
    description: 'Your hits have a 25% chance to make the target weightless for a moment.',
    modifiers: { onHitStatus: { status: 'weightless', magnitude: 1, duration: 1.5, chance: 0.25 } },
  },
} satisfies CategoryInput;
