/**
 * Football gimmick.
 *
 * The data comes straight from the browser from OpenLigaDB. No test may ask the
 * real API: every request is answered from the small season below. The time is
 * frozen (only `Date`, timers keep running), so one match is finished, one is
 * running and one is still to come.
 *
 * The gimmick keeps API responses in the Cache Storage. Cypress does not clear
 * it between tests, so the tests switch it off - otherwise an empty season from
 * another spec could be served from the cache. Without a cache the gimmick
 * simply asks the (stubbed) API every time.
 */
describe('Football', () => {
  const NOW = Date.UTC(2026, 11, 5, 15, 0); // Saturday, 5 Dec 2026, 15:00 UTC

  const team = (teamId: number, teamName: string, shortName: string) => ({
    teamId,
    teamName,
    shortName,
    teamIconUrl: null,
  });
  const FCB = team(40, 'FC Bayern München', 'Bayern');
  const BVB = team(7, 'Borussia Dortmund', 'Dortmund');
  const B04 = team(6, 'Bayer 04 Leverkusen', 'Leverkusen');
  const SGE = team(91, 'Eintracht Frankfurt', 'Frankfurt');
  const VFB = team(16, 'VfB Stuttgart', 'Stuttgart');
  const SVW = team(134, 'SV Werder Bremen', 'Bremen');

  type Side = ReturnType<typeof team>;
  type GoalSpec = [minute: number, scorer: string, home: number, away: number];

  // a fixed id per player - the top scorer list groups goals by this id
  const playerIds = new Map<string, number>();
  const playerId = (name: string) => playerIds.get(name) ?? playerIds.set(name, 500 + playerIds.size).get(name)!;

  const goal = ([minute, scorer, home, away]: GoalSpec, i: number) => ({
    goalID: 1000 + i,
    scoreTeam1: home,
    scoreTeam2: away,
    matchMinute: minute,
    goalGetterID: playerId(scorer),
    goalGetterName: scorer,
    isPenalty: false,
    isOwnGoal: false,
    isOvertime: false,
    comment: null,
  });

  const match = (
    id: number,
    matchday: number,
    kickoffUtc: string,
    home: Side,
    away: Side,
    opts: { finished?: boolean; goals?: GoalSpec[] } = {},
  ) => {
    const goals = (opts.goals ?? []).map(goal);
    const last = goals[goals.length - 1];
    const result = { home: last?.scoreTeam1 ?? 0, away: last?.scoreTeam2 ?? 0 };
    return {
      matchID: id,
      matchDateTime: kickoffUtc.replace('Z', ''),
      matchDateTimeUTC: kickoffUtc,
      leagueId: 5000,
      leagueName: '1. Fußball-Bundesliga 2026/2027',
      leagueShortcut: 'bl1',
      leagueSeason: 2026,
      group: { groupName: `${matchday}. Spieltag`, groupOrderID: matchday, groupID: 9000 + matchday },
      team1: home,
      team2: away,
      lastUpdateDateTime: '2026-12-05T15:59:00',
      matchIsFinished: !!opts.finished,
      matchResults:
        opts.finished || goals.length
          ? [
              {
                resultID: id * 10 + 2,
                resultName: 'Endergebnis',
                pointsTeam1: result.home,
                pointsTeam2: result.away,
                resultOrderID: 2,
                resultTypeID: 2,
              },
            ]
          : [],
      goals,
      location: { locationID: id, locationCity: 'Teststadt', locationStadium: 'Teststadion' },
      numberOfViewers: opts.finished ? 75000 : null,
    };
  };

  const SEASON = [
    // Matchday 11 - all finished
    match(1101, 11, '2026-11-28T14:30:00Z', FCB, SVW, { finished: true, goals: [[12, 'H. Kane', 1, 0], [70, 'J. Musiala', 2, 0]] }),
    match(1102, 11, '2026-11-28T14:30:00Z', BVB, B04, { finished: true, goals: [[30, 'S. Guirassy', 1, 0], [81, 'P. Schick', 1, 1]] }),
    match(1103, 11, '2026-11-28T14:30:00Z', SGE, VFB, { finished: true, goals: [[55, 'D. Undav', 0, 1]] }),
    // Matchday 12 - finished, running, still to come
    match(1201, 12, '2026-12-05T12:30:00Z', FCB, BVB, {
      finished: true,
      goals: [[9, 'H. Kane', 1, 0], [33, 'S. Guirassy', 1, 1], [61, 'H. Kane', 2, 1], [88, 'L. Sané', 3, 1]],
    }),
    match(1202, 12, '2026-12-05T14:30:00Z', B04, SGE, { goals: [[23, 'P. Schick', 1, 0]] }),
    match(1203, 12, '2026-12-05T17:30:00Z', VFB, SVW),
  ];

  const json = (body: unknown) => ({ statusCode: 200, body });

  /** Answers every OpenLigaDB endpoint the gimmick uses from SEASON. */
  const stubOpenLigaDb = () => {
    cy.intercept({ hostname: 'api.openligadb.de' }, (req) => {
      const path = new URL(req.url).pathname.toLowerCase();
      let m: RegExpMatchArray | null;

      if (path === '/getmatchdata/bl1/2026') {
        req.reply(json(SEASON));
      } else if ((m = path.match(/^\/getmatchdata\/bl1\/2026\/(\d+)$/))) {
        req.reply(json(SEASON.filter((x) => x.group.groupOrderID === Number(m![1]))));
      } else if ((m = path.match(/^\/getmatchdata\/(\d+)$/))) {
        req.reply(json(SEASON.find((x) => x.matchID === Number(m![1])) ?? null));
      } else if ((m = path.match(/^\/getmatchdata\/(\d+)\/(\d+)$/))) {
        const ids = [Number(m[1]), Number(m[2])];
        req.reply(json(SEASON.filter((x) => ids.includes(x.team1.teamId) && ids.includes(x.team2.teamId))));
      } else if ((m = path.match(/^\/getmatchesbyteamid\/(\d+)\//))) {
        const id = Number(m[1]);
        req.reply(json(SEASON.filter((x) => x.team1.teamId === id || x.team2.teamId === id)));
      } else {
        req.reply(json([]));
      }
    }).as('openligadb');
  };

  const open = (path: string, lang: 'de' | 'en' | 'hr' = 'en') => {
    cy.clock(NOW, ['Date']);
    cy.visitApp(path, { lang });
  };

  beforeEach(() => {
    stubOpenLigaDb();
    // no Cache Storage: caches.open() fails, the gimmick then works without a cache
    cy.on('window:before:load', (win) => {
      Object.defineProperty(win, 'caches', {
        configurable: true,
        value: { open: () => Promise.reject(new Error('Cache Storage is off in tests')) },
      });
    });
  });

  it('shows the matches of the day with the running match and the goal ticker', () => {
    open('/gimmicks/football');

    cy.contains('h1', '1 live').should('be.visible');
    cy.contains('1. Bundesliga').should('be.visible');
    cy.get('app-fb-match-row').should('have.length', 3);

    cy.contains('Goal ticker').should('be.visible');
    cy.get('aside').contains('P. Schick').should('be.visible');
    cy.get('aside').contains('L. Sané').should('be.visible');
  });

  it('switches to another day in the day strip', () => {
    open('/gimmicks/football');
    cy.get('app-fb-match-row').should('have.length', 3);

    cy.get('[aria-label="Previous match day"]').click();

    cy.get('app-fb-match-row').should('have.length', 3);
    cy.contains('H. Kane').should('be.visible');
    cy.contains('S. Guirassy').should('be.visible');
    cy.contains('D. Undav').should('be.visible');
  });

  it('shows a matchday with the live table and moves to the previous one', () => {
    open('/gimmicks/football/league/bl1/matchday');

    cy.contains('Matchday 12').should('be.visible');
    cy.contains('Live table').should('be.visible');

    cy.get('[aria-label="Previous matchday"]').click();

    cy.location('pathname').should('eq', '/gimmicks/football/league/bl1/matchday/11');
    cy.contains('Matchday 11').should('be.visible');
  });

  it('calculates the table from the matches', () => {
    open('/gimmicks/football/league/bl1/table');

    // Bayern: two wins = 6 points
    cy.get('app-fb-league-table tbody tr')
      .first()
      .should('contain.text', 'FC Bayern München')
      .and('contain.text', '6');

    // Leverkusen leads 1:0 live; without the running match it only has the draw
    cy.get('app-fb-league-table tbody tr').contains('tr', 'Bayer 04 Leverkusen').should('contain.text', '4');
    cy.contains('label', 'Live table').find('input').uncheck();
    cy.get('app-fb-league-table tbody tr').contains('tr', 'Bayer 04 Leverkusen').should('contain.text', '1');

    cy.contains('button', 'Home').click();
    cy.get('app-fb-league-table tbody tr').first().should('contain.text', 'FC Bayern München');
  });

  it('lists the top scorers', () => {
    open('/gimmicks/football/league/bl1/stats');

    cy.contains('Top scorers').should('be.visible');
    cy.contains('li', 'H. Kane').should('contain.text', '3');
  });

  it('opens a match with goals, form and head-to-head', () => {
    open('/gimmicks/football');

    cy.get('a[href="/gimmicks/football/match/1201"]').filter(':visible').first().click();

    cy.location('pathname').should('eq', '/gimmicks/football/match/1201');
    cy.contains('Full time').should('be.visible');
    cy.contains('Half-time').should('not.exist'); // no half-time result in the fixture
    cy.contains('h2', 'Goals').parents('section').should('contain.text', 'L. Sané');
    cy.contains('h2', 'Head-to-head').should('be.visible');
    cy.contains('75,000 spectators').should('be.visible');
  });

  it('opens a team page', () => {
    open('/gimmicks/football/team/40');

    cy.contains('h1', 'FC Bayern München').should('be.visible');
    cy.contains('h2', 'Results').parents('section').find('app-fb-match-row').should('have.length', 2);
    cy.contains('h2', 'Goalscorers').parents('section').should('contain.text', 'H. Kane');
  });

  it('is translated into German and Croatian', () => {
    open('/gimmicks/football/league/bl1/matchday', 'de');
    cy.contains('12. Spieltag').should('be.visible');
    cy.contains('Live-Tabelle').should('be.visible');

    open('/gimmicks/football/league/bl1/matchday', 'hr');
    cy.contains('12. kolo').should('be.visible');
    cy.contains('Tablica uživo').should('be.visible');
  });

  it('switches between light and dark and resets the page scrollbar on leaving', () => {
    open('/gimmicks/football');

    cy.get('app-fb-theme-toggle button[title="Dark"]').click();
    cy.get('.fb-root').should('have.class', 'fb-dark');
    cy.get('html').should('have.css', 'color-scheme', 'dark');

    cy.get('app-fb-theme-toggle button[title="Light"]').click();
    cy.get('.fb-root').should('not.have.class', 'fb-dark');

    cy.get('app-fb-theme-toggle button[title="Dark"]').click();
    cy.get('a[href="/gimmicks/weather"]').first().click({ force: true });
    cy.location('pathname').should('eq', '/gimmicks/weather');
    cy.get('html').should('have.css', 'color-scheme', 'normal');
  });

  it('stays usable when OpenLigaDB fails', () => {
    cy.intercept({ hostname: 'api.openligadb.de' }, { statusCode: 500, body: {} }).as('failing');
    open('/gimmicks/football/league/bl1/table');

    // the API retries failed requests with growing pauses before it gives up
    cy.contains('could not be loaded', { timeout: 20000 }).should('be.visible');
    cy.get('app-fb-theme-toggle').should('be.visible');
    cy.byCy('page-not-found').should('not.exist');
  });

  describe('on a phone', () => {
    const pages = [
      '/gimmicks/football',
      '/gimmicks/football/league/bl1/matchday',
      '/gimmicks/football/league/bl1/table',
      '/gimmicks/football/league/bl1/stats',
      '/gimmicks/football/match/1201',
      '/gimmicks/football/team/40',
    ];

    pages.forEach((path) => {
      it('does not scroll sideways on ' + path, () => {
        cy.viewport(375, 812);
        open(path);
        cy.get('.fb-root main').should('not.be.empty');

        cy.document().then((doc) => {
          const overflow = doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
          expect(overflow, 'horizontal overflow in pixels').to.be.at.most(1);
        });
      });
    });
  });
});
