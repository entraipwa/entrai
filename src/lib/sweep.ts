// Panorâmica feita girando o celular: guarda fatias do centro do vídeo e as
// junta no fim. O sensor de movimento diz a direção; a comparação entre fatias
// vizinhas corrige os erros finos e descobre a abertura real da lente.
import { canvasToJpeg } from './image';
import { PHOTO_VERTICAL_FOV } from './panorama';

const RAD = Math.PI / 180;
/** Distância focal, em alturas do vídeo em pé, de uma câmera comum. Só o ponto de partida. */
export const FOCAL_GUESS = 0.785;
/** Uma fatia a cada tantos graus. */
export const STEP = 2.5 * RAD;
const OUTPUT_WIDTH = 5760;
/** Altura guardada das fatias: a nitidez que cabe na largura final. */
export const SLICE_HEIGHT = Math.round(OUTPUT_WIDTH / (2 * Math.PI) / FOCAL_GUESS);
export const GRAY_HEIGHT = 200;

export interface Direction {
  /** Para onde a câmera aponta, em radianos. Cresce para a direita. */
  heading: number;
  /** Acima (+) ou abaixo (-) do horizonte. */
  pitch: number;
}

/** Direção da câmera traseira a partir do sensor, em qualquer posição do aparelho. */
export function cameraDirection(alpha: number, beta: number, gamma: number): Direction {
  const [a, b, g] = [alpha * RAD, beta * RAD, gamma * RAD];
  const x = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
  const y = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
  const z = -Math.cos(b) * Math.cos(g);
  return { heading: Math.atan2(x, y), pitch: Math.asin(Math.max(-1, Math.min(1, z))) };
}

/** Diferença entre dois ângulos, de -π a π. */
export const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export interface Gray {
  width: number;
  height: number;
  data: Float32Array;
}

export function toGray({ width, height, data }: { width: number; height: number; data: Uint8ClampedArray }): Gray {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  return { width, height, data: gray };
}

/**
 * Quanto a cena andou entre dois quadros: `after(x, y)` = `before(x + dx, y + dy)`.
 * Devolve null quando não dá para ter certeza (parede lisa, borrão).
 */
export function measureShift(before: Gray, after: Gray, guess: { dx: number; dy: number }, range: { x: number; y: number }): { dx: number; dy: number } | null {
  const { width: w, height: h } = before;
  const cx = Math.round(guess.dx);
  const cy = Math.round(guess.dy);
  const columns = 2 * range.x + 1;
  const rows = 2 * range.y + 1;
  const scores = new Float32Array(columns * rows);
  let best = 0;
  let total = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const dx = cx + i - range.x;
      const dy = cy + j - range.y;
      const x0 = Math.max(Math.round(w * 0.2), -dx);
      const x1 = Math.min(Math.round(w * 0.8), w - dx);
      const y0 = Math.max(Math.round(h * 0.12), -dy);
      const y1 = Math.min(Math.round(h * 0.88), h - dy);
      // Compara sem o brilho médio: a câmera muda a exposição enquanto gira.
      let n = 0;
      let sum = 0;
      let squares = 0;
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const d = after.data[y * w + x] - before.data[(y + dy) * w + x + dx];
          sum += d;
          squares += d * d;
          n++;
        }
      }
      const score = n < 200 ? Infinity : squares / n - (sum / n) ** 2;
      scores[j * columns + i] = score;
      total += Math.min(score, 1e6);
      if (score < scores[best]) best = j * columns + i;
    }
  }
  const i = best % columns;
  const j = (best - i) / columns;
  const mean = total / scores.length;
  if (i === 0 || j === 0 || i === columns - 1 || j === rows - 1 || mean < 4 || scores[best] > mean * 0.5) return null;
  // Ajuste de fração de pixel por uma parábola.
  const fine = (a: number, b: number, c: number) => (a + c - 2 * b > 1e-6 ? (a - c) / (2 * (a + c - 2 * b)) : 0);
  return {
    dx: cx + i - range.x + fine(scores[best - 1], scores[best], scores[best + 1]),
    dy: cy + j - range.y + fine(scores[best - columns], scores[best], scores[best + columns]),
  };
}

export interface Step extends Direction {
  /** Deslocamento medido desde a fatia anterior, em pixels do quadro pequeno. */
  shift: { dx: number; dy: number } | null;
}

/** Junta sensor e imagem. `heading` já vem contínuo (sem voltar ao passar de 180°). */
export function solve(steps: Step[], closing: { dx: number } | null): { focal: number; angles: Direction[]; closed: boolean } {
  const guess = FOCAL_GUESS * GRAY_HEIGHT;
  let product = 0;
  let squares = 0;
  steps.forEach((s, i) => {
    if (!i || !s.shift) return;
    const d = s.heading - steps[i - 1].heading;
    product += s.shift.dx * d;
    squares += d * d;
  });
  const measured = squares > 8 * STEP * STEP ? product / squares : guess;
  const focal = Math.max(guess * 0.75, Math.min(guess * 1.5, measured));

  const angles: Direction[] = [];
  steps.forEach((s, i) => {
    if (!i) return angles.push({ heading: 0, pitch: s.pitch });
    const last = angles[i - 1];
    const before = steps[i - 1];
    const follow = (previous: number, change: number, sensor: number) => previous + change + 0.08 * (sensor - previous - change);
    angles.push({
      heading: follow(last.heading, s.shift ? s.shift.dx / focal : s.heading - before.heading, s.heading - steps[0].heading),
      pitch: follow(last.pitch, s.shift ? -s.shift.dy / focal : s.pitch - before.pitch, s.pitch),
    });
  });

  const end = angles.at(-1)!.heading;
  const closed = Math.abs(end) > 354 * RAD;
  if (closed && closing) {
    // A última fatia mostra o mesmo lugar que a primeira: o que sobra é erro, dividido entre todas.
    const scale = (Math.sign(end) * 2 * Math.PI + closing.dx / focal) / end;
    if (Math.abs(scale - 1) < 0.04) angles.forEach((a) => (a.heading *= scale));
  }
  return { focal, angles, closed };
}

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível montar a panorâmica.');
  return { canvas, ctx };
};

/**
 * Monta a foto final. A altura é sempre a de PHOTO_VERTICAL_FOV, para a
 * proporção da imagem dizer ao tour quantos graus ela cobre (buildPanoData).
 */
export async function composeSweep(slices: HTMLCanvasElement[], steps: Step[], closing: { dx: number } | null): Promise<Blob> {
  const solved = solve(steps, closing);
  const { closed } = solved;
  const focal = (solved.focal * SLICE_HEIGHT) / GRAY_HEIGHT;
  let parts = solved.angles.map((a, i) => ({ ...a, slice: slices[i] })).sort((a, b) => a.heading - b.heading);
  const first = parts[0].heading;
  parts = parts.map((p) => ({ ...p, heading: p.heading - first }));
  if (closed) parts = parts.filter((p) => p.heading < 2 * Math.PI - STEP / 2);
  const span = closed ? 2 * Math.PI : parts.at(-1)!.heading;

  const scale = Math.min(focal, OUTPUT_WIDTH / span); // pixels por radiano
  const zoom = scale / focal;
  const width = Math.floor(scale * span);
  const height = Math.floor((width * PHOTO_VERTICAL_FOV * RAD) / span);

  // Faixa vertical: no horizonte se couber; senão, onde há imagem.
  const half = (PHOTO_VERTICAL_FOV * RAD) / 2;
  const reach = Math.atan(SLICE_HEIGHT / 2 / focal);
  const low = Math.max(...parts.map((p) => p.pitch)) - reach + half;
  const high = Math.min(...parts.map((p) => p.pitch)) + reach - half;
  const center = low <= high ? Math.max(low, Math.min(high, 0)) : (low + high) / 2;
  const top = scale * Math.tan(center + half);
  const strip = canvasOf(width, top - scale * Math.tan(center - half));

  const paint = (part: (typeof parts)[number], turns: number, bothSides: boolean) => {
    const w = part.slice.width;
    const soft = canvasOf(w, SLICE_HEIGHT);
    soft.ctx.drawImage(part.slice, 0, 0);
    // Emenda suave sobre a fatia que já está desenhada à esquerda.
    const fade = soft.ctx.createLinearGradient(0, 0, w, 0);
    // Largura fixa: cabe na metade da vizinha mesmo quando esta fatia é mais larga.
    const ramp = Math.min(0.48, (STEP * focal * 0.9) / w);
    fade.addColorStop(0.01, 'transparent');
    fade.addColorStop(ramp, '#000');
    if (bothSides) {
      fade.addColorStop(1 - ramp, '#000');
      fade.addColorStop(0.99, 'transparent');
    }
    if (part !== parts[0] || bothSides) {
      soft.ctx.globalCompositeOperation = 'destination-in';
      soft.ctx.fillStyle = fade;
      soft.ctx.fillRect(0, 0, w, SLICE_HEIGHT);
    }
    const x = part.heading * scale + (closed ? width / 2 : 0) + turns * width - (w * zoom) / 2;
    const y = top - scale * Math.tan(part.pitch) - (SLICE_HEIGHT * zoom) / 2;
    const bottom = y + SLICE_HEIGHT * zoom;
    // Onde a inclinação deixou falta, repete a borda em vez de deixar um vazio.
    if (y > 0) strip.ctx.drawImage(soft.canvas, 0, 1, w, 1, x, 0, w * zoom, y + 1);
    if (bottom < strip.canvas.height) strip.ctx.drawImage(soft.canvas, 0, SLICE_HEIGHT - 2, w, 1, x, bottom - 1, w * zoom, strip.canvas.height - bottom + 1);
    strip.ctx.drawImage(soft.canvas, x, y, w * zoom, SLICE_HEIGHT * zoom);
  };
  for (const [i, part] of parts.entries()) {
    for (const turns of closed ? [-1, 0, 1] : [0]) paint(part, turns, false);
    if (i % 20 === 19) await new Promise((r) => setTimeout(r)); // deixa a tela respirar
  }
  if (closed) for (const turns of [-1, 0, 1]) paint(parts[0], turns, true);

  // Do cilindro para a esfera do tour: linhas igualmente espaçadas em graus.
  const final = canvasOf(width, height);
  for (let row = 0; row < height; row++) {
    const at = (r: number) => top - scale * Math.tan(center + half - (r / height) * 2 * half);
    const from = Math.max(0, Math.min(strip.canvas.height - 1, at(row)));
    final.ctx.drawImage(strip.canvas, 0, from, width, Math.max(1, Math.min(at(row + 1), strip.canvas.height) - from), 0, row, width, 1);
  }
  return canvasToJpeg(final.canvas, 0.93);
}
