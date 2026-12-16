/**
 * ECS-lite. Entities are integers; components are plain data held in dense
 * stores (swap-remove keeps iteration cache-friendly and allocation-free).
 * Systems live in src/systems and run in the fixed order defined in Game.ts.
 */
export type Entity = number;

export class ComponentStore<T> {
  readonly entities: Entity[] = [];
  readonly data: T[] = [];
  private readonly index = new Map<Entity, number>();

  get size(): number {
    return this.entities.length;
  }

  add(e: Entity, value: T): T {
    const existing = this.index.get(e);
    if (existing !== undefined) {
      this.data[existing] = value;
      return value;
    }
    this.index.set(e, this.entities.length);
    this.entities.push(e);
    this.data.push(value);
    return value;
  }

  get(e: Entity): T | undefined {
    const i = this.index.get(e);
    return i === undefined ? undefined : this.data[i];
  }

  has(e: Entity): boolean {
    return this.index.has(e);
  }

  remove(e: Entity): T | undefined {
    const i = this.index.get(e);
    if (i === undefined) return undefined;
    const removed = this.data[i];
    const last = this.entities.length - 1;
    if (i !== last) {
      const movedEntity = this.entities[last]!;
      this.entities[i] = movedEntity;
      this.data[i] = this.data[last]!;
      this.index.set(movedEntity, i);
    }
    this.entities.pop();
    this.data.pop();
    this.index.delete(e);
    return removed;
  }

  clear(): void {
    this.entities.length = 0;
    this.data.length = 0;
    this.index.clear();
  }
}

export class EntityRegistry {
  private nextId: Entity = 1;
  private readonly alive = new Set<Entity>();
  private readonly pendingDestroy: Entity[] = [];
  private readonly stores: ComponentStore<unknown>[] = [];
  private readonly destroyHooks: ((e: Entity) => void)[] = [];

  register<T>(store: ComponentStore<T>): ComponentStore<T> {
    this.stores.push(store as ComponentStore<unknown>);
    return store;
  }

  /** Called before an entity's components are removed (e.g. free physics bodies). */
  onDestroy(hook: (e: Entity) => void): void {
    this.destroyHooks.push(hook);
  }

  create(): Entity {
    const e = this.nextId++;
    this.alive.add(e);
    return e;
  }

  isAlive(e: Entity): boolean {
    return this.alive.has(e);
  }

  get count(): number {
    return this.alive.size;
  }

  /** Deferred: entities are removed at the end of the frame via flush(). */
  destroy(e: Entity): void {
    if (this.alive.has(e)) this.pendingDestroy.push(e);
  }

  flush(): void {
    for (let i = 0; i < this.pendingDestroy.length; i++) {
      const e = this.pendingDestroy[i]!;
      if (!this.alive.has(e)) continue;
      for (const hook of this.destroyHooks) hook(e);
      for (const s of this.stores) s.remove(e);
      this.alive.delete(e);
    }
    this.pendingDestroy.length = 0;
  }
}
