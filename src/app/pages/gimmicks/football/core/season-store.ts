import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Clock } from './clock';
import { FB, LEAGUES, LeagueConfig, SEASON, leagueBySlug } from './leagues';
import { Match } from './models';
import { OpenLigaApi } from './openliga-api';
import { kickoff, matchStatus, sortedGoals } from './match-utils';

export interface GoalEvent {
  id: string;
  match: Match;
  league: LeagueConfig;
  minute: number | null;
  scorer: string;
  forTeam: 'home' | 'away';
  home: number;
  away: number;
  at: number;
}

const POLL_LIVE_MS = 30_000;
const RETRY_FAILED_MS = 30_000;
const POLL_IDLE_MS = 5 * 60_000;

/**
 * Central data store of the football gimmick: loads the season data of each competition once,
 * keeps it in a signal and refreshes running matchdays automatically (live ticker).
 * Provided by FootballComponent – polling ends when the gimmick is left.
 */
@Injectable()
export class SeasonStore {
  private api = inject(OpenLigaApi);
  private clock = inject(Clock);

  private readonly data = signal<Record<string, Match[]>>({});
  private readonly errors = signal<Record<string, boolean>>({});
  private readonly inflight = new Map<string, Promise<void>>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private destroyed = false;

  readonly lastRefresh = signal<number | null>(null);
  readonly refreshing = signal(false);
  readonly goalEvents = signal<GoalEvent[]>([]);

  /** All loaded matches across all competitions */
  readonly allMatches = computed(() => Object.values(this.data()).flat());

  readonly liveMatches = computed(() => {
    const now = this.clock.now();
    return this.allMatches()
      .filter((m) => matchStatus(m, now) === 'live')
      .sort((a, b) => kickoff(a) - kickoff(b));
  });

  constructor() {
    const onVisible = () => {
      if (document.visibilityState === 'visible') this.refreshActive();
    };
    document.addEventListener('visibilitychange', onVisible);
    this.schedule();
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.timer);
      document.removeEventListener('visibilitychange', onVisible);
    });
  }

  matches(slug: string | null | undefined) {
    return computed(() => (slug ? this.data()[slug] : undefined));
  }

  error(slug: string | null | undefined) {
    return computed(() => (slug ? !!this.errors()[slug] : false));
  }

  load(slug: string | null | undefined): Promise<void> {
    if (!slug || this.data()[slug]) return Promise.resolve();
    const existing = this.inflight.get(slug);
    if (existing) return existing;
    const league = leagueBySlug(slug);
    if (!league) return Promise.resolve();
    const p = this.api
      .seasonMatches(league.shortcut, SEASON)
      .then((ms) => {
        this.data.update((d) => ({ ...d, [slug]: ms ?? [] }));
        this.errors.update((e) => ({ ...e, [slug]: false }));
      })
      .catch(() => {
        this.errors.update((e) => ({ ...e, [slug]: true }));
        // try again later – the error message promises it
        setTimeout(() => {
          if (!this.destroyed && !this.data()[slug]) this.load(slug);
        }, RETRY_FAILED_MS);
      })
      .finally(() => this.inflight.delete(slug));
    this.inflight.set(slug, p);
    return p;
  }

  /** Load all competitions – the one currently shown first. */
  loadAll(): Promise<void> {
    const current = location.pathname.match(new RegExp(`${FB}/league/([^/]+)`))?.[1];
    const ordered = [...LEAGUES].sort((a, b) => Number(b.slug === current) - Number(a.slug === current));
    return Promise.all(ordered.map((l) => this.load(l.slug))).then(() => undefined);
  }

  /** Update a single match in the store (e.g. after fetching it on its own). */
  upsert(match: Match) {
    const league = LEAGUES.find((l) => l.shortcut.toLowerCase() === match.leagueShortcut?.toLowerCase());
    if (!league || !this.data()[league.slug]) return;
    this.merge(league, [match]);
  }

  /** Reload matchdays with running or upcoming matches. silent: no goal notifications. */
  async refreshActive(force = false, silent = false): Promise<void> {
    if (this.api.throttled || this.refreshing()) return;
    const now = Date.now();
    const jobs: Promise<void>[] = [];
    for (const league of LEAGUES) {
      const ms = this.data()[league.slug];
      if (!ms) continue;
      const groups = new Set<number>();
      for (const m of ms) {
        const st = matchStatus(m, now);
        const k = kickoff(m);
        const soon = k - now < 5 * 60_000 && k - now > -12 * 3600_000;
        if (st === 'live' || (st === 'pending' && soon) || (force && soon)) groups.add(m.group.groupOrderID);
      }
      for (const g of groups) {
        jobs.push(
          this.api
            .groupMatches(league.shortcut, SEASON, g)
            .then((fresh) => this.merge(league, fresh, !silent))
            .catch(() => undefined),
        );
      }
    }
    if (!jobs.length) return;
    this.refreshing.set(true);
    await Promise.all(jobs);
    this.refreshing.set(false);
    this.lastRefresh.set(Date.now());
  }

  dismissGoal(id: string) {
    this.goalEvents.update((evs) => evs.filter((e) => e.id !== id));
  }

  private merge(league: LeagueConfig, fresh: Match[], notify = true) {
    const current = this.data()[league.slug] ?? [];
    const byId = new Map(current.map((m) => [m.matchID, m]));
    const events: GoalEvent[] = [];
    for (const m of fresh) {
      const old = byId.get(m.matchID);
      if (old) {
        const known = new Set((old.goals ?? []).map((g) => g.goalID));
        let prevHome = 0;
        for (const g of sortedGoals(m)) {
          const forHome = g.scoreTeam1 > prevHome;
          prevHome = g.scoreTeam1;
          if (known.has(g.goalID)) continue;
          events.push({
            id: `${m.matchID}-${g.goalID}`,
            match: m,
            league,
            minute: g.matchMinute,
            scorer: g.goalGetterName,
            forTeam: forHome ? 'home' : 'away',
            home: g.scoreTeam1,
            away: g.scoreTeam2,
            at: Date.now(),
          });
        }
      }
      byId.set(m.matchID, m);
    }
    this.data.update((d) => ({ ...d, [league.slug]: [...byId.values()] }));
    if (notify && events.length) {
      this.goalEvents.update((evs) => [...events, ...evs].slice(0, 6));
      for (const e of events) setTimeout(() => this.dismissGoal(e.id), 15_000);
    }
  }

  private schedule() {
    const tick = async () => {
      if (this.destroyed) return;
      if (document.visibilityState === 'visible') await this.refreshActive();
      if (this.destroyed) return;
      const anyLive = this.liveMatches().length > 0 || this.startsSoon();
      this.timer = setTimeout(tick, anyLive ? POLL_LIVE_MS : POLL_IDLE_MS);
    };
    this.timer = setTimeout(tick, POLL_LIVE_MS);
  }

  private startsSoon(): boolean {
    const now = Date.now();
    return this.allMatches().some((m) => !m.matchIsFinished && kickoff(m) - now < 10 * 60_000 && kickoff(m) - now > -3 * 3600_000);
  }
}
