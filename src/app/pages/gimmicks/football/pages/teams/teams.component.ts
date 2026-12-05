import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FB } from '../../core/leagues';
import { Team } from '../../core/models';
import { routeParam } from '../../core/route-param';
import { SeasonStore } from '../../core/season-store';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { TeamLogoComponent } from '../../shared/team-logo/team-logo.component';

/** All teams of a competition with crest and home stadium. */
@Component({
  selector: 'app-fb-teams',
  imports: [SpinnerComponent, TeamLogoComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './teams.component.html',
  styleUrl: './teams.component.css',
})
export class TeamsComponent {
  private store = inject(SeasonStore);
  protected readonly fb = FB;
  readonly slug = routeParam('slug');
  readonly matches = computed(() => this.store.matches(this.slug())());

  readonly teams = computed(() => {
    const map = new Map<number, { team: Team; stadium?: string }>();
    for (const m of this.matches() ?? []) {
      for (const t of [m.team1, m.team2]) if (!map.has(t.teamId)) map.set(t.teamId, { team: t });
      const home = map.get(m.team1.teamId)!;
      if (!home.stadium && m.location?.locationStadium) {
        home.stadium = [m.location.locationStadium, m.location.locationCity].filter(Boolean).join(', ');
      }
    }
    // placeholders of undecided cup ties ("Sieger …", "N.N.") are not real teams
    return [...map.values()]
      .filter((t) => t.team.teamName && !/^(n\.?\s?n\.?|tbd|sieger|verlierer)/i.test(t.team.teamName))
      .sort((a, b) => a.team.teamName.localeCompare(b.team.teamName));
  });
}
