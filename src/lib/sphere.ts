// 360° completo: encaixa fotos do teto e do chão na volta já montada.
import { LOGO } from './brand';
import { writePano } from './gpano';
import { canvasToJpeg } from './image';
import { canvasOf, type Direction, type Ring } from './sweep';

const RAD = Math.PI / 180;
/** Raio da logo na base do chão, onde ficariam os pés. */
const LOGO_RADIUS = 21 * RAD;
const MAX_PIXELS = 16_400_000;

export interface Shot extends Direction {
  photo: HTMLCanvasElement;
}

/** Para onde mirar em cada foto. */
export interface Goal {
  heading: number;
  pitch: number;
}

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

/**
 * Escolhe as fotos do teto e do chão para a lente medida: fileiras em volta, com
 * sobra entre elas e com a volta, no menor número que não deixe buraco.
 */
export function planShots(focal: number, aspect: number, top: number, bottom: number, sign: number, from: number): Goal[] {
  const GRID = 2; // graus
  const MARGIN = 0.05; // sobra para a mira imperfeita
  /** Alturas (de 2 em 2 graus) que a fileira cobre em toda a volta. */
  const rowCover = (pitch: number, n: number) => {
    const cameras = Array.from({ length: n }, (_, i) => cameraAxes({ heading: (i * 2 * Math.PI) / n, pitch: pitch * RAD, roll: 0 }));
    return Array.from({ length: 90 / GRID + 1 }, (_, i) =>
      [0, 0.2, 0.4, 0.6, 0.8, 1].every((t) =>
        cameras.some((camera) => {
          const p = project(camera, (t * Math.PI) / n, i * GRID * RAD, focal);
          return p !== null && Math.abs(p.x) < aspect / 2 - MARGIN && Math.abs(p.y) < 0.5 - MARGIN;
        }),
      ),
    );
  };
  const rows = [4, 5, 6, 8, 10, 12].flatMap((n) => Array.from({ length: 23 }, (_, i) => 32 + i * 2).map((pitch) => ({ n, pitch, cover: rowCover(pitch, n) })));
  type Row = (typeof rows)[number];
  const side = (edge: number, end: number): Row[] => {
    let best: Row[] = [];
    let least = Infinity;
    const search = (start: number, chosen: Row[], count: number) => {
      for (const row of rows) {
        const total = count + row.n;
        if (total >= least) continue;
        let reached = Math.max(0, Math.floor(start / GRID));
        if (!row.cover[reached]) continue;
        while (row.cover[reached + 1]) reached++;
        const degrees = reached * GRID;
        if (degrees >= end) [best, least] = [[...chosen, row], total];
        else if (degrees > start + 8 && chosen.length < 2) search(degrees - 6, [...chosen, row], total);
      }
    };
    search(edge / RAD - 11, [], 0);
    // Volta estreita demais para o plano: cobre o que der, o resto é preenchido.
    return best.length ? best : rows.filter((r) => (r.n === 8 && r.pitch === 46) || (r.n === 4 && r.pitch === 74));
  };
  let heading = from;
  const aim = (list: Row[], up: number) =>
    list.flatMap(({ n, pitch }) => {
      const goals = Array.from({ length: n }, (_, i) => ({ heading: heading + (sign * i * 2 * Math.PI) / n, pitch: up * pitch * RAD }));
      heading = goals.at(-1)!.heading;
      return goals;
    });
  // No chão a logo esconde a base.
  return [...aim(side(top, 90), 1), ...aim(side(-bottom, 90 - LOGO_RADIUS / RAD + 5), -1)];
}

interface Pixels { width: number; height: number; data: Uint8ClampedArray<ArrayBufferLike> }
function pixelsOf(source: HTMLCanvasElement, width: number): Pixels {
  // Reduz em duas etapas: de uma vez só, sobraria serrilhado.
  const half = canvasOf(Math.max(width, source.width / 4), (Math.max(width, source.width / 4) * source.height) / source.width);
  half.ctx.drawImage(source, 0, 0, half.canvas.width, half.canvas.height);
  const small = canvasOf(width, (width * source.height) / source.width);
  small.ctx.drawImage(half.canvas, 0, 0, small.canvas.width, small.canvas.height);
  return small.ctx.getImageData(0, 0, small.canvas.width, small.canvas.height);
}

interface Match { heading: number; pitch: number; colors: [number, number, number]; gray: number }

/** Corrige a posição da foto comparando com o que já está montado, e mede a diferença de cor. */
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

interface Placed { photo: Pixels; pose: Direction }

/** O que já foi montado, em tamanho pequeno: serve de referência para a próxima foto. */
class Mosaic {
  readonly width = 1024;
  readonly height = 512;
  readonly scale = 1024 / (2 * Math.PI);
  private data = new Float32Array(this.width * this.height * 3);
  private filled = new Uint8Array(this.width * this.height);

  addRing(ring: Ring) {
    const small = pixelsOf(ring.canvas, this.width);
    const offset = Math.round((Math.PI / 2 - ring.top) * this.scale);
    const skip = Math.round(2 * RAD * this.scale); // a beirada da volta pode ter linhas repetidas
    for (let y = skip; y < small.height - skip; y++) {
      for (let x = 0; x < this.width; x++) this.set(x, y + offset, small.data, (y * small.width + x) * 4);
    }
  }

  private set(x: number, y: number, from: Uint8ClampedArray, i: number) {
    const o = y * this.width + x;
    if (y < 0 || y >= this.height || this.filled[o]) return;
    this.filled[o] = 1;
    this.data.set([from[i], from[i + 1], from[i + 2]], o * 3);
  }

  /** Percorre os pontos que a foto enxerga. */
  private each({ pose, photo }: Placed, focal: number, step: number, visit: (x: number, y: number, heading: number, pitch: number, index: number) => void) {
    const camera = cameraAxes(pose);
    for (let y = 0; y < this.height; y += step) {
      const pitch = Math.PI / 2 - (y + 0.5) / this.scale;
      const jump = Math.max(step, Math.min(64, Math.round(step / Math.cos(pitch)))); // perto do polo os pontos se amontoam
      for (let x = 0; x < this.width; x += step === 1 ? 1 : jump) {
        const heading = (x + 0.5) / this.scale - Math.PI;
        const p = project(camera, heading, pitch, focal);
        if (!p) continue;
        const px = Math.floor(p.x * photo.height + photo.width / 2);
        const py = Math.floor(photo.height / 2 - p.y * photo.height);
        if (px >= 2 && py >= 2 && px < photo.width - 2 && py < photo.height - 2) visit(x, y, heading, pitch, (py * photo.width + px) * 4);
      }
    }
  }

  points(shot: Placed, focal: number): Match[] {
    const list: Match[] = [];
    this.each(shot, focal, 2, (x, y, heading, pitch) => {
      const o = y * this.width + x;
      if (!this.filled[o]) return;
      const [r, g, b] = this.data.subarray(o * 3, o * 3 + 3);
      list.push({ heading, pitch, colors: [r, g, b], gray: r * 0.3 + g * 0.59 + b * 0.11 });
    });
    const every = Math.max(1, list.length / 1800);
    return Array.from({ length: Math.floor(list.length / every) }, (_, i) => list[Math.floor(i * every)]);
  }

  add(shot: Placed, focal: number) {
    this.each(shot, focal, 1, (x, y, _h, _p, index) => this.set(x, y, shot.photo.data, index));
  }
}

/**
 * Iguala luz e cor às da vizinhança, por região da foto: a câmera muda a
 * exposição a cada mira, e um ajuste único deixaria a emenda à mostra.
 */
function matchColors(target: Pixels, small: Pixels, pose: Direction, focal: number, points: Match[], gain: [number, number, number]) {
  const [columns, rows] = [6, 9];
  const aspect = small.width / small.height;
  const mine = new Float64Array(columns * rows * 3);
  const reference = new Float64Array(columns * rows * 3);
  const camera = cameraAxes(pose);
  const pairs = points.flatMap((m) => {
    const p = project(camera, m.heading, m.pitch, focal);
    if (!p || Math.abs(p.x) > aspect / 2 - 0.01 || Math.abs(p.y) > 0.49) return [];
    const i = (Math.floor((0.5 - p.y) * small.height) * small.width + Math.floor(p.x * small.height + small.width / 2)) * 4;
    return [{ x: p.x, y: -p.y, colors: m.colors, own: [small.data[i], small.data[i + 1], small.data[i + 2]] }];
  });
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = (column / (columns - 1) - 0.5) * aspect;
      const y = row / (rows - 1) - 0.5;
      const o = (row * columns + column) * 3;
      for (const p of pairs) {
        const w = Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2) / (2 * 0.13 ** 2));
        for (const c of [0, 1, 2]) {
          mine[o + c] += w * p.own[c];
          reference[o + c] += w * p.colors[c];
        }
      }
      // Longe de qualquer vizinho, vale o ajuste geral.
      for (const c of [0, 1, 2]) {
        const prior = 100 * (4 + pairs.length * 0.01);
        reference[o + c] = Math.max(0.55, Math.min(1.8, (reference[o + c] + prior * gain[c]) / (mine[o + c] + prior)));
      }
    }
  }
  const { width: w, height: h, data } = target;
  const line = new Float32Array(columns * 3);
  for (let y = 0; y < h; y++) {
    const v = (y / (h - 1)) * (rows - 1);
    const row = Math.min(rows - 2, Math.floor(v));
    for (let k = 0; k < line.length; k++) line[k] = reference[row * columns * 3 + k] * (1 - v + row) + reference[(row + 1) * columns * 3 + k] * (v - row);
    for (let x = 0; x < w; x++) {
      const u = (x / (w - 1)) * (columns - 1);
      const column = Math.min(columns - 2, Math.floor(u));
      const t = u - column;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] *= line[column * 3 + c] * (1 - t) + line[column * 3 + 3 + c] * t;
    }
  }
}

/** Preenche o que nenhuma foto cobriu com as cores em volta, desfocadas. */
function fillHoles(ctx: CanvasRenderingContext2D) {
  const { canvas } = ctx;
  let source: HTMLCanvasElement = canvas;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  const layers: HTMLCanvasElement[] = [];
  for (let width = 512; width >= 4; width /= 2) {
    const small = canvasOf(width, width / 2);
    small.ctx.imageSmoothingQuality = 'high';
    small.ctx.drawImage(source, 0, 0, width, width / 2);
    const image = small.ctx.getImageData(0, 0, width, width / 2);
    for (let i = 3; i < image.data.length; i += 4) if (image.data[i] > 8) image.data[i] = 255;
    small.ctx.putImageData(image, 0, 0);
    layers.push((source = small.canvas));
  }
  for (const layer of layers) ctx.drawImage(layer, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

/**
 * Pinta as fotos nas linhas `first` a `last` da imagem final, no processador e
 * aos poucos: pela placa de vídeo, um celular fraco pode travar e perder tudo.
 */
async function paint(target: CanvasRenderingContext2D, photos: Placed[], focal: number, first: number, last: number, fade: [number, number] | null) {
  const width = target.canvas.width;
  const scale = width / (2 * Math.PI);
  const cameras = photos.map(({ photo, pose }) => {
    const { right, up, look } = cameraAxes(pose);
    // A parte que só depende da coluna é calculada uma vez.
    const columns = [right, up, look].map((axis) => Float32Array.from({ length: width }, (_, x) => {
      const yaw = (x + 0.5) / scale - Math.PI;
      return Math.sin(yaw) * axis[0] + Math.cos(yaw) * axis[1];
    }));
    const { width: w, height: h } = photo;
    return { w, h, right, up, look, columns, data: photo.data };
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
        let inner = 0;
        for (const c of cameras) {
          const z = cos * c.columns[2][x] + sin * c.look[2];
          if (z < 0.05) continue;
          const px = ((cos * c.columns[0][x] + sin * c.right[2]) * focal * c.h) / z + c.w / 2 - 0.5;
          if (px < 0 || px >= c.w - 1) continue;
          const py = c.h / 2 - ((cos * c.columns[1][x] + sin * c.up[2]) * focal * c.h) / z - 0.5;
          if (py < 0 || py >= c.h - 1) continue;
          // O miolo da foto vale mais que a borda: emenda suave e pouca sobreposição.
          const edge = Math.min(px, c.w - 1 - px) * (2 / c.w) * Math.min(py, c.h - 1 - py) * (2 / c.h);
          if (edge > inner) inner = edge;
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
          r += (d[i] * w00 + d[i + 4] * w10 + d[j] * w01 + d[j + 4] * w11);
          g += (d[i + 1] * w00 + d[i + 5] * w10 + d[j + 1] * w01 + d[j + 5] * w11);
          b += (d[i + 2] * w00 + d[i + 6] * w10 + d[j + 2] * w01 + d[j + 6] * w11);
          a += d[i + 3] * w00 + d[i + 7] * w10 + d[j + 3] * w01 + d[j + 7] * w11;
          sum += weight;
        }
        if (!sum) continue;
        const o = (row * width + x) * 4;
        // Sobre a volta, some aos poucos também na beirada da foto; no vazio, vale inteira.
        const mix = out[o + 3] < 255 ? 1 : ((fade ? cover * Math.min(1, inner * 6) : 1) * a) / sum / 255;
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
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(ring.canvas, 0, Math.round((Math.PI / 2 - ring.top) * scale), width, Math.round(ring.canvas.height * zoom));

  const mosaic = new Mosaic();
  mosaic.addRing(ring);
  for (const upper of [true, false]) {
    const placed: Placed[] = [];
    for (const shot of shots) {
      if (shot.pitch > 0 !== upper) continue;
      // Cada foto se encaixa na volta e nas que já entraram.
      const small = pixelsOf(shot.photo, Math.round((400 * shot.photo.width) / shot.photo.height));
      const start = { heading: shot.heading - ring.first, pitch: shot.pitch, roll: shot.roll };
      const points = mosaic.points({ photo: small, pose: start }, ring.focal);
      const { pose, gain } = alignShot(start, small, ring.focal, points);
      const { width: w, height: h } = shot.photo;
      const photo = shot.photo.getContext('2d')!.getImageData(0, 0, w, h);
      shot.photo.width = 0; // libera a memória
      matchColors(photo, small, pose, ring.focal, points, gain);
      placed.push({ photo, pose });
      mosaic.add(placed.at(-1)!, ring.focal);
      await new Promise((r) => setTimeout(r));
    }
    if (!placed.length) continue;
    const edge = upper ? ring.top : -ring.bottom;
    const fade: [number, number] = [edge - 9 * RAD, edge - 2 * RAD];
    const line = (pitch: number) => Math.round((Math.PI / 2 - pitch) * scale);
    await paint(ctx, placed, ring.focal, upper ? 0 : line(-fade[0]), upper ? line(fade[0]) : height, fade);
  }
  fillHoles(ctx);
  const disc = await logoDisc();
  const logo: Placed = { photo: disc.getContext('2d')!.getImageData(0, 0, disc.width, disc.height), pose: { heading: 0, pitch: -Math.PI / 2, roll: 0 } };
  await paint(ctx, [logo], 0.5 / Math.tan(LOGO_RADIUS), Math.round((Math.PI - LOGO_RADIUS * 1.5) * scale), height, null);
  return writePano(await canvasToJpeg(canvas, 0.93), { fullWidth: width, fullHeight: height, croppedWidth: width, croppedHeight: height, croppedX: 0, croppedY: 0 });
}
