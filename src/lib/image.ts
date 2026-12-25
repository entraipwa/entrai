import type { PreparedPhoto } from '../types';
import { readPano, validArea, writePano } from './gpano';

const QUALITY = 0.82;
const MAX_WIDTH = 5760;
// Safari no iPhone não desenha canvas acima de ~16,7 milhões de pixels.
const MAX_PIXELS = 16_500_000;
const THUMB = { width: 360, height: 240 };

export function fitSize(width: number, height: number, maxWidth = MAX_WIDTH, maxPixels = MAX_PIXELS) {
  const scale = Math.min(1, maxWidth / Math.max(width, height), Math.sqrt(maxPixels / (width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

export const looksEquirectangular = (width: number, height: number) => Math.abs(width / height - 2) < 0.03;

export function canvasToJpeg(canvas: HTMLCanvasElement, quality = QUALITY): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível processar a foto.'))), 'image/jpeg', quality),
  );
}

function draw(source: CanvasImageSource, size: { width: number; height: number }, crop?: [number, number, number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível processar a foto.');
  // JPEG não tem transparência: sem isto, uma planta em PNG ficaria com fundo preto.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.imageSmoothingQuality = 'high';
  if (crop) ctx.drawImage(source, ...crop, 0, 0, size.width, size.height);
  else ctx.drawImage(source, 0, 0, size.width, size.height);
  return canvas;
}

async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Este arquivo não abriu como imagem. Use uma foto em JPEG, PNG ou WebP.');
  }
}

/** Reduz e comprime a foto no aparelho e gera a miniatura. */
export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  const bitmap = await decode(file);
  try {
    const { width: w, height: h } = bitmap;
    const size = fitSize(w, h);
    let panorama = await canvasToJpeg(draw(bitmap, size));
    // O canvas descarta os metadados: a área coberta volta para a foto comprimida.
    const area = await readPano(file).catch(() => null);
    if (validArea(area, w, h)) panorama = writePano(panorama, area);

    // Miniatura: recorte central na proporção 3:2.
    const ratio = THUMB.width / THUMB.height;
    const cw = Math.min(w, h * ratio);
    const ch = cw / ratio;
    const thumbnail = await canvasToJpeg(draw(bitmap, THUMB, [(w - cw) / 2, (h - ch) / 2, cw, ch]), 0.75);

    return { panorama, thumbnail, ...size, looksEquirectangular: looksEquirectangular(w, h) };
  } finally {
    bitmap.close();
  }
}

/** Imagem comum (planta, ponto de informação), reduzida e em JPEG. */
export async function prepareImage(file: Blob, maxSide: number): Promise<Blob> {
  const bitmap = await decode(file);
  try {
    return await canvasToJpeg(draw(bitmap, fitSize(bitmap.width, bitmap.height, maxSide)));
  } finally {
    bitmap.close();
  }
}

/** Versão pequena em base64, só para a IA olhar. */
export async function toSmallBase64(file: Blob): Promise<string> {
  const bitmap = await decode(file);
  try {
    const canvas = draw(bitmap, fitSize(bitmap.width, bitmap.height, 1024));
    return canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
  } finally {
    bitmap.close();
  }
}
