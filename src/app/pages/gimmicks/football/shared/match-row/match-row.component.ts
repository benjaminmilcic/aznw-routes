import { NgClass } from '@angular/common';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from '../../core/clock';
import { FbDatePipe, FootballI18n } from '../../core/football-i18n';
import { FB, leagueByShortcut } from '../../core/leagues';
import { Match } from '../../core/models';
import { kickoff, liveMinute, matchStatus, score } from '../../core/match-utils';
import { TeamLogoComponent } from '../team-logo/team-logo.component';

/** One match: stacked on phones, side by side from sm upwards. */
@Component({
  selector: 'app-fb-match-row',
  imports: [NgClass, RouterLink, TeamLogoComponent, NgTemplateOutlet, TranslateModule, FbDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './match-row.component.html',
  styleUrl: './match-row.component.css',
})
export class MatchRowComponent {
  private clock = inject(Clock);
  protected i18n = inject(FootballI18n);
  protected readonly fb = FB;

  readonly match = input.required<Match>();
  readonly showDate = input(false);
  readonly showLeague = input(false);

  readonly ko = computed(() => kickoff(this.match()));
  readonly status = computed(() => matchStatus(this.match(), this.clock.now()));
  readonly minute = computed(() => this.i18n.minute(liveMinute(this.match(), this.clock.now())));
  readonly sc = computed(() => score(this.match(), this.clock.now()));
  readonly sides = computed(() => [
    { key: 'h', no: 1, team: this.match().team1 },
    { key: 'a', no: 2, team: this.match().team2 },
  ]);
  /** Extra info below the score: penalty shoot-out, extra time or half-time score */
  readonly extra = computed(() => {
    const s = this.sc();
    if (!s) return '';
    if (s.penalties) return `${s.penalties.home}:${s.penalties.away} ${this.i18n.suffix('pen')}`;
    if (s.suffix) return this.i18n.suffix(s.suffix);
    if (s.halftime && this.status() === 'finished') return `(${s.halftime.home}:${s.halftime.away})`;
    return '';
  });
  readonly league = computed(() => leagueByShortcut(this.match().leagueShortcut));
  readonly winner = computed(() => {
    const s = this.sc();
    if (!s || this.status() !== 'finished') return 0;
    const h = s.penalties?.home ?? s.home;
    const a = s.penalties?.away ?? s.away;
    return h > a ? 1 : a > h ? 2 : 0;
  });
}
