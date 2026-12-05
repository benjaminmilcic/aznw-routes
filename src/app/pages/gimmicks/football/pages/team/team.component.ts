import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from '../../core/clock';
import { FootballI18n } from '../../core/football-i18n';
import { FB, LEAGUES, SEASON, SEASON_LABEL, leagueByShortcut } from '../../core/leagues';
import { Match, Team } from '../../core/models';
import { computeTable, kickoff, matchStatus, outcomeFor, score, sortedGoals } from '../../core/match-utils';
import { OpenLigaApi } from '../../core/openliga-api';
import { routeParam } from '../../core/route-param';
import { SeasonStore } from '../../core/season-store';
import { LeagueTableComponent } from '../../shared/league-table/league-table.component';
import { MatchRowComponent } from '../../shared/match-row/match-row.component';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { TeamLogoComponent } from '../../shared/team-logo/team-logo.component';

/** Team page: all competitions, next match, results, fixtures, table excerpt and scorers. */
@Component({
  selector: 'app-fb-team',
  imports: [SpinnerComponent, TeamLogoComponent, MatchRowComponent, LeagueTableComponent, RouterLink, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './team.component.html',
  styleUrl: './team.component.css',
})
export class TeamComponent {
  private api = inject(OpenLigaApi);
  private store = inject(SeasonStore);
  private clock = inject(Clock);
  protected i18n = inject(FootballI18n);
  protected readonly fb = FB;

  readonly id = routeParam('id');
  readonly season = SEASON_LABEL;
  readonly fetched = signal<Match[] | null>(null);
  readonly failed = signal(false);

  readonly teamId = computed(() => Number(this.id()));

  /** Team matches: store data (live) replaces the fetched entries */
  readonly matches = computed(() => {
    const list = this.fetched() ?? [];
    const store = new Map(this.store.allMatches().map((m) => [m.matchID, m]));
    const seasonStart = Date.UTC(SEASON, 6, 1);
    // official competitions only – OpenLigaDB also contains many community and test leagues
    const official = new Set([...LEAGUES.map((l) => l.shortcut.toLowerCase()), 'blsupercup']);
    return list
      .map((m) => store.get(m.matchID) ?? m)
      .filter((m) => kickoff(m) >= seasonStart && official.has(m.leagueShortcut.toLowerCase()))
      .sort((a, b) => kickoff(a) - kickoff(b));
  });

  readonly team = computed<Team | null>(() => {
    const m = this.matches()[0] ?? this.fetched()?.[0];
    if (!m) return null;
    return m.team1.teamId === this.teamId() ? m.team1 : m.team2;
  });

  readonly stadium = computed(() => {
    const counts = new Map<string, number>();
    for (const m of this.matches()) {
      if (m.team1.teamId !== this.teamId() || !m.location?.locationStadium) continue;
      const s = [m.location.locationStadium, m.location.locationCity].filter(Boolean).join(', ');
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  });

  readonly competitions = computed(() => {
    const map = new Map<string, { shortcut: string; name: string; slug?: string }>();
    for (const m of this.matches()) {
      const l = leagueByShortcut(m.leagueShortcut);
      const name = l ? this.i18n.league(l) : /supercup/i.test(m.leagueShortcut) ? this.i18n.t('leagues.supercup') : m.leagueName;
      map.set(m.leagueShortcut, { shortcut: m.leagueShortcut, name, slug: l?.slug });
    }
    return [...map.values()];
  });

  readonly results = computed(() => {
    const now = this.clock.now();
    return this.matches()
      .filter((m) => matchStatus(m, now) === 'finished' || matchStatus(m, now) === 'pending')
      .reverse();
  });

  readonly upcoming = computed(() => {
    const now = this.clock.now();
    return this.matches().filter((m) => matchStatus(m, now) === 'scheduled');
  });

  readonly liveOrNext = computed(() => {
    const now = this.clock.now();
    const live = this.matches().find((m) => matchStatus(m, now) === 'live');
    if (live) return { m: live, live: true };
    const next = this.upcoming()[0];
    return next ? { m: next, live: false } : null;
  });

  readonly record = computed(() => {
    let w = 0;
    let d = 0;
    let l = 0;
    let gf = 0;
    let ga = 0;
    for (const m of this.matches().filter((x) => x.matchIsFinished)) {
      const o = outcomeFor(m, this.teamId());
      const s = score(m);
      if (!o || !s) continue;
      if (o === 'W') w++;
      else if (o === 'D') d++;
      else l++;
      const home = m.team1.teamId === this.teamId();
      gf += home ? s.home : s.away;
      ga += home ? s.away : s.home;
    }
    return [
      { key: 'wins', value: w, color: 'text-fb-pos' },
      { key: 'draws', value: d, color: 'text-fb-ink/80' },
      { key: 'losses', value: l, color: 'text-fb-neg' },
      { key: 'goals', value: `${gf}:${ga}`, color: 'text-fb-ink' },
    ];
  });

  readonly scorers = computed(() => {
    const map = new Map<string, { name: string; goals: number; pen: number }>();
    for (const m of this.matches()) {
      let prevHome = 0;
      for (const g of sortedGoals(m)) {
        const forHome = g.scoreTeam1 > prevHome;
        prevHome = g.scoreTeam1;
        const mine = forHome === (m.team1.teamId === this.teamId());
        if (!mine || g.isOwnGoal || !g.goalGetterName) continue;
        const key = g.goalGetterName.trim();
        const s = map.get(key) ?? { name: key, goals: 0, pen: 0 };
        s.goals++;
        if (g.isPenalty) s.pen++;
        map.set(key, s);
      }
    }
    return [...map.values()].sort((a, b) => b.goals - a.goals).slice(0, 15);
  });

  readonly mainLeague = computed(() => {
    for (const l of LEAGUES.filter((x) => x.kind === 'league')) {
      if (this.matches().some((m) => m.leagueShortcut.toLowerCase() === l.shortcut.toLowerCase())) return l;
    }
    return null;
  });

  readonly tableInfo = computed(() => {
    const league = this.mainLeague();
    if (!league) return null;
    const ms = this.store.matches(league.slug)();
    if (!ms) return null;
    const rows = computeTable(ms, this.clock.now(), { includeLive: true });
    const idx = rows.findIndex((r) => r.team.teamId === this.teamId());
    if (idx < 0) return null;
    const start = Math.max(0, Math.min(idx - 3, rows.length - 7));
    return { league, rows: rows.slice(start, start + 7) };
  });

  constructor() {
    effect(() => {
      const id = this.teamId();
      untracked(() => this.loadTeam(id));
    });
    effect(() => {
      const l = this.mainLeague();
      if (l) untracked(() => this.store.load(l.slug));
    });
  }

  private loadTeam(id: number) {
    this.fetched.set(null);
    this.failed.set(false);
    if (!id) {
      this.failed.set(true);
      return;
    }
    const weeksPast = Math.ceil((Date.now() - Date.UTC(SEASON, 6, 1)) / (7 * 86400_000)) + 1;
    this.api
      .teamMatches(id, weeksPast, 40)
      .then((ms) => (ms?.length ? this.fetched.set(ms) : this.failed.set(true)))
      .catch(() => this.failed.set(true));
  }

  letter(m: Match) {
    const o = outcomeFor(m, this.teamId());
    return o ? this.i18n.outcome(o) : '?';
  }

  badge(m: Match) {
    const o = outcomeFor(m, this.teamId());
    return o === 'W' ? 'bg-emerald-500/80' : o === 'D' ? 'bg-zinc-500/80' : o === 'L' ? 'bg-rose-500/80' : 'bg-fb-ink/10';
  }
}
