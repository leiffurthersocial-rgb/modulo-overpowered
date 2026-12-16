import type { CategoryInput } from '../../powers/schema';

export default {
  id: 'kinetic',
  name: 'Kinetic',
  description: 'Raw force. Grab, throw, slam and push the world around.',
  element: 'kinetic',
  palette: { primary: '#b48cff', secondary: '#f2ecff', emissive: '#8f5bff' },
  icon: 'cat_kinetic',
  sfxBank: 'kinetic',
  vfxTheme: 'kinetic',
  order: 3,
  passive: {
    name: 'Heavy Hands',
    description: 'Thrown objects fly 15% faster and hit 50% harder.',
    modifiers: { thrownDamage: 1.5, thrownSpeed: 1.15 },
  },
} satisfies CategoryInput;
