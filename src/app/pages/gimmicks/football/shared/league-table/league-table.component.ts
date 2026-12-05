import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { FootballI18n } from '../../core/football-i18n';
import { FB, LeagueConfig } from '../../core/leagues';
import { TableRow } from '../../core/models';
import { TeamLogoComponent } from '../team-logo/team-logo.component';

@Component({
  selector: 'app-fb-league-table',
  imports: [NgClass, TeamLogoComponent, RouterLink, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './league-table.component.html',
  styleUrl: './league-table.component.css',
})
export class LeagueTableComponent {
  protected i18n = inject(FootballI18n);
  protected readonly fb = FB;

  readonly rows = input.required<TableRow[]>();
  readonly league = input<LeagueConfig>();
  readonly compact = input(false);
  readonly highlight = input<number | null>(null);

  readonly uniqueZones = computed(() => {
    const seen = new Set<string>();
    return (this.league()?.zones ?? []).filter((z) => (seen.has(z.label) ? false : (seen.add(z.label), true)));
  });

  zoneFor(rank: number) {
    return this.league()?.zones.find((z) => rank >= z.from && rank <= z.to);
  }
}
