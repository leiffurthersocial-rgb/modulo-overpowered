import { describe, expect, it } from 'vitest';
import manifest from '../../public/assets/manifest.json';
import { ELEMENT_LOOPS, LOOP_SOUNDS, resolveSound, sampleFamilies, SOUNDS } from './audio';
import { CATEGORY_LIST, POWERS } from './powers';

const built: Record<string, string[] | undefined> = manifest.audio;
/** Files that exist (the glob only lists them, nothing is loaded). */
const files = new Set(Object.keys(import.meta.glob('../../public/assets/audio/*.mp3')).map((f) => f.replace('../../public/', '')));

describe('sound bank', () => {
  it('has a sound for every id a power uses', () => {
    const missing = new Set<string>();
    for (const p of POWERS.values()) for (const st of p.stages) if (st.feedback?.sfx && !SOUNDS.has(st.feedback.sfx)) missing.add(`${p.id}: ${st.feedback.sfx}`);
    expect([...missing]).toEqual([]);
  });

  it('gives a category its own version where the bank has one, and the shared one otherwise', () => {
    expect(resolveSound('slam', 'water')).toBe('water:slam');
    expect(resolveSound('grab', 'water')).toBe('grab');
    const banks = new Set(CATEGORY_LIST.map((c) => c.sfxBank));
    for (const id of SOUNDS.keys()) if (id.includes(':')) expect(banks).toContain(id.split(':')[0]);
  });

  it('has built files for every sample and loop', () => {
    const need = [...sampleFamilies(), ...Object.values(LOOP_SOUNDS).map((l) => l.sample), 'music_explore', 'music_rush'];
    for (const f of need) expect(built[f]?.every((u) => files.has(u)), f).toBe(true);
  });

  it('knows the elements it has loops for', () => {
    const elements = new Set(CATEGORY_LIST.map((c) => c.element));
    for (const e of Object.keys(ELEMENT_LOOPS)) expect(elements).toContain(e);
  });
});
