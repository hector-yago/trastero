import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { pickFile } from '../core/files';
import { decodeQr, parseQr, pixels } from '../core/qr';
import { Store } from '../core/store';
import { t } from '../core/t';

/** Lee la etiqueta con la cámara o desde una foto y abre el bulto. */
@Component({
  selector: 'app-scan',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a class="btn" routerLink="/plano">{{ t('frente.volver') }}</a></p>
    <h1>{{ t('qr.escanear') }}</h1>
    <p class="muted">{{ t('qr.apunta') }}</p>
    <video #video playsinline muted [hidden]="!live()"></video>
    <p class="row">
      @if (live()) {
        <button type="button" class="btn" (click)="stop()">{{ t('qr.parar') }}</button>
      } @else {
        <button type="button" class="btn pri" (click)="start()">{{ t('qr.camara') }}</button>
      }
      <button type="button" class="btn" (click)="fromPhoto()">{{ t('qr.foto') }}</button>
    </p>
    @if (message()) { <p class="warn" role="alert">{{ message() }}</p> }
  `,
  styles: `video { width: 100%; max-height: 55dvh; border-radius: 14px; background: black; }`,
})
export class ScanPage implements OnDestroy {
  protected readonly t = t;
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  protected readonly live = signal(false);
  protected readonly message = signal('');
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  // Sustituibles en pruebas (sin cámara ni lienzo).
  protected camera = () => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  protected pick = () => pickFile('image/*');
  protected frame = (video: HTMLVideoElement) => (video.videoWidth ? decodeQr(pixels(video, video.videoWidth, video.videoHeight)) : null);
  protected photo = async (file: Blob) => {
    const image = await createImageBitmap(file);
    try {
      return decodeQr(pixels(image, image.width, image.height));
    } finally {
      image.close();
    }
  };

  protected async start(): Promise<void> {
    this.message.set('');
    try {
      this.stream = await this.camera();
      const video = this.video().nativeElement;
      video.srcObject = this.stream;
      this.live.set(true);
      await video.play();
      this.timer = setInterval(() => void this.tick(), 250);
    } catch {
      this.stop();
      this.message.set(t('qr.sinCamara'));
    }
  }

  private async tick(): Promise<void> {
    const code = this.frame(this.video().nativeElement);
    if (code) await this.open(code);
  }

  protected async fromPhoto(): Promise<void> {
    const file = await this.pick();
    if (!file) return;
    this.message.set('');
    try {
      const code = await this.photo(file);
      if (code) await this.open(code);
      else this.message.set(t('qr.sinCodigo'));
    } catch {
      this.message.set(t('qr.sinCodigo'));
    }
  }

  private async open(code: string): Promise<void> {
    const id = parseQr(code);
    if (!id || !this.store.doc()!.items.some((i) => i.id === id)) {
      this.message.set(t('qr.ajeno'));
      return;
    }
    this.stop();
    await this.router.navigate(['/bulto', id]);
  }

  protected stop(): void {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.live.set(false);
  }

  ngOnDestroy(): void {
    this.stop();
  }
}
