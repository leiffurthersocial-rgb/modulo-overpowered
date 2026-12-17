import { html, render, nothing } from 'lit-html';
import { SCALE_MAX, SCALE_MIN, TOUCH_BUTTON_NAMES, type TouchControls } from './touchControls';

/** Top-centre toolbar for the touch layout editor. */
export class TouchEditor {
  private readonly root: HTMLElement;
  active = false;

  constructor(
    parent: HTMLElement,
    private readonly touch: TouchControls,
  ) {
    this.root = document.createElement('div');
    parent.appendChild(this.root);
    touch.onEditSelect = () => this.draw();
  }

  /** Called once when editing ends (the game unpauses here). */
  onDone: (() => void) | null = null;

  begin(): void {
    this.active = true;
    this.touch.setEditing('attack');
    this.draw();
  }

  done(): void {
    if (!this.active) return;
    this.active = false;
    this.touch.saveLayout();
    this.touch.setEditing(null);
    this.draw();
    const cb = this.onDone;
    this.onDone = null;
    cb?.();
  }

  private scale(delta: number): void {
    const id = this.touch.selectedId;
    if (!id) return;
    this.touch.setButtonScale(id, this.touch.getButtonScale(id) + delta);
    this.draw();
  }

  private draw(): void {
    const id = this.touch.selectedId;
    if (!this.active || !id) {
      render(nothing, this.root);
      return;
    }
    const sc = this.touch.getButtonScale(id);
    render(
      html`<div class="tedit interactive" role="toolbar" aria-label="Touch layout editor">
        <div class="tedit-name">
          <b>${TOUCH_BUTTON_NAMES[id] ?? id}</b>
          <span>Drag to move</span>
        </div>
        <div class="tedit-size">
          <button aria-label="Smaller" @click=${() => this.scale(-0.1)}>-</button>
          <input
            type="range"
            min=${SCALE_MIN}
            max=${SCALE_MAX}
            step="0.05"
            .value=${String(sc)}
            aria-label="Button size"
            @input=${(e: Event) => {
              this.touch.setButtonScale(id, Number((e.target as HTMLInputElement).value));
              this.draw();
            }}
          />
          <button aria-label="Larger" @click=${() => this.scale(0.1)}>+</button>
          <span class="tedit-val">${sc.toFixed(2)}×</span>
        </div>
        <button @click=${() => (this.touch.resetLayout(id), this.draw())}>Reset</button>
        <button class="primary" @click=${() => this.done()}>Done</button>
      </div>`,
      this.root,
    );
  }
}
