# Modulo Overpowered

A 3D superpower sandbox for the browser, built for **iPad (Safari, touch)** and **desktop (keyboard + mouse, gamepad optional)**.
Milestone 1 is a greybox foundation: a 300 × 300 m test city block, physics props, training dummies and five data-driven powers.

![Greybox sandbox: the hero among training dummies](docs/media/screenshot.jpg)

<img src="docs/media/ipad-slam.jpg" alt="Ground Slam on the iPad layout" width="560">

Stack: Vite + TypeScript, three.js `WebGPURenderer` (automatic WebGL2 fallback, TSL shaders), Rapier 3D physics at a fixed 60 Hz, lit-html UI. Decisions are in [docs/DECISIONS.md](docs/DECISIONS.md), next phases in [docs/ROADMAP.md](docs/ROADMAP.md).

## Powers

| Power | Desktop | What it does |
| --- | --- | --- |
| Energy Blast | LMB / 1 (hold to charge) | Charged projectile with area knockback on impact |
| Super Strength | RMB / 2 / G | Grab props, cars or dummies; press again to throw |
| Ground Slam | Q / 3 | Leap, then slam: a radial shockwave launches everything nearby |
| Super Speed Dash | E / 4 | Short burst with afterimages; slow-mo on hit |
| Flight | F | Toggle flight: hover, boost and fly |

Powers and slots can be swapped in the **Sandbox** menu.

## Controls

**Desktop:** click to capture the mouse.

| Action | Key |
| --- | --- |
| Move / look | WASD or arrows / mouse |
| Jump (fly up while flying) | Space |
| Sprint (boost while flying) | Shift |
| Descend while flying | C or Ctrl |
| Powers | LMB, RMB, Q, E (or 1–4), F for flight, G for grab |
| Sandbox menu / pause / debug overlay | Tab / Esc or P / \` |

**iPad:** touch controls appear automatically.

* Left half: a floating move stick appears where your thumb lands. Push it all the way to sprint.
* Right side: drag anywhere to look. Drag from a power button to aim while holding it.
* Thumb buttons: Jump, the four power slots, Flight, Boost and Down.
* Top right: Sandbox and Pause. Tap with three fingers for the debug overlay.

**Gamepad (standard mapping):**

| Button | Action |
| --- | --- |
| Sticks | Move / look |
| RT / LT / LB / RB | Powers 1–4 |
| Y | Flight |
| X | Grab |
| A / B | Jump / down |
| L3 | Sprint |
| Start / Back | Pause / sandbox |

## Running it

```bash
npm ci
```

```bash
npm run dev
```

Useful URL parameters: `?webgl` (force the WebGL2 fallback), `?quality=low|medium|high|ultra`, `?debug`, `?touch`, `?procedural` (built-in rig instead of the glTF hero), `?autostart`.

Every command (build, tests, assets, deploy) is listed in [CLAUDE.md](CLAUDE.md). The asset pipeline is in [docs/ASSETS.md](docs/ASSETS.md).

## Credits

All third-party assets are CC0: Poly Haven, ambientCG and Quaternius. See [assets/CREDITS.md](assets/CREDITS.md).
