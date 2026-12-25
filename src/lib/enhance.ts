// Luz, cor e nitidez da foto, medidas no próprio aparelho. Nada vai para a internet.

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Ajuste a aplicar. É um só para a foto inteira: por região, deixaria emendas na volta de 360°. */
export interface Look {
  /** Quanto multiplicar cada nível de claridade, de 0 a 255. */
  gain: Float32Array;
  /** Correção de vermelho, verde e azul. */
  color: [number, number, number];
  /** Faz diferença que se note. */
  worth: boolean;
}

export interface Reading {
  look: Look;
  /** Escura demais para o ajuste resolver. */
  tooDark: boolean;
}

/** Claridade que uma sala bem iluminada costuma ter no meio da escala. */
const TARGET = 0.44;
const MAX_GAIN = 2.6;
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** `weight`: quanto vale cada linha. Numa foto 360°, teto e chão ocupam mais linhas do que deveriam. */
export function readLight({ data, width, height }: Pixels, weight: (row: number) => number = () => 1): Reading {
  const levels = new Float64Array(256);
  const tint = [0, 0, 0];
  let total = 0;
  let neutral = 0;
  for (let y = 0; y < height; y++) {
    const w = weight(y);
    if (w <= 0) continue;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const light = r * 0.3 + g * 0.59 + b * 0.11;
      levels[Math.round(light)] += w;
      total += w;
      // Paredes e tetos claros mostram a cor da lâmpada. Cor forte é do objeto, e estourado não diz nada.
      const high = Math.max(r, g, b);
      if (high > 247 || high < 40 || high - Math.min(r, g, b) > high * 0.4) continue;
      const n = w * light * light;
      tint[0] += r * n;
      tint[1] += g * n;
      tint[2] += b * n;
      neutral += w;
    }
  }
  const percentile = (p: number) => {
    let sum = 0;
    for (let v = 0; v < 256; v++) if ((sum += levels[v]) >= total * p) return v / 255;
    return 1;
  };
  const middle = Math.max(0.01, percentile(0.5));
  const stretch = clamp(0.92 / Math.max(0.05, percentile(0.98)), 1, 1.35);
  const lifted = Math.min(0.99, middle * stretch);
  const gamma = lifted < TARGET ? clamp(Math.log(TARGET) / Math.log(lifted), 0.55, 1) : 1;
  const gain = Float32Array.from({ length: 256 }, (_, v) => {
    const x = Math.max(v, 1) / 255;
    return Math.min(MAX_GAIN, Math.min(1, x * stretch) ** gamma / x);
  });

  // Só parte do caminho até o neutro: luz quente também é do ambiente.
  let color: [number, number, number] = [1, 1, 1];
  if (neutral > total * 0.1) {
    const gray = (tint[0] + tint[1] + tint[2]) / 3;
    const raw = tint.map((t) => clamp((gray / t) ** 0.6, 0.85, 1.2));
    const same = raw[0] * 0.3 + raw[1] * 0.59 + raw[2] * 0.11; // sem mudar a claridade
    color = raw.map((c) => c / same) as typeof color;
  }
  const worth = gain[Math.round(middle * 255)] > 1.1 || color.some((c) => Math.abs(c - 1) > 0.05);
  return { look: { gain, color, worth }, tooDark: middle < 0.07 };
}

/** `amount`: quanto do ajuste entra, de 0 a 1. */
export function applyLook(data: Uint8ClampedArray, { gain, color: [cr, cg, cb] }: Look, amount = 1) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] * cr;
    const g = data[i + 1] * cg;
    const b = data[i + 2] * cb;
    // Metade claridade, metade cor mais forte: não estoura as cores vivas.
    const level = (r * 0.3 + g * 0.59 + b * 0.11 + Math.max(r, g, b)) / 2;
    const k = gain[Math.min(255, Math.round(level))];
    data[i] += (Math.min(255, r * k) - data[i]) * amount;
    data[i + 1] += (Math.min(255, g * k) - data[i + 1]) * amount;
    data[i + 2] += (Math.min(255, b * k) - data[i + 2]) * amount;
  }
}

const PATCH = 64;
const BLUR = 9;

/**
 * Quanto a foto parece borrada, de 0 a 1. Desfoca cada pedaço e vê quanto do
 * detalhe se perde: numa foto nítida, muito; numa já borrada, quase nada.
 * Vale o que há de mais nítido na foto. null = só parede lisa, não dá para dizer.
 */
export function readBlur({ data, width, height }: Pixels): number | null {
  const found: number[] = [];
  const gray = new Float32Array(PATCH * PATCH);
  const stepX = Math.max(PATCH, Math.floor(width / 24));
  const stepY = Math.max(PATCH, Math.floor(height / 14));
  for (let top = 0; top + PATCH <= height; top += stepY) {
    for (let left = 0; left + PATCH <= width; left += stepX) {
      let sum = 0;
      let squares = 0;
      for (let y = 0; y < PATCH; y++) {
        for (let x = 0; x < PATCH; x++) {
          const i = ((top + y) * width + left + x) * 4;
          const v = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
          gray[y * PATCH + x] = v;
          sum += v;
          squares += v * v;
        }
      }
      const n = PATCH * PATCH;
      if (squares / n - (sum / n) ** 2 < 120) continue; // liso
      // A pior direção: foto tremida borra só para um lado.
      found.push(Math.max(lost(gray, 1, PATCH), lost(gray, PATCH, 1)));
    }
  }
  if (found.length < 6) return null;
  found.sort((a, b) => a - b);
  return found[Math.floor(found.length * 0.2)];
}

/** Parte da variação entre vizinhos que continua depois de desfocar numa direção. */
function lost(gray: Float32Array, along: number, across: number): number {
  let sharp = 0;
  let gone = 0;
  const half = (BLUR - 1) / 2;
  for (let line = 0; line < PATCH; line++) {
    let before = NaN;
    for (let p = half; p < PATCH - half; p++) {
      const at = line * across + p * along;
      let soft = 0;
      for (let k = -half; k <= half; k++) soft += gray[at + k * along];
      soft /= BLUR;
      if (p > half) {
        const own = Math.abs(gray[at] - gray[at - along]);
        sharp += own;
        gone += Math.max(0, own - Math.abs(soft - before));
      }
      before = soft;
    }
  }
  return sharp ? 1 - gone / sharp : 1;
}
