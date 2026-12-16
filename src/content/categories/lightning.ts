import type { CategoryInput } from '../../powers/schema';

export default {
  id: 'lightning',
  name: 'Lightning',
  description: 'Instant, precise, chaining. Shocks stun and arc through metal and water.',
  element: 'lightning',
  palette: { primary: '#59c8ff', secondary: '#e8f7ff', emissive: '#3fa9ff' },
  icon: 'cat_lightning',
  sfxBank: 'lightning',
  vfxTheme: 'lightning',
  order: 1,
  passive: {
    name: 'Overcharged',
    description: 'You move 12% faster.',
    modifiers: { moveSpeed: 1.12 },
  },
} satisfies CategoryInput;
