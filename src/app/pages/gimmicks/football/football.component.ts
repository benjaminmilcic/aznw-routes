import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from './core/clock';
import { FootballI18n } from './core/football-i18n';
import { FB, LEAGUES } from './core/leagues';
import { OpenLigaApi } from './core/openliga-api';
import { SeasonStore } from './core/season-store';
import { Theme } from './core/theme';
import { TeamLogoComponent } from './shared/team-logo/team-logo.component';
import { ThemeToggleComponent } from './shared/theme-toggle/theme-toggle.component';

/**
 * Football gimmick: live scores, tables and statistics of the current season from OpenLigaDB.
 * The services live here (not in root), so live polling stops when the gimmick is left.
 */
@Component({
  selector: 'app-football',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslateModule, TeamLogoComponent, ThemeToggleComponent],
  providers: [Clock, OpenLigaApi, SeasonStore, Theme, FootballI18n],
  templateUrl: './football.component.html',
  styleUrl: './football.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FootballComponent {
  protected store = inject(SeasonStore);
  protected theme = inject(Theme);
  protected i18n = inject(FootballI18n);
  protected readonly leagues = LEAGUES;
  protected readonly fb = FB;
  protected readonly liveCount = computed(() => this.store.liveMatches().length);

  constructor() {
    // load all competitions in the background – for the live counter and goal notifications
    this.store.loadAll().then(() => this.store.refreshActive(false, true));
  }
}
