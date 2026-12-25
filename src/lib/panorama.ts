import type { PanoData } from '@photo-sphere-viewer/core';
import type { NewHotspot } from './api';
import type { Hotspot, Room, SpherePoint } from '../types';

/** Altura, em graus, que uma foto comum de celular cobre. */
const PHOTO_VERTICAL_FOV = 55;

/**
 * Diz ao viewer que pedaço da esfera a foto ocupa.
 * - 360° (2:1): a esfera inteira.
 * - Panorâmica ou foto comum: só uma faixa, estimada pela proporção, sem
 *   esticar a imagem em volta do usuário.
 */
export function buildPanoData(width: number, height: number, isEquirectangular: boolean): PanoData {
  const hfov = isEquirectangular ? 360 : Math.min(360, (width / height) * PHOTO_VERTICAL_FOV);
  let fullWidth = Math.max(Math.round((width * 360) / hfov), height * 2);
  fullWidth += fullWidth % 2;
  const fullHeight = fullWidth / 2;
  return {
    isEquirectangular: true,
    fullWidth,
    fullHeight,
    croppedWidth: width,
    croppedHeight: height,
    croppedX: Math.round((fullWidth - width) / 2),
    croppedY: Math.round((fullHeight - height) / 2),
  };
}

export const MIN_FOV = 25;

/**
 * Altura, em graus, depois da continuação desfocada (softEdges.ts). Só completa
 * o que falta para uma visão confortável: foto alta não ganha nada.
 */
export const filledHeight = (photo: number) => Math.max(photo, Math.min(photo * 1.6, 88));

/**
 * Abertura máxima da visão, em graus na vertical. `aspect` é largura / altura da
 * tela. Foto estreita não abre mais que a própria largura, para não sobrar vazio
 * dos lados. A folga de 10% evita que o limite de borda trave o giro automático.
 */
export function maxFovFor(pano: PanoData, aspect: number): number {
  const photo = (pano.croppedHeight! / pano.fullHeight!) * 180;
  const wide = filledHeight(photo) * 0.9;
  const across = (pano.croppedWidth! / pano.fullWidth!) * 360;
  const fits = across >= 170 ? 180 : (2 * Math.atan(Math.tan((across * Math.PI) / 360) / aspect) * 180) / Math.PI;
  return Math.max(MIN_FOV + 1, Math.min(90, Math.max(photo * 0.9, Math.min(wide, fits * 0.95))));
}

/** Abertura ao entrar: quase só a foto, com a continuação escondida atrás dos botões. */
export function startFov(pano: PanoData, aspect: number): number {
  const photo = (pano.croppedHeight! / pano.fullHeight!) * 180;
  return Math.min(maxFovFor(pano, aspect), photo >= 170 ? 77 : photo * 1.15);
}

/** Setas de ida e volta entre um ponto do caminho e a próxima foto. */
export function pathArrows(from: string, to: string, tapped: SpherePoint, knowsForward: boolean): NewHotspot[] {
  // No chão mesmo que o toque tenha sido na altura do horizonte.
  const pitch = Math.max(-1.2, Math.min(-0.14, tapped.pitch));
  const arrow = { id: crypto.randomUUID(), label: '', kind: 'walk' as const, pitch };
  const go = { ...arrow, from_room_id: from, to_room_id: to, yaw: tapped.yaw };
  // A volta completa começa no centro da foto, olhando para a frente: o caminho de volta fica atrás.
  return knowsForward ? [go, { ...arrow, id: crypto.randomUUID(), from_room_id: to, to_room_id: from, yaw: Math.PI }] : [go];
}

/** "Corredor" vira "Corredor 2", e "Corredor 2" vira "Corredor 3". */
export function nextName(name: string, taken: string[]): string {
  const [, base, number] = /^(.*?)(?:\s+(\d{1,3}))?$/.exec(name.trim())!;
  let n = Number(number ?? 1) + 1;
  while (taken.includes(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/**
 * Para onde olhar ao chegar num cômodo:
 * 1. a vista definida na porta usada (ou em outra que ligue os mesmos cômodos);
 * 2. por uma seta de andar, para o mesmo lado em que já se olhava;
 * 3. de costas para a porta de volta, como quem acabou de entrar;
 * 4. o centro da foto.
 */
export function arrivalView(
  room: Pick<Room, 'id' | 'is_equirectangular'>,
  previousId: string | null,
  usedHotspotId: string | null,
  hotspots: Hotspot[],
  /** Para onde se olhava no cômodo anterior. */
  looking: SpherePoint | null = null,
): SpherePoint {
  const doors = hotspots.filter((h) => h.from_room_id === previousId && h.to_room_id === room.id);
  const door = doors.find((h) => h.id === usedHotspotId) ?? doors.find((h) => h.arrival_yaw !== null);
  if (door && door.arrival_yaw !== null && door.arrival_pitch !== null) return { yaw: door.arrival_yaw, pitch: door.arrival_pitch };

  const back = hotspots.find((h) => h.from_room_id === room.id && h.to_room_id === previousId);
  const walk = doors.find((h) => h.id === usedHotspotId) ?? doors[0];
  if (back && walk?.kind === 'walk' && looking) {
    const full = 2 * Math.PI;
    return { yaw: (((looking.yaw - walk.yaw + back.yaw + Math.PI) % full) + full) % full, pitch: looking.pitch };
  }
  if (back && room.is_equirectangular) return { yaw: (back.yaw + Math.PI) % (2 * Math.PI), pitch: 0 };
  return { yaw: 0, pitch: 0 };
}
