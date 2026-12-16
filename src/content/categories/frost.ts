import type { CategoryInput } from '../../powers/schema';

export default {
  id: 'frost',
  name: 'Frost',
  description: 'Slow, freeze and control space. Frozen targets shatter under a physical hit.',
  element: 'frost',
  palette: { primary: '#6fe3ff', secondary: '#e9fbff', emissive: '#2fc3ff' },
  icon: 'cat_frost',
  sfxBank: 'frost',
  vfxTheme: 'frost',
  order: 2,
  passive: {
    name: 'Permafrost',
    description: 'You take half knockback from explosions.',
    modifiers: { knockbackTaken: 0.5 },
  },
} satisfies CategoryInput;
