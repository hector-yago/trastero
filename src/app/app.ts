import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { backupDue } from './core/backup';
import { Store } from './core/store';
import { t } from './core/t';
import { AppUpdate } from './core/update';
import { Ic } from './shared/ic';
import { IconName } from './shared/icons';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Ic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  protected readonly t = t;
  protected readonly store = inject(Store);
  protected readonly update = inject(AppUpdate);
  protected readonly due = computed(() => !!this.store.doc() && backupDue(this.store.doc()!));
  protected readonly tabs: { path: string; label: string; icon: IconName }[] = [
    { path: '/plano', label: t('nav.plano'), icon: 'grid' },
    { path: '/bultos', label: t('nav.bultos'), icon: 'list' },
    { path: '/buscar', label: t('nav.buscar'), icon: 'search' },
    { path: '/ajustes', label: t('nav.ajustes'), icon: 'sliders' },
  ];

  constructor() {
    // «Toca dónde dejarlo» solo sigue activo entre el plano y los muebles.
    inject(Router).events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof NavigationEnd && !/^\/(plano|mueble)/.test(e.urlAfterRedirects)) this.store.placing.set(null);
    });
  }

  ngOnInit(): void {
    void this.store.load();
  }
}
