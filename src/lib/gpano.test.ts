import { describe, expect, it } from 'vitest';
import { readPano, validArea, writePano } from './gpano';

const area = { fullWidth: 5760, fullHeight: 2880, croppedWidth: 5760, croppedHeight: 1600, croppedX: 0, croppedY: 500 };
const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 3, 1, 0xff, 0xd9])], { type: 'image/jpeg' });

describe('área da panorâmica', () => {
  it('grava e lê de volta, sem estragar o JPEG', async () => {
    const out = writePano(jpeg, area);
    expect(await readPano(out)).toEqual(area);
    const bytes = new Uint8Array(await out.arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0xff, 0xd8, 0xff, 0xe1]);
    expect([...bytes.slice(4 + bytes[4] * 256 + bytes[5]).slice(0, 2)]).toEqual([0xff, 0xdb]);
  });
  it('sem metadados, ou com medidas sem sentido, ignora', async () => {
    expect(await readPano(jpeg)).toBeNull();
    expect(validArea(area, 2880, 800)).toBe(true);
    expect(validArea(area, 4000, 3000)).toBe(false);
    expect(validArea({ ...area, fullHeight: 100 }, 5760, 1600)).toBe(false);
    expect(validArea({ ...area, croppedY: 2000 }, 5760, 1600)).toBe(false);
    expect(validArea(null, 1, 1)).toBe(false);
  });
});
