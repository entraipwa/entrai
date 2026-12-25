// Descobre qual câmera traseira enxerga mais. O nome dado pelo navegador não
// diz isso (no Android é só "camera2 2, facing back"), então compara as imagens.
import type { Gray } from './sweep';

/** Lentes já reconhecidas neste aparelho. */
export const LENSES_KEY = 'entrai-lentes';
export function forgetLenses() {
  try {
    localStorage.removeItem(LENSES_KEY);
  } catch {
    /* nada guardado */
  }
}

function sample({ width: w, height: h, data }: Gray, x: number, y: number): number {
  const px = Math.round(x * h + w / 2);
  const py = Math.round(y * h + h / 2);
  return px < 0 || py < 0 || px >= w || py >= h ? NaN : data[py * w + px];
}

/** Semelhança (-1 a 1) entre o miolo de `narrow` e o mesmo pedaço, menor, dentro de `wide`. */
function likeness(narrow: Gray, wide: Gray, ratio: number): number {
  const reach = (narrow.width / narrow.height) * 0.42;
  const points: [number, number, number][] = [];
  for (let y = -0.42; y <= 0.42; y += 0.035) for (let x = -reach; x <= reach; x += 0.035) points.push([x, y, sample(narrow, x, y)]);
  let best = -1;
  // As lentes ficam lado a lado e a mão mexe: procura em volta do centro.
  for (let oy = -0.12; oy <= 0.121; oy += 0.015) {
    for (let ox = -0.09; ox <= 0.091; ox += 0.015) {
      let [n, a, b, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
      for (const [x, y, v] of points) {
        const u = sample(wide, x / ratio + ox, y / ratio + oy);
        if (Number.isNaN(u) || Number.isNaN(v)) continue;
        n++;
        a += v;
        b += u;
        aa += v * v;
        bb += u * u;
        ab += v * u;
      }
      if (n < points.length * 0.7) continue;
      const [va, vb] = [aa / n - (a / n) ** 2, bb / n - (b / n) ** 2];
      if (va > 20 && vb > 20) best = Math.max(best, (ab / n - (a / n) * (b / n)) / Math.sqrt(va * vb));
    }
  }
  return best;
}

/** Quantas vezes `b` enxerga mais que `a`. null = não dá para ter certeza (parede lisa, escuro). */
export function widerBy(a: Gray, b: Gray): number | null {
  const tries: { log: number; score: number }[] = [];
  for (let log = -1.4; log <= 1.401; log += 0.07) {
    const ratio = Math.exp(Math.abs(log));
    tries.push({ log, score: log >= 0 ? likeness(a, b, ratio) : likeness(b, a, ratio) });
  }
  const best = tries.reduce((x, y) => (y.score > x.score ? y : x));
  const other = Math.max(...tries.filter((t) => Math.abs(t.log - best.log) > 0.3).map((t) => t.score));
  // Luz em degradê deixa tudo parecido: o que conta é quanto o erro cai na proporção certa.
  return best.score > 0.7 && 1 - other > 1.6 * (1 - best.score) + 0.005 ? Math.exp(best.log) : null;
}
