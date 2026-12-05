import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { FootballI18n } from '../../core/football-i18n';
import { FB, SEASON_LABEL, leagueBySlug } from '../../core/leagues';
import { routeParam } from '../../core/route-param';
import { SeasonStore } from '../../core/season-store';

/** Frame of a competition: heading and tabs (matchdays, table, statistics, teams). */
@Component({
  selector: 'app-fb-league-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './league-shell.component.html',
  styleUrl: './league-shell.component.css',
})
export class LeagueShellComponent {
  private store = inject(SeasonStore);
  protected i18n = inject(FootballI18n);
  protected readonly fb = FB;
  readonly season = SEASON_LABEL;

  readonly slug = routeParam('slug');
  readonly league = computed(() => leagueBySlug(this.slug()));
  readonly error = computed(() => this.store.error(this.slug())());

  readonly tabs = computed(() => {
    const l = this.league();
    const t = [{ path: 'matchday', labelKey: l?.kind === 'league' ? 'gimmicks.football.tabs.matchdays' : 'gimmicks.football.tabs.matches' }];
    if (l?.hasTable) t.push({ path: 'table', labelKey: l.kind === 'euro' ? 'gimmicks.football.tabs.leaguePhase' : 'gimmicks.football.tabs.table' });
    t.push({ path: 'stats', labelKey: 'gimmicks.football.tabs.stats' }, { path: 'teams', labelKey: 'gimmicks.football.tabs.teams' });
    return t;
  });

  constructor() {
    effect(() => {
      this.store.load(this.slug());
    });
  }
}
