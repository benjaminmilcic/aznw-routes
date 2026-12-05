/** Base route of the gimmick – all internal links start here. */
export const FB = '/gimmicks/football';

export interface Zone {
  from: number;
  to: number;
  /** Translation key below gimmicks.football.zones */
  label: 'cl' | 'el' | 'ecl' | 'eclQuali' | 'promotion' | 'relegation' | 'relegated' | 'roundOf16' | 'playoffs' | 'eliminated';
  /** Tailwind class for the colored marker */
  color: string;
}

export interface LeagueConfig {
  slug: string;
  /** League shortcut in OpenLigaDB */
  shortcut: string;
  /** Translation key below gimmicks.football.leagues */
  nameKey: string;
  kind: 'league' | 'cup' | 'euro';
  /** Has a table (European cups: league phase only) */
  hasTable: boolean;
  zones: Zone[];
  /** Tailwind text color, readable on light and dark background */
  accent: string;
}

/** The season starts in July – before that the previous season is still running. */
export function currentSeason(d = new Date()): number {
  return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
}

export const SEASON = currentSeason();
export const SEASON_LABEL = `${SEASON}/${String(SEASON + 1).slice(2)}`;

const CL = 'bg-sky-500';
const EL = 'bg-orange-500';
const ECL = 'bg-emerald-500';
const UP = 'bg-emerald-500';
const RELEG = 'bg-amber-400';
const DOWN = 'bg-rose-500';

const EURO_ZONES = (color: string): Zone[] => [
  { from: 1, to: 8, label: 'roundOf16', color },
  { from: 9, to: 24, label: 'playoffs', color: RELEG },
  { from: 25, to: 36, label: 'eliminated', color: DOWN },
];

export const LEAGUES: LeagueConfig[] = [
  {
    slug: 'bl1', shortcut: 'bl1', nameKey: 'bl1', kind: 'league', hasTable: true, accent: 'text-rose-500',
    zones: [
      { from: 1, to: 4, label: 'cl', color: CL },
      { from: 5, to: 5, label: 'el', color: EL },
      { from: 6, to: 6, label: 'eclQuali', color: ECL },
      { from: 16, to: 16, label: 'relegation', color: RELEG },
      { from: 17, to: 18, label: 'relegated', color: DOWN },
    ],
  },
  {
    slug: 'bl2', shortcut: 'bl2', nameKey: 'bl2', kind: 'league', hasTable: true, accent: 'text-rose-400',
    zones: [
      { from: 1, to: 2, label: 'promotion', color: UP },
      { from: 3, to: 3, label: 'relegation', color: RELEG },
      { from: 16, to: 16, label: 'relegation', color: RELEG },
      { from: 17, to: 18, label: 'relegated', color: DOWN },
    ],
  },
  {
    slug: 'bl3', shortcut: 'bl3', nameKey: 'bl3', kind: 'league', hasTable: true, accent: 'text-zinc-500',
    zones: [
      { from: 1, to: 2, label: 'promotion', color: UP },
      { from: 3, to: 3, label: 'relegation', color: RELEG },
      { from: 17, to: 20, label: 'relegated', color: DOWN },
    ],
  },
  { slug: 'dfb', shortcut: 'dfb', nameKey: 'dfb', kind: 'cup', hasTable: false, accent: 'text-amber-500', zones: [] },
  { slug: 'ucl', shortcut: 'ucl', nameKey: 'ucl', kind: 'euro', hasTable: true, accent: 'text-sky-500', zones: EURO_ZONES(CL) },
  { slug: 'uel', shortcut: `uel${SEASON}`, nameKey: 'uel', kind: 'euro', hasTable: true, accent: 'text-orange-500', zones: EURO_ZONES(EL) },
  { slug: 'uecl', shortcut: `uecl${SEASON}`, nameKey: 'uecl', kind: 'euro', hasTable: true, accent: 'text-emerald-500', zones: EURO_ZONES(ECL) },
  {
    slug: 'ffb1', shortcut: 'ffb1', nameKey: 'ffb1', kind: 'league', hasTable: true, accent: 'text-pink-500',
    zones: [
      { from: 1, to: 3, label: 'cl', color: CL },
      { from: 13, to: 14, label: 'relegated', color: DOWN },
    ],
  },
  { slug: 'dfbf', shortcut: 'dfbf', nameKey: 'dfbf', kind: 'cup', hasTable: false, accent: 'text-amber-500', zones: [] },
];

export function leagueBySlug(slug: string | null | undefined): LeagueConfig | undefined {
  return LEAGUES.find((l) => l.slug === slug);
}

export function leagueByShortcut(shortcut: string): LeagueConfig | undefined {
  return LEAGUES.find((l) => l.shortcut.toLowerCase() === shortcut.toLowerCase());
}
