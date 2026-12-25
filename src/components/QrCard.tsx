import { Download } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { APP_NAME } from '../lib/brand';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

const SIZE = 1200;

/** Quebra o título em até duas linhas que caibam na largura. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (ctx.measureText(next).width <= width || !lines.at(-1)) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  lines.splice(2);
  return lines.map((line, i, all) => {
    let cut = line;
    while (ctx.measureText(cut).width > width) cut = cut.slice(0, -2);
    return cut !== line || (i === 1 && all.length === 2 && !text.endsWith(line)) ? `${cut}…` : cut;
  });
}

async function drawCard(url: string, title: string): Promise<string> {
  const code = document.createElement('canvas');
  await QRCode.toCanvas(code, url, { width: 960, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#111c3a', light: '#ffffff' } });
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = 1500;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111c3a';
  ctx.font = '700 68px system-ui, sans-serif';
  wrap(ctx, title, SIZE - 160).forEach((line, i) => ctx.fillText(line, SIZE / 2, 130 + i * 84));
  ctx.drawImage(code, (SIZE - 960) / 2, 260, 960, 960);
  ctx.font = '600 52px system-ui, sans-serif';
  ctx.fillText('Aponte a câmera e visite em 360°', SIZE / 2, 1310);
  ctx.fillStyle = '#4b5b7e';
  ctx.font = '500 40px system-ui, sans-serif';
  ctx.fillText(APP_NAME, SIZE / 2, 1400);
  return canvas.toDataURL('image/png');
}

/** Cartão com QR Code pronto para imprimir em placas e anúncios. */
export function QrCard({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    drawCard(url, title)
      .then((data) => !cancelled && setImage(data))
      .catch(() => !cancelled && setError('Não foi possível gerar o QR Code.'));
    return () => { cancelled = true; };
  }, [url, title]);

  return (
    <Sheet title="QR Code" onClose={onClose}>
      <div className="space-y-4">
        {image && <img src={image} alt={`QR Code do tour de ${title}`} className="mx-auto max-h-[52dvh] rounded-2xl border border-linha" />}
        <ErrorText>{error}</ErrorText>
        <p className="text-sm text-musgo">Para placas, use um link sem prazo. Se o link for desligado ou apagado, o QR Code impresso para de funcionar.</p>
        {image && <a className="btn-luz w-full" href={image} download="qrcode-tour.png"><Download className="size-5" aria-hidden /> Baixar imagem</a>}
      </div>
    </Sheet>
  );
}
