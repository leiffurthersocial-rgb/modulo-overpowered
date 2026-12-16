# Asset pipeline

```
assets-src/ (git-ignored, raw)  ──npm run assets:build──▶  public/assets/ (committed, optimized)
```

* `npm run assets:fetch`: downloads Poly Haven + ambientCG assets by ID (`tools/assets.manifest.ts`) at 1K. Archives are only *unzipped*: only image files are extracted, by basename, and nothing inside them is ever executed.
* `npm run assets:build`:
  * textures → WebP color/normal + packed ORM (R = AO, G = roughness, B = metalness)
  * HDRI → `public/assets/hdri/day.hdr`
  * character → merged, trimmed, Meshopt-compressed `public/assets/characters/hero.glb`
  * writes `public/assets/manifest.json`, which the game reads at boot.
* Then add each new asset to `assets/CREDITS.md` (CC0 only: Poly Haven, ambientCG, Quaternius, Kenney).

## Manual downloads (Quaternius via itch.io, not reachable from the cloud session)

| Pack | Download | Put these files in |
| --- | --- | --- |
| Universal Animation Library (Standard) | https://quaternius.itch.io/universal-animation-library | `assets-src/quaternius/ual1/UAL1_Standard.glb` |
| Universal Animation Library 2 (Standard) | https://quaternius.itch.io/universal-animation-library-2 | `assets-src/quaternius/ual2/UAL2_Standard.glb` |
| *(later)* Universal Base Characters | https://quaternius.itch.io/universal-base-characters | `assets-src/quaternius/ubc/` (same skeleton as UAL; swap `CHARACTER.base` in the manifest) |

If the UAL files are missing, `assets:build` skips the character, and the game keeps the built-in procedural rig (also forced with `?procedural`).

Clip → state mapping is data: `src/content/characters.ts`. The clips copied into the GLB are listed in `CHARACTER.clips` in `tools/assets.manifest.ts`.
