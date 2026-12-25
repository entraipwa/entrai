import { describe, expect, it } from 'vitest';
import { alignShot, cameraAxes, planShots, project } from './sphere';

const RAD = Math.PI / 180;
const SHOT_PITCH = 58 * RAD;

describe('teto e chão', () => {
  it('projeta o que está no centro, à direita e acima', () => {
    const camera = cameraAxes({ heading: 1, pitch: SHOT_PITCH, roll: 0 });
    const center = project(camera, 1, SHOT_PITCH, 0.4)!;
    expect(center.x).toBeCloseTo(0);
    expect(center.y).toBeCloseTo(0);
    expect(project(camera, 1.1, SHOT_PITCH, 0.4)!.x).toBeGreaterThan(0);
    expect(project(camera, 1, SHOT_PITCH + 0.1, 0.4)!.y).toBeCloseTo(0.4 * Math.tan(0.1));
    expect(project(camera, 1 + Math.PI, -SHOT_PITCH, 0.4)).toBeNull();
  });

  // Lente ampla, ampla recortada pelo vídeo e 1x com o celular inclinado para baixo (o caso do S23).
  it.each([[0.38, 45, -48], [0.45, 42, -48], [0.55, 36, -40], [0.8, 22, -42]])('não deixa buraco com a lente %f', (focal, top, bottom) => {
    const aspect = 9 / 16;
    const goals = planShots(focal, aspect, top * RAD, bottom * RAD, 1, 0);
    // Mira com até 3° de erro.
    const cameras = goals.map((g, i) => cameraAxes({ heading: g.heading + (3 * RAD * Math.sin(i * 2)) / Math.cos(g.pitch) / 2, pitch: g.pitch + 2 * RAD * Math.cos(i * 3), roll: 0 }));
    let holes = 0;
    for (let p = -72; p <= 90; p += 2) {
      if (p > bottom + 5 && p < top - 5) continue;
      for (let h = 0; h < 360; h += 3) {
        const seen = cameras.some((c) => {
          const q = project(c, h * RAD, p * RAD, focal);
          return q && Math.abs(q.x) < aspect / 2 && Math.abs(q.y) < 0.5;
        });
        if (!seen) holes++;
      }
    }
    expect(holes).toBe(0);
    expect(goals.length).toBeLessThanOrEqual(focal < 0.5 ? 12 : focal < 0.6 ? 18 : 30);
  });

  it('corrige o erro do sensor comparando com a volta', () => {
    const scene = (h: number, p: number) => 128 + 45 * Math.sin(h * 5) * Math.cos(p * 7) + 40 * Math.sin(h * 11 + p * 9);
    const truth = { heading: 0.5, pitch: 56 * RAD, roll: 1 * RAD };
    const [width, height, focal] = [225, 400, 0.38];
    const data = new Uint8ClampedArray(width * height * 4);
    const { right, up, look } = cameraAxes(truth);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [u, v] = [(x - width / 2) / height / focal, (height / 2 - y) / height / focal];
        const d = [0, 1, 2].map((i) => look[i] + u * right[i] + v * up[i]);
        const value = scene(Math.atan2(d[0], d[1]), Math.atan2(d[2], Math.hypot(d[0], d[1]))) * 0.8; // mais escura
        data.set([value, value, value, 255], (y * width + x) * 4);
      }
    }
    const points = [];
    for (let p = 12; p < 48; p += 1.1) {
      for (let h = -180; h < 180; h += 1.4) {
        const gray = scene(h * RAD, p * RAD);
        points.push({ heading: h * RAD, pitch: p * RAD, gray, colors: [gray, gray, gray] as [number, number, number] });
      }
    }
    const { pose, gain } = alignShot({ heading: truth.heading + 4 * RAD, pitch: truth.pitch - 2 * RAD, roll: 0 }, { width, height, data }, focal, points);
    expect((pose.heading - truth.heading) / RAD).toBeCloseTo(0, 0);
    expect((pose.pitch - truth.pitch) / RAD).toBeCloseTo(0, 0);
    expect(gain[0]).toBeCloseTo(1.25, 1);
  });
});
