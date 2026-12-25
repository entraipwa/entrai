import type { PhotoQuality, PreparedPhoto } from '../types';
import { applyLook, readBlur, readLight, type Look } from './enhance';
import { hasDisc, LOGO_DEGREES } from './floorLogo';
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

function draw(source: CanvasImageSource, size: { width: number; height: number }, crop?: [number, number, number, number], reading = false) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: reading });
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

/** Limites medidos em fotos de verdade: nítidas dão até 0,30. As montadas pelo app já saem mais suaves. */
const BLURRY = { single: 0.55, turn: 0.66 };

const pixels = (source: CanvasImageSource, size: { width: number; height: number }) => draw(source, size, undefined, true).getContext('2d')!.getImageData(0, 0, size.width, size.height);

/** Aplica o ajuste aos poucos, para não travar a tela nem dobrar o uso de memória. */
async function improve(canvas: HTMLCanvasElement, look: Look, amount: (row: number) => number) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  let pause = performance.now();
  for (let top = 0; top < height; top += 64) {
    const strip = ctx.getImageData(0, top, width, Math.min(64, height - top));
    for (let y = 0; y < strip.height; y++) {
      const a = amount(top + y);
      if (a > 0) applyLook(strip.data.subarray(y * width * 4, (y + 1) * width * 4), look, a);
    }
    ctx.putImageData(strip, 0, top);
    if (performance.now() - pause > 60) {
      await new Promise((done) => setTimeout(done));
      pause = performance.now();
    }
  }
}

/** Reduz e comprime a foto no aparelho, gera a miniatura e, se pedido, melhora luz e cor. */
export async function preparePhoto(file: Blob, better: boolean): Promise<{ photo: PreparedPhoto; quality: PhotoQuality }> {
  const bitmap = await decode(file);
  try {
    const { width: w, height: h } = bitmap;
    const size = fitSize(w, h);
    const found = await readPano(file).catch(() => null);
    const area = validArea(found, w, h) ? found : null;
    const whole = looksEquirectangular(w, h);
    const turn = area !== null || whole;

    // Altura de cada linha na esfera, em graus: 90 é o teto e -90 o chão.
    const from = area ? area.croppedY / area.fullHeight : 0;
    const part = area ? area.croppedHeight / area.fullHeight : 1;
    const pitch = (position: number) => 90 - (from + position * part) * 180;
    const disc = hasDisc(file);
    const small = fitSize(w, h, 512);
    const light = readLight(pixels(bitmap, small), (row) => {
      if (!turn) return 1;
      const p = pitch((row + 0.5) / small.height);
      return disc && p < LOGO_DEGREES - 90 ? 0 : Math.cos((p * Math.PI) / 180);
    });
    // Sempre na mesma escala, senão uma foto maior pareceria mais borrada.
    const scale = Math.min(1, turn ? (2880 * (area ? area.croppedWidth / area.fullWidth : 1)) / w : 1440 / Math.max(w, h));
    const blur = readBlur(pixels(bitmap, { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }));

    const canvas = draw(bitmap, size, undefined, true);
    const improved = better && light.look.worth;
    if (improved) {
      await improve(canvas, light.look, (row) => {
        const fromBase = 90 + pitch((row + 0.5) / size.height);
        return disc ? Math.max(0, Math.min(1, (fromBase - LOGO_DEGREES * 0.84) / (LOGO_DEGREES * 0.14))) : 1;
      });
    }
    let panorama = await canvasToJpeg(canvas);
    // O canvas descarta os metadados: a área coberta volta para a foto comprimida.
    if (area) panorama = writePano(panorama, area);

    // Miniatura: recorte central na proporção 3:2.
    const ratio = THUMB.width / THUMB.height;
    const cw = Math.min(size.width, size.height * ratio);
    const ch = cw / ratio;
    const thumbnail = await canvasToJpeg(draw(canvas, THUMB, [(size.width - cw) / 2, (size.height - ch) / 2, cw, ch]), 0.75);
    canvas.width = 0; // libera a memória

    return {
      photo: { panorama, thumbnail, ...size, looksEquirectangular: whole },
      quality: { canImprove: light.look.worth, tooDark: light.tooDark, blurry: blur !== null && blur > (turn ? BLURRY.turn : BLURRY.single) },
    };
  } finally {
    bitmap.close();
  }
}

/** Foto de rosto: quadrado do meio. */
export async function preparePortrait(file: Blob): Promise<Blob> {
  const bitmap = await decode(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    return await canvasToJpeg(draw(bitmap, { width: 480, height: 480 }, [(bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side]));
  } finally {
    bitmap.close();
  }
}

/** Logo em PNG, mantendo o fundo transparente. */
export async function prepareLogo(file: Blob): Promise<Blob> {
  const bitmap = await decode(file);
  try {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, fitSize(bitmap.width, bitmap.height, 640));
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let clear = 0;
    let light = 0;
    let solid = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 30) clear++;
      else {
        solid++;
        light += Math.min(data[i], data[i + 1], data[i + 2]);
      }
    }
    // Logo branca sem fundo sumiria no branco: ganha o azul-noite atrás.
    if (clear > data.length / 40 && solid && light / solid > 200) {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#111c3a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível processar a logo.'))), 'image/png'));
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
