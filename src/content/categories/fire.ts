import type { CategoryInput } from '../../powers/schema';

export default {
  id: 'fire',
  name: 'Fire',
  description: 'Burn, spread and explode. Fire lingers on the ground and catches on anything flammable.',
  element: 'fire',
  palette: { primary: '#ff6a1f', secondary: '#ffc34a', emissive: '#ff3d00' },
  icon: 'cat_fire',
  sfxBank: 'fire',
  vfxTheme: 'fire',
  order: 0,
  passive: {
    name: 'Kindling',
    description: 'Every hit you land has a 22% chance to set the target on fire.',
    modifiers: { onHitStatus: { status: 'burning', magnitude: 0.5, duration: 3, chance: 0.22 } },
  },
} satisfies CategoryInput;
