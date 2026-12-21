import { html, type TemplateResult } from 'lit-html';
import type { Game } from '../game/Game';
import { CATEGORY_LIST } from '../content/powers';
import { icon } from './icons';
import { categoryColor } from './theme';

/** Title screen over the live city: pick an element (the hero wears it right away) and play. */
export function titleScreen(game: Game, play: () => void, redraw: () => void): TemplateResult {
  const cat = game.loadout.primary;
  const pick = (id: string): void => {
    game.loadout.setPrimary(id, false);
    game.saveLoadout();
    redraw();
  };
  return html`<div class="title" style="--c:${categoryColor(cat)}">
    <div class="title-body">
      <h1 class="logo">Modulo<br /><span>Overpowered</span></h1>
      <p class="tagline">Nine elements, one city, no limits.</p>
      <div class="title-cats" role="radiogroup" aria-label="Starting element">
        ${CATEGORY_LIST.map(
          (c) => html`<button
            class="title-cat ${c.id === cat.id ? 'on' : ''}"
            style="--c:${categoryColor(c)}"
            role="radio"
            aria-checked=${c.id === cat.id}
            aria-label=${c.name}
            @click=${() => pick(c.id)}
          >
            ${icon(c.icon, 'currentColor', 2.4)}
          </button>`,
        )}
      </div>
      <p class="title-pick"><strong>${cat.name}</strong>${game.loadout.slots.slice(0, 4).map((p) => html`<span>${p?.name ?? ''}</span>`)}</p>
      <button class="primary start-btn" @click=${play}>Play</button>
    </div>
  </div>`;
}
