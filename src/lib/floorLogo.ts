// Disco com a marca no chão da foto 360°, onde ficariam os pés ou o tripé.
import { APP_NAME, LOGO } from './brand';

/** Raio do disco, em graus a partir de "bem para baixo". */
export const LOGO_DEGREES = 21;
const SIZE = 1024;
const FONT = 'system-ui, sans-serif';

/** Fotos montadas pelo app já têm o disco do EntrAI: o ajuste de luz não mexe nele. */
const withDisc = new WeakSet<Blob>();
export const markDisc = (photo: Blob) => withDisc.add(photo);
export const hasDisc = (photo: Blob) => withDisc.has(photo);

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.crossOrigin = 'anonymous'; // sem isto, a foto não pode ir para a placa de vídeo
  image.src = src;
  return image.decode().then(() => image, () => null);
}

function blank(edge: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const middle = SIZE / 2;
  // Borda macia, como uma sombra no piso.
  const shade = ctx.createRadialGradient(middle, middle, middle * 0.8, middle, middle, middle * 0.98);
  shade.addColorStop(0, 'rgb(12 18 41 / 1)');
  shade.addColorStop(1, 'rgb(12 18 41 / 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const circle = (radius: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(middle, middle, middle * radius, 0, 7);
    ctx.fill();
  };
  circle(0.84, edge);
  return { canvas, ctx, circle };
}

export async function appDisc(): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = blank('#111c3a');
  const image = await loadImage(LOGO);
  // Sem a logo (raro), o disco liso ainda esconde os pés.
  if (image) {
    const side = SIZE * 0.46;
    ctx.drawImage(image, (SIZE - side) / 2, SIZE / 2 - side * 0.66, side, side);
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${SIZE * 0.11}px ${FONT}`;
    ctx.fillText(APP_NAME, SIZE / 2, SIZE * 0.74);
  }
  return canvas;
}

/** Quebra em até duas linhas e diminui a letra até caber. */
function writeName(ctx: CanvasRenderingContext2D, name: string, y: number, width: number, size: number) {
  const words = name.trim().split(/\s+/);
  const splits = words.map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')].filter(Boolean));
  for (let px = size; ; px -= 4) {
    ctx.font = `800 ${px}px ${FONT}`;
    const widest = (lines: string[]) => Math.max(...lines.map((l) => ctx.measureText(l).width));
    const one = [words.join(' ')];
    const best = widest(one) <= width ? one : splits.reduce((a, b) => (widest(b) < widest(a) ? b : a));
    if (widest(best) > width && px > 28) continue;
    best.forEach((line, i) => ctx.fillText(line, SIZE / 2, y + (i - (best.length - 1) / 2) * px * 1.15, width));
    return;
  }
}

/** Logo; sem ela, a foto com o nome; sem foto, só o nome. */
export async function brandDisc(brand: { name: string; photoSrc: string | null; logoSrc: string | null }): Promise<HTMLCanvasElement> {
  const { canvas, ctx, circle } = blank('#111c3a');
  const middle = SIZE / 2;
  const logo = brand.logoSrc ? await loadImage(brand.logoSrc) : null;
  if (logo) {
    const box = SIZE * 0.52;
    const scale = Math.min(box / logo.width, box / logo.height);
    const [w, h] = [logo.width * scale, logo.height * scale];
    // O fundo do disco continua a cor de fundo da logo, para ela não parecer um adesivo quadrado.
    const probe = document.createElement('canvas');
    probe.width = probe.height = 1;
    const p = probe.getContext('2d')!;
    p.drawImage(logo, 0, 0, 1, 1, 0, 0, 1, 1);
    const [r, g, b, a] = p.getImageData(0, 0, 1, 1).data;
    circle(0.77, a > 200 ? `rgb(${r} ${g} ${b})` : '#fff');
    ctx.drawImage(logo, middle - w / 2, middle - h / 2, w, h);
    return canvas;
  }
  circle(0.77, '#fff');
  const photo = brand.photoSrc ? await loadImage(brand.photoSrc) : null;
  if (photo) {
    const radius = SIZE * 0.17;
    const y = SIZE * 0.4;
    const side = Math.min(photo.width, photo.height);
    ctx.save();
    ctx.beginPath();
    ctx.arc(middle, y, radius, 0, 7);
    ctx.clip();
    ctx.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, middle - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }
  ctx.fillStyle = '#111c3a';
  writeName(ctx, brand.name, photo ? SIZE * 0.68 : middle, SIZE * (photo ? 0.54 : 0.62), photo ? 84 : 130);
  return canvas;
}
