import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from '../../core/clock';
import { FbDatePipe, FootballI18n } from '../../core/football-i18n';
import { FB, leagueByShortcut } from '../../core/leagues';
import { Goal, Match } from '../../core/models';
import { kickoff, liveMinute, matchStatus, outcomeFor, score, sortedGoals } from '../../core/match-utils';
import { OpenLigaApi } from '../../core/openliga-api';
import { routeParam } from '../../core/route-param';
import { SeasonStore } from '../../core/season-store';
import { MatchRowComponent } from '../../shared/match-row/match-row.component';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { TeamLogoComponent } from '../../shared/team-logo/team-logo.component';

/** Match detail: scoreboard, goal timeline, form of both teams and head-to-head. */
@Component({
  selector: 'app-fb-match',
  imports: [SpinnerComponent, TeamLogoComponent, RouterLink, MatchRowComponent, TranslateModule, FbDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './match.component.html',
  styleUrl: './match.component.css',
})
export class MatchComponent {
  private api = inject(OpenLigaApi);
  private store = inject(SeasonStore);
  private clock = inject(Clock);
  protected i18n = inject(FootballI18n);
  protected readonly fb = FB;

  readonly id = routeParam('id');
  readonly fetched = signal<Match | null>(null);
  readonly failed = signal(false);
  readonly h2h = signal<Match[] | null>(null);
  readonly logoSize = signal(window.innerWidth < 640 ? 64 : 88);

  /** Prefer the store version (updated live), otherwise the single request. */
  readonly match = computed(() => {
    const id = Number(this.id());
    const fromStore = this.store.allMatches().find((m) => m.matchID === id);
    const f = this.fetched();
    if (fromStore && f) return Date.parse(fromStore.lastUpdateDateTime) >= Date.parse(f.lastUpdateDateTime) ? fromStore : f;
    return fromStore ?? f;
  });

  readonly sides = computed(() => {
    const m = this.match();
    return m
      ? [
          { key: 'h', order: 1, team: m.team1 },
          { key: 'a', order: 3, team: m.team2 },
        ]
      : [];
  });

  readonly league = computed(() => (this.match() ? leagueByShortcut(this.match()!.leagueShortcut) : undefined));
  readonly ko = computed(() => (this.match() ? kickoff(this.match()!) : 0));
  readonly status = computed(() => (this.match() ? matchStatus(this.match()!, this.clock.now()) : 'scheduled'));
  readonly minute = computed(() => (this.match() ? this.i18n.minute(liveMinute(this.match()!, this.clock.now())) : ''));
  readonly sc = computed(() => (this.match() ? score(this.match()!, this.clock.now()) : null));
  readonly goals = computed(() => (this.match() ? sortedGoals(this.match()!) : []));

  readonly countdown = computed(() => {
    const diff = this.ko() - this.clock.now();
    if (diff <= 0) return '';
    const d = Math.floor(diff / 86400_000);
    const h = Math.floor((diff % 86400_000) / 3600_000);
    const min = Math.floor((diff % 3600_000) / 60_000);
    if (d > 0) return this.i18n.t('match.inDays', { d, h });
    if (h > 0) return this.i18n.t('match.inHours', { h, min });
    return this.i18n.t('match.inMinutes', { min });
  });

  readonly form = computed(() => {
    const m = this.match();
    if (!m) return [];
    const now = this.clock.now();
    const league = this.league();
    const all = league ? (this.store.matches(league.slug)() ?? []) : [];
    return [m.team1, m.team2].map((team) => {
      const items = all
        .filter(
          (x) =>
            x.matchID !== m.matchID && x.matchIsFinished && (x.team1.teamId === team.teamId || x.team2.teamId === team.teamId) && kickoff(x) < kickoff(m),
        )
        .sort((a, b) => kickoff(a) - kickoff(b))
        .slice(-6)
        .map((x) => {
          const s = score(x, now)!;
          return { m: x, o: outcomeFor(x, team.teamId, now) ?? 'D', label: `${s.home}:${s.away}` };
        });
      return { team, items };
    });
  });

  readonly h2hList = computed(() =>
    (this.h2h() ?? [])
      .filter((x) => x.matchID !== this.match()?.matchID && x.matchIsFinished)
      .sort((a, b) => kickoff(b) - kickoff(a))
      .slice(0, 10),
  );

  readonly h2hStats = computed(() => {
    const m = this.match();
    const list = (this.h2h() ?? []).filter((x) => x.matchIsFinished && x.matchID !== m?.matchID);
    if (!m || !list.length) return null;
    let w1 = 0;
    let w2 = 0;
    let d = 0;
    for (const x of list) {
      const o = outcomeFor(x, m.team1.teamId);
      if (o === 'W') w1++;
      else if (o === 'L') w2++;
      else if (o === 'D') d++;
    }
    return { w1, w2, d };
  });

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => this.loadMatch(id));
    });

    // Live: only fetch the match itself if it is not already updated through the store (matchday)
    const timer = setInterval(() => {
      const id = Number(this.id());
      const inStore = this.store.allMatches().some((m) => m.matchID === id);
      if (!inStore && !this.api.throttled && (this.status() === 'live' || this.status() === 'pending')) {
        this.api
          .match(id)
          .then((m) => {
            if (m) {
              this.fetched.set(m);
              this.store.upsert(m);
            }
          })
          .catch(() => undefined);
      }
    }, 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private loadMatch(id: number) {
    this.fetched.set(null);
    this.failed.set(false);
    this.h2h.set(null);
    if (!id) {
      this.failed.set(true);
      return;
    }
    this.api
      .match(id)
      .then((m) => {
        if (!m) throw new Error('not found');
        this.fetched.set(m);
        const league = leagueByShortcut(m.leagueShortcut);
        if (league) this.store.load(league.slug);
        return this.api.headToHead(m.team1.teamId, m.team2.teamId).then((h) => this.h2h.set(h ?? []));
      })
      .catch(() => (this.fetched() ? this.h2h.set([]) : this.failed.set(true)));
  }

  tags(g: Goal): string {
    return [
      g.isPenalty && this.i18n.t('match.tag.penalty'),
      g.isOwnGoal && this.i18n.t('match.tag.ownGoal'),
      g.isOvertime && this.i18n.t('match.tag.stoppage'),
      g.comment,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /** Side of the scorer from the change in score (robust for own goals as well). */
  isHomeGoal(g: Goal, i: number): boolean {
    const prev = i > 0 ? this.goals()[i - 1].scoreTeam1 : 0;
    return g.scoreTeam1 > prev;
  }
}
