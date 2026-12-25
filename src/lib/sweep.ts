// Panorâmica feita girando o celular: guarda fatias do centro do vídeo e as
// junta no fim. O sensor de movimento diz a direção; a comparação entre fatias
// vizinhas corrige os erros finos e descobre a abertura real da lente.
import { writePano } from './gpano';
import { canvasToJpeg } from './image';

const RAD = Math.PI / 180;
/** Distância focal, em alturas do vídeo em pé, de uma câmera comum. Só o ponto de partida. */
export const FOCAL_GUESS = 0.785;
/** O mesmo para a lente ultra-angular (0,5x). */
export const FOCAL_GUESS_WIDE = 0.4;
/** Uma fatia a cada tantos graus. */
export const STEP = 2.5 * RAD;
const OUTPUT_WIDTH = 5760;
/** Altura guardada das fatias: a nitidez que cabe na largura final. */
export const sliceHeightFor = (videoHeight: number, focalGuess: number) => Math.round(Math.min(videoHeight, OUTPUT_WIDTH / (2 * Math.PI) / focalGuess, 2000));
/** Teto e chão: acima disto a projeção estica demais. */
const MAX_REACH = 55 * RAD;
export const GRAY_HEIGHT = 200;

export interface Direction {
  /** Para onde a câmera aponta, em radianos. Cresce para a direita. */
  heading: number;
  /** Acima (+) ou abaixo (-) do horizonte. */
  pitch: number;
  /** Celular tombado para a direita (+) ou para a esquerda (-). */
  roll: number;
}

/** Direção da câmera traseira a partir do sensor, em qualquer posição do aparelho. */
export function cameraDirection(alpha: number, beta: number, gamma: number): Direction {
  const [a, b, g] = [alpha * RAD, beta * RAD, gamma * RAD];
  const x = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
  const y = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
  const z = -Math.cos(b) * Math.cos(g);
  return { heading: Math.atan2(x, y), pitch: Math.asin(Math.max(-1, Math.min(1, z))), roll: Math.atan2(Math.cos(b) * Math.sin(g), Math.sin(b)) };
}

/** Diferença entre dois ângulos, de -π a π. */
export const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Meia largura comparada, em distâncias focais, e quanto ela aumenta o deslocamento medido. */
const MEASURED_AREA = 0.22;
const STRETCH = 1 + MEASURED_AREA ** 2 / 3;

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
export function measureShift(before: Gray, after: Gray, focal: number, guess: { dx: number; dy: number }, range: { x: number; y: number }): { dx: number; dy: number } | null {
  const { width: w, height: h } = before;
  const cx = Math.round(guess.dx);
  const cy = Math.round(guess.dy);
  const columns = 2 * range.x + 1;
  const rows = 2 * range.y + 1;
  // Só o miolo: longe do centro a lente ampla estica a imagem.
  const halfW = Math.min(w * 0.3, focal * MEASURED_AREA);
  const halfH = Math.min(h * 0.38, focal * 0.6);
  const scores = new Float32Array(columns * rows);
  let best = 0;
  let total = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const dx = cx + i - range.x;
      const dy = cy + j - range.y;
      const x0 = Math.max(Math.round(w / 2 - halfW), -dx);
      const x1 = Math.min(Math.round(w / 2 + halfW), w - dx);
      const y0 = Math.max(Math.round(h / 2 - halfH), -dy);
      const y1 = Math.min(Math.round(h / 2 + halfH), h - dy);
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

export interface Step {
  heading: number;
  pitch: number;
  /** Deslocamento medido desde a fatia anterior, em pixels do quadro pequeno. */
  shift: { dx: number; dy: number } | null;
}

/** Descobre a lente: quantos pixels do quadro pequeno a cena anda por radiano girado. */
export function pixelsPerRadian(steps: Step[], focalGuess: number): number {
  let product = 0;
  let squares = 0;
  steps.forEach((s, i) => {
    if (!i || !s.shift) return;
    const d = s.heading - steps[i - 1].heading;
    product += s.shift.dx * d;
    squares += d * d;
  });
  const measured = squares > 5 * STEP * STEP ? product / squares : focalGuess * GRAY_HEIGHT * STRETCH;
  return Math.max(0.3 * GRAY_HEIGHT, Math.min(1.4 * GRAY_HEIGHT, measured));
}

/** Junta sensor e imagem. `heading` já vem contínuo (sem voltar ao passar de 180°). */
export function solve(steps: Step[], closing: { dx: number; dy?: number } | null, focalGuess: number): { focal: number; angles: { heading: number; pitch: number }[]; closed: boolean } {
  const perRadian = pixelsPerRadian(steps, focalGuess);

  const angles: { heading: number; pitch: number }[] = [];
  steps.forEach((s, i) => {
    if (!i) return angles.push({ heading: 0, pitch: s.pitch });
    const last = angles[i - 1];
    const before = steps[i - 1];
    const follow = (previous: number, change: number, sensor: number) => previous + change + 0.08 * (sensor - previous - change);
    angles.push({
      heading: follow(last.heading, s.shift ? s.shift.dx / perRadian : s.heading - before.heading, s.heading - steps[0].heading),
      pitch: follow(last.pitch, s.shift ? -s.shift.dy / perRadian : s.pitch - before.pitch, s.pitch),
    });
  });

  const end = angles.at(-1)!.heading;
  const closed = Math.abs(end) > 354 * RAD;
  if (closed && closing) {
    // A última fatia mostra o mesmo lugar que a primeira: o que sobra é erro, dividido entre todas.
    const scale = (Math.sign(end) * 2 * Math.PI + closing.dx / perRadian) / end;
    if (Math.abs(scale - 1) < 0.025) angles.forEach((a) => (a.heading *= scale));
    // O mesmo na vertical: sem isto, a emenda da volta vira um degrau.
    const error = angles.at(-1)!.pitch - angles[0].pitch + (closing.dy ?? 0) / perRadian;
    if (closing.dy !== undefined && Math.abs(error) < 5 * RAD) {
      const last = angles.length - 1;
      angles.forEach((a, i) => (a.pitch -= (error * i) / last));
    }
  }
  return { focal: perRadian / STRETCH, angles, closed };
}

export const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível montar a panorâmica.');
  return { canvas, ctx };
};

/** Lente medida até aqui, em alturas do vídeo. */
export const lensFrom = (steps: Step[], focalGuess: number) => pixelsPerRadian(steps, focalGuess) / STRETCH / GRAY_HEIGHT;

/** Até onde, na vertical, quase todas as fatias têm imagem. `focal` em alturas da fatia. */
export function ringLimits(all: number[], focal: number): { top: number; bottom: number } {
  const pitches = [...all].sort((a, b) => a - b);
  const reach = Math.atan(0.5 / focal);
  return {
    top: Math.min(MAX_REACH, pitches[Math.floor(pitches.length * 0.08)] + reach),
    bottom: Math.max(-MAX_REACH, pitches[Math.ceil(pitches.length * 0.92) - 1] - reach),
  };
}

/** A volta montada, na projeção do tour. */
export interface Ring {
  canvas: HTMLCanvasElement;
  closed: boolean;
  /** Ângulo coberto na horizontal e limites na vertical, em radianos. */
  span: number;
  top: number;
  bottom: number;
  scale: number;
  /** Direção de onde a volta começa a ser contada, e onde ela terminou. */
  first: number;
  end: number;
  /** Lente, em alturas do vídeo. */
  focal: number;
}

export async function composeRing(slices: HTMLCanvasElement[], steps: Step[], closing: { dx: number; dy?: number } | null, focalGuess: number): Promise<Ring> {
  const solved = solve(steps, closing, focalGuess);
  const { closed } = solved;
  const sliceHeight = slices[0].height;
  const focal = (solved.focal * sliceHeight) / GRAY_HEIGHT;
  let parts = solved.angles.map((a, i) => ({ ...a, slice: slices[i] })).sort((a, b) => a.heading - b.heading);
  const first = parts[0].heading;
  parts = parts.map((p) => ({ ...p, heading: p.heading - first }));
  if (closed) parts = parts.filter((p) => p.heading < 2 * Math.PI - STEP / 2);
  const span = closed ? 2 * Math.PI : parts.at(-1)!.heading;
  const scale = Math.min(focal, OUTPUT_WIDTH / span); // pixels por radiano
  const zoom = scale / focal;
  const width = Math.floor(scale * span);

  // Nas poucas fatias em que faltar imagem, repete a borda.
  const { top, bottom } = ringLimits(parts.map((p) => p.pitch), focal / sliceHeight);
  const height = Math.floor((top - bottom) * scale);
  const final = canvasOf(width, height);
  const BAND = 24; // linhas por faixa: dentro dela a curva da projeção é desprezível

  const paint = (part: (typeof parts)[number], turns: number[], bothSides: boolean) => {
    const natural = Math.max(2, Math.round(part.slice.width * zoom));
    // Quanto esta fatia cobre da anterior. Se um quadro atrasou e faltou imagem, alarga.
    const previous = parts[parts.indexOf(part) - 1];
    const overlap = previous ? (previous.slice.width * zoom + natural) / 2 - (part.heading - previous.heading) * scale : natural;
    const w = overlap < 8 ? Math.round(natural + 2 * (8 - overlap)) : natural;
    const { canvas: soft, ctx } = canvasOf(w, height);
    ctx.imageSmoothingQuality = 'high';
    const row = (y: number) => {
      const angle = Math.max(-1.4, Math.min(1.4, top - y / scale - part.pitch));
      return Math.max(0, Math.min(sliceHeight - 1, sliceHeight / 2 - focal * Math.tan(angle)));
    };
    for (let y = 0; y < height; y += BAND) {
      const end = Math.min(height, y + BAND);
      const from = row(y);
      ctx.drawImage(part.slice, 0, from, part.slice.width, Math.max(1, row(end) - from), 0, y, w, end - y);
    }
    // Emenda suave sobre a fatia da esquerda. Largura fixa: cabe na metade da
    // vizinha mesmo quando esta fatia é mais larga.
    const ramp = Math.min(0.48, Math.min(STEP * scale * 0.9, Math.max(overlap, 8) - 2) / w);
    const fade = ctx.createLinearGradient(0, 0, w, 0);
    fade.addColorStop(0.01, 'transparent');
    fade.addColorStop(ramp, '#000');
    if (bothSides) {
      fade.addColorStop(1 - ramp, '#000');
      fade.addColorStop(0.99, 'transparent');
    }
    if (part !== parts[0] || bothSides) {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, height);
    }
    for (const turn of turns) final.ctx.drawImage(soft, part.heading * scale + (closed ? width / 2 : 0) + turn * width - w / 2, 0);
  };
  const turns = closed ? [-1, 0, 1] : [0];
  for (const [i, part] of parts.entries()) {
    // As que passam do fim da volta caem sobre o começo: também se desfazem à direita.
    paint(part, turns, closed && i > 0 && part.heading * scale + (part.slice.width * zoom) / 2 > width);
    if (i % 12 === 11) await new Promise((r) => setTimeout(r)); // deixa a tela respirar
  }
  if (closed) paint(parts[0], turns, true);
  return { canvas: final.canvas, closed, span, top, bottom, scale, first, end: solved.angles.at(-1)!.heading, focal: solved.focal / GRAY_HEIGHT };
}

/** Panorâmica pronta para salvar, com a área coberta nos metadados. */
export async function ringPhoto({ canvas, closed, span, top, scale }: Ring): Promise<Blob> {
  const { width, height } = canvas;
  const fullHeight = Math.max(height, Math.round(((closed ? width : (width * 2 * Math.PI) / span)) / 2));
  const fullWidth = closed ? width : fullHeight * 2;
  return writePano(await canvasToJpeg(canvas, 0.93), {
    fullWidth, fullHeight, croppedWidth: width, croppedHeight: height,
    croppedX: Math.round((fullWidth - width) / 2),
    croppedY: Math.max(0, Math.min(fullHeight - height, Math.round((Math.PI / 2 - top) * scale))),
  });
}
