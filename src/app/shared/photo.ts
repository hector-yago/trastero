import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { Store } from '../core/store';
import { t } from '../core/t';

/** Miniatura de una foto guardada; al tocarla se ve entera. */
@Component({
  selector: 'app-photo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .thumb { padding: 0; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; width: 96px; height: 96px; background: var(--surface-2); }
    .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .full { position: fixed; inset: 0; z-index: 20; background: rgb(0 0 0 / 0.92); border: 0; padding: 16px; width: 100%; }
    .full img { max-width: 100%; max-height: 100%; }
  `,
  template: `
    <button type="button" class="thumb" [attr.aria-label]="t('ficha.ampliar', { name: alt() })" (click)="open()">
      @if (thumb()) { <img [src]="thumb()" [alt]="alt()" /> }
    </button>
    @if (full()) {
      <button type="button" class="full" [attr.aria-label]="t('ficha.cerrarFoto')" (click)="full.set('')" (keydown.escape)="full.set('')">
        <img [src]="full()" [alt]="alt()" />
      </button>
    }
  `,
})
export class Photo implements OnInit {
  readonly id = input.required<string>();
  readonly alt = input('');
  protected readonly t = t;
  protected readonly thumb = signal('');
  protected readonly full = signal('');
  private readonly store = inject(Store);
  private readonly urls: string[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.urls.forEach((u) => URL.revokeObjectURL(u)));
  }

  async ngOnInit(): Promise<void> {
    const photo = await this.store.photo(this.id());
    if (photo) this.thumb.set(this.url(photo.thumb));
  }

  protected async open(): Promise<void> {
    const photo = await this.store.photo(this.id());
    if (photo) this.full.set(this.url(photo.full));
  }

  private url(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    this.urls.push(url);
    return url;
  }
}
