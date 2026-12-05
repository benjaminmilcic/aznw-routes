import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { Theme, ThemeMode } from '../../core/theme';

/** Switch for the color scheme of the football gimmick: system / light / dark. */
@Component({
  selector: 'app-fb-theme-toggle',
  imports: [TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './theme-toggle.component.html',
  styleUrl: './theme-toggle.component.css',
})
export class ThemeToggleComponent {
  protected theme = inject(Theme);
  readonly options: ThemeMode[] = ['system', 'light', 'dark'];
}
