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

Pick powers and slots on the **Powers** screen (top-right button, Tab tap, or View on a gamepad). Settings, including the **Debug** tab with the debug overlay and FPS counter, are in the pause menu.

## Controls

**Desktop:** click to capture the mouse.

| Action | Key |
| --- | --- |
| Move / look | WASD or arrows / mouse |
| Jump / sprint | Space / Shift (jump at a wall to wall-run, climb or mantle) |
| Slide | hold Z while running; jump out of it to keep the speed |
| Basic attack (3-hit combo) | Left mouse |
| Powers 1–4 | Right mouse, E, R, F (or 1–4) |
| Movement power | C (or 5) |
| Grab / throw (when equipped) | G |
| Swap element category | Q / mouse wheel; hold Tab for the quick-swap wheel |
| Powers screen / sandbox / pause | tap Tab / B / Esc or P |

**iPad:** touch controls appear automatically.

* Left half: a floating move stick appears where your thumb lands. Push it all the way to sprint.
* Right side: drag anywhere to look. Drag from a power button to aim while holding it.
* Thumb cluster: attack, jump, the four power slots and the movement power. Swipe on the cluster to swap category; long-press for the wheel.
* Top right: Powers, Sandbox and Pause. Pause → Controls lets you move and resize the buttons.

**Gamepad (standard mapping):**

| Button | Action |
| --- | --- |
| Sticks | Move / look |
| RT / LT / Y / D-pad up | Powers 1–4 |
| R3 | Slide (hold while running) |
| X / A / B | Attack / jump / movement power |
| LB / RB | Previous / next category |
| D-pad down / left | Grab / sandbox menu |
| L3 | Sprint |
| View (tap / hold) | Powers screen / quick-swap wheel |
| Start | Pause |

In menus the D-pad or left stick moves between buttons, A selects and B closes.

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

## Performance test

Pause → Debug → Run test, or open the game with `?perftest`. It takes about 90 seconds: a tour of the city, every quality level, then one feature switched off at a time. The report at the end can be copied.
