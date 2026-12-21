# Modulo Overpowered

A 3D superpower sandbox that runs in the browser. Nine elements, more than 70 powers, a city block built for parkour, and nothing to install. Made for **iPad (Safari, touch)** and **desktop (keyboard and mouse, or a gamepad)**.

![Thunder Strike hitting a crowd of training dummies](docs/media/hero.jpg)

![Flame Stream](docs/media/flame.jpg)

## What you can do

* **Pick an element and switch any time.** Each one has its own basic attack, four equipped powers, a dash, a movement power and an ultimate. You can swap other powers of that element into the four slots.
* **Combine elements.** Soak a crowd and shock it, freeze and shatter, set crates and barrels on fire, pull everyone together and drop a meteor.
* **Move.** Wall-run, climb, mantle, slide, double jump, dash, fly. Four time trials with a ghost of your best run.
* **Play with the city.** Throw cars, break crates, spawn prepared scenes, change gravity and speed in the Sandbox menu.
* **Take pictures.** Photo mode freezes the moment and hides the interface.

## The elements

| Element | Default powers | Movement, dash | Ultimate |
| --- | --- | --- | --- |
| Kinetic | Grab & Throw, Ground Slam, Skyward Uppercut, Barrage | Flight, Sonic Dash | Black Flash |
| Fire | Fireball, Flame Stream, Combustion, Meteor | Flare Jump, Blaze Dash | Supernova |
| Frost | Ice Shard, Frost Nova, Glacial Spire, Ice Lance | Avalanche, Ice Slide | Absolute Zero |
| Lightning | Arc Bolt, Volt Lance, Thunder Strike, Overdrive | Skybolt, Flash Step | Judgment |
| Telekinesis | Launch, Vortex, Crowd Sling, Crush | Levitate, Psi Dash | Gravity Collapse |
| Shadow | Shadow Bolt, Night Snare, Reaper Wave, Eclipse | Shadow Form, Umbral Step | Eternal Night |
| Earth | Boulder Toss, Stone Prison, Fissure, Rampart | Pillar Launch, Boulder Roll | Tectonic Upheaval |
| Water | Water Jet, Bubble Prison, Tidal Wave, Flood | Geyser Jump, Riptide | Tsunami |
| Air | Air Blast, Tornado, Thousand Cuts, Cyclone Drop | Updraft, Tailwind | Hurricane |

## Controls

**iPad.** Touch controls appear on their own.

* Left half: a move stick appears under your thumb. Push it all the way to sprint.
* Right half: drag to look. Drag from a power button to aim while you hold it.
* Tap the element badge for the next element, swipe it to go back and forth, hold it for the wheel.
* Pause → Controls lets you move and resize every button.

**Desktop.** Click to capture the mouse.

| Action | Keyboard and mouse | Gamepad |
| --- | --- | --- |
| Move, look | WASD or arrows, mouse | Sticks |
| Jump (again in the air, or at a wall) | Space | A |
| Sprint | Shift | L3 |
| Slide | hold Z | hold R3 |
| Basic attack | Left mouse | X |
| Powers 1 to 4 | Right mouse, E, R, F (or 1 to 4) | RT, LT, Y, D-pad up |
| Dash | V or left Alt | LB |
| Movement power | C or 5 | B |
| Ultimate | X | D-pad down |
| Next element | Q or mouse wheel | RB |
| Element wheel | hold Tab | hold View |
| Powers screen | tap Tab | tap View |
| Sandbox menu | B | D-pad left |
| Restart a time trial | T | |
| Pause | Esc or P | Start |

## Run it

```bash
npm ci
```

```bash
npm run dev
```

Useful URL parameters: `?quality=low|medium|high|ultra`, `?webgl` (skip WebGPU), `?touch`, `?debug`, `?autostart`, `?perftest`.

**Performance test:** Pause → Debug → Run test, or open the game with `?perftest`. It takes about 90 seconds and measures a tour of the city, every quality level, and what each feature costs. The report at the end can be copied.

## How it is built

* three.js `WebGPURenderer` with an automatic WebGL2 fallback and TSL shaders, Rapier physics at a fixed 60 Hz, Vite and TypeScript, lit-html for the interface.
* **Powers are data.** Each one is a small file that combines shared building blocks (projectile, area, beam, status, movement and so on). See [docs/ADDING_A_POWER.md](docs/ADDING_A_POWER.md).
* The level, props, materials and sounds are data too, checked by tests. A bot runs the time trial routes to prove they can be finished.

More: [commands](CLAUDE.md), [decisions](docs/DECISIONS.md), [assets](docs/ASSETS.md), [power design](docs/POWER_DESIGN.md), [roadmap](docs/ROADMAP.md).

## Credits

Models, textures, sky, animation and sound are CC0, from Poly Haven, ambientCG, Quaternius, Kenney and OpenGameArt. Fonts are OFL. The full list with sources is in [assets/CREDITS.md](assets/CREDITS.md).
