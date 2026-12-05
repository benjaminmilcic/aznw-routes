import { formatDate, registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import localeHr from '@angular/common/locales/hr';
import { DestroyRef, Injectable, Pipe, PipeTransform, computed, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { merge } from 'rxjs';
import { LeagueConfig } from './leagues';
import { Outcome } from './match-utils';
import { Score } from './models';

registerLocaleData(localeDe);
registerLocaleData(localeHr);

export type DateFormat = 'time' | 'clock' | 'dayMonth' | 'weekdayDayMonth' | 'dmy' | 'longDay' | 'full' | 'update';

const FORMATS: Record<'de' | 'en' | 'hr', Record<DateFormat, string>> = {
  de: {
    time: 'HH:mm', clock: 'HH:mm:ss', dayMonth: 'dd.MM.', weekdayDayMonth: 'EEE dd.MM.', dmy: 'dd.MM.yy',
    longDay: 'EEEE, d. MMMM', full: 'EEE, dd.MM.yyyy · HH:mm', update: 'dd.MM. HH:mm:ss',
  },
  hr: {
    time: 'HH:mm', clock: 'HH:mm:ss', dayMonth: 'dd.MM.', weekdayDayMonth: 'EEE dd.MM.', dmy: 'dd.MM.yy',
    longDay: 'EEEE, d. MMMM', full: 'EEE, dd.MM.yyyy · HH:mm', update: 'dd.MM. HH:mm:ss',
  },
  en: {
    time: 'HH:mm', clock: 'HH:mm:ss', dayMonth: 'MMM d', weekdayDayMonth: 'EEE, MMM d', dmy: 'MM/dd/yy',
    longDay: 'EEEE, MMMM d', full: 'EEE, MMM d, yyyy · HH:mm', update: 'MMM d, HH:mm:ss',
  },
};

/**
 * Translations of the football gimmick as signals (keys below gimmicks.football),
 * plus date formats per language and the translation of the German round names of the API.
 */
@Injectable()
export class FootballI18n {
  private translate = inject(TranslateService);
  /** Bumped whenever the language or the loaded translations change – makes computed() values react. */
  private readonly rev = signal(0);

  readonly lang = computed<'de' | 'en' | 'hr'>(() => {
    this.rev();
    const l = this.translate.currentLang || this.translate.defaultLang;
    return l === 'en' || l === 'hr' ? l : 'de';
  });

  constructor() {
    const sub = merge(this.translate.onLangChange, this.translate.onTranslationChange, this.translate.onDefaultLangChange).subscribe(() =>
      this.rev.update((v) => v + 1),
    );
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  /** Translate a key below gimmicks.football (reactive when called inside computed/templates). */
  t(key: string, params?: Record<string, unknown>): string {
    this.rev();
    return this.translate.instant(`gimmicks.football.${key}`, params);
  }

  league(l: LeagueConfig | undefined | null): string {
    return l ? this.t(`leagues.${l.nameKey}`) : '';
  }

  date(ts: number | string | null | undefined, fmt: DateFormat): string {
    if (ts == null || ts === '') return '';
    const lang = this.lang();
    return formatDate(ts, FORMATS[lang][fmt], lang);
  }

  number(n: number): string {
    return new Intl.NumberFormat(this.lang()).format(n);
  }

  /** "45+'", 'HT' or 'ET' from liveMinute() → display text */
  minute(code: string): string {
    if (code === 'HT') return this.t('status.ht');
    if (code === 'ET') return this.t('status.et');
    return code;
  }

  suffix(s: Score['suffix']): string {
    return s ? this.t(`suffix.${s}`) : '';
  }

  outcome(o: Outcome): string {
    return this.t(`form.${o}`);
  }

  /** The API delivers German round names ("12. Spieltag", "Achtelfinale Hinspiele") – translate them. */
  groupName(name: string | null | undefined): string {
    if (!name) return '';
    const n = name.trim();
    let m = n.match(/^(\d+)\.\s*Spieltag$/i);
    if (m) return this.t('group.matchday', { n: m[1] });
    m = n.match(/^(\d+)\.\s*Runde$/i);
    if (m) return this.t('group.round', { n: m[1] });

    const parts: string[] = [];
    const rounds: [RegExp, string][] = [
      [/Achtelfinale/i, 'r16'],
      [/Viertelfinale/i, 'qf'],
      [/Halbfinale/i, 'sf'],
      [/Finale|Endspiel/i, 'final'],
      [/Play-?offs?/i, 'playoffs'],
    ];
    const round = rounds.find(([re]) => re.test(n));
    if (!round) return n;
    parts.push(this.t(`group.${round[1]}`));
    if (/Hinspiel/i.test(n)) parts.push(this.t('group.leg1'));
    if (/R(ü|ue)ckspiel/i.test(n)) parts.push(this.t('group.leg2'));
    return parts.join(' · ');
  }
}

/** Date in the format of the current language: {{ ts | fbDate: 'time' }} */
@Pipe({ name: 'fbDate', pure: false })
export class FbDatePipe implements PipeTransform {
  private i18n = inject(FootballI18n);
  transform(value: number | string | null | undefined, fmt: DateFormat): string {
    return this.i18n.date(value, fmt);
  }
}

