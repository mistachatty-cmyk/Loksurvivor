// Animation timestamps are milliseconds; simulation steps are seconds.
export function safeFrameDelta(now: number, previous: number): number {
  const seconds = (now - previous) / 1000;
  return Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, 0.1)) : 0;
}

// Keep fractional time across render callbacks, but never replay a long stall.
export class FixedFrameClock {
  private remainder = 0;
  constructor(readonly step: number, readonly maxSteps: number) {}
  add(delta: number): void {
    if (Number.isFinite(delta) && delta > 0) {
      this.remainder = Math.min(this.remainder + delta, this.step * this.maxSteps);
    }
  }
  takeStep(): boolean {
    if (this.remainder + 1e-12 < this.step) return false;
    this.remainder = Math.max(0, this.remainder - this.step);
    return true;
  }
  reset(): void { this.remainder = 0; }
}

// Requests are consumed only when an actual simulation step runs.
export function consumeStepRequest(request: { current: boolean }): boolean {
  const pending = request.current;
  request.current = false;
  return pending;
}
