import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from '../../core/clock';
import { FbDatePipe, FootballI18n } from '../../core/football-i18n';
import { FB, leagueBySlug } from '../../core/leagues';
import { Match } from '../../core/models';
import { computeTable, currentGroupOf, dayKey, groupsOf, kickoff, matchStatus, score } from '../../core/match-utils';
import { routeParam } from '../../core/route-param';
import { SeasonStore } from '../../core/season-store';
import { LeagueTableComponent } from '../../shared/league-table/league-table.component';
import { MatchRowComponent } from '../../shared/match-row/match-row.component';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';

/** Matches of one matchday / cup round, with the live table next to it. */
@Component({
  selector: 'app-fb-matchday',
  imports: [MatchRowComponent, SpinnerComponent, LeagueTableComponent, RouterLink, TranslateModule, FbDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './matchday.component.html',
  styleUrl: './matchday.component.css',
})
export class MatchdayComponent {
  private store = inject(SeasonStore);
  private clock = inject(Clock);
  private router = inject(Router);
  protected i18n = inject(FootballI18n);
  protected readonly fb = FB;

  readonly slug = routeParam('slug');
  readonly nr = routeParam('nr');

  readonly league = computed(() => leagueBySlug(this.slug()));
  readonly matches = computed(() => this.store.matches(this.slug())());
  readonly groups = computed(() => groupsOf(this.matches() ?? []));
  readonly current = computed(() => currentGroupOf(this.matches() ?? [], this.clock.now()));
  readonly active = computed(() => (this.nr() ? +this.nr()! : this.current()) ?? this.groups()[0]?.id);

  readonly activeName = computed(() => {
    const g = this.groups().find((x) => x.id === this.active());
    return g ? this.i18n.groupName(g.name) : '';
  });

  readonly prev = computed(() => {
    const gs = this.groups();
    const i = gs.findIndex((g) => g.id === this.active());
    return i > 0 ? gs[i - 1].id : null;
  });
  readonly next = computed(() => {
    const gs = this.groups();
    const i = gs.findIndex((g) => g.id === this.active());
    return i >= 0 && i < gs.length - 1 ? gs[i + 1].id : null;
  });

  readonly groupMatches = computed(() =>
    (this.matches() ?? []).filter((m) => m.group.groupOrderID === this.active()).sort((a, b) => kickoff(a) - kickoff(b) || a.matchID - b.matchID),
  );

  readonly byDay = computed(() => {
    const map = new Map<string, Match[]>();
    for (const m of this.groupMatches()) {
      const k = dayKey(kickoff(m));
      (map.get(k) ?? map.set(k, []).get(k)!).push(m);
    }
    return [...map.entries()].map(([key, matches]) => ({ key, ts: kickoff(matches[0]), matches }));
  });

  readonly anyLive = computed(() => (this.matches() ?? []).some((m) => matchStatus(m, this.clock.now()) === 'live'));

  readonly summary = computed(() => {
    const now = this.clock.now();
    const ms = this.groupMatches();
    if (!ms.length) return null;
    let goals = 0;
    let played = 0;
    for (const m of ms) {
      if (matchStatus(m, now) === 'scheduled') continue;
      played++;
      const s = score(m, now);
      if (s) goals += s.home + s.away;
    }
    const avg = played ? new Intl.NumberFormat(this.i18n.lang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(goals / played) : '–';
    return { total: ms.length, played, goals, avg };
  });

  readonly table = computed(() => computeTable(this.matches() ?? [], this.clock.now(), { includeLive: true }));

  go(id: number | null) {
    if (id != null) this.router.navigate([FB, 'league', this.slug(), 'matchday', id]);
  }
}
