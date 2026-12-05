import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'system' | 'light' | 'dark';

const KEY = 'football-theme';

/** Color scheme of the football gimmick: system / light / dark – stored in localStorage. */
@Injectable()
export class Theme {
  readonly mode = signal<ThemeMode>(this.read());
  private readonly media = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly systemDark = signal(this.media.matches);

  readonly isDark = computed(() => this.mode() === 'dark' || (this.mode() === 'system' && this.systemDark()));

  constructor() {
    const onChange = (e: MediaQueryListEvent) => this.systemDark.set(e.matches);
    this.media.addEventListener('change', onChange);

    // The page scrollbar belongs to <html>, outside the gimmick: let the browser draw its
    // default scrollbar in dark colors while the dark mode is active (no custom styling).
    const html = document.documentElement;
    effect(() => {
      html.style.colorScheme = this.isDark() ? 'dark' : '';
    });

    inject(DestroyRef).onDestroy(() => {
      this.media.removeEventListener('change', onChange);
      html.style.colorScheme = '';
    });
  }

  set(mode: ThemeMode) {
    this.mode.set(mode);
    if (mode === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  }

  private read(): ThemeMode {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  }
}
