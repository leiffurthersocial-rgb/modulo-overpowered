import { describe, it, expect } from 'vitest';
import { defaultSettings, loadSettings, migrate, saveSettings, SETTINGS_VERSION } from './settings';

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  };
}

describe('settings', () => {
  it('round-trips through storage', () => {
    const st = memStorage();
    const s = { ...defaultSettings(), invertY: true, quality: 'low' as const };
    expect(saveSettings(s, st)).toBe(true);
    expect(loadSettings(st)).toEqual(s);
  });

  it('migrates v1 (unversioned) data', () => {
    const s = migrate({ mouseSensitivity: 0.0044, invertY: true });
    expect(s.version).toBe(SETTINGS_VERSION);
    expect(s.sensitivity).toBeCloseTo(2);
    expect(s.invertY).toBe(true);
  });

  it('migrates v3 data and adds debug defaults', () => {
    const s = migrate({ version: 3, invertY: true });
    expect(s.version).toBe(SETTINGS_VERSION);
    expect(s.invertY).toBe(true);
    expect(s.debugOverlay).toBe(false);
    expect(s.showFps).toBe(false);
  });

  it('migrates a v4 cross-category loadout to the per-category model', () => {
    const s = migrate({ version: 4, loadout: { primary: 'frost', secondary: 'fire', secondaryPower: 'fireball', picks: { frost: ['ice_lance'] } } });
    expect(s.version).toBe(SETTINGS_VERSION);
    expect(s.loadout).toEqual({ primary: 'frost', picks: { frost: ['ice_lance'] } });
  });

  it('falls back to defaults on garbage', () => {
    expect(migrate('nope')).toEqual(defaultSettings());
    expect(migrate({ version: 2, sensitivity: 999 })).toEqual(defaultSettings());
    const st = memStorage();
    st.setItem('modulo-overpowered:settings', '{not json');
    expect(loadSettings(st)).toEqual(defaultSettings());
  });

  it('never throws when storage throws', () => {
    const bad = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    expect(loadSettings(bad)).toEqual(defaultSettings());
    expect(saveSettings(defaultSettings(), bad)).toBe(false);
  });
});
