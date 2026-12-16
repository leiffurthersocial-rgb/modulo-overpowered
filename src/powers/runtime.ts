import * as THREE from 'three/webgpu';
import type { Entity } from '../core/ecs';
import type { ActionState, ButtonAction } from '../input/actions';
import type { Feedback, PowerDef, Trigger } from './schema';
import type { Loadout } from './loadout';
import { ACTIVE_SLOTS } from './loadout';
import { executeEffect, type AbilityServices } from './primitives';
import { GROUPS } from '../physics/physics';

/** One activation of a power. Allocated per activation (rare), never per frame. */
export interface PowerInstance {
  def: PowerDef;
  /** 0..3 active slot, 4 = movement slot. */
  slot: number;
  charge: number;
  charging: boolean;
  elapsed: number;
  ended: boolean;
  fired: boolean[];
  impactPoint: THREE.Vector3;
  contactPoint: THREE.Vector3;
  contactHits: Set<Entity>;
  /** Entities hit by the last area_effect (for status_effect target 'area'). */
  areaHits: Entity[];
  /** Entity that caused an impact (excluded from its own area effect). */
  source: Entity | -1;
  /** Remaining sustained self-impulse time with contact checks. */
  contactRadius: number;
  /** Outstanding projectiles / thrown objects keeping the instance alive. */
  pending: number;
}

export interface PowerEvents {
  onActivate?(inst: PowerInstance): void;
  onDenied?(def: PowerDef, reason: string): void;
  onFeedback(fb: Feedback, inst: PowerInstance, at: THREE.Vector3): void;
}

const SLOT_ACTIONS: ButtonAction[] = ['power1', 'power2', 'power3', 'power4'];
const MOVEMENT_SLOT = ACTIVE_SLOTS;
const _tmp: Entity[] = [];
const _at = new THREE.Vector3();

export class PowerRuntime {
  readonly instances: PowerInstance[] = [];
  /** Charging instance per slot (hold_charge powers). */
  readonly charging: (PowerInstance | null)[] = new Array<PowerInstance | null>(ACTIVE_SLOTS).fill(null);
  movementActive: PowerInstance | null = null;

  constructor(
    private readonly loadout: Loadout,
    private readonly svc: AbilityServices,
    private readonly events: PowerEvents,
  ) {}

  private create(def: PowerDef, slot: number): PowerInstance {
    return {
      def,
      slot,
      charge: 0,
      charging: false,
      elapsed: 0,
      ended: false,
      fired: new Array<boolean>(def.stages.length).fill(false),
      impactPoint: new THREE.Vector3(),
      contactPoint: new THREE.Vector3(),
      contactHits: new Set(),
      areaHits: [],
      source: -1,
      contactRadius: 0,
      pending: 0,
    };
  }

  /** Runs every stage listening to `trigger`, then ends the instance if listed in endOn. */
  trigger(inst: PowerInstance, trigger: Trigger): void {
    if (inst.ended && trigger !== 'impact') return;
    const stages = inst.def.stages;
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i]!;
      if (st.on !== trigger) continue;
      if (st.once && inst.fired[i]) continue;
      inst.fired[i] = true;
      for (const fx of st.effects) executeEffect(fx, inst, this.svc, this);
      if (st.feedback) {
        this.atFor(st.feedback.vfx?.at ?? 'self', inst, _at);
        this.events.onFeedback(st.feedback, inst, _at);
      }
    }
    if (inst.def.endOn.includes(trigger)) this.end(inst);
  }

  atFor(at: 'self' | 'impact' | 'contact' | 'hand', inst: PowerInstance, out: THREE.Vector3): THREE.Vector3 {
    switch (at) {
      case 'impact':
        return out.copy(inst.impactPoint);
      case 'contact':
        return out.copy(inst.contactPoint);
      case 'hand':
        return this.svc.handPosition(out);
      default:
        return out.copy(this.svc.player.pos).setY(this.svc.player.pos.y - 0.85);
    }
  }

  end(inst: PowerInstance): void {
    if (inst.ended) return;
    inst.ended = true;
    inst.charging = false;
    this.trigger(inst, 'end');
    if (this.movementActive === inst) this.movementActive = null;
  }

  private activate(def: PowerDef, slot: number, charge: number, existing?: PowerInstance): PowerInstance | null {
    if (!this.loadout.commit(def, charge)) {
      this.events.onDenied?.(def, this.loadout.canActivate(def, charge) ?? 'unknown');
      if (existing) existing.ended = true;
      return null;
    }
    const inst = existing ?? this.create(def, slot);
    inst.charge = charge;
    inst.charging = false;
    if (!existing) this.instances.push(inst);
    this.svc.player.aimFacing = 0.6;
    this.events.onActivate?.(inst);
    this.trigger(inst, 'activate');
    return inst;
  }

  /** Stage-free toggle for the movement slot (flight). */
  toggleMovement(): void {
    const def = this.loadout.movement;
    if (!def) return;
    if (this.movementActive && !this.movementActive.ended) {
      this.end(this.movementActive);
      return;
    }
    this.movementActive = this.activate(def, MOVEMENT_SLOT, 0);
  }

  /** Force-end everything (reset level, loadout change). */
  cancelAll(): void {
    for (const inst of this.instances) this.end(inst);
    this.instances.length = 0;
    this.charging.fill(null);
    this.movementActive = null;
  }

  fixedUpdate(dt: number, input: ActionState): void {
    const player = this.svc.player;
    // --- activation input
    for (let s = 0; s < ACTIVE_SLOTS; s++) {
      const def = this.loadout.slots[s];
      const action = SLOT_ACTIONS[s]!;
      if (!def) continue;
      let pressed = input.wasPressed(action);
      if (input.wasPressed('grab') && def.stages.some((st) => st.effects.some((e) => e.type === 'grab_throw'))) pressed = true;
      const mode = def.activation.mode;
      if (mode === 'press') {
        if (pressed) this.activate(def, s, 0);
      } else if (mode === 'hold_charge') {
        const ch = this.charging[s];
        if (pressed && !ch) {
          const reason = this.loadout.canActivate(def, 0);
          if (reason === null) {
            const inst = this.create(def, s);
            inst.charging = true;
            this.charging[s] = inst;
            this.instances.push(inst);
            player.aimFacing = 1;
            this.trigger(inst, 'charge_start');
          } else {
            this.events.onDenied?.(def, reason);
          }
        } else if (ch) {
          ch.charge = Math.min(1, ch.charge + dt / def.activation.chargeTime);
          player.aimFacing = Math.max(player.aimFacing, 0.3);
          if (!input.isDown(action) || input.wasReleased(action)) {
            this.charging[s] = null;
            const charge = Math.max(def.activation.minCharge, ch.charge);
            this.activate(def, s, charge, ch);
          }
        }
      } else if (mode === 'toggle' && pressed) {
        this.activate(def, s, 0);
      }
    }
    if (input.wasPressed('fly_toggle')) this.toggleMovement();

    // --- per-instance triggers
    for (let i = this.instances.length - 1; i >= 0; i--) {
      const inst = this.instances[i]!;
      if (!inst.charging) inst.elapsed += dt;
      if (!inst.ended && !inst.charging) {
        if (player.events.apex) this.trigger(inst, 'apex');
        if (player.events.landed > 0) this.trigger(inst, 'land');
        if (inst.contactRadius > 0 && player.override.active) {
          const n = this.svc.physics.overlapSphere(player.pos.x, player.pos.y, player.pos.z, inst.contactRadius, GROUPS.queryBodies, _tmp);
          for (let k = 0; k < n; k++) {
            const e = _tmp[k]!;
            if (inst.contactHits.has(e) || e === this.svc.world.held) continue;
            inst.contactHits.add(e);
            const t = this.svc.world.transform.get(e);
            if (t) inst.contactPoint.copy(t.pos);
            this.trigger(inst, 'contact');
          }
        } else if (inst.contactRadius > 0) {
          inst.contactRadius = 0;
        }
        if (inst.elapsed > inst.def.maxDuration) this.end(inst);
      }
      if ((inst.ended && inst.pending <= 0) || (inst.ended && inst.elapsed > 10)) {
        this.instances.splice(i, 1);
      }
    }
  }
}
