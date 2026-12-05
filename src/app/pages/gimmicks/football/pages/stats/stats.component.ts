import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from '../../core/clock';
import { FootballI18n } from '../../core/football-i18n';
import { FB } from '../../core/leagues';
import { Match, Score } from '../../core/models';
import { computeScorers, computeTable, isTableGroup, matchStatus, score } from '../../core/match-utils';
import { routeParam } from '../../core/route-param';
import { SeasonStore } from '../../core/season-store';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { TeamLogoComponent } from '../../shared/team-logo/team-logo.component';

/** Top scorers, key figures, team records and highest-scoring matches of a competition. */
@Component({
  selector: 'app-fb-stats',
  imports: [NgClass, SpinnerComponent, TeamLogoComponent, RouterLink, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stats.component.html',
  styleUrl: './stats.component.css',
})
export class StatsComponent {
  private store = inject(SeasonStore);
  private clock = inject(Clock);
  private i18n = inject(FootballI18n);
  protected readonly fb = FB;

  readonly slug = routeParam('slug');
  readonly limit = signal(30);

  readonly matches = computed(() => this.store.matches(this.slug())());
  readonly scorers = computed(() => computeScorers(this.matches() ?? []));
  readonly visibleScorers = computed(() => this.scorers().slice(0, this.limit()));
  readonly maxGoals = computed(() => this.scorers()[0]?.goals || 1);

  readonly played = computed(() => {
    const now = this.clock.now();
    return (this.matches() ?? [])
      .filter((m) => matchStatus(m, now) !== 'scheduled')
      .map((m) => ({ m, s: score(m, now) }))
      .filter((x): x is { m: Match; s: Score } => !!x.s);
  });

  readonly kpis = computed(() => {
    const p = this.played();
    const goals = p.reduce((a, x) => a + x.s.home + x.s.away, 0);
    const home = p.filter((x) => x.s.home > x.s.away).length;
    const allGoals = (this.matches() ?? []).flatMap((m) => m.goals ?? []);
    const nf = new Intl.NumberFormat(this.i18n.lang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return [
      { key: 'played', value: `${p.length}/${this.matches()?.length ?? 0}` },
      { key: 'goals', value: goals },
      { key: 'goalsPerMatch', value: p.length ? nf.format(goals / p.length) : '–' },
      { key: 'homeWins', value: p.length ? Math.round((home / p.length) * 100) + ' %' : '–' },
      { key: 'penaltyGoals', value: allGoals.filter((g) => g.isPenalty).length },
      { key: 'ownGoals', value: allGoals.filter((g) => g.isOwnGoal).length },
      { key: 'stoppageGoals', value: allGoals.filter((g) => g.isOvertime).length },
      { key: 'draws', value: p.filter((x) => x.s.home === x.s.away).length },
    ];
  });

  readonly topGames = computed(() =>
    this.played()
      .map((x) => ({ m: x.m, h: x.s.home, a: x.s.away }))
      .sort((a, b) => b.h + b.a - (a.h + a.a))
      .slice(0, 8),
  );

  readonly teamStats = computed(() => {
    const ms = (this.matches() ?? []).filter(isTableGroup);
    if (!ms.length) return null;
    const rows = computeTable(ms, this.clock.now());
    if (!rows.length || !rows[0].played) return null;
    const by = <K extends 'goals' | 'against' | 'won' | 'draw'>(k: K, dir: 1 | -1) => [...rows].sort((a, b) => dir * (b[k] - a[k]))[0];
    const bestOff = by('goals', 1);
    const bestDef = by('against', -1);
    const worstDef = by('against', 1);
    const draws = by('draw', 1);
    return [
      { key: 'bestAttack', team: bestOff.team, value: bestOff.goals },
      { key: 'bestDefence', team: bestDef.team, value: bestDef.against },
      { key: 'mostConceded', team: worstDef.team, value: worstDef.against },
      { key: 'mostDraws', team: draws.team, value: draws.draw },
    ];
  });

  /** Shared ranks for equal goal counts */
  rank(i: number): number {
    const s = this.scorers();
    let r = i;
    while (r > 0 && s[r - 1].goals === s[i].goals) r--;
    return r + 1;
  }
}
