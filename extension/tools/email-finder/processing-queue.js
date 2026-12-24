/**
 * Advance Toolkit — Processing Queue Module
 * Async chunked processor with pause, resume, cancellation, and progress events.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export function yieldToMainThread() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export class ProcessingQueue {
  constructor() {
    this.isRunning = false;
    this.isPaused = false;
    this.isCancelled = false;
    this._resumeResolvers = [];
  }

  start() {
    this.isRunning = true;
    this.isPaused = false;
    this.isCancelled = false;
  }

  pause() {
    if (this.isRunning) {
      this.isPaused = true;
    }
  }

  resume() {
    this.isPaused = false;
    const pending = this._resumeResolvers.splice(0, this._resumeResolvers.length);
    pending.forEach((fn) => fn());
  }

  cancel() {
    this.isCancelled = true;
    this.resume();
    this.isRunning = false;
  }

  finish() {
    this.isRunning = false;
    this.isPaused = false;
    const pending = this._resumeResolvers.splice(0, this._resumeResolvers.length);
    pending.forEach((fn) => fn());
  }

  async checkpoint() {
    while (this.isPaused && !this.isCancelled) {
      await new Promise((resolve) => {
        this._resumeResolvers.push(resolve);
      });
    }
    if (this.isCancelled) return false;
    await yieldToMainThread();
    return !this.isCancelled;
  }
}
