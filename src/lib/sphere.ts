// 360° completo: encaixa fotos do teto e do chão na volta já montada.
import { LOGO } from './brand';
import { writePano } from './gpano';
import { canvasToJpeg } from './image';
import { canvasOf, type Direction, type Ring } from './sweep';

const RAD = Math.PI / 180;
/** Inclinação das fotos do teto (+) e do chão (-). */
export const SHOT_PITCH = 58 * RAD;
/** Raio da logo na base do chão, onde ficariam os pés. */
const LOGO_RADIUS = 21 * RAD;
const MAX_PIXELS = 16_400_000;

export interface Shot extends Direction {
  photo: HTMLCanvasElement;
}

/** Fotos por lado: quanto mais fechada a lente, mais fotos para fechar o teto. */
export const shotsPerSide = (focal: number) => (focal < 0.46 ? 4 : focal < 0.6 ? 6 : 8);

type Vector = [number, number, number];
/** Eixos da câmera no mundo (leste, norte, alto): direita, cima e para onde olha. */
export function cameraAxes({ heading: h, pitch: p, roll: r }: Direction): { right: Vector; up: Vector; look: Vector } {
  const [sh, ch, sp, cp, sr, cr] = [Math.sin(h), Math.cos(h), Math.sin(p), Math.cos(p), Math.sin(r), Math.cos(r)];
  const x: Vector = [ch, -sh, 0];
  const y: Vector = [-sh * sp, -ch * sp, cp];
  return {
    right: [x[0] * cr - y[0] * sr, x[1] * cr - y[1] * sr, x[2] * cr - y[2] * sr],
    up: [x[0] * sr + y[0] * cr, x[1] * sr + y[1] * cr, x[2] * sr + y[2] * cr],
    look: [sh * cp, ch * cp, sp],
  };
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Onde uma direção aparece na foto, em alturas da foto a partir do centro. null = atrás da câmera. */
export function project(camera: ReturnType<typeof cameraAxes>, heading: number, pitch: number, focal: number): { x: number; y: number } | null {
  const d: Vector = [Math.sin(heading) * Math.cos(pitch), Math.cos(heading) * Math.cos(pitch), Math.sin(pitch)];
  const z = dot(d, camera.look);
  if (z < 0.1) return null;
  return { x: (focal * dot(d, camera.right)) / z, y: (focal * dot(d, camera.up)) / z };
}

interface Pixels { width: number; height: number; data: Uint8ClampedArray }
function pixelsOf(source: HTMLCanvasElement, width: number): Pixels {
  // Reduz em duas etapas: de uma vez só, sobraria serrilhado.
  const half = canvasOf(Math.max(width, source.width / 4), (Math.max(width, source.width / 4) * source.height) / source.width);
  half.ctx.drawImage(source, 0, 0, half.canvas.width, half.canvas.height);
  const small = canvasOf(width, (width * source.height) / source.width);
  small.ctx.drawImage(half.canvas, 0, 0, small.canvas.width, small.canvas.height);
  return small.ctx.getImageData(0, 0, small.canvas.width, small.canvas.height);
}

interface Match { heading: number; pitch: number; colors: [number, number, number]; gray: number }

/** Corrige a posição da foto comparando com a volta, e mede a diferença de cor. */
export function alignShot(shot: Direction, photo: Pixels, focal: number, points: Match[]): { pose: Direction; gain: [number, number, number] } {
  const { width: w, height: h, data } = photo;
  const at = (camera: ReturnType<typeof cameraAxes>, m: Match): number => {
    const p = project(camera, m.heading, m.pitch, focal);
    if (!p) return -1;
    const x = Math.round(p.x * h + w / 2);
    const y = Math.round(h / 2 - p.y * h);
    return x < 1 || y < 1 || x >= w - 1 || y >= h - 1 ? -1 : (y * w + x) * 4;
  };
  const base = cameraAxes(shot);
  const seen = points.filter((m) => at(base, m) >= 0);
  const score = (pose: Direction) => {
    const camera = cameraAxes(pose);
    let n = 0;
    let sum = 0;
    let squares = 0;
    for (const m of seen) {
      const i = at(camera, m);
      if (i < 0) continue;
      const d = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 - m.gray;
      n++;
      sum += d;
      squares += d * d;
    }
    // Perder pontos pela borda não pode parecer uma melhora.
    return n < seen.length * 0.6 ? Infinity : squares / n - (sum / n) ** 2 + (1 - n / seen.length) * 20;
  };

  let pose = { ...shot };
  const mean = seen.reduce((s, m) => s + m.gray, 0) / Math.max(1, seen.length);
  const contrast = seen.reduce((s, m) => s + (m.gray - mean) ** 2, 0) / Math.max(1, seen.length);
  // Parede lisa: não há o que comparar, fica com o sensor.
  if (seen.length >= 250 && contrast > 12) {
    let best = score(pose);
    for (let dh = -6; dh <= 6; dh++) {
      for (let dp = -4; dp <= 4; dp++) {
        const next = { ...shot, heading: shot.heading + (dh * RAD) / Math.cos(shot.pitch), pitch: shot.pitch + dp * RAD };
        const s = score(next);
        if (s < best) [best, pose] = [s, next];
      }
    }
    for (const step of [0.6, 0.3, 0.15, 0.08]) {
      for (let round = 0; round < 4; round++) {
        const before = best;
        for (const key of ['heading', 'pitch', 'roll'] as const) {
          for (const side of [-1, 1]) {
            const next = { ...pose, [key]: pose[key] + side * step * RAD };
            if (Math.abs(next.roll - shot.roll) > 4 * RAD) continue;
            const s = score(next);
            if (s < best) [best, pose] = [s, next];
          }
        }
        if (best === before) break;
      }
    }
  }

  const camera = cameraAxes(pose);
  const mine = [0, 0, 0];
  const ring = [0, 0, 0];
  for (const m of seen) {
    const i = at(camera, m);
    if (i < 0) continue;
    for (const c of [0, 1, 2]) {
      mine[c] += data[i + c];
      ring[c] += m.colors[c];
    }
  }
  const gain = [0, 1, 2].map((c) => (mine[c] > 0 ? Math.max(0.65, Math.min(1.5, ring[c] / mine[c])) : 1)) as [number, number, number];
  return { pose, gain };
}

interface Placed { photo: HTMLCanvasElement; pose: Direction; gain: [number, number, number] }

/**
 * Pinta as fotos nas linhas `first` a `last` da imagem final, no processador e
 * aos poucos: pela placa de vídeo, um celular fraco pode travar e perder tudo.
 */
async function paint(target: CanvasRenderingContext2D, photos: Placed[], focal: number, first: number, last: number, fade: [number, number] | null) {
  const width = target.canvas.width;
  const scale = width / (2 * Math.PI);
  const cameras = photos.map(({ photo, pose, gain }) => {
    const { right, up, look } = cameraAxes(pose);
    // A parte que só depende da coluna é calculada uma vez.
    const columns = [right, up, look].map((axis) => Float32Array.from({ length: width }, (_, x) => {
      const yaw = (x + 0.5) / scale - Math.PI;
      return Math.sin(yaw) * axis[0] + Math.cos(yaw) * axis[1];
    }));
    const { width: w, height: h } = photo;
    return { w, h, gain, right, up, look, columns, data: photo.getContext('2d')!.getImageData(0, 0, w, h).data };
  });

  let pause = performance.now();
  for (let y0 = first; y0 < last; y0 += 16) {
    const rows = Math.min(16, last - y0);
    const tile = target.getImageData(0, y0, width, rows);
    const out = tile.data;
    for (let row = 0; row < rows; row++) {
      const pitch = Math.PI / 2 - (y0 + row + 0.5) / scale;
      const t = fade ? Math.max(0, Math.min(1, (Math.abs(pitch) - fade[0]) / (fade[1] - fade[0]))) : 1;
      const cover = t * t * (3 - 2 * t);
      if (!cover) continue;
      const cos = Math.cos(pitch);
      const sin = Math.sin(pitch);
      for (let x = 0; x < width; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let sum = 0;
        for (const c of cameras) {
          const z = cos * c.columns[2][x] + sin * c.look[2];
          if (z < 0.05) continue;
          const px = ((cos * c.columns[0][x] + sin * c.right[2]) * focal * c.h) / z + c.w / 2 - 0.5;
          if (px < 0 || px >= c.w - 1) continue;
          const py = c.h / 2 - ((cos * c.columns[1][x] + sin * c.up[2]) * focal * c.h) / z - 0.5;
          if (py < 0 || py >= c.h - 1) continue;
          // O miolo da foto vale mais que a borda: emenda suave e pouca sobreposição.
          const edge = Math.min(px, c.w - 1 - px) * (2 / c.w) * Math.min(py, c.h - 1 - py) * (2 / c.h);
          const weight = edge * edge * edge + 1e-6;
          const ix = px | 0;
          const iy = py | 0;
          const fx = px - ix;
          const fy = py - iy;
          const i = (iy * c.w + ix) * 4;
          const j = i + c.w * 4;
          const w00 = (1 - fx) * (1 - fy) * weight;
          const w10 = fx * (1 - fy) * weight;
          const w01 = (1 - fx) * fy * weight;
          const w11 = fx * fy * weight;
          const d = c.data;
          r += (d[i] * w00 + d[i + 4] * w10 + d[j] * w01 + d[j + 4] * w11) * c.gain[0];
          g += (d[i + 1] * w00 + d[i + 5] * w10 + d[j + 1] * w01 + d[j + 5] * w11) * c.gain[1];
          b += (d[i + 2] * w00 + d[i + 6] * w10 + d[j + 2] * w01 + d[j + 6] * w11) * c.gain[2];
          a += d[i + 3] * w00 + d[i + 7] * w10 + d[j + 3] * w01 + d[j + 7] * w11;
          sum += weight;
        }
        if (!sum) continue;
        const o = (row * width + x) * 4;
        const mix = (cover * a) / sum / 255;
        out[o] += (r / sum - out[o]) * mix;
        out[o + 1] += (g / sum - out[o + 1]) * mix;
        out[o + 2] += (b / sum - out[o + 2]) * mix;
        out[o + 3] = 255;
      }
    }
    target.putImageData(tile, 0, y0);
    if (performance.now() - pause > 60) {
      await new Promise((done) => setTimeout(done)); // deixa a tela respirar
      pause = performance.now();
    }
  }
}

/** Disco com a logo, visto de cima. */
async function logoDisc(): Promise<HTMLCanvasElement> {
  const size = 1024;
  const { canvas, ctx } = canvasOf(size, size);
  const middle = size / 2;
  // Borda macia, como uma sombra no piso.
  const shade = ctx.createRadialGradient(middle, middle, middle * 0.8, middle, middle, middle * 0.98);
  shade.addColorStop(0, 'rgb(12 18 41 / 1)');
  shade.addColorStop(1, 'rgb(12 18 41 / 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#111c3a';
  ctx.beginPath();
  ctx.arc(middle, middle, middle * 0.84, 0, 7);
  ctx.fill();
  const image = new Image();
  image.src = LOGO;
  // Sem a logo (raro), o disco liso ainda esconde os pés.
  if (await image.decode().then(() => true, () => false)) {
    const side = size * 0.46;
    ctx.drawImage(image, middle - side / 2, middle - side * 0.66, side, side);
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${size * 0.11}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('EntrAI', middle, middle + size * 0.28);
  }
  return canvas;
}

export async function composeSphere(ring: Ring, shots: Shot[]): Promise<Blob> {
  const width = Math.floor(Math.min(ring.canvas.width, Math.sqrt(MAX_PIXELS * 2)) / 2) * 2;
  const height = width / 2;
  const scale = width / (2 * Math.PI);
  const zoom = width / ring.canvas.width;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#111c3a';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  const ringTop = (Math.PI / 2 - ring.top) * scale;
  ctx.drawImage(ring.canvas, 0, ringTop, width, ring.canvas.height * zoom);

  // Pontos da volta para comparar com as fotos.
  const small = pixelsOf(ring.canvas, 1024);
  const perRadian = small.width / (2 * Math.PI);
  const points = (upper: boolean): Match[] => {
    const list: Match[] = [];
    const start = 3 * RAD; // a beirada da volta pode ter linhas repetidas
    const depth = Math.min(38 * RAD, ring.top - ring.bottom - 2 * start);
    for (let a = 0; a < depth; a += 1.1 * RAD) {
      const pitch = upper ? ring.top - start - a : ring.bottom + start + a;
      const y = Math.round((ring.top - pitch) * perRadian);
      if (y < 0 || y >= small.height) continue;
      for (let x = 0; x < small.width; x += 4) {
        const i = (y * small.width + x) * 4;
        const [r, g, b] = [small.data[i], small.data[i + 1], small.data[i + 2]];
        list.push({ heading: (x + 0.5) / perRadian - Math.PI, pitch, colors: [r, g, b], gray: r * 0.3 + g * 0.59 + b * 0.11 });
      }
    }
    return list;
  };

  for (const upper of [true, false]) {
    const side = shots.filter((s) => s.pitch > 0 === upper);
    if (!side.length) continue;
    const reference = points(upper);
    const placed = side.map((s): Placed => {
      const start = { heading: s.heading - ring.first, pitch: s.pitch, roll: s.roll };
      return { photo: s.photo, ...alignShot(start, pixelsOf(s.photo, Math.round((400 * s.photo.width) / s.photo.height)), ring.focal, reference) };
    });
    const edge = upper ? ring.top : -ring.bottom;
    const fade: [number, number] = [edge - 9 * RAD, edge - 2 * RAD];
    const line = (pitch: number) => Math.round((Math.PI / 2 - pitch) * scale);
    await paint(ctx, placed, ring.focal, upper ? 0 : line(-fade[0]), upper ? line(fade[0]) : height, fade);
  }
  const disc: Placed = { photo: await logoDisc(), pose: { heading: 0, pitch: -Math.PI / 2, roll: 0 }, gain: [1, 1, 1] };
  await paint(ctx, [disc], 0.5 / Math.tan(LOGO_RADIUS), Math.round((Math.PI - LOGO_RADIUS * 1.5) * scale), height, null);
  return writePano(await canvasToJpeg(canvas, 0.93), { fullWidth: width, fullHeight: height, croppedWidth: width, croppedHeight: height, croppedX: 0, croppedY: 0 });
}
