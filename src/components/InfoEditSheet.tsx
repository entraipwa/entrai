import { ImageUp, Move } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { deleteInfoPoint, errorMessage, saveInfoPoint } from '../lib/api';
import type { SpherePoint, TourInfoPoint, TourRoom } from '../types';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

interface Props {
  room: TourRoom;
  target: { point: SpherePoint } | { info: TourInfoPoint };
  onMove: (info: TourInfoPoint) => void;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function InfoEditSheet({ room, target, onMove, onChanged, onClose }: Props) {
  const existing = 'info' in target ? target.info : null;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  /** undefined = manter; null = sem imagem; File = imagem nova. */
  const [image, setImage] = useState<File | null | undefined>(undefined);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!image) return setPreview('');
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  const shown = image === undefined ? existing?.imageSrc : preview;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
      await onChanged();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    void run(() => saveInfoPoint({ room, existing, point: 'point' in target ? target.point : target.info, title: title.trim(), body: body.trim(), image }));
  }

  return (
    <Sheet title={existing ? 'Editar informação' : 'Nova informação'} onClose={onClose} busy={busy}>
      <form className="space-y-4" onSubmit={save}>
        <div>
          <label className="rotulo" htmlFor="info-titulo">Título</label>
          <input id="info-titulo" className="campo" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Armário planejado" />
        </div>
        <div>
          <label className="rotulo" htmlFor="info-texto">Texto (opcional)</label>
          <textarea id="info-texto" className="campo" rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Ex.: 3,20 m de parede, com tomada" />
        </div>
        {shown && <img src={shown} alt="Imagem da informação" crossOrigin="anonymous" className="max-h-48 w-full rounded-2xl bg-white object-contain" />}
        <div className="flex gap-2">
          <button type="button" className="btn-borda flex-1" onClick={() => fileRef.current?.click()} disabled={busy}><ImageUp className="size-5" aria-hidden /> {shown ? 'Trocar imagem' : 'Incluir imagem'}</button>
          {shown && <button type="button" className="btn-borda" onClick={() => setImage(null)} disabled={busy}>Tirar</button>}
        </div>
        <input
          ref={fileRef} type="file" accept="image/*" hidden
          onChange={(e) => {
            if (e.target.files?.[0]) setImage(e.target.files[0]);
            e.target.value = '';
          }}
        />
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn-luz w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar informação'}</button>
        {existing && (
          <>
            <button type="button" className="btn-borda w-full" onClick={() => onMove(existing)} disabled={busy}><Move className="size-5" aria-hidden /> Mover de lugar</button>
            <ConfirmButton label="Apagar informação" question={`Apagar "${existing.title}"?`} onConfirm={() => void run(() => deleteInfoPoint(existing))} disabled={busy} />
          </>
        )}
      </form>
    </Sheet>
  );
}
