/**
 * The accessibility layer.
 *
 * Teletext is the most screen-reader-friendly medium ever broadcast: it is
 * literally a grid of characters, with no markup to interpret, no images
 * without alternatives and no layout to infer. All of that advantage is thrown
 * away the moment you render it to a canvas and stop there.
 *
 * So the text layer is not a courtesy, it is the point. Two rules:
 *
 *   1. It is derived from the *same bytes* as the picture, through
 *      `pageToText`. There is never a second copy of the content to drift.
 *   2. It is in the DOM and reachable by keyboard, so the service is usable
 *      with the canvas ignored entirely.
 */

import { pageToText } from '../mode7/render.js';
import type { ResolvedPage } from '../mode7/level1.js';
import { pageLabel } from '../mode7/level1.js';

export class TextLayer {
  private readonly pre: HTMLElement;
  private readonly live: HTMLElement;
  private lastAnnounced = '';

  constructor(container: HTMLElement) {
    this.pre = document.createElement('pre');
    this.pre.className = 'text-layer';
    this.pre.setAttribute('role', 'document');
    this.pre.setAttribute('aria-label', 'Teletext page, as text');
    this.pre.tabIndex = 0;

    this.live = document.createElement('div');
    this.live.className = 'sr-only';
    this.live.setAttribute('role', 'status');
    this.live.setAttribute('aria-live', 'polite');
    this.live.setAttribute('aria-atomic', 'true');

    container.append(this.pre, this.live);
  }

  /**
   * Update the text layer. `announce` should be true only when the page has
   * actually changed -- announcing every frame would make the service
   * unusable with a screen reader, which is the opposite of the point.
   */
  update(page: ResolvedPage, meta: { number: number; description: string }, announce: boolean): void {
    const lines = pageToText(page);
    this.pre.textContent = lines.join('\n');

    if (!announce) return;
    const key = `${meta.number}:${meta.description}`;
    if (key === this.lastAnnounced) return;
    this.lastAnnounced = key;

    // Read the page identity plus the first few lines of content, which is
    // what a sighted viewer takes in at a glance.
    const body = lines.slice(1).filter((l) => l.trim().length > 0).slice(0, 4);
    this.live.textContent = [
      `Page ${pageLabel(meta.number)}`,
      meta.description,
      ...body,
    ].filter(Boolean).join('. ');
  }

  focus(): void {
    this.pre.focus();
  }
}
