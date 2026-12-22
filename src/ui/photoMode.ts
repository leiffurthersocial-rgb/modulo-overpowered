import { html, render, nothing } from 'lit-html';
import type { Game } from '../game/Game';

/** Freezes the moment, hides the interface and lets the player frame and save a picture. */
export class PhotoMode {
  active = false;
  private readonly el: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
  ) {
    this.el = document.createElement('div');
    parent.appendChild(this.el);
  }

  enter(): void {
    if (this.active) return;
    this.active = this.game.photo = this.game.paused = true;
    document.documentElement.classList.add('photo');
    this.draw();
  }

  exit = (): void => {
    if (!this.active) return;
    this.active = this.game.photo = this.game.paused = false;
    this.game.cam.baseFov = this.game.settings.fov;
    document.documentElement.classList.remove('photo');
    render(nothing, this.el);
  };

  private save = (): void => {
    // The WebGPU canvas is only readable right after a frame was drawn.
    this.game.afterRender = () =>
      this.game.renderer.domElement.toBlob((blob) => {
        if (!blob) return this.game.events.emit('toast', 'Could not save the picture');
        const file = new File([blob], 'modulo-overpowered.png', { type: 'image/png' });
        // iPads save pictures through the share sheet; desktops download.
        if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
          void navigator.share({ files: [file] }).catch(() => undefined);
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      }, 'image/png');
  };

  private draw(): void {
    render(
      html`<div class="photo-bar interactive">
        <label>Zoom
          <input type="range" min="20" max="90" step="1" .value=${String(110 - this.game.cam.baseFov)} aria-label="Zoom"
            @input=${(e: Event) => (this.game.cam.baseFov = 110 - Number((e.target as HTMLInputElement).value))} />
        </label>
        <button class="primary" @click=${this.save}>Save picture</button>
        <button @click=${this.exit}>Done</button>
      </div>`,
      this.el,
    );
  }
}
