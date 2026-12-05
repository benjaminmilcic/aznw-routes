import { Injectable } from '@angular/core';
import { Match } from './models';

const BASE = 'https://api.openligadb.de';
/** OpenLigaDB throttles too many requests (HTTP 429, per IP) – hence limited parallelism, a shared pause and caching. */
const MAX_PARALLEL = 2;
const MAX_RETRIES = 6;
const MIN = 60_000;
const CACHE_NAME = 'football-openligadb-v1';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter: number,
  ) {
    super(`HTTP ${status}`);
  }
}

/**
 * Client for the public OpenLigaDB API (https://api.openligadb.de).
 * Uses fetch directly instead of HttpClient, so the app-wide interceptors do not apply.
 * Provided by FootballComponent.
 */
@Injectable()
export class OpenLigaApi {
  private active = 0;
  private queue: (() => void)[] = [];
  private inflight = new Map<string, Promise<unknown>>();
  /** Shared pause after HTTP 429 – applies to all requests. */
  private blockedUntil = 0;
  private penalty = 0;

  /** true while the API throttles us (live polling pauses then). */
  get throttled(): boolean {
    return Date.now() < this.blockedUntil;
  }

  seasonMatches(shortcut: string, season: number) {
    // running matchdays are reloaded separately – so a 15 min cache is uncritical
    return this.get<Match[]>(`getmatchdata/${enc(shortcut)}/${season}`, 15 * MIN);
  }

  groupMatches(shortcut: string, season: number, group: number) {
    // live polling: no retry – the next tick fetches it again anyway
    return this.get<Match[]>(`getmatchdata/${enc(shortcut)}/${season}/${group}`, 0, 0);
  }

  match(id: number) {
    return this.get<Match>(`getmatchdata/${id}`);
  }

  /** All matches of a team across competitions */
  teamMatches(teamId: number, weeksPast: number, weeksFuture: number) {
    return this.get<Match[]>(`getmatchesbyteamid/${teamId}/${weeksPast}/${weeksFuture}`, 10 * MIN);
  }

  /** Head-to-head of two teams (all time) */
  headToHead(team1: number, team2: number) {
    return this.get<Match[]>(`getmatchdata/${Math.min(team1, team2)}/${Math.max(team1, team2)}`, 12 * 60 * MIN);
  }

  /**
   * @param maxAge  > 0: reuse the response from the browser cache (Cache Storage) for that long.
   *                Older entries serve as a fallback when the API fails or throttles.
   */
  private get<T>(path: string, maxAge = 0, retries = MAX_RETRIES): Promise<T> {
    const key = `${path}|${maxAge}`;
    const existing = this.inflight.get(key);
    if (existing) return existing as Promise<T>;
    const p = this.cached<T>(path, maxAge, retries).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  private async cached<T>(path: string, maxAge: number, retries: number): Promise<T> {
    const url = `${BASE}/${path}`;
    const cache = maxAge > 0 && 'caches' in window ? await caches.open(CACHE_NAME).catch(() => null) : null;
    const hit = cache ? await cache.match(url).catch(() => undefined) : undefined;
    const age = hit ? Date.now() - Number(hit.headers.get('x-cached-at') ?? 0) : Infinity;
    if (hit && age < maxAge) return hit.json();
    try {
      const data = await this.run(() => this.fetchWithRetry<T>(url, retries));
      if (cache && data != null) {
        const res = new Response(JSON.stringify(data), {
          headers: { 'content-type': 'application/json', 'x-cached-at': String(Date.now()) },
        });
        cache.put(url, res).catch(() => undefined);
      }
      return data;
    } catch (e) {
      if (hit) return hit.json(); // outdated, but better than nothing
      throw e;
    }
  }

  private async fetchWithRetry<T>(url: string, retries: number): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      // do not even ask while we are throttled
      const wait = this.blockedUntil - Date.now();
      if (wait > 0) {
        if (attempt > retries) throw new Error('throttled');
        await sleep(wait);
      }
      try {
        const res = await fetch(url, { headers: { accept: 'application/json' } });
        if (!res.ok) throw new HttpError(res.status, Number(res.headers.get('Retry-After')));
        this.penalty = 0;
        return (await res.json()) as T;
      } catch (e) {
        const status = e instanceof HttpError ? e.status : 0;
        if (status === 429) {
          // exponential pause for ALL requests: 10 s, 20 s, 40 s … max. 2 min
          const retryAfter = (e as HttpError).retryAfter;
          this.penalty = Math.min(this.penalty ? this.penalty * 2 : 10_000, 120_000);
          this.blockedUntil = Math.max(this.blockedUntil, Date.now() + (retryAfter > 0 ? retryAfter * 1000 : this.penalty));
        }
        const retryable = status === 429 || status === 0 || status >= 500;
        // only a throttled API gets the long series (shared pause); server and network
        // errors give up after two quick retries, so the visitor sees the error soon
        const limit = status === 429 ? retries : Math.min(retries, 2);
        if (!retryable || attempt >= limit) throw e;
        if (status !== 429) await sleep(1000 * 2 ** attempt);
      }
    }
  }

  private run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = () => {
        this.active++;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.active--;
            this.queue.shift()?.();
          });
      };
      if (this.active < MAX_PARALLEL) start();
      else this.queue.push(start);
    });
  }
}

function enc(s: string) {
  return encodeURIComponent(s);
}
