import { describe, expect, it } from 'vitest';
import { floorName } from './floors';
import { fitSize, looksEquirectangular } from './image';
import { layoutFloor } from './minimap';
import type { Hotspot } from '../types';
import { arrivalView, buildPanoData, filledHeight, maxFovFor, MIN_FOV, nextName, pathArrows } from './panorama';

describe('foto', () => {
  it('reduz sem passar dos limites nem ampliar', () => {
    const big = fitSize(12000, 6000);
    expect(big.width).toBeLessThanOrEqual(5760);
    expect(big.width * big.height).toBeLessThanOrEqual(16_600_000);
    expect(big.width / big.height).toBeCloseTo(2, 2);
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitSize(20000, 10).height).toBeGreaterThan(0);
  });
  it('reconhece 360°', () => {
    expect(looksEquirectangular(6000, 3000)).toBe(true);
    expect(looksEquirectangular(4000, 3000)).toBe(false);
  });
});

describe('panorama', () => {
  it.each([[4000, 2000, true], [4000, 2010, true], [4000, 3000, false], [3000, 4000, false], [9000, 1500, false], [12000, 1000, false]])(
    '%i×%i cabe numa esfera 2:1',
    (w, h, eq) => {
      const p = buildPanoData(w, h, eq);
      expect(p.fullWidth).toBe(p.fullHeight! * 2);
      expect(p.croppedX).toBeGreaterThanOrEqual(0);
      expect(p.croppedY).toBeGreaterThanOrEqual(0);
      const vertical = (h / p.fullHeight!) * 180;
      for (const aspect of [0.5, 1, 1.9]) {
        const fov = maxFovFor(p, aspect);
        expect(fov).toBeGreaterThan(MIN_FOV);
        expect(fov).toBeLessThan(filledHeight(vertical)); // com folga: igual trava o giro automático
      }
      expect(p.croppedX + w).toBeLessThanOrEqual(p.fullWidth);
      expect(p.croppedY + h).toBeLessThanOrEqual(p.fullHeight!);
    },
  );
  it('panorâmica abre bem mais que a altura da foto; foto estreita não mostra vazio dos lados', () => {
    expect(maxFovFor(buildPanoData(5760, 880, false), 0.5)).toBeCloseTo(79.2, 0);
    // Foto em pé de 41° de largura numa tela larga: fica na altura da própria foto.
    expect(maxFovFor(buildPanoData(3000, 4000, false), 1.9)).toBeCloseTo(49.5, 0);
  });
  const door = (id: string, from: string, to: string, yaw: number, arrival: number | null = null): Hotspot =>
    ({ id, from_room_id: from, to_room_id: to, yaw, pitch: 0, label: '', kind: 'door', arrival_yaw: arrival, arrival_pitch: arrival });
  const b = { id: 'b', is_equirectangular: true };
  it('sem portas, olha para o centro', () => {
    expect(arrivalView(b, null, null, [])).toEqual({ yaw: 0, pitch: 0 });
  });
  it('entra de costas para a porta de volta', () => {
    const doors = [door('1', 'a', 'b', 2), door('2', 'b', 'a', 1)];
    expect(arrivalView(b, 'a', '1', doors).yaw).toBeCloseTo(1 + Math.PI);
    expect(arrivalView({ ...b, is_equirectangular: false }, 'a', '1', doors).yaw).toBe(0);
  });
  it('pela seta, segue olhando para o mesmo lado, na ida e na volta', () => {
    const arrows = [{ ...door('1', 'a', 'b', 0.4), kind: 'walk' as const }, { ...door('2', 'b', 'a', Math.PI), kind: 'walk' as const }];
    // Olhava 0,2 à direita da seta: continua 0,2 à direita do sentido do caminho.
    const there = arrivalView(b, 'a', '1', arrows, { yaw: 0.6, pitch: -0.1 });
    expect(there.yaw % (2 * Math.PI)).toBeCloseTo(0.2);
    expect(there.pitch).toBe(-0.1);
    const back = arrivalView({ id: 'a', is_equirectangular: true }, 'b', '2', arrows, there);
    expect(back.yaw).toBeCloseTo(0.6);
  });
  it('cria as setas de ida e volta no chão', () => {
    const [go, back] = pathArrows('a', 'b', { yaw: 1, pitch: 0.3 }, true);
    expect(go).toMatchObject({ from_room_id: 'a', to_room_id: 'b', yaw: 1, pitch: -0.14, kind: 'walk' });
    expect(back).toMatchObject({ from_room_id: 'b', to_room_id: 'a', yaw: Math.PI });
    expect(pathArrows('a', 'b', { yaw: 1, pitch: -0.4 }, false)).toHaveLength(1);
  });
  it('numera os pontos do caminho', () => {
    expect(nextName('Corredor', ['Corredor'])).toBe('Corredor 2');
    expect(nextName('Corredor 2', ['Corredor', 'Corredor 2', 'Corredor 3'])).toBe('Corredor 4');
  });
  it('a vista definida vale mais, e a da porta usada vale mais ainda', () => {
    const doors = [door('1', 'a', 'b', 2, 0.5), door('2', 'b', 'a', 1), door('3', 'a', 'b', 3, 0.7)];
    expect(arrivalView(b, 'a', '3', doors).yaw).toBe(0.7);
    expect(arrivalView(b, 'a', null, doors).yaw).toBe(0.5);
  });
});

describe('minimapa', () => {
  const rooms = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const h = (from: string, to: string, yaw: number) => ({ from_room_id: from, to_room_id: to, yaw });
  it('segue a direção das passagens', () => {
    const at = Object.fromEntries(layoutFloor(rooms, [h('a', 'b', 0), h('a', 'c', Math.PI / 2)]).map((n) => [n.id, [n.x, n.y]]));
    expect(at.a).toEqual([0, 0]);
    expect(at.b).toEqual([0, -1]);
    expect(at.c).toEqual([1, 0]);
    expect(at.d[0]).toBeGreaterThan(1);
  });
  it('nunca põe dois cômodos no mesmo lugar', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: String(i) }));
    const nodes = layoutFloor(many, many.slice(1).map((r) => h('0', r.id, 0)));
    expect(new Set(nodes.map((n) => `${n.x},${n.y}`)).size).toBe(40);
  });
  it('ignora passagens para outro andar', () => {
    expect(layoutFloor([{ id: 'a' }], [h('a', 'z', 0)])).toHaveLength(1);
  });
});

it('nomes dos andares', () => {
  expect([0, 1, -2].map(floorName)).toEqual(['Térreo', '1º andar', 'Subsolo 2']);
});
