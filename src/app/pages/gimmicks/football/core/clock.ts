import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/**
 * Shared clock of the football gimmick – keeps live minutes and match status up to date.
 * Provided by FootballComponent, so the timer stops when the gimmick is left.
 */
@Injectable()
export class Clock {
  readonly now = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
