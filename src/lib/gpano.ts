// Metadados GPano (o padrão das fotos 360°): dizem que pedaço da esfera a foto
// cobre. Vão dentro do próprio JPEG, então valem no tour, no link e sem internet.
export interface PanoArea {
  fullWidth: number;
  fullHeight: number;
  croppedWidth: number;
  croppedHeight: number;
  croppedX: number;
  croppedY: number;
}

const NAMES: Record<keyof PanoArea, string> = {
  fullWidth: 'FullPanoWidthPixels',
  fullHeight: 'FullPanoHeightPixels',
  croppedWidth: 'CroppedAreaImageWidthPixels',
  croppedHeight: 'CroppedAreaImageHeightPixels',
  croppedX: 'CroppedAreaLeftPixels',
  croppedY: 'CroppedAreaTopPixels',
};
const KEYS = Object.keys(NAMES) as (keyof PanoArea)[];
const HEADER = 'http://ns.adobe.com/xap/1.0/\0';

/** Aceita só medidas que fazem sentido para uma imagem com esta proporção. */
export function validArea(area: Partial<Record<keyof PanoArea, number | null>> | null | undefined, width: number, height: number): area is PanoArea {
  if (!area || !KEYS.every((k) => Number.isFinite(area[k]) && area[k]! >= 0)) return false;
  const a = area as PanoArea;
  return (
    a.croppedWidth > 0 && a.croppedHeight > 0 &&
    Math.abs(a.fullWidth / a.fullHeight - 2) < 0.02 &&
    a.croppedX + a.croppedWidth <= a.fullWidth + 2 && a.croppedY + a.croppedHeight <= a.fullHeight + 2 &&
    Math.abs(width / height / (a.croppedWidth / a.croppedHeight) - 1) < 0.02
  );
}

export async function readPano(file: Blob): Promise<Partial<PanoArea> | null> {
  const text = new TextDecoder('latin1').decode(await file.slice(0, 256 * 1024).arrayBuffer());
  if (!text.includes('GPano:')) return null;
  const area: Partial<PanoArea> = {};
  for (const key of KEYS) {
    const found = text.match(new RegExp(`GPano:${NAMES[key]}(?:="|>)(\\d+)`));
    if (!found) return null;
    area[key] = Number(found[1]);
  }
  return area;
}

export function writePano(jpeg: Blob, area: PanoArea): Blob {
  const attributes = KEYS.map((k) => `GPano:${NAMES[k]}="${Math.round(area[k])}"`).join(' ');
  const xml =
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:GPano="http://ns.google.com/photos/1.0/panorama/" GPano:ProjectionType="equirectangular" ${attributes}/></rdf:RDF></x:xmpmeta>`;
  const body = new TextEncoder().encode(HEADER + xml);
  const size = body.length + 2;
  const segment = new Uint8Array([0xff, 0xe1, size >> 8, size & 255, ...body]);
  return new Blob([jpeg.slice(0, 2), segment, jpeg.slice(2)], { type: 'image/jpeg' });
}
