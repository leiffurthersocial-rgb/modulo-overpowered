import { html, render, nothing } from 'lit-html';
import type { Game } from '../game/Game';
import { PERF_SECONDS, PerfTest } from '../game/perfTest';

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
            <span>Testing ${i + 1} of ${n}: ${label}${i === 0 ? ` (about ${Math.round(PERF_SECONDS)} seconds)` : ''}</span>
            <button @click=${() => (this.test.cancel(), this.close())}>Cancel</button>
          </div>
        </div>`,
        this.el,
      );
    this.test.onDone = (report, summary) => this.result(report, summary, 'Copy results');
  }

  start(): void {
    this.test.start();
  }

  private close(): void {
    render(nothing, this.el);
  }

  private result(report: string, summary: string, copyLabel: string): void {
    render(
      html`<div class="panel-wrap interactive">
        <div class="panel" role="dialog" aria-modal="true" aria-label="Performance results">
          <div class="panel-head">
            <h2>Performance results</h2>
            <button @click=${() => this.close()}>Close</button>
          </div>
          <p>${summary}</p>
          <textarea class="perf-report" readonly .value=${report}></textarea>
          <button class="primary" @click=${() => void this.copy(report, summary)}>${copyLabel}</button>
        </div>
      </div>`,
      this.el,
    );
  }

  private async copy(report: string, summary: string): Promise<void> {
    let ok = true;
    try {
      await navigator.clipboard.writeText(report);
    } catch {
      // Older Safari or no permission: select the text so the system copy menu works.
      this.el.querySelector('textarea')?.select();
      ok = false;
    }
    this.result(report, summary, ok ? 'Copied' : 'Text selected: tap Copy');
  }
}
