import * as THREE from 'three';
import { CATEGORIES } from '../content/powers';
import type { Game } from '../game/Game';
import { categoryColor } from './theme';

/**
 * Floating damage numbers over hit targets. Pooled DOM nodes, positioned by projecting the
 * hit point each frame. Hits on the same target within MERGE_S add into one number, so
 * damage-over-time ticks and multi-hit beams read as one growing total instead of spam.
 */
const POOL = 24;
const LIFE = 0.85;
const MERGE_S = 0.3;

interface Num {
  el: HTMLDivElement;
  entity: number;
  amount: number;
  age: number;
  pos: THREE.Vector3;
  driftX: number;
}

const _p = new THREE.Vector3();

export class DamageNumbers {
  private readonly layer: HTMLDivElement;
  private readonly nums: Num[] = [];
  private next = 0;
  private readonly reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  enabled = true;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
  ) {
    this.layer = document.createElement('div');
    this.layer.className = 'dmg-layer';
    parent.appendChild(this.layer);
    for (let i = 0; i < POOL; i++) {
      const el = document.createElement('div');
      el.className = 'dmg';
      el.style.display = 'none';
      this.layer.appendChild(el);
      this.nums.push({ el, entity: -1, amount: 0, age: LIFE, pos: new THREE.Vector3(), driftX: 0 });
    }
    game.events.on('damage', ({ entity, amount, element, at }) => this.add(entity, amount, element, at));
  }

  private add(entity: number, amount: number, element: string, at: THREE.Vector3): void {
    if (!this.enabled || amount < 0.5) return;
    let n = this.nums.find((x) => x.entity === entity && x.age < MERGE_S);
    if (n) {
      n.amount += amount;
      n.age = Math.min(n.age, 0.05); // re-pop
    } else {
      n = this.nums[this.next]!;
      this.next = (this.next + 1) % POOL;
      n.entity = entity;
      n.amount = amount;
      n.age = 0;
      n.driftX = (Math.random() - 0.5) * 30;
      let cat;
      for (const c of CATEGORIES.values()) if (c.element === element) cat = c;
      n.el.style.color = cat ? categoryColor(cat) : '#ffffff';
    }
    n.pos.copy(at);
    n.pos.y += 1.2;
    n.el.textContent = String(Math.round(n.amount));
    // Bigger hits print bigger.
    n.el.style.fontSize = `${Math.round(22 + Math.min(22, n.amount * 0.4))}px`;
    n.el.classList.toggle('big', n.amount >= 30);
    n.el.style.display = '';
  }

  update(dt: number): void {
    const cam = this.game.cam.camera;
    const w = this.layer.clientWidth;
    const h = this.layer.clientHeight;
    for (const n of this.nums) {
      if (n.age >= LIFE) continue;
      n.age += dt;
      if (n.age >= LIFE) {
        n.el.style.display = 'none';
        n.entity = -1;
        continue;
      }
      _p.copy(n.pos).project(cam);
      if (_p.z > 1) {
        n.el.style.opacity = '0';
        continue;
      }
      const t = n.age / LIFE;
      const rise = this.reduced ? 0 : 46 * (1 - (1 - t) * (1 - t));
      const pop = this.reduced ? 1 : n.age < 0.08 ? 1.35 - (n.age / 0.08) * 0.35 : 1;
      const x = (_p.x * 0.5 + 0.5) * w + (this.reduced ? 0 : n.driftX * t);
      const y = (-_p.y * 0.5 + 0.5) * h - rise;
      n.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${pop.toFixed(3)})`;
      n.el.style.opacity = (t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35).toFixed(3);
    }
  }
}
