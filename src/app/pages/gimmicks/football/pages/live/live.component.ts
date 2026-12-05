import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from '../../core/clock';
import { FbDatePipe, FootballI18n } from '../../core/football-i18n';
import { FB, LEAGUES, SEASON_LABEL } from '../../core/leagues';
import { Match } from '../../core/models';
import { dayKey, kickoff, matchStatus, sortedGoals } from '../../core/match-utils';
import { SeasonStore } from '../../core/season-store';
import { MatchRowComponent } from '../../shared/match-row/match-row.component';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { TeamLogoComponent } from '../../shared/team-logo/team-logo.component';

interface TickerItem {
  key: string;
  match: Match;
  minute: number | null;
  scorer: string;
  home: number;
  away: number;
  team: Match['team1'];
  penalty: boolean;
  ownGoal: boolean;
  approx: number;
}

/** Start page of the gimmick: all matches of a day across competitions plus goal ticker. */
@Component({
  selector: 'app-fb-live',
  imports: [MatchRowComponent, SpinnerComponent, RouterLink, TeamLogoComponent, TranslateModule, FbDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live.component.html',
  styleUrl: './live.component.css',
})
export class LiveComponent {
  protected store = inject(SeasonStore);
  protected i18n = inject(FootballI18n);
  private clock = inject(Clock);
  protected readonly fb = FB;
  readonly seasonLabel = SEASON_LABEL;
  readonly loading = signal(true);
  readonly selected = signal<string | null>(null);

  readonly todayKey = computed(() => dayKey(this.clock.now()));
  readonly selectedKey = computed(() => this.selected() ?? this.todayKey());

  readonly byDay = computed(() => {
    const map = new Map<string, Match[]>();
    for (const m of this.store.allMatches()) {
      const k = dayKey(kickoff(m));
      (map.get(k) ?? map.set(k, []).get(k)!).push(m);
    }
    return map;
  });

  readonly sortedDays = computed(() => [...this.byDay().keys()].sort());
  readonly liveCount = computed(() => this.store.liveMatches().length);

  readonly days = computed(() => {
    const now = this.clock.now();
    const center = new Date(this.selectedKey() + 'T12:00:00');
    const today = this.todayKey();
    const out = [];
    for (let i = -3; i <= 3; i++) {
      const d = new Date(center);
      d.setDate(center.getDate() + i);
      const key = dayKey(d.getTime());
      const ms = this.byDay().get(key) ?? [];
      const diff = Math.round((new Date(key + 'T12:00:00').getTime() - new Date(today + 'T12:00:00').getTime()) / 86400_000);
      const label =
        diff === 0
          ? this.i18n.t('live.today')
          : diff === -1
            ? this.i18n.t('live.yesterday')
            : diff === 1
              ? this.i18n.t('live.tomorrow')
              : d.toLocaleDateString(this.i18n.lang(), { weekday: 'short' });
      out.push({ key, ts: d.getTime(), label, count: ms.length, live: ms.filter((m) => matchStatus(m, now) === 'live').length });
    }
    return out;
  });

  readonly blocks = computed(() => {
    const ms = this.byDay().get(this.selectedKey()) ?? [];
    return LEAGUES.map((league) => {
      const list = ms
        .filter((m) => m.leagueShortcut.toLowerCase() === league.shortcut.toLowerCase())
        .sort((a, b) => kickoff(a) - kickoff(b) || a.matchID - b.matchID);
      const groupNames = [...new Set(list.map((m) => this.i18n.groupName(m.group.groupName)))].join(', ');
      return { league, matches: list, groupNames };
    }).filter((b) => b.matches.length);
  });

  readonly ticker = computed<TickerItem[]>(() => {
    const ms = this.byDay().get(this.selectedKey()) ?? [];
    const items: TickerItem[] = [];
    for (const m of ms) {
      let prevHome = 0;
      for (const g of sortedGoals(m)) {
        const team = g.scoreTeam1 > prevHome ? m.team1 : m.team2;
        prevHome = g.scoreTeam1;
        const min = g.matchMinute ?? 0;
        items.push({
          key: `${m.matchID}-${g.goalID}`,
          match: m,
          minute: g.matchMinute,
          scorer: g.goalGetterName,
          home: g.scoreTeam1,
          away: g.scoreTeam2,
          team,
          penalty: g.isPenalty,
          ownGoal: g.isOwnGoal,
          approx: kickoff(m) + (min + (min > 45 ? 17 : 0)) * 60_000,
        });
      }
    }
    return items.sort((a, b) => b.approx - a.approx);
  });

  readonly nextDay = computed(() => {
    const sel = this.selectedKey();
    return this.sortedDays().find((d) => d > sel) ?? null;
  });

  private dayStrip = viewChild<ElementRef<HTMLElement>>('dayStrip');

  constructor() {
    this.store.loadAll().finally(() => this.loading.set(false));
    // keep the selected day centered in the (on phones scrollable) day strip
    afterRenderEffect(() => {
      this.selectedKey();
      this.days();
      const nav = this.dayStrip()?.nativeElement;
      const active = nav?.querySelector<HTMLElement>('.fb-day-btn-active');
      if (nav && active) nav.scrollLeft = active.offsetLeft - nav.clientWidth / 2 + active.offsetWidth / 2;
    });
  }

  jump(dir: 1 | -1) {
    const sel = this.selectedKey();
    const days = this.sortedDays();
    const target = dir === 1 ? days.find((d) => d > sel) : [...days].reverse().find((d) => d < sel);
    if (target) this.selected.set(target);
  }
}
