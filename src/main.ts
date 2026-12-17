import './ui/styles.css';
import { html, render, nothing } from 'lit-html';
import { PowerLabPanel } from './ui/powerLab';
import { Game } from './game/Game';
import { Hud } from './ui/hud';
import { ArenaHud } from './ui/arenaHud';
import { DebugOverlay, FpsCounter } from './ui/debugOverlay';
import { Menus } from './ui/menus';
import { TouchControls } from './ui/touchControls';
import { QuickWheel } from './ui/wheel';
import { TouchEditor } from './ui/touchEditor';
import { PadNav } from './ui/padNav';
import { QUALITY_TIERS, type QualityTier } from './settings/settings';
import { InputSource } from './input/actions';
import { setColorblind } from './ui/theme';

const params = new URLSearchParams(location.search);
const qParam = params.get('quality');
const canvas = document.getElementById('game') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui')!;
const screenRoot = document.createElement('div');
document.body.appendChild(screenRoot);

const isTouch = matchMedia('(pointer: coarse)').matches || params.has('touch');

function loadingScreen(p: number, label: string): void {
  render(
    html`<div class="screen">
      <div class="logo">Modulo <span>Overpowered</span></div>
      <div class="progress"><div style="width:${Math.round(p * 100)}%"></div></div>
      <div class="tagline">${label}</div>
    </div>`,
    screenRoot,
  );
}

function errorScreen(err: unknown): void {
  render(
    html`<div class="screen">
      <div class="logo">Modulo <span>Overpowered</span></div>
      <div class="tagline">Something went wrong while starting the game.</div>
      <div class="tagline" style="max-width:600px">${String(err)}</div>
      <button class="primary start-btn" @click=${() => location.reload()}>Reload</button>
    </div>`,
    screenRoot,
  );
}

async function boot(): Promise<void> {
  loadingScreen(0, 'Loading');
  const game = new Game({
    forceWebGL: params.has('webgl'),
    quality: QUALITY_TIERS.includes(qParam as QualityTier) ? (qParam as QualityTier) : undefined,
    baseUrl: import.meta.env.BASE_URL,
    proceduralCharacter: params.has('procedural'),
  });
  await game.init(canvas, loadingScreen);

  const touch = new TouchControls(uiRoot, game);
  touch.setScale(game.settings.touchScale);
  const hud = new Hud(uiRoot, game, { powers: () => menus.toggle('powers'), sandbox: () => menus.toggle('sandbox'), pause: () => menus.toggle('pause') });
  hud.setScale(game.settings.hudScale);
  const arenaHud = new ArenaHud(uiRoot, game, () => undefined);
  setColorblind(game.settings.colorblind);
  const debug = new DebugOverlay(uiRoot, game);
  const fpsCounter = new FpsCounter(uiRoot, game);
  const menus = new Menus(
    uiRoot,
    game,
    (open) => {
      hud.setVisible(!open);
      touch.setVisible(!open);
    },
    (s) => touch.setScale(s),
  );
  menus.debug = { overlay: debug, fps: fpsCounter };
  const enableTouch = () => {
    if (touch.active) return;
    hud.touchMode = true;
    touch.enable();
    game.events.emit('loadoutChanged', undefined);
  };
  if (isTouch) enableTouch();
  window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && enableTouch(), { capture: true });

  const wheel = new QuickWheel(uiRoot, game, touch, () => menus.toggle('powers'));
  const editor = new TouchEditor(uiRoot, touch);
  const padNav = new PadNav(() => menus.back());
  menus.touchActive = () => touch.active;
  menus.onEditTouch = () => {
    menus.show('none');
    // Freeze the world while buttons are moved: arena enemies must not hit a player who can't act.
    game.paused = true;
    editor.onDone = () => (game.paused = menus.open === 'pause');
    editor.begin();
  };

  const lab = new PowerLabPanel(uiRoot, game);
  menus.onLab = () => {
    menus.show('none');
    lab.open();
  };
  if (params.has('lab')) lab.open();

  // Three-finger tap toggles the debug overlay on touch devices.
  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 3) debug.toggle();
    },
    { passive: true },
  );
  debug.setVisible(game.settings.debugOverlay || params.has('debug'));
  fpsCounter.setVisible(game.settings.showFps);

  game.onFrame = (dt) => {
    const input = game.input;
    if (input.takePress('debug')) debug.toggle();
    if (input.takePress('pause')) {
      if (menus.open !== 'none') menus.show('none');
      else menus.show('pause');
    }
    if (input.takePress('sandbox_menu')) menus.toggle('sandbox');
    wheel.update(dt, menus.open !== 'none');
    padNav.update(dt, menus.open !== 'none' ? menus.element : null);
    if (editor.active && menus.open !== 'none') editor.done();
    hud.update(dt);
    arenaHud.update(dt);
    lab.update(dt);
    debug.update(dt);
    fpsCounter.update(dt);
    touch.update();
  };

  // Pointer lock loss (Esc) on desktop opens the pause menu, like most PC games.
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && started && !touch.active && menus.open === 'none' && !params.has('autostart')) {
      menus.show('pause');
    }
  });
  canvas.addEventListener('click', () => {
    if (menus.open === 'none' && !touch.active) game.keyboard.requestLock();
  });

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    game.sfx.unlock();
    render(nothing, screenRoot);
    if (!touch.active) game.keyboard.requestLock();
    canvas.focus();
  };

  // Test / automation hook (used by Playwright smoke tests).
  (window as unknown as { __MO__: unknown }).__MO__ = {
    game,
    get ready() {
      return game.ready;
    },
    press: (a: Parameters<typeof game.scriptButton>[0], down: boolean) => game.scriptButton(a, down),
    move: (x: number, y: number) => game.input.setMove(InputSource.Script, x, y),
    look: (dx: number, dy: number) => game.input.addLook(dx, dy),
    stats: () => ({
      fps: game.stats.fps,
      frameMs: Array.from(game.stats.samples),
      drawCalls: game.drawCalls,
      triangles: game.triangles,
      backend: game.backend,
      tier: game.tier,
      bodies: game.physics.world.bodies.len(),
      particles: game.vfx.particleCount,
      player: { pos: game.player.pos.toArray(), hp: game.player.hp, grounded: game.player.grounded },
      category: game.loadout.primary.id,
      energy: game.loadout.energy,
      hdri: game.hdriReady,
      character: game.characterSource,
    }),
  };

  game.start();
  if (params.has('autostart')) {
    start();
    return;
  }
  render(
    html`<div class="screen translucent">
      <div class="logo">Modulo <span>Overpowered</span></div>
      <div class="tagline">Superpower sandbox. Greybox build.</div>
      <button class="primary start-btn" @click=${start}>Play</button>
      ${isTouch
        ? html`<div class="controls-hint">
            <b>Left thumb</b><span>Move (push fully to sprint)</span>
            <b>Right side drag</b><span>Look</span>
            <b>Buttons</b><span>Powers and jump</span>
            <b>Swap button</b><span>Next element category</span>
            <b>3-finger tap</b><span>Debug overlay</span>
          </div>`
        : html`<div class="controls-hint">
            <b>WASD / Mouse</b><span>Move / look</span>
            <b>Space / Shift</b><span>Jump / sprint</span>
            <b>LMB</b><span>Attack (3-hit combo)</span>
            <b>RMB / E / R / F</b><span>Powers 1–4</span>
            <b>C</b><span>Movement power</span>
            <b>Q / mouse wheel</b><span>Swap element category</span>
            <b>G</b><span>Grab / throw (when equipped)</span>
            <b>B / Esc / \`</b><span>Sandbox / pause / debug</span>
          </div>`}
    </div>`,
    screenRoot,
  );
}

boot().catch((err: unknown) => {
  console.error(err);
  errorScreen(err);
});
