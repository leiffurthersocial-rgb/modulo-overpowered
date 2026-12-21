import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { Physics } from '../physics/physics';
import { ActionState, InputSource } from '../input/actions';
import { GROUND_TUNING, Player, SLIDE_TUNING, WALL_TUNING } from './player';

const DT = 1 / 60;
const loadout = { drain: () => true };
let physics: Physics;

beforeAll(async () => {
  physics = await Physics.create();
  // Floor, plus a long wall along +X at x = 3 (west face at x = 2.5).
  physics.addStatic({ shape: 'box', size: [200, 1, 200] }, { x: 0, y: -0.5, z: 0 });
  physics.addStatic({ shape: 'box', size: [1, 12, 80] }, { x: 3, y: 6, z: 0 });
  // A 2.6 m ledge (top at y = 2.6, above a plain jump), north face at z = -48.
  physics.addStatic({ shape: 'box', size: [6, 2.6, 4] }, { x: -30, y: 1.3, z: -50 });
  // The same ledge with a slab 1 m above its top: no room to stand, so no mantle.
  physics.addStatic({ shape: 'box', size: [6, 2.6, 4] }, { x: 30, y: 1.3, z: -50 });
  physics.addStatic({ shape: 'box', size: [6, 3, 4] }, { x: 30, y: 5.1, z: -50 });
  // A 1.2 m crate-height block to vault from the ground.
  physics.addStatic({ shape: 'box', size: [6, 1.2, 4] }, { x: 60, y: 0.6, z: -50 });
});

function setup(x: number, z: number, yaw: number): { p: Player; input: ActionState } {
  const p = new Player(physics);
  p.teleport(new THREE.Vector3(x, 0.95, z), yaw);
  p.viewYaw = yaw;
  const input = new ActionState();
  return { p, input };
}

function step(p: Player, input: ActionState, n: number, each?: (i: number) => void): void {
  for (let i = 0; i < n; i++) {
    input.resolveMove();
    each?.(i);
    p.fixedUpdate(DT, input, loadout);
    physics.step();
    input.consumeEdges();
  }
}

describe('player ground movement', () => {
  it('keeps full speed walking across open floor (no snags)', () => {
    // Facing -X, far from the wall.
    const { p, input } = setup(-10, -20, Math.PI / 2);
    input.setMove(InputSource.Script, 0, 1);
    let minLate = Infinity;
    step(p, input, 120, (i) => {
      if (i > 40) minLate = Math.min(minLate, Math.hypot(p.velocity.x, p.velocity.z));
    });
    expect(p.grounded).toBe(true);
    expect(minLate).toBeGreaterThan(GROUND_TUNING.walkSpeed * 0.95);
  });

  it('loses only the into-wall component when sliding along a wall', () => {
    // Running +X (yaw -90°) with a sideways component into the wall: ends pressed against it, still moving along Z.
    const { p, input } = setup(1.6, -10, -Math.PI / 2);
    input.setMove(InputSource.Script, -0.7, 0.7); // forward = +X, right = +Z
    step(p, input, 90);
    expect(p.pos.x).toBeLessThan(2.5);
    expect(Math.abs(p.velocity.z)).toBeGreaterThan(3);
  });
});

describe('slide and momentum', () => {
  const hs = (p: Player): number => Math.hypot(p.velocity.x, p.velocity.z);
  function sprint(): { p: Player; input: ActionState } {
    const r = setup(-60, 60, 0);
    r.input.setMove(InputSource.Script, 0, 1);
    r.input.setButton('sprint', InputSource.Script, true);
    step(r.p, r.input, 40);
    return r;
  }

  it('boosts on entry, then runs out on flat ground', () => {
    const { p, input } = sprint();
    const before = hs(p);
    input.setButton('descend', InputSource.Script, true);
    step(p, input, 2);
    expect(p.sliding).toBe(true);
    expect(hs(p)).toBeGreaterThan(before + 2);
    let ended = 0;
    step(p, input, 180, (i) => {
      if (!ended && !p.sliding) ended = i;
    });
    expect(ended).toBeGreaterThan(40);
  });

  it('does not start from a walk-up crawl or in the air', () => {
    const { p, input } = setup(-60, 60, 0);
    input.setButton('descend', InputSource.Script, true);
    step(p, input, 30);
    expect(p.slides).toBe(0);
  });

  it('a jump out of a slide carries more speed than sprinting, and landing does not clamp it', () => {
    const { p, input } = sprint();
    input.setButton('descend', InputSource.Script, true);
    step(p, input, 6);
    input.setButton('jump', InputSource.Script, true);
    step(p, input, 2);
    input.setButton('jump', InputSource.Script, false);
    input.setButton('descend', InputSource.Script, false);
    expect(p.grounded).toBe(false);
    step(p, input, 20);
    expect(hs(p)).toBeGreaterThan(GROUND_TUNING.sprintSpeed + 1.5);
    let landedSpeed = 0;
    step(p, input, 90, () => {
      if (!landedSpeed && p.grounded) landedSpeed = hs(p);
    });
    expect(landedSpeed).toBeGreaterThan(GROUND_TUNING.sprintSpeed + 1);
    step(p, input, 120);
    expect(hs(p)).toBeLessThan(GROUND_TUNING.sprintSpeed + 0.3);
  });

  it('one tap is a full slide, and a second tap ends it', () => {
    const { p, input } = sprint();
    const tap = (): void => {
      input.setButton('descend', InputSource.Script, true);
      step(p, input, 2);
      input.setButton('descend', InputSource.Script, false);
      step(p, input, 20);
    };
    tap();
    expect(p.sliding).toBe(true);
    tap();
    expect(p.sliding).toBe(false);
  });

  it('chained slide-jumps stay under the cap', () => {
    const { p, input } = sprint();
    let max = 0;
    input.setButton('descend', InputSource.Script, true);
    step(p, input, 900, () => {
      input.setButton('jump', InputSource.Script, p.sliding);
      max = Math.max(max, hs(p));
    });
    expect(p.slides).toBeGreaterThan(3);
    expect(max).toBeLessThanOrEqual(SLIDE_TUNING.jumpCap + 0.1);
  });

  it('landing from flight with the button held does not slide', () => {
    const { p, input } = sprint();
    p.setMovementMode('flight', null);
    input.setButton('descend', InputSource.Script, true);
    step(p, input, 60);
    p.setMovementMode('ground', null);
    step(p, input, 30);
    expect(p.slides).toBe(0);
  });

  it('mashing slide cannot farm speed', () => {
    const { p, input } = sprint();
    let max = 0;
    step(p, input, 400, (i) => {
      if (i % 6 === 0) input.setButton('descend', InputSource.Script, true);
      else if (i % 6 === 3) input.setButton('descend', InputSource.Script, false);
      max = Math.max(max, hs(p));
    });
    expect(max).toBeLessThanOrEqual(SLIDE_TUNING.boostCap + 0.5);
  });
});

describe('air jump and flight', () => {
  it('double-jumps once in the air, then needs the ground again', () => {
    const { p, input } = setup(-40, 20, 0);
    let peaks = 0;
    let lastVy = 0;
    step(p, input, 140, (i) => {
      // Jump, then press again twice in the air: only the first air press counts.
      const press = i === 2 || i === 34 || i === 52;
      input.setButton('jump', InputSource.Script, press);
      if (lastVy > 0 && p.velocity.y <= 0) peaks++;
      lastVy = p.velocity.y;
    });
    expect(p.airJumpCount).toBe(1);
    expect(peaks).toBe(2);
    expect(p.grounded).toBe(true);
  });

  it('holding jump hangs longer at the apex than a tap', () => {
    const airtime = (hold: boolean): number => {
      const { p, input } = setup(-80, 20, 0);
      step(p, input, 5);
      let frames = 0;
      let left = false;
      step(p, input, 150, (i) => {
        input.setButton('jump', InputSource.Script, i === 1 || (hold && i > 1));
        if (!p.grounded) {
          left = true;
          frames++;
        }
      });
      expect(left).toBe(true);
      return frames;
    };
    expect(airtime(true)).toBeGreaterThan(airtime(false) + 3);
  });

  it('flight takes off from the ground and lands again on touch-down', () => {
    const { p, input } = setup(-60, 20, 0);
    step(p, input, 5);
    p.setMovementMode('flight', { type: 'movement_mode', mode: 'toggle', speed: 18, boostSpeed: 48, verticalSpeed: 13, accel: 4.5, boostDrain: 10 });
    step(p, input, 40);
    expect(p.mode).toBe('flight');
    expect(p.pos.y).toBeGreaterThan(1.5);
    // Descend onto the floor: touching it ends flight.
    input.setButton('descend', InputSource.Script, true);
    step(p, input, 120);
    expect(p.mode).toBe('ground');
    expect(p.grounded).toBe(true);
  });

  it('takeoff clears head height and forward flight at the default camera pitch stays airborne', () => {
    const { p, input } = setup(-60, 20, 0);
    step(p, input, 5);
    p.setMovementMode('flight', { type: 'movement_mode', mode: 'toggle', speed: 18, boostSpeed: 48, verticalSpeed: 13, accel: 4.5, boostDrain: 10 });
    step(p, input, 60);
    expect(p.pos.y).toBeGreaterThan(3);
    p.viewPitch = -0.12; // the camera's resting pitch
    input.setMove(InputSource.Script, 0, 1);
    step(p, input, 120);
    expect(p.mode).toBe('flight');
    expect(p.pos.y).toBeGreaterThan(2.5);
  });
});

describe('wall-run', () => {
  /** Sprint north (-Z) alongside the wall, jump, keep pushing forward and slightly into it. */
  function runAlongWall(jumpAt = 30): { p: Player; input: ActionState; caught: number; maxRun: number } {
    const { p, input } = setup(1.7, 20, 0);
    input.setMove(InputSource.Script, 0.35, 1); // right = +X (toward the wall)
    input.setButton('sprint', InputSource.Script, true);
    let caught = -1;
    let run = 0;
    let maxRun = 0;
    step(p, input, 200, (i) => {
      if (i === jumpAt) input.setButton('jump', InputSource.Script, true);
      if (i === jumpAt + 2) input.setButton('jump', InputSource.Script, false);
      if (p.wall.mode === 'run') {
        if (caught < 0) caught = i;
        run++;
        maxRun = Math.max(maxRun, run);
      } else run = 0;
    });
    return { p, input, caught, maxRun };
  }

  it('catches a wall at speed and lets go within maxTime', () => {
    const r = runAlongWall();
    expect(r.caught).toBeGreaterThan(0);
    expect(r.maxRun * DT).toBeLessThanOrEqual(WALL_TUNING.maxTime + DT * 2);
    expect(r.maxRun * DT).toBeGreaterThan(0.3);
  });

  it('does not catch a wall when moving slowly', () => {
    const { p, input } = setup(1.7, 20, 0);
    input.setMove(InputSource.Script, 0.35, 0.3); // walk at ~2 m/s
    let caught = false;
    step(p, input, 120, (i) => {
      if (i === 30) input.setButton('jump', InputSource.Script, true);
      if (i === 32) input.setButton('jump', InputSource.Script, false);
      if (p.wall.mode !== 'none') caught = true;
    });
    expect(caught).toBe(false);
  });

  it('wall-jumps away from the wall on a fresh press and blocks re-catching it right away', () => {
    const { p, input } = setup(1.7, 20, 0);
    input.setMove(InputSource.Script, 0.35, 1);
    input.setButton('sprint', InputSource.Script, true);
    let jumpedAt = -1;
    let recaughtWithin = false;
    step(p, input, 160, (i) => {
      if (i === 30) input.setButton('jump', InputSource.Script, true);
      if (i === 32) input.setButton('jump', InputSource.Script, false);
      if (jumpedAt < 0 && p.wall.mode === 'run' && i > 45) {
        input.setButton('jump', InputSource.Script, true);
        jumpedAt = i;
      } else if (jumpedAt > 0 && i === jumpedAt + 2) input.setButton('jump', InputSource.Script, false);
      if (jumpedAt > 0 && i > jumpedAt && i < jumpedAt + WALL_TUNING.regrab / DT - 2 && p.wall.mode === 'run') recaughtWithin = true;
      if (jumpedAt > 0 && i === jumpedAt + 3) {
        expect(p.velocity.x).toBeLessThan(-4); // pushed away from the wall (normal −X)
        expect(p.velocity.y).toBeGreaterThan(4);
      }
    });
    expect(jumpedAt).toBeGreaterThan(0);
    expect(p.wallJumps).toBe(1);
    expect(recaughtWithin).toBe(false);
  });

  /** Face the wall head-on, jump and keep pushing; kick off every time a climb starts when `kick` is set. */
  function climbFacingWall(kick: boolean, startY = 0.95, fall = 0): { p: Player; input: ActionState; climbs: number; touchedGround: boolean } {
    const { p, input } = setup(1.2, 0, -Math.PI / 2);
    p.teleport(new THREE.Vector3(startY > 1 ? 0.6 : 1.2, startY, 0), -Math.PI / 2);
    p.velocity.y = -fall;
    input.setMove(InputSource.Script, 0, 1);
    let climbs = 0;
    let was = false;
    let release = -1;
    let left = startY > 1;
    let touchedGround = false;
    step(p, input, 150, (i) => {
      if (startY < 1 && i === 5) input.setButton('jump', InputSource.Script, true);
      if (startY < 1 && i === 7) input.setButton('jump', InputSource.Script, false);
      if (!p.grounded) left = true;
      else if (left && climbs > 0) touchedGround = true;
      const climbing = p.wall.mode === 'climb';
      if (climbing && !was && !touchedGround) {
        climbs++;
        if (kick && climbs < 3) release = i + 8;
      }
      was = climbing;
      if (release > 0 && i === release - 4) input.setButton('jump', InputSource.Script, true);
      if (i === release) input.setButton('jump', InputSource.Script, false);
    });
    return { p, input, climbs, touchedGround };
  }

  it('kick off a wall, come back to the same wall, and jump again', () => {
    const r = climbFacingWall(true, 6);
    expect(r.climbs).toBeGreaterThanOrEqual(3);
    expect(r.p.wallJumps).toBeGreaterThanOrEqual(2);
  });

  it('without a kick one climb is all you get until you land', () => {
    expect(climbFacingWall(false).climbs).toBe(1);
  });

  it('a facade can be caught out of a fast fall', () => {
    expect(climbFacingWall(false, 9, 14).climbs).toBe(1);
  });

  it('the double jump is back after touching the same wall again', () => {
    const { p, input } = setup(0.6, 0, -Math.PI / 2);
    p.teleport(new THREE.Vector3(0.6, 5, 0), -Math.PI / 2);
    input.setMove(InputSource.Script, 0, 1);
    let phase = 0;
    let at = 0;
    const press = (i: number): void => {
      input.setButton('jump', InputSource.Script, true);
      at = i;
      phase++;
    };
    step(p, input, 260, (i) => {
      if (i === at + 2) input.setButton('jump', InputSource.Script, false);
      const climbing = p.wall.mode === 'climb';
      // climb → kick → double jump → climb the same wall → kick → double jump
      if ((phase === 0 || phase === 2) && climbing && i > at + 6) press(i);
      else if ((phase === 1 || phase === 3) && !climbing && i > at + 8) press(i);
    });
    expect(phase).toBe(4);
    expect(p.wallJumps).toBe(2);
    expect(p.airJumpCount).toBe(2);
  });

  it('resets wall state on teleport', () => {
    const r = runAlongWall();
    r.p.teleport(new THREE.Vector3(-20, 0.95, -20), 0);
    expect(r.p.wall.mode).toBe('none');
    expect(r.p.wall.coyote).toBe(0);
    expect(r.p.wall.climbUsed).toBe(false);
  });
});

describe('mantle', () => {
  it('pulls up onto a ledge above jump height', () => {
    // Facing -Z (yaw 0), 4 m in front of the block's face.
    const { p, input } = setup(-30, -44, 0);
    input.setMove(InputSource.Script, 0, 1);
    step(p, input, 20);
    input.setButton('jump', InputSource.Script, true);
    step(p, input, 2);
    input.setButton('jump', InputSource.Script, false);
    step(p, input, 38);
    input.setMove(InputSource.Script, 0, 0);
    step(p, input, 30);
    expect(p.mantles).toBe(1);
    expect(p.grounded).toBe(true);
    expect(p.pos.y - 0.9).toBeGreaterThan(2.5); // feet on top
    expect(p.pos.z).toBeLessThan(-48);
  });

  it('does not mantle onto a wall that is too tall', () => {
    const { p, input } = setup(1.5, 20, -Math.PI / 2);
    input.setMove(InputSource.Script, 0, 1);
    input.setButton('jump', InputSource.Script, true);
    step(p, input, 2);
    input.setButton('jump', InputSource.Script, false);
    step(p, input, 60);
    expect(p.mantles).toBe(0);
  });

  it('does not mantle onto a ledge with no room to stand', () => {
    const { p, input } = setup(30, -44, 0);
    input.setMove(InputSource.Script, 0, 1);
    step(p, input, 20);
    input.setButton('jump', InputSource.Script, true);
    step(p, input, 2);
    input.setButton('jump', InputSource.Script, false);
    // (Pushing on may wall-climb the tall face above and mantle its roof: that's fine.)
    let lowMantle = false;
    step(p, input, 120, () => {
      if (p.wall.mode === 'mantle' && p.wall.ledgeY < 3) lowMantle = true;
    });
    expect(lowMantle).toBe(false);
  });

  it('vaults a ledge from the ground with a jump press while pushing', () => {
    const { p, input } = setup(60, -46.6, 0);
    input.setMove(InputSource.Script, 0, 1);
    step(p, input, 12);
    input.setButton('jump', InputSource.Script, true);
    step(p, input, 2);
    input.setButton('jump', InputSource.Script, false);
    step(p, input, 30);
    input.setMove(InputSource.Script, 0, 0);
    step(p, input, 30);
    expect(p.mantles).toBe(1);
    expect(p.pos.y - 0.9).toBeGreaterThan(1.1);
  });
});

describe('shadow form and gliding', () => {
  it('walks through a wall while phased and comes out the far side, not stuck inside', () => {
    // Facing +X toward the wall at x = 2.5..3.5, starting at x = -2 (moving slowly, below wall-run speed).
    const { p, input } = setup(-2, 20, -Math.PI / 2);
    p.addStatus('phased', 1.2);
    input.setMove(InputSource.Script, 0, 1);
    step(p, input, 150);
    expect(p.pos.x).toBeGreaterThan(3.6);
    expect(p.hasStatus('phased')).toBe(false);
    expect(physics.overlapsStatic(p.pos.x, p.pos.y, p.pos.z, 0.3)).toBe(false);
  });

  it('is stopped by the same wall without phasing', () => {
    const { p, input } = setup(-2, 24, -Math.PI / 2);
    input.setMove(InputSource.Script, 0, 1);
    step(p, input, 150);
    expect(p.pos.x).toBeLessThan(2.5);
  });

  it('falls far slower while gliding', () => {
    const fall = (glide: boolean): number => {
      const { p, input } = setup(-40, 40, 0);
      p.teleport(new THREE.Vector3(-40, 30, 40), 0);
      if (glide) p.addStatus('gliding', 5);
      input.setButton('jump', InputSource.Script, true);
      step(p, input, 60);
      return 30 - p.pos.y;
    };
    expect(fall(true)).toBeLessThan(fall(false) * 0.5);
  });

  it('only glides while jump is held, and glides forward', () => {
    const { p, input } = setup(-40, 40, 0);
    p.teleport(new THREE.Vector3(-40, 30, 40), 0);
    p.addStatus('gliding', 5);
    step(p, input, 60);
    const dropped = 30 - p.pos.y;
    const { p: q, input: qi } = setup(-40, 40, 0);
    q.teleport(new THREE.Vector3(-40, 30, 40), 0);
    q.addStatus('gliding', 5);
    qi.setButton('jump', InputSource.Script, true);
    step(q, qi, 60);
    expect(30 - q.pos.y).toBeLessThan(dropped * 0.5);
    step(q, qi, 60);
    expect(Math.hypot(q.pos.x + 40, q.pos.z - 40)).toBeGreaterThan(3);
  });
});
