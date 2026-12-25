import { describe, expect, it } from 'vitest';
import { cameraDirection, FOCAL_GUESS, GRAY_HEIGHT, measureShift, solve, turn, type Gray, type Step } from './sweep';

const RAD = Math.PI / 180;

describe('direção da câmera', () => {
  it('celular em pé olha para o horizonte e gira para a direita', () => {
    const start = cameraDirection(90, 90, 0);
    expect(start.pitch).toBeCloseTo(0);
    expect(turn(start.heading, cameraDirection(80, 90, 0).heading) / RAD).toBeCloseTo(10);
    expect(turn(start.heading, cameraDirection(100, 90, 0).heading) / RAD).toBeCloseTo(-10);
  });
  it('inclinar para cima e para baixo', () => {
    expect(cameraDirection(0, 100, 0).pitch / RAD).toBeCloseTo(10);
    expect(cameraDirection(0, 80, 0).pitch / RAD).toBeCloseTo(-10);
  });
  it('não salta quando o sensor troca beta por gamma perto da vertical', () => {
    // A mesma posição escrita de duas formas: (α, β, γ) e (α+180, 180-β, γ+180).
    const a = cameraDirection(30, 88, 5);
    const b = cameraDirection(210, 92, 185);
    expect(turn(a.heading, b.heading)).toBeCloseTo(0);
    expect(a.pitch).toBeCloseTo(b.pitch);
  });
});

describe('celular tombado', () => {
  it('direita é positivo', () => {
    // Em pé e tombado: beta perto de 90 e gamma pequeno não bastam; confere pela gravidade.
    expect(cameraDirection(0, 80, 90).roll / RAD).toBeCloseTo(10, 0);
    expect(cameraDirection(0, 90, 0).roll).toBeCloseTo(0);
  });
});

describe('comparação de quadros', () => {
  const scene = (x: number, y: number) => 128 + 50 * Math.sin(x / 7) * Math.cos(y / 11) + 40 * Math.sin((x + y) / 17);
  const picture = (ox: number, oy: number, light = 0, f = scene): Gray => {
    const width = 112;
    const data = new Float32Array(width * GRAY_HEIGHT);
    for (let y = 0; y < GRAY_HEIGHT; y++) for (let x = 0; x < width; x++) data[y * width + x] = f(x + ox, y + oy) + light;
    return { width, height: GRAY_HEIGHT, data };
  };
  it('acha o deslocamento, mesmo com outra luz', () => {
    const shift = measureShift(picture(0, 0), picture(7.4, -1.3, 20), 157, { dx: 6, dy: 0 }, { x: 8, y: 4 })!;
    expect(shift.dx).toBeCloseTo(7.4, 0);
    expect(shift.dy).toBeCloseTo(-1.3, 0);
  });
  it('parede lisa não engana', () => {
    expect(measureShift(picture(0, 0, 0, () => 200), picture(5, 0, 0, () => 200), 157, { dx: 5, dy: 0 }, { x: 8, y: 4 })).toBeNull();
  });
});

describe('volta completa', () => {
  const guess = FOCAL_GUESS * GRAY_HEIGHT;
  const sweep = (focal: number, drift: number, dir = 1): Step[] =>
    Array.from({ length: 146 }, (_, i) => ({ heading: dir * i * 2.5 * RAD * (1 + drift), pitch: 0, shift: i % 5 ? { dx: dir * 2.5 * RAD * focal, dy: 0 } : null }));
  it('descobre a lente e desconta o erro do sensor ao fechar', () => {
    for (const dir of [1, -1]) {
      const steps = sweep(guess * 1.12, 0.015, dir);
      // A última está 2,5° além da volta: o quadro mostra a cena deslocada disso.
      const { focal, angles, closed } = solve(steps, { dx: dir * 2.5 * RAD * guess * 1.12 }, FOCAL_GUESS);
      expect(closed).toBe(true);
      expect(focal / guess).toBeCloseTo(1.1, 1);
      expect(angles.at(-1)!.heading / RAD).toBeCloseTo(dir * 362.5, 0);
      expect(angles[72].heading / RAD).toBeCloseTo(dir * 180, 0);
    }
  });
  it('meia volta não fecha', () => {
    expect(solve(sweep(guess, 0).slice(0, 70), null, FOCAL_GUESS).closed).toBe(false);
  });
});
