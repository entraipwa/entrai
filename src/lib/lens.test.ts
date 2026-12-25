import { expect, it } from 'vitest';
import { widerBy } from './lens';
import type { Gray } from './sweep';

const scene = (x: number, y: number) => 128 + 40 * Math.sin(x * 7 + 1) * Math.cos(y * 5) + 35 * Math.sin(x * 17 + y * 11) + (x > 0.2 && y < 0.1 ? 40 : 0);
const view = (focal: number, light = 1, move = 0): Gray => {
  const [width, height] = [113, 200];
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = light * scene((x - width / 2) / height / focal + move, (y - height / 2) / height / focal);
  return { width, height, data };
};

it('descobre qual câmera enxerga mais, com outra luz e a mão mexendo', () => {
  expect(widerBy(view(0.8), view(0.42, 0.7, 0.05))! / (0.8 / 0.42)).toBeCloseTo(1, 0);
  expect(widerBy(view(0.8), view(0.42, 0.7, 0.05))).toBeGreaterThan(1.6);
  expect(widerBy(view(0.42), view(0.8, 1.2, 0.03))).toBeLessThan(0.65);
  expect(Math.abs(Math.log(widerBy(view(0.8), view(0.8, 0.9))!))).toBeLessThan(0.1);
});

it('não arrisca com parede lisa', () => {
  const wall: Gray = { width: 113, height: 200, data: new Float32Array(113 * 200).fill(150) };
  expect(widerBy(wall, wall)).toBeNull();
});
