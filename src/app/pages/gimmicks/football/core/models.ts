export interface Team {
  teamId: number;
  teamName: string;
  shortName: string;
  teamIconUrl: string | null;
  teamGroupName?: string | null;
}

export interface MatchResult {
  resultID: number;
  resultName: string;
  pointsTeam1: number;
  pointsTeam2: number;
  resultOrderID: number;
  resultTypeID: number;
  resultTypeKind?: string;
  resultDescription?: string;
}

export interface Goal {
  goalID: number;
  scoreTeam1: number;
  scoreTeam2: number;
  matchMinute: number | null;
  goalGetterID: number;
  goalGetterName: string;
  scoringTeamId?: number | null;
  isPenalty: boolean;
  isOwnGoal: boolean;
  isOvertime: boolean;
  comment: string | null;
}

export interface Group {
  groupName: string;
  groupOrderID: number;
  groupID: number;
}

export interface Match {
  matchID: number;
  matchDateTime: string;
  matchDateTimeUTC: string;
  leagueId: number;
  leagueName: string;
  leagueShortcut: string;
  leagueSeason: number;
  group: Group;
  team1: Team;
  team2: Team;
  lastUpdateDateTime: string;
  matchIsFinished: boolean;
  matchResults: MatchResult[];
  goals: Goal[];
  location: { locationID: number; locationCity: string | null; locationStadium: string | null } | null;
  numberOfViewers: number | null;
}

export type MatchStatus = 'scheduled' | 'live' | 'pending' | 'finished';

export interface Score {
  home: number;
  away: number;
  /** Addition after extra time / penalties */
  suffix?: 'aet' | 'pen';
  penalties?: { home: number; away: number };
  halftime?: { home: number; away: number };
}

export interface TableRow {
  team: Team;
  played: number;
  won: number;
  draw: number;
  lost: number;
  goals: number;
  against: number;
  diff: number;
  points: number;
  /** most recent result last */
  form: ('W' | 'D' | 'L')[];
  live: boolean;
  rank: number;
  prevRank?: number;
}

export interface Scorer {
  id: number;
  name: string;
  team?: Team;
  goals: number;
  penalties: number;
}
