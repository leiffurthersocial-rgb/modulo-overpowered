import RAPIER from '@dimforge/rapier3d-compat';
import type { Entity } from '../core/ecs';
import { FIXED_DT } from '../core/clock';

export type Rapier = typeof RAPIER;
export type RigidBody = RAPIER.RigidBody;
export type Collider = RAPIER.Collider;

/** Collision group bits. */
export const Group = {
  Static: 1 << 0,
  Dynamic: 1 << 1,
  Player: 1 << 2,
  Dummy: 1 << 3,
  Held: 1 << 4,
} as const;

export function groups(membership: number, filter: number): number {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

export const GROUPS = {
  static: groups(Group.Static, 0xffff),
  /** Fixed breakable props (planters, bollards, summoned walls): solid world for rays,
   *  camera and wall-running, and still hit by power queries. */
  fixedProp: groups(Group.Static | Group.Dynamic, Group.Static | Group.Dynamic | Group.Player | Group.Dummy | Group.Held),
  dynamic: groups(Group.Dynamic, Group.Static | Group.Dynamic | Group.Player | Group.Dummy | Group.Held),
  dummy: groups(Group.Dummy, Group.Static | Group.Dynamic | Group.Dummy | Group.Player | Group.Held),
  player: groups(Group.Player, Group.Static | Group.Dynamic | Group.Dummy),
  held: groups(Group.Held, Group.Static | Group.Dynamic | Group.Dummy),
  /** Phased player (Shadow Form): touches nothing. */
  phased: groups(Group.Player, 0),
  /** Camera/aim rays: only static world. */
  queryStatic: groups(0xffff, Group.Static),
  /** Aim ray: anything but the player and held props. */
  queryAim: groups(0xffff, Group.Static | Group.Dynamic | Group.Dummy),
  queryBodies: groups(0xffff, Group.Dynamic | Group.Dummy),
} as const;

export interface ShapeSpec {
  shape: 'box' | 'cylinder' | 'ball' | 'capsule';
  /** box: [w,h,d]; cylinder/capsule: [radius, height]; ball: [radius]. */
  size: number[];
}

export interface RayHit {
  entity: Entity | -1;
  distance: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

export class Physics {
  readonly world: RAPIER.World;
  readonly colliderEntity = new Map<number, Entity>();
  private readonly ray: RAPIER.Ray;
  private readonly ball: RAPIER.Ball;
  gravityY = -20;

  private constructor(readonly R: Rapier) {
    this.world = new R.World({ x: 0, y: this.gravityY, z: 0 });
    this.world.timestep = FIXED_DT;
    this.ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.ball = new R.Ball(1);
  }

  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics(RAPIER);
  }

  setGravityScale(scale: number): void {
    this.world.gravity = { x: 0, y: this.gravityY * scale, z: 0 };
  }

  step(): void {
    this.world.step();
  }

  colliderDesc(spec: ShapeSpec): RAPIER.ColliderDesc {
    const R = this.R;
    const s = spec.size;
    switch (spec.shape) {
      case 'box':
        return R.ColliderDesc.cuboid(s[0]! / 2, s[1]! / 2, s[2]! / 2);
      case 'cylinder':
        return R.ColliderDesc.cylinder(s[1]! / 2, s[0]!);
      case 'capsule':
        return R.ColliderDesc.capsule(Math.max(0.01, s[1]! / 2 - s[0]!), s[0]!);
      case 'ball':
        return R.ColliderDesc.ball(s[0]!);
    }
  }

  addStatic(spec: ShapeSpec, pos: { x: number; y: number; z: number }, quat?: { x: number; y: number; z: number; w: number }): Collider {
    const desc = this.colliderDesc(spec)
      .setTranslation(pos.x, pos.y, pos.z)
      .setCollisionGroups(GROUPS.static)
      .setFriction(0.8);
    if (quat) desc.setRotation(quat);
    return this.world.createCollider(desc);
  }

  addDynamic(
    entity: Entity,
    spec: ShapeSpec,
    mass: number,
    pos: { x: number; y: number; z: number },
    quat: { x: number; y: number; z: number; w: number },
    opts: { dummy?: boolean; friction?: number; restitution?: number; angularDamping?: number; fixed?: boolean } = {},
  ): { body: RigidBody; collider: Collider } {
    const R = this.R;
    const bodyDesc = (opts.fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic())
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation(quat)
      .setCcdEnabled(true)
      .setLinearDamping(0.05)
      .setAngularDamping(opts.angularDamping ?? 0.3);
    const body = this.world.createRigidBody(bodyDesc);
    const desc = this.colliderDesc(spec)
      .setMass(mass)
      .setFriction(opts.friction ?? 0.7)
      .setRestitution(opts.restitution ?? 0.1)
      .setCollisionGroups(opts.dummy ? GROUPS.dummy : opts.fixed ? GROUPS.fixedProp : GROUPS.dynamic)
      .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
      // Fixed bodies have a nominal mass: never let resting contacts count as impacts.
      .setContactForceEventThreshold(opts.fixed ? 1e9 : mass * 60);
    const collider = this.world.createCollider(desc, body);
    this.colliderEntity.set(collider.handle, entity);
    return { body, collider };
  }

  removeBody(body: RigidBody): void {
    for (let i = 0; i < body.numColliders(); i++) this.colliderEntity.delete(body.collider(i).handle);
    this.world.removeRigidBody(body);
  }

  entityOf(collider: Collider): Entity | -1 {
    return this.colliderEntity.get(collider.handle) ?? -1;
  }

  /** Raycast; writes into `out` and returns true on hit. */
  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    filterGroups: number,
    out: RayHit,
    excludeBody?: RigidBody,
  ): boolean {
    this.ray.origin = { x: ox, y: oy, z: oz };
    this.ray.dir = { x: dx, y: dy, z: dz };
    const hit = this.world.castRayAndGetNormal(this.ray, maxDist, true, undefined, filterGroups, undefined, excludeBody);
    if (!hit) return false;
    out.distance = hit.timeOfImpact;
    out.x = ox + dx * hit.timeOfImpact;
    out.y = oy + dy * hit.timeOfImpact;
    out.z = oz + dz * hit.timeOfImpact;
    out.nx = hit.normal.x;
    out.ny = hit.normal.y;
    out.nz = hit.normal.z;
    out.entity = this.entityOf(hit.collider);
    return true;
  }

  /** True if a sphere overlaps any static (level) collider. */
  overlapsStatic(x: number, y: number, z: number, radius: number): boolean {
    this.ball.radius = radius;
    let hit = false;
    this.world.intersectionsWithShape(
      { x, y, z },
      { x: 0, y: 0, z: 0, w: 1 },
      this.ball,
      () => {
        hit = true;
        return false;
      },
      undefined,
      GROUPS.queryStatic,
    );
    return hit;
  }

  /** Collects entities whose colliders intersect a sphere. Returns count written to `out`. */
  overlapSphere(x: number, y: number, z: number, radius: number, filterGroups: number, out: Entity[]): number {
    out.length = 0;
    this.ball.radius = radius;
    this.world.intersectionsWithShape(
      { x, y, z },
      { x: 0, y: 0, z: 0, w: 1 },
      this.ball,
      (c) => {
        const e = this.entityOf(c);
        if (e !== -1 && !out.includes(e)) out.push(e);
        return true;
      },
      undefined,
      filterGroups,
    );
    return out.length;
  }
}
