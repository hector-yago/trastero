/** Etiquetas QR: llevan solo un identificador, ningún dato del bulto. */
import jsQR from 'jsqr';
import qrcode from 'qrcode-generator';

const PREFIX = 'trastero:item:';

export const qrText = (itemId: string): string => PREFIX + itemId;

export const parseQr = (text: string): string | null => (text.startsWith(PREFIX) ? text.slice(PREFIX.length) : null);

/** Módulos del código como trazado SVG en una rejilla de `size` × `size`. */
export function qrPath(text: string): { size: number; path: string } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let path = '';
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) if (qr.isDark(row, col)) path += `M${col} ${row}h1v1h-1z`;
  }
  return { size, path };
}

export function decodeQr(image: { data: Uint8ClampedArray; width: number; height: number }): string | null {
  return jsQR(image.data, image.width, image.height)?.data ?? null;
}

/** Píxeles de una imagen o de un fotograma, reducidos para leer rápido. */
export function pixels(source: CanvasImageSource, width: number, height: number, canvas = document.createElement('canvas')): ImageData {
  const scale = Math.min(1, 1000 / Math.max(width, height, 1));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export interface Label { number: number; name: string; text: string }

/** Hoja de etiquetas como imagen PNG (3 por fila), para imprimir desde el iPhone. */
export function labelSheet(labels: Label[]): Promise<Blob> {
  const cell = { w: 400, h: 480 };
  const canvas = document.createElement('canvas');
  canvas.width = cell.w * 3;
  canvas.height = cell.h * Math.ceil(labels.length / 3);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  labels.forEach((label, i) => {
    const x = (i % 3) * cell.w;
    const y = Math.floor(i / 3) * cell.h;
    ctx.strokeStyle = 'gray';
    ctx.strokeRect(x, y, cell.w, cell.h);
    const qr = qrcode(0, 'M');
    qr.addData(label.text);
    qr.make();
    const n = qr.getModuleCount();
    const size = Math.floor(280 / n);
    ctx.fillStyle = 'black';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x + (cell.w - n * size) / 2 + c * size, y + 40 + r * size, size, size);
    }
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText('#' + label.number, x + cell.w / 2, y + 390);
    ctx.font = '32px sans-serif';
    ctx.fillText(label.name.slice(0, 22), x + cell.w / 2, y + 440);
  });
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'));
}
