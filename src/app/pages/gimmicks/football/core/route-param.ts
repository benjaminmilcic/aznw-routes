import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, map } from 'rxjs';

/**
 * Route parameter as a signal, also from parent routes (e.g. :slug for the league tabs).
 * The app does not bind route parameters to component inputs, hence this helper.
 */
export function routeParam(name: string): Signal<string | null> {
  let route: ActivatedRoute | null = inject(ActivatedRoute);
  const chain: ActivatedRoute[] = [];
  while (route) {
    chain.push(route);
    route = route.parent;
  }
  const pick = (maps: { get(n: string): string | null }[]) => maps.map((m) => m.get(name)).find((v) => v != null) ?? null;
  return toSignal(combineLatest(chain.map((r) => r.paramMap)).pipe(map(pick)), {
    initialValue: pick(chain.map((r) => r.snapshot.paramMap)),
  });
}
