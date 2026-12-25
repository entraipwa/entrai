import { TriangleAlert } from 'lucide-react';
import type { PhotoQuality } from '../types';

interface Props {
  quality: PhotoQuality | null;
  better: boolean;
  onBetter: (better: boolean) => void;
  onRetake: () => void;
  working: boolean;
  disabled: boolean;
}

/** Aviso de foto borrada ou escura e a escolha entre a original e a melhorada. */
export function PhotoCheck({ quality, better, onBetter, onRetake, working, disabled }: Props) {
  if (!quality) return null;
  const { blurry, tooDark, canImprove } = quality;
  return (
    <>
      {canImprove && (
        <div role="group" aria-label="Luz e cor da foto" className="grid grid-cols-2 gap-1 rounded-xl bg-linha/60 p-1">
          {([[false, 'Original'], [true, 'Luz melhorada']] as const).map(([value, label]) => (
            <button
              key={label} type="button" aria-pressed={better === value} disabled={disabled} onClick={() => onBetter(value)}
              className="min-h-11 rounded-lg text-sm font-semibold aria-pressed:bg-white aria-pressed:shadow-sm"
            >
              {working && better === value ? 'Ajustando…' : label}
            </button>
          ))}
        </div>
      )}
      {(blurry || tooDark) && (
        <div role="alert" className="rounded-2xl bg-luz/25 p-4">
          <p className="flex gap-3">
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            <span>
              <span className="block font-semibold">{blurry ? 'A foto parece borrada. Quer refazer?' : 'O cômodo está muito escuro. Quer refazer?'}</span>
              <span className="block text-sm">{blurry ? 'Limpe a lente e gire mais devagar. Se ela estiver boa para você, é só salvar.' : 'Acenda as luzes ou abra a cortina. Se preferir assim, é só salvar.'}</span>
            </span>
          </p>
          <button type="button" className="btn-borda mt-3 min-h-11 w-full" onClick={onRetake} disabled={disabled}>Refazer a foto</button>
        </div>
      )}
    </>
  );
}
