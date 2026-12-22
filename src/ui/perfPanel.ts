import { html, render, nothing } from 'lit-html';
import type { Game } from '../game/Game';
import { lastPerfResult, PERF_SECONDS, PerfTest, type PerfResult } from '../game/perfTest';

/** Runs the performance test and shows a report to copy (Settings → Debug, or `?perftest`). */
export class PerfPanel {
  private readonly el: HTMLElement;
  readonly test: PerfTest;

  constructor(parent: HTMLElement, game: Game) {
    this.el = document.createElement('div');
    parent.appendChild(this.el);
    this.test = new PerfTest(game);
    this.test.onProgress = (label, i, n) =>
      render(
        html`<div class="perf-shield interactive">
          <div class="perf-bar">
            <span>${i === 0 ? `Performance test, about ${PERF_SECONDS} seconds: ` : `Testing ${i + 1} of ${n}: `}${label}</span>
            <button @click=${this.cancel}>Cancel</button>
            <div class="perf-progress" style=${`transform:scaleX(${((i + 1) / n).toFixed(3)})`}></div>
          </div>
        </div>`,
        this.el,
      );
    this.test.onDone = (r) => this.result(r, 'Copy results');
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.test.running) this.cancel();
    });
  }

  start(): void {
    void this.test.start();
  }

  showLast(): void {
    const r = lastPerfResult();
    if (r) this.result(r, 'Copy results');
  }

  private readonly cancel = (): void => {
    this.test.cancel();
    this.close();
  };

  private close(): void {
    render(nothing, this.el);
  }

  private result(r: PerfResult, copyLabel: string): void {
    render(
      html`<div class="panel-wrap interactive">
        <div class="panel" role="dialog" aria-modal="true" aria-label="Performance results">
          <div class="panel-head">
            <h2>Performance results</h2>
            <button @click=${() => this.close()}>Close</button>
          </div>
          <p>${r.summary}</p>
          <textarea class="perf-report" readonly .value=${r.report}></textarea>
          <div class="quick-row">
            <button class="primary" @click=${() => void this.copy(r)}>${copyLabel}</button>
            <button @click=${() => (this.close(), this.start())}>Run again</button>
          </div>
        </div>
      </div>`,
      this.el,
    );
  }

  private async copy(r: PerfResult): Promise<void> {
    let ok = true;
    try {
      await navigator.clipboard.writeText(r.report);
    } catch {
      // Older Safari or no permission: select the text so the system copy menu works.
      this.el.querySelector('textarea')?.select();
      ok = false;
    }
    this.result(r, ok ? 'Copied' : 'Text selected: tap Copy');
  }
}
