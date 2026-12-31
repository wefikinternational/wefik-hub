/** Seconds the video may run ahead of the clock before it counts as skipping. */
const SLACK = 1.25;

/**
 * The rule "watch it all": no jumping ahead, no fast playback. Going back is fine.
 * This keeps the screen honest; the server makes the real decision from the ranges we report.
 */
export class WatchGate {
  furthest: number;
  private anchor: { position: number; now: number } | null = null;
  private open: { from: number; to: number } | null = null;
  private segments: number[][] = [];

  constructor(furthest = 0) {
    this.furthest = furthest;
  }

  /** Call several times a second. Returns a position to go back to, or null when all is well. */
  tick(position: number, playing: boolean, now: number): number | null {
    if (!playing) {
      this.close();
      return position > this.furthest + SLACK ? this.furthest : null;
    }
    if (!this.anchor || position < this.anchor.position) this.anchor = { position, now };
    const expected = this.anchor.position + (now - this.anchor.now) / 1000;
    const inOldPart = position <= this.furthest + SLACK;
    // Jumping forwards inside the part already watched is allowed: start counting again from there.
    if (position > expected + SLACK && inOldPart) {
      this.close();
      this.anchor = { position, now };
    } else if (position > expected + SLACK || (!inOldPart && !this.open)) {
      this.close();
      return this.furthest;
    } else if (position < expected - SLACK) {
      this.anchor = { position, now }; // buffering
    }
    if (this.open && position < this.open.from) this.close(true);
    this.open ??= { from: position, to: position };
    this.open.to = Math.max(this.open.to, position);
    this.furthest = Math.max(this.furthest, position);
    return null;
  }

  private close(keepAnchor = false) {
    if (this.open && this.open.to > this.open.from) this.segments.push([this.open.from, this.open.to]);
    this.open = null;
    if (!keepAnchor) this.anchor = null;
  }

  /** The ranges watched since the last call, for the server. */
  takeSegments(): number[][] {
    if (this.open && this.open.to > this.open.from) {
      this.segments.push([this.open.from, this.open.to]);
      this.open = { from: this.open.to, to: this.open.to };
    }
    return this.segments.splice(0);
  }
}
