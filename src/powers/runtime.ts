import * as THREE from 'three/webgpu';
import type { Entity } from '../core/ecs';
import type { ActionState, ButtonAction } from '../input/actions';
import type { Feedback, Origin, PowerDef, Trigger } from './schema';
import type { DenyReason, Loadout } from './loadout';
import { SLOT_COUNT } from './loadout';
import { executeEffect, type AbilityServices } from './primitives';
import { GROUPS } from '../physics/physics';

/**
 * Lifecycle of one activation:
 *   tap:          press → casting (castTime, 'windup') → active ('activate')
 *   hold_charge:  press → charging ('charge_start') → release → casting → active
 *   aim_release:  press → aiming ('aim_start', target preview) → release → casting → active
 *   hold_channel: press → channeling ('windup' + 'activate', then 'tick' every interval) → release ('release')
 * An active instance ends on its own once nothing can still happen (no projectiles
 * in flight, no delayed stages, no sustained dash, no explicit `endOn`).
 */
export type Phase = 'charging' | 'aiming' | 'channeling' | 'casting' | 'active';

/** One activation of a power. Allocated per activation (rare), never per frame. */
export interface PowerInstance {
  def: PowerDef;
  slot: number;
  /** Category element (statuses / interactions) and accent color. */
  element: string;
  color: string;
  phase: Phase;
  charge: number;
  /** Seconds the button has been held while charging. */
  holdTime: number;
  elapsed: number;
  /** Cast time left before 'activate'. */
  castLeft: number;
  ended: boolean;
  fired: boolean[];
  impactPoint: THREE.Vector3;
  impactEntity: Entity | -1;
  contactPoint: THREE.Vector3;
  /** Ground target of aim_release powers. */
  targetPoint: THREE.Vector3;
  /** Yaw facing from the player to the target (walls). */
  targetYaw: number;
  contactHits: Set<Entity>;
  /** Entities hit by the last area_effect / chain (status_effect targets). */
  areaHits: Entity[];
  chainHits: Entity[];
  /** Entity that caused an impact (excluded from its own area effect). */
  source: Entity | -1;
  /** Radius of sustained self-impulse contact checks (dash). */
  contactRadius: number;
  /** Outstanding projectiles / thrown objects keeping the instance alive. */
  pending: number;
  /** Delayed stages: stage index + elapsed time to run at. */
  scheduled: { stage: number; at: number }[];
  /** Channel tick accumulator. */
  tickAcc: number;
  /** Combo step this activation plays (0 for non-combo powers). */
  comboStep: number;
  /** 'hit' already fired for this activation. */
  hitFired: boolean;
  /** Damage multiplier (Kinetic passive on thrown objects). */
  damageMul: number;
}

export interface PowerEvents {
  onActivate?(inst: PowerInstance): void;
  onDenied?(def: PowerDef, reason: Exclude<DenyReason, null>): void;
  onFeedback(fb: Feedback, inst: PowerInstance, at: THREE.Vector3): void;
}

/** Button per loadout slot: 3 category powers, the secondary, the movement power, the basic attack. */
export const SLOT_ACTIONS: readonly ButtonAction[] = ['power1', 'power2', 'power3', 'power4', 'movement', 'attack', 'dash', 'ultimate'];
/** Seconds a press made while busy (recovery, swap) is remembered. */
const BUFFER_TIME = 0.25;
const _tmp: Entity[] = [];
const _at = new THREE.Vector3();

export class PowerRuntime {
  readonly instances: PowerInstance[] = [];
  /** Instance held by its button (charging, aiming or channeling), if any. */
  held: PowerInstance | null = null;
  /** Seconds during which no new power can start (cast time + recovery). */
  lock = 0;
  private buffered = -1;
  private bufferT = 0;
  /** Simulation time (s), for combo windows. */
  private time = 0;
  private readonly combos = new Map<string, { step: number; at: number }>();

  constructor(
    private readonly loadout: Loadout,
    private readonly svc: AbilityServices,
    private readonly events: PowerEvents,
    private readonly identity: (def: PowerDef) => { element: string; color: string },
  ) {}

  private create(def: PowerDef, slot: number, phase: Phase): PowerInstance {
    const id = this.identity(def);
    const inst: PowerInstance = {
      def,
      slot,
      element: id.element,
      color: id.color,
      phase,
      charge: 0,
      holdTime: 0,
      elapsed: 0,
      castLeft: 0,
      ended: false,
      fired: new Array<boolean>(def.stages.length).fill(false),
      impactPoint: new THREE.Vector3(),
      impactEntity: -1,
      contactPoint: new THREE.Vector3(),
      targetPoint: new THREE.Vector3(),
      targetYaw: 0,
      contactHits: new Set(),
      areaHits: [],
      chainHits: [],
      source: -1,
      contactRadius: 0,
      pending: 0,
      scheduled: [],
      tickAcc: 0,
      damageMul: 1,
      comboStep: this.nextComboStep(def),
      hitFired: false,
    };
    this.instances.push(inst);
    return inst;
  }

  private nextComboStep(def: PowerDef): number {
    if (!def.combo) return 0;
    const c = this.combos.get(def.id);
    const step = c && this.time - c.at <= def.combo.window ? (c.step + 1) % def.combo.steps : 0;
    this.combos.set(def.id, { step, at: this.time });
    return step;
  }

  /** Runs every stage listening to `trigger` (or schedules it if delayed), then ends the instance if listed in endOn. */
  trigger(inst: PowerInstance, trigger: Trigger): void {
    if (inst.ended && trigger !== 'impact' && trigger !== 'hit' && trigger !== 'end') return;
    const stages = inst.def.stages;
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i]!;
      if (st.on !== trigger) continue;
      if (st.step !== undefined && st.step !== inst.comboStep) continue;
      if (st.once && inst.fired[i]) continue;
      inst.fired[i] = true;
      if (st.delay > 0) inst.scheduled.push({ stage: i, at: inst.elapsed + st.delay });
      else this.runStage(inst, i);
    }
    if (inst.def.endOn.includes(trigger)) this.end(inst);
  }

  private runStage(inst: PowerInstance, i: number): void {
    const st = inst.def.stages[i]!;
    for (const fx of st.effects) executeEffect(fx, inst, this.svc, this);
    if (st.feedback) {
      this.atFor(st.feedback.vfx?.at ?? st.feedback.decal?.at ?? st.feedback.light?.at ?? 'self', inst, _at);
      this.events.onFeedback(st.feedback, inst, _at);
    }
  }

  atFor(at: Origin, inst: PowerInstance, out: THREE.Vector3): THREE.Vector3 {
    switch (at) {
      case 'impact':
        return out.copy(inst.impactPoint);
      case 'contact':
        return out.copy(inst.contactPoint);
      case 'target':
        return out.copy(inst.targetPoint);
      case 'hand':
        return this.svc.handPosition(out);
      default:
        return out.copy(this.svc.player.pos).setY(this.svc.player.pos.y - 0.85);
    }
  }

  end(inst: PowerInstance): void {
    if (inst.ended) return;
    inst.ended = true;
    if (this.held === inst) this.held = null;
    this.trigger(inst, 'end');
  }

  /** Busy: another power is held, in its cast/recovery, or the category is swapping. */
  get busy(): boolean {
    return this.held !== null || this.lock > 0 || this.loadout.swapLock > 0;
  }

  /** Accepted press on a slot (input, touch, tests). */
  press(slot: number): void {
    const def = this.loadout.slots[slot] ?? null;
    if (!def) return;
    if (this.busy) {
      this.buffered = slot;
      this.bufferT = BUFFER_TIME;
      return;
    }
    const reason = this.loadout.canActivate(def, 0);
    if (reason !== null) {
      this.events.onDenied?.(def, reason);
      return;
    }
    const player = this.svc.player;
    switch (def.input) {
      case 'tap': {
        if (!this.loadout.commit(def)) return;
        this.startCast(this.create(def, slot, 'casting'));
        break;
      }
      case 'hold_charge': {
        const inst = this.create(def, slot, 'charging');
        this.held = inst;
        player.aimFacing = 1;
        this.trigger(inst, 'charge_start');
        break;
      }
      case 'aim_release': {
        const inst = this.create(def, slot, 'aiming');
        this.held = inst;
        this.updateAim(inst);
        this.trigger(inst, 'aim_start');
        break;
      }
      case 'hold_channel': {
        if (!this.loadout.commit(def)) return;
        const inst = this.create(def, slot, 'channeling');
        this.held = inst;
        inst.tickAcc = def.channel.tickInterval; // first tick immediately
        this.trigger(inst, 'windup');
        this.activate(inst);
        break;
      }
    }
  }

  private startCast(inst: PowerInstance): void {
    inst.phase = 'casting';
    inst.castLeft = inst.def.castTime;
    this.lock = inst.def.castTime + inst.def.recovery;
    this.svc.player.aimFacing = Math.max(this.svc.player.aimFacing, inst.def.castTime + 0.4);
    this.trigger(inst, 'windup');
    if (inst.castLeft <= 0) this.activate(inst);
  }

  private activate(inst: PowerInstance): void {
    if (inst.phase !== 'channeling') inst.phase = 'active';
    this.svc.player.aimFacing = Math.max(this.svc.player.aimFacing, 0.6);
    this.events.onActivate?.(inst);
    this.trigger(inst, 'activate');
  }

  private release(inst: PowerInstance): void {
    this.held = null;
    const def = inst.def;
    if (inst.phase === 'channeling') {
      this.trigger(inst, 'release');
      this.end(inst);
      this.lock = def.recovery;
      return;
    }
    if (inst.phase === 'charging') inst.charge = Math.max(def.charge.min, Math.min(inst.charge, this.loadout.affordableCharge(def)));
    if (!this.loadout.commit(def, inst.charge)) {
      this.events.onDenied?.(def, this.loadout.canActivate(def, inst.charge) ?? 'energy');
      inst.ended = true;
      return;
    }
    this.startCast(inst);
  }

  private updateAim(inst: PowerInstance): void {
    const a = inst.def.aim;
    const t = this.svc.groundTarget(a.range, inst.targetPoint);
    const p = this.svc.player.pos;
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    // Close-in aims snap under the caster (the reticle can't reach your own feet).
    if (a.snapToSelf > 0 && dx * dx + dz * dz < a.snapToSelf * a.snapToSelf && Math.abs(t.y - p.y) < 3) {
      t.x = p.x;
      t.z = p.z;
      inst.targetYaw = this.svc.player.viewYaw;
      return;
    }
    inst.targetYaw = Math.atan2(-dx, -dz);
  }

  /** Cancels a charging / aiming / channeling instance (swap, menus, drag-cancel on touch). */
  cancelHeld(): void {
    const h = this.held;
    if (!h) return;
    this.held = null;
    if (h.phase === 'channeling') this.trigger(h, 'release');
    h.ended = true;
    h.scheduled.length = 0;
  }

  /** Force-end everything (reset level, loadout change). */
  cancelAll(): void {
    this.cancelHeld();
    for (const inst of this.instances) {
      inst.scheduled.length = 0;
      this.end(inst);
    }
    this.instances.length = 0;
    this.lock = 0;
    this.buffered = -1;
  }

  /** Slot that owns the dedicated grab button (first slot with a grab_throw effect). */
  private grabSlot(): number {
    for (let s = 0; s < SLOT_COUNT; s++) {
      const d = this.loadout.slots[s];
      if (d && d.stages.some((st) => st.effects.some((e) => e.type === 'grab_throw'))) return s;
    }
    return -1;
  }

  fixedUpdate(dt: number, input: ActionState): void {
    const player = this.svc.player;
    this.time += dt;
    this.lock = Math.max(0, this.lock - dt);

    // --- presses (buffered while busy)
    for (let s = 0; s < SLOT_COUNT; s++) if (input.wasPressed(SLOT_ACTIONS[s]!)) this.press(s);
    if (input.wasPressed('grab')) {
      const g = this.grabSlot();
      if (g >= 0) this.press(g);
    }
    if (this.buffered >= 0) {
      this.bufferT -= dt;
      if (this.bufferT <= 0) this.buffered = -1;
      else if (!this.busy) {
        const s = this.buffered;
        this.buffered = -1;
        this.press(s);
      }
    }

    // --- the held instance follows its button
    const h = this.held;
    if (h) {
      const action = SLOT_ACTIONS[h.slot]!;
      const down = input.isDown(action) || (h.slot === this.grabSlot() && input.isDown('grab'));
      const def = h.def;
      if (h.phase === 'charging') {
        h.holdTime += dt;
        if (h.holdTime > def.charge.delay) h.charge = Math.min(this.loadout.affordableCharge(def), h.charge + dt / def.charge.time);
        player.aimFacing = Math.max(player.aimFacing, 0.3);
        if (!down) this.release(h);
      } else if (h.phase === 'aiming') {
        this.updateAim(h);
        if (!down) this.release(h);
      } else if (h.phase === 'channeling') {
        player.aimFacing = Math.max(player.aimFacing, 0.3);
        h.tickAcc += dt;
        let ok = this.loadout.drain(def.drainPerSecond * dt);
        while (ok && h.tickAcc >= def.channel.tickInterval) {
          h.tickAcc -= def.channel.tickInterval;
          this.trigger(h, 'tick');
        }
        if (h.elapsed > def.channel.maxDuration) ok = false;
        if (!down || !ok) this.release(h);
      }
    }

    // --- per-instance progress and world triggers
    for (let i = this.instances.length - 1; i >= 0; i--) {
      const inst = this.instances[i]!;
      if (inst.phase !== 'charging' && inst.phase !== 'aiming') inst.elapsed += dt;
      if (!inst.ended) {
        if (inst.phase === 'casting') {
          inst.castLeft -= dt;
          if (inst.castLeft <= 0) this.activate(inst);
        }
        if (inst.phase === 'active') {
          if (player.events.apex) this.trigger(inst, 'apex');
          if (player.events.landed > 0) this.trigger(inst, 'land');
          this.contacts(inst);
        }
      }
      // Delayed stages run even after the triggering phase finished.
      for (let k = inst.scheduled.length - 1; k >= 0; k--) {
        const sch = inst.scheduled[k]!;
        if (inst.elapsed >= sch.at) {
          inst.scheduled.splice(k, 1);
          this.runStage(inst, sch.stage);
        }
      }
      if (!inst.ended) {
        const waiting =
          inst.phase !== 'active' || inst.pending > 0 || inst.scheduled.length > 0 || inst.contactRadius > 0 || inst.def.endOn.length > 0;
        if (!waiting || inst.elapsed > inst.def.maxDuration) this.end(inst);
      }
      if (inst.ended && ((inst.pending <= 0 && inst.scheduled.length === 0) || inst.elapsed > inst.def.maxDuration + 6)) {
        this.instances.splice(i, 1);
      }
    }
  }

  /** Sustained self-impulse (dash): bodies overlapping the player fire 'contact' once each. */
  private contacts(inst: PowerInstance): void {
    if (inst.contactRadius <= 0) return;
    const player = this.svc.player;
    if (!player.override.active) {
      inst.contactRadius = 0;
      return;
    }
    const n = this.svc.physics.overlapSphere(player.pos.x, player.pos.y, player.pos.z, inst.contactRadius, GROUPS.queryBodies, _tmp);
    for (let k = 0; k < n; k++) {
      const e = _tmp[k]!;
      if (inst.contactHits.has(e) || e === this.svc.world.held) continue;
      inst.contactHits.add(e);
      const t = this.svc.world.transform.get(e);
      if (t) inst.contactPoint.copy(t.pos);
      this.trigger(inst, 'contact');
    }
  }
}
