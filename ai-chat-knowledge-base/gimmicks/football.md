---
id: football
title_de: Fußball
title_en: Football
title_hr: Nogomet
route: /gimmicks/football
category: gimmick
summary: Live football scores, tables, top scorers and statistics of the current season for the Bundesliga, the DFB Cup and the European competitions, with data from OpenLigaDB.

aliases: [football, soccer, live scores, live ticker, results, table, standings, top scorers, Bundesliga, 2. Bundesliga, 3. Liga, DFB Cup, Champions League, Europa League, Conference League, Women's Bundesliga, OpenLigaDB, Fußball, Fussball, Liveticker, Ergebnisse, Tabelle, Torjäger, Spieltag, DFB-Pokal, nogomet, rezultati uživo, tablica, strijelci, kolo]
tech: [Angular, Angular signals, Tailwind CSS, OpenLigaDB API, Cache Storage API, ngx-translate]
tools: []
related: [weather, countries, overview]
subroutes:
  - { path: /gimmicks/football/league/:slug/matchday, title_en: Matchdays }
  - { path: /gimmicks/football/league/:slug/table, title_en: Table }
  - { path: /gimmicks/football/league/:slug/stats, title_en: Statistics }
  - { path: /gimmicks/football/league/:slug/teams, title_en: Teams }
  - { path: /gimmicks/football/match/:id, title_en: Match details }
  - { path: /gimmicks/football/team/:id, title_en: Team }
source:
  - https://github.com/benjaminmilcic/aznw-routes/tree/new/src/app/pages/gimmicks/football
---

# Football (Gimmick)

## What is the Football gimmick?
The Football gimmick is a live score and statistics app for the current football season. It covers the Bundesliga, the 2. Bundesliga, the 3. Liga, the DFB Cup, the Champions League, the Europa League, the Conference League, the Women's Bundesliga and the Women's DFB Cup.

## What can you do in the Football gimmick?
- See all matches of a day across every competition, switch between days and follow a goal ticker
- Follow running matches live: scores and goals refresh automatically, and a small notification pops up for every new goal
- Browse each competition by matchday or cup round, with a live table next to the matches
- Open the full table as overall, home or away table, optionally including the current scores of running matches, with arrows for position changes and the form of the last matches
- Look at top scorers, key figures such as goals per match or home wins, team records and the highest-scoring matches
- Open a match page with the goal timeline, the form of both teams, a countdown before kick-off and the head-to-head record
- Open a team page with all competitions of the club, results, fixtures, the table position and the club's goalscorers
- Switch between a light and a dark design, or follow the system setting

## Where does the data of the Football gimmick come from?
The Football gimmick uses the free OpenLigaDB API, a community project in which volunteers enter results and goals. The browser loads the data directly from OpenLigaDB; there is no backend of Benjamin's in between. Results can therefore arrive with a short delay, and the live match minute is estimated from the kick-off time. Tables and statistics are calculated in the browser from the individual matches.

## How is the Football gimmick built?
The Football gimmick is an Angular app with signals and Tailwind CSS. To avoid overloading the free API, all requests go through a small queue, running matches are only refreshed every 30 seconds and the rest of the data only every few minutes. Responses are cached in the browser with the Cache Storage API, so the gimmick opens quickly and still shows data if the API is briefly unavailable. When the API reports too many requests, the gimmick pauses automatically and tries again later. Live updates stop as soon as the visitor leaves the gimmick.
