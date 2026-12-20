import { html, nothing, type TemplateResult } from 'lit-html';
import type { Game } from '../game/Game';
import { CATEGORIES, CATEGORY_LIST, powersOf } from '../content/powers';
import { INTERACTIONS } from '../content/interactions';
import { STATUS_DEFS } from '../content/statuses';
import type { CategoryDef, PowerDef } from '../powers/schema';
import { PRIMARY_SLOTS } from '../powers/loadout';
import { categoryColor, INPUT_LABEL, powerUiColor } from './theme';
import { icon } from './icons';

/** UI state of the Powers screen that survives redraws. */
export interface PowersScreenState {
  category: string;
  power: string;
}

const ROLE_LABEL: Record<PowerDef['role'], string> = { active: 'Power', movement: 'Movement', dash: 'Dash', basic: 'Basic attack', ultimate: 'Ultimate' };
const ROLE_ORDER: Record<PowerDef['role'], number> = { ultimate: -1, active: 0, movement: 1, dash: 2, basic: 3 };

/** Statuses a power can apply (first one per stage effect), for the stat table. */
function statusesOf(p: PowerDef): string[] {
  const out: string[] = [];
  for (const st of p.stages)
    for (const fx of st.effects) {
      const id = 'applies' in fx && fx.applies ? fx.applies.status : fx.type === 'status_effect' && fx.target !== 'self' ? fx.status : '';
      if (id && !out.includes(id)) out.push(id);
    }
  return out;
}

/** Interaction rules this category takes part in (as cause or by setting up the target status). */
function interactionsOf(c: CategoryDef): typeof INTERACTIONS {
  const applied = new Set(powersOf(c.id).flatMap(statusesOf));
  if (applied.has('chilled')) applied.add('frozen');
  return INTERACTIONS.filter(
    (r) =>
      r.when.element === c.element ||
      (r.when.kinetic === true && c.id === 'kinetic') ||
      (r.when.status !== undefined && applied.has(r.when.status)) ||
      r.target.some((t) => applied.has(t)),
  );
}

function statusName(id: string): string {
  return STATUS_DEFS.get(id)?.name ?? id;
}

/**
 * Full-screen Powers screen: category tabs (left), the category's powers (center),
 * the selected power's details and equip buttons (right), the current loadout and the
 * category's element interactions (bottom). Plain buttons throughout, so touch, mouse,
 * keyboard and the gamepad focus navigation all work the same way.
 */
export function powersScreen(game: Game, s: PowersScreenState, redraw: () => void, close: () => void): TemplateResult {
  const l = game.loadout;
  const cat = CATEGORIES.get(s.category) ?? l.primary;
  const powers = powersOf(cat.id).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.order - b.order);
  const sel = powers.find((p) => p.id === s.power) ?? powers[0];
  if (!sel) return html`<div class="ps"><header class="ps-head"><h2>Powers</h2><button class="primary" @click=${close}>Done</button></header></div>`;
  const color = categoryColor(cat);
  const pick = (c: CategoryDef) => {
    s.category = c.id;
    s.power = (powersOf(c.id).find((p) => p.role === 'active') ?? powersOf(c.id)[0])?.id ?? '';
    redraw();
  };
  const equip = (slot: number) => {
    game.runtime.cancelAll();
    // Category switch goes through the game (drops held props, speed passive, HUD event).
    game.setCategory(sel.category);
    l.equipPrimary(slot, sel.id);
    game.saveLoadout();
    redraw();
  };

  const slotOf = l.slotOf(sel);
  const stats: [string, string][] = [
    ['Input', INPUT_LABEL[sel.input]],
    ...Object.entries(sel.presentation.stats ?? {}).map(([k, v]): [string, string] => [k[0]!.toUpperCase() + k.slice(1), v]),
    ['Cooldown', sel.cooldown > 0 ? `${sel.cooldown} s` : 'None'],
  ];
  const statuses = statusesOf(sel);
  if (statuses.length && !stats.some(([k]) => k === 'Status')) stats.push(['Status', statuses.map(statusName).join(', ')]);

  const slotChip = (i: number) => {
    const p = l.slots[i];
    return html`<div class="ps-slot ${p?.id === sel.id ? 'on' : ''}" style="--c:${powerUiColor(p)}">
      <span class="ps-slot-n">${i + 1}</span><span class="ps-slot-name">${p?.name ?? 'Empty'}</span>
    </div>`;
  };

  return html`<div class="ps" style="--cat:${color}">
    <header class="ps-head">
      <h2>Powers</h2>
      <button class="primary" @click=${close}>Done</button>
    </header>
    <nav class="ps-cats" aria-label="Categories">
      ${CATEGORY_LIST.map(
        (c) => html`<button
          class="ps-cat ${c.id === cat.id ? 'on' : ''}"
          style="--c:${categoryColor(c)}"
          aria-pressed=${c.id === cat.id}
          @click=${() => pick(c)}
        >
          ${icon(c.icon, categoryColor(c))}<span>${c.name}</span>${c.id === l.primary.id ? html`<span class="ps-tag">Equipped</span>` : nothing}
        </button>`,
      )}
    </nav>
    <section class="ps-grid" aria-label="${cat.name} powers">
      ${powers.map((p) => {
        const slot = l.slotOf(p);
        return html`<button
          class="ps-card ${p.id === sel.id ? 'on' : ''} ${slot >= 0 && slot < PRIMARY_SLOTS ? 'slotted' : ''}"
          aria-pressed=${p.id === sel.id}
          @click=${() => ((s.power = p.id), redraw())}
        >
          <span class="ps-card-icon in-${p.input}">${icon(p.presentation.icon, color)}</span>
          <span class="ps-card-text">
            <span class="ps-card-name">${p.name}</span>
            <span class="ps-card-role">${ROLE_LABEL[p.role]}${slot >= 0 && slot < PRIMARY_SLOTS ? html` · Slot ${slot + 1}` : nothing}</span>
          </span>
        </button>`;
      })}
    </section>
    <section class="ps-detail" aria-live="polite">
      <div class="ps-hero in-${sel.input}">${icon(sel.presentation.icon, color)}</div>
      <h3 class="ps-name">${sel.name}</h3>
      <p class="ps-desc">${sel.description}</p>
      <dl class="ps-stats">${stats.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>
      ${sel.role === 'active'
        ? html`<div class="ps-equip">
            <span class="ps-equip-label">Equip to</span>
            <div class="ps-equip-row">
              ${Array.from({ length: PRIMARY_SLOTS }, (_, i) => html`<button class=${slotOf === i ? 'on' : ''} @click=${() => equip(i)} aria-label="Equip to slot ${i + 1}">${i + 1}</button>`)}
            </div>
            <span class="ps-hint">${sel.category === l.primary.id ? 'Equipping swaps it with the power in that slot.' : `Equipping switches you to ${cat.name}.`}</span>
          </div>`
        : html`<p class="ps-hint">${sel.role === 'movement' || sel.role === 'dash' ? 'Always equipped while this category is active.' : 'Your basic attack while this category is active.'}</p>`}
    </section>
    <footer class="ps-foot">
      <div class="ps-loadout">${Array.from({ length: PRIMARY_SLOTS }, (_, i) => slotChip(i))}</div>
      <div class="ps-inter">
        ${interactionsOf(cat).map((r) => html`<div class="ps-rule"><b>${r.name}</b> ${r.description}</div>`)}
      </div>
    </footer>
  </div>`;
}
