import { EquirectangularAdapter, type PanoData, type TextureData } from '@photo-sphere-viewer/core';
import { filledHeight } from './panorama';

const COLUMNS = 48;
const ROWS = 4;

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/** Continuação da foto para um lado: começa como espelho da borda e vai desfocando. */
function continuation(image: CanvasImageSource, width: number, height: number, band: number, top: boolean, wraps: boolean) {
  const piece = canvasOf(width, band); // linha 0 = a que encosta na foto
  if (!top) piece.ctx.setTransform(1, 0, 0, -1, 0, band);
  piece.ctx.drawImage(image, 0, top ? 0 : height - band, width, band, 0, 0, width, band);
  piece.ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Desfoque por redução e ampliação: o Safari não tem filtro de desfoque no canvas.
  const tiny = canvasOf(COLUMNS, ROWS);
  const medium = canvasOf(COLUMNS * 4, ROWS * 4);
  medium.ctx.drawImage(piece.canvas, 0, 0, medium.canvas.width, medium.canvas.height);
  tiny.ctx.drawImage(medium.canvas, 0, 0, COLUMNS, ROWS);
  // Uma coluna a mais de cada lado: na volta completa, o fim emenda no começo.
  const padded = canvasOf(COLUMNS + 2, ROWS);
  padded.ctx.drawImage(tiny.canvas, 1, 0);
  padded.ctx.drawImage(tiny.canvas, wraps ? COLUMNS - 1 : 0, 0, 1, ROWS, 0, 0, 1, ROWS);
  padded.ctx.drawImage(tiny.canvas, wraps ? 0 : COLUMNS - 1, 0, 1, ROWS, COLUMNS + 1, 0, 1, ROWS);

  const soft = canvasOf(width, band);
  const column = width / COLUMNS;
  soft.ctx.drawImage(padded.canvas, -column, 0, width + 2 * column, band);
  const fade = soft.ctx.createLinearGradient(0, 0, 0, band);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(0.3, '#000');
  soft.ctx.globalCompositeOperation = 'destination-in';
  soft.ctx.fillStyle = fade;
  soft.ctx.fillRect(0, 0, width, band);
  piece.ctx.drawImage(soft.canvas, 0, 0);
  return piece.canvas;
}

/**
 * Panorâmicas e fotos comuns não têm teto nem chão. Em vez de prender a visão
 * dentro da foto (parece zoom) ou mostrar um vazio, continua a imagem para cima
 * e para baixo. O centro não muda: as portas ficam no lugar.
 */
export class SoftEdgesAdapter extends EquirectangularAdapter {
  override async loadTexture(...args: Parameters<EquirectangularAdapter['loadTexture']>): ReturnType<EquirectangularAdapter['loadTexture']> {
    const loaded = await super.loadTexture(...args);
    const pano = loaded.panoData as PanoData & Required<Pick<PanoData, 'fullWidth' | 'fullHeight' | 'croppedWidth' | 'croppedHeight' | 'croppedX' | 'croppedY'>>;
    const photo = (pano.croppedHeight / pano.fullHeight) * 180;
    const extra = Math.floor(Math.min(((filledHeight(photo) - photo) / 360) * pano.fullHeight, pano.croppedY, pano.fullHeight - pano.croppedY - pano.croppedHeight));
    if (extra < 2) return loaded;

    // A biblioteca pode ter reduzido a imagem ao limite da placa de vídeo.
    const image = loaded.texture.image as HTMLImageElement | HTMLCanvasElement;
    const { width, height } = image;
    const band = Math.round((extra * height) / pano.croppedHeight);
    const { canvas, ctx } = canvasOf(width, height + 2 * band);
    const wraps = pano.croppedWidth === pano.fullWidth;
    ctx.save();
    ctx.scale(1, -1);
    ctx.drawImage(continuation(image, width, height, band, true, wraps), 0, -band);
    ctx.restore();
    ctx.drawImage(continuation(image, width, height, band, false, wraps), 0, band + height);
    ctx.drawImage(image, 0, band);
    loaded.texture.image = canvas;
    loaded.texture.needsUpdate = true;
    return { ...loaded, panoData: { ...pano, croppedY: pano.croppedY - extra, croppedHeight: pano.croppedHeight + 2 * extra } } as TextureData<never, string, PanoData> as Awaited<ReturnType<EquirectangularAdapter['loadTexture']>>;
  }
}
