import type { PanoData } from '@photo-sphere-viewer/core';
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

/**
 * Para onde olhar ao chegar num cômodo:
 * 1. a vista definida na porta usada (ou em outra que ligue os mesmos cômodos);
 * 2. de costas para a porta de volta, como quem acabou de entrar;
 * 3. o centro da foto.
 */
export function arrivalView(
  room: Pick<Room, 'id' | 'is_equirectangular'>,
  previousId: string | null,
  usedHotspotId: string | null,
  hotspots: Hotspot[],
): SpherePoint {
  const doors = hotspots.filter((h) => h.from_room_id === previousId && h.to_room_id === room.id);
  const door = doors.find((h) => h.id === usedHotspotId) ?? doors.find((h) => h.arrival_yaw !== null);
  if (door && door.arrival_yaw !== null && door.arrival_pitch !== null) return { yaw: door.arrival_yaw, pitch: door.arrival_pitch };

  const back = hotspots.find((h) => h.from_room_id === room.id && h.to_room_id === previousId);
  if (back && room.is_equirectangular) return { yaw: (back.yaw + Math.PI) % (2 * Math.PI), pitch: 0 };
  return { yaw: 0, pitch: 0 };
}
