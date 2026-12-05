import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Clock } from '../../core/clock';
import { leagueBySlug } from '../../core/leagues';
import { computeTable, isTableGroup, kickoff, matchStatus } from '../../core/match-utils';
import { routeParam } from '../../core/route-param';
import { SeasonStore } from '../../core/season-store';
import { LeagueTableComponent } from '../../shared/league-table/league-table.component';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';

type Mode = 'total' | 'home' | 'away';

/** Full table: total / home / away, optionally including running matches. */
@Component({
  selector: 'app-fb-table',
  imports: [LeagueTableComponent, SpinnerComponent, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './table.component.html',
  styleUrl: './table.component.css',
})
export class TableComponent {
  private store = inject(SeasonStore);
  private clock = inject(Clock);

  readonly slug = routeParam('slug');
  readonly modes: Mode[] = ['total', 'home', 'away'];
  readonly mode = signal<Mode>('total');
  readonly includeLive = signal(true);

  readonly league = computed(() => leagueBySlug(this.slug()));
  readonly matches = computed(() => this.store.matches(this.slug())());
  readonly anyLive = computed(() => (this.matches() ?? []).some((m) => matchStatus(m, this.clock.now()) === 'live'));

  readonly rows = computed(() => {
    const ms = this.matches() ?? [];
    const now = this.clock.now();
    const rows = computeTable(ms, now, { mode: this.mode(), includeLive: this.includeLive() });
    // trend arrows: compare with the table before the latest started matchday
    const started = ms.filter((m) => isTableGroup(m) && kickoff(m) <= now).map((m) => m.group.groupOrderID);
    const latest = started.length ? Math.max(...started) : 0;
    if (latest > 1) {
      const prev = computeTable(ms, now, { mode: this.mode(), maxGroup: latest - 1 });
      const prevRank = new Map(prev.map((r) => [r.team.teamId, r.rank]));
      for (const r of rows) r.prevRank = prevRank.get(r.team.teamId);
    }
    return rows;
  });
}
