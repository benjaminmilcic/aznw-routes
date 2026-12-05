import { Goal, Match, MatchStatus, Score, Scorer, TableRow, Team } from './models';

const MIN = 60_000;

export function kickoff(m: Match): number {
  const utc = m.matchDateTimeUTC;
  return Date.parse(utc.endsWith('Z') ? utc : utc + 'Z');
}

export function isCupLike(m: Match): boolean {
  return !/spieltag/i.test(m.group?.groupName ?? '');
}

export function matchStatus(m: Match, now: number): MatchStatus {
  if (m.matchIsFinished) return 'finished';
  const k = kickoff(m);
  if (now < k) return 'scheduled';
  const window = (isCupLike(m) ? 170 : 125) * MIN;
  return now - k < window ? 'live' : 'pending';
}

/**
 * Estimated match minute based on kick-off time (the API does not provide a minute).
 * Returns e.g. "23'", or the codes 'HT' (half-time) and 'ET' (extra time).
 */
export function liveMinute(m: Match, now: number): string {
  const elapsed = Math.floor((now - kickoff(m)) / MIN);
  if (elapsed < 0) return '';
  if (elapsed <= 45) return `${Math.max(1, elapsed)}'`;
  if (elapsed < 48) return `45+'`;
  if (elapsed < 63) return 'HT';
  const second = elapsed - 17;
  if (second <= 90) return `${second}'`;
  if (second < 95) return `90+'`;
  if (isCupLike(m) && second >= 100) return 'ET';
  return `90+'`;
}

export function sortedGoals(m: Match): Goal[] {
  return [...(m.goals ?? [])].sort(
    (a, b) => (a.matchMinute ?? 999) - (b.matchMinute ?? 999) || a.scoreTeam1 + a.scoreTeam2 - (b.scoreTeam1 + b.scoreTeam2) || a.goalID - b.goalID,
  );
}

export function score(m: Match, now = Date.now()): Score | null {
  const rs = m.matchResults ?? [];
  const byType = (id: number) => rs.find((r) => r.resultTypeID === id);
  const status = matchStatus(m, now);
  const half = byType(1);
  // Only show the half-time score after the break (the API sometimes creates 0:0 in advance)
  const halfOver = m.matchIsFinished || now - kickoff(m) > 47 * MIN;
  const halftime = half && halfOver ? { home: half.pointsTeam1, away: half.pointsTeam2 } : undefined;

  if (status === 'scheduled' && !rs.length && !m.goals?.length) return null;

  const pen = byType(5);
  const et = byType(4);
  const full = byType(2);
  const penalties = pen ? { home: pen.pointsTeam1, away: pen.pointsTeam2 } : undefined;

  if (m.matchIsFinished) {
    const main = et ?? full ?? [...rs].filter((r) => r.resultTypeID !== 5).sort((a, b) => b.resultOrderID - a.resultOrderID)[0];
    if (main) {
      return { home: main.pointsTeam1, away: main.pointsTeam2, suffix: pen ? 'pen' : et ? 'aet' : undefined, penalties, halftime };
    }
  }

  // Running match: the last goal is the most recent score
  const goals = sortedGoals(m);
  const last = goals[goals.length - 1];
  const latestResult = [...rs].filter((r) => r.resultTypeID !== 5 && (r.resultTypeID !== 1 || halfOver)).sort((a, b) => b.resultOrderID - a.resultOrderID)[0];
  let home = 0;
  let away = 0;
  if (last) {
    home = last.scoreTeam1;
    away = last.scoreTeam2;
  }
  if (latestResult && latestResult.pointsTeam1 + latestResult.pointsTeam2 > home + away) {
    home = latestResult.pointsTeam1;
    away = latestResult.pointsTeam2;
  }
  return { home, away, halftime, penalties };
}

export type Outcome = 'W' | 'D' | 'L';

export function outcomeFor(m: Match, teamId: number, now = Date.now()): Outcome | null {
  const s = score(m, now);
  if (!s) return null;
  let h = s.home;
  let a = s.away;
  if (s.penalties) {
    h = s.penalties.home;
    a = s.penalties.away;
  }
  const isHome = m.team1.teamId === teamId;
  const mine = isHome ? h : a;
  const theirs = isHome ? a : h;
  return mine > theirs ? 'W' : mine < theirs ? 'L' : 'D';
}

export function isTableGroup(m: Match): boolean {
  return /spieltag/i.test(m.group?.groupName ?? '');
}

/**
 * Calculates the table from match data.
 * mode: total/home/away – includeLive: count running matches with their current score.
 */
export function computeTable(
  matches: Match[],
  now: number,
  opts: { mode?: 'total' | 'home' | 'away'; includeLive?: boolean; maxGroup?: number } = {},
): TableRow[] {
  const mode = opts.mode ?? 'total';
  const rows = new Map<number, TableRow>();
  const ensure = (t: Team) => {
    let r = rows.get(t.teamId);
    if (!r) {
      r = { team: t, played: 0, won: 0, draw: 0, lost: 0, goals: 0, against: 0, diff: 0, points: 0, form: [], live: false, rank: 0 };
      rows.set(t.teamId, r);
    }
    return r;
  };

  const relevant = matches
    .filter(isTableGroup)
    .filter((m) => opts.maxGroup == null || m.group.groupOrderID <= opts.maxGroup)
    .sort((a, b) => kickoff(a) - kickoff(b));

  for (const m of relevant) {
    ensure(m.team1);
    ensure(m.team2);
    const st = matchStatus(m, now);
    const counts = st === 'finished' || (opts.includeLive && (st === 'live' || st === 'pending'));
    if (!counts) continue;
    const s = score(m, now);
    if (!s) continue;
    const sides: [Team, number, number, boolean][] = [
      [m.team1, s.home, s.away, true],
      [m.team2, s.away, s.home, false],
    ];
    for (const [team, gf, ga, home] of sides) {
      if (mode === 'home' && !home) continue;
      if (mode === 'away' && home) continue;
      const r = ensure(team);
      r.played++;
      r.goals += gf;
      r.against += ga;
      const o: Outcome = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
      if (o === 'W') { r.won++; r.points += 3; }
      else if (o === 'D') { r.draw++; r.points += 1; }
      else r.lost++;
      r.form.push(o);
      if (st !== 'finished') r.live = true;
    }
  }

  const list = [...rows.values()];
  for (const r of list) {
    r.diff = r.goals - r.against;
    r.form = r.form.slice(-5);
  }
  list.sort((a, b) => b.points - a.points || b.diff - a.diff || b.goals - a.goals || a.team.teamName.localeCompare(b.team.teamName));
  list.forEach((r, i) => (r.rank = i + 1));
  return list;
}

/** Top scorers from match data (incl. team assignment and penalties). */
export function computeScorers(matches: Match[]): Scorer[] {
  const map = new Map<string, Scorer>();
  for (const m of matches) {
    for (const g of m.goals ?? []) {
      if (g.isOwnGoal || !g.goalGetterName) continue;
      const team = g.scoringTeamId === m.team1.teamId ? m.team1 : g.scoringTeamId === m.team2.teamId ? m.team2 : undefined;
      const key = g.goalGetterID ? String(g.goalGetterID) : g.goalGetterName;
      let s = map.get(key);
      if (!s) {
        s = { id: g.goalGetterID, name: g.goalGetterName.trim(), team, goals: 0, penalties: 0 };
        map.set(key, s);
      }
      if (!s.team && team) s.team = team;
      s.goals++;
      if (g.isPenalty) s.penalties++;
    }
  }
  return [...map.values()].sort((a, b) => b.goals - a.goals || a.penalties - b.penalties || a.name.localeCompare(b.name));
}

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function teamInitials(name: string): string {
  return name
    .replace(/^(1\.|FC|SV|VfB|VfL|TSG|SC|SG|FSV|TSV|RB|BV|SpVgg)\s+/i, '')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

export function groupsOf(matches: Match[]): { id: number; name: string }[] {
  const map = new Map<number, string>();
  for (const m of matches) map.set(m.group.groupOrderID, m.group.groupName);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([id, name]) => ({ id, name: name.replace(/(\d+)\.(\S)/, '$1. $2') }));
}

/** The "current" matchday: live > just played (< 36h) > next upcoming. */
export function currentGroupOf(matches: Match[], now: number): number | null {
  if (!matches.length) return null;
  const live = matches.find((m) => matchStatus(m, now) === 'live');
  if (live) return live.group.groupOrderID;
  const sorted = [...matches].sort((a, b) => kickoff(a) - kickoff(b));
  const past = sorted.filter((m) => kickoff(m) <= now);
  const next = sorted.find((m) => kickoff(m) > now);
  const last = past[past.length - 1];
  if (last && (!next || now - kickoff(last) < 36 * 3600_000)) return last.group.groupOrderID;
  return (next ?? last ?? sorted[0]).group.groupOrderID;
}
