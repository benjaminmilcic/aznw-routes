import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Team } from '../../core/models';
import { teamInitials } from '../../core/match-utils';

/** Club crest from the API – falls back to the initials if the image cannot be loaded. */
@Component({
  selector: 'app-fb-team-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './team-logo.component.html',
  styleUrl: './team-logo.component.css',
  host: { class: 'inline-flex shrink-0 items-center justify-center' },
})
export class TeamLogoComponent {
  readonly team = input.required<Team>();
  readonly size = input(24);
  readonly failed = signal(false);
  readonly src = computed(() => this.team().teamIconUrl || '');
  readonly initials = computed(() => teamInitials(this.team().teamName || this.team().shortName || '?'));
}
