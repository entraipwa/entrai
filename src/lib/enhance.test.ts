import { describe, expect, it } from 'vitest';
import { applyLook, readBlur, readLight, type Pixels } from './enhance';

function photo(width: number, height: number, color: (x: number, y: number) => [number, number, number]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...color(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
}

describe('luz e cor', () => {
  it('clareia a sala escura sem estourar o que já é claro', () => {
    const dark = photo(64, 64, (x) => (x > 60 ? [250, 250, 250] : [40, 40, 40]));
    const { look, tooDark } = readLight(dark);
    expect(look.worth).toBe(true);
    expect(tooDark).toBe(false);
    applyLook(dark.data, look);
    expect(dark.data[0]).toBeGreaterThan(70);
    expect(dark.data[62 * 4]).toBeGreaterThanOrEqual(250);
  });
  it('não mexe numa foto boa e nunca escurece', () => {
    const { look } = readLight(photo(64, 64, (x) => [90 + x * 2.5, 90 + x * 2.5, 90 + x * 2.5]));
    expect(look.worth).toBe(false);
    expect(Math.min(...look.gain)).toBeGreaterThanOrEqual(1);
  });
  it('tira parte do amarelo da lâmpada', () => {
    const warm = photo(64, 64, (x) => [170 + (x % 40), 150 + (x % 40), 115 + (x % 40)]);
    const { look } = readLight(warm);
    expect(look.color[2]).toBeGreaterThan(1.05);
    expect(look.color[0]).toBeLessThan(1);
  });
  it('avisa quando está escuro demais', () => {
    expect(readLight(photo(32, 32, () => [8, 8, 8])).tooDark).toBe(true);
  });
  it('ignora as linhas sem peso', () => {
    const { look } = readLight(photo(64, 64, (_x, y) => (y < 32 ? [130, 130, 130] : [5, 5, 5])), (row) => (row < 32 ? 1 : 0));
    expect(look.gain[130]).toBeLessThan(1.45);
  });
});

describe('nitidez', () => {
  const squares = (soft: number) => photo(512, 256, (x, y) => {
    const wave = (v: number) => Math.max(-1, Math.min(1, Math.sin(v / 9) * (soft ? 9 / soft : 99)));
    const v = 128 + 90 * wave(x) * wave(y);
    return [v, v, v];
  });
  it('separa a nítida da borrada', () => {
    expect(readBlur(squares(0))!).toBeLessThan(0.5);
    expect(readBlur(squares(9))!).toBeGreaterThan(0.6);
  });
  it('não opina sobre parede lisa', () => {
    expect(readBlur(photo(512, 256, () => [200, 200, 200]))).toBeNull();
  });
});
