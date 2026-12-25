import { useEffect, useState } from 'react';
import { usePreparedPhoto } from '../hooks/usePreparedPhoto';
import { errorMessage, replaceRoomPhoto, setBeforePhoto } from '../lib/api';
import type { TourRoom } from '../types';
import { ErrorText } from './Feedback';
import { PhotoPreview } from './PhotoPreview';
import { FullPhotoToggle } from './RoomFields';
import { Sheet } from './Sheet';

interface Props {
  room: TourRoom;
  photo: Blob;
  /** 'before': guarda como foto antiga, sem mexer na atual. */
  mode: 'photo' | 'before';
  onRetake: () => void;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function ReplacePhotoSheet({ room, photo, mode, onRetake, onChanged, onClose }: Props) {
  const { prepared, preview, error: photoError } = usePreparedPhoto(photo);
  const [isFull, setIsFull] = useState(false);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prepared) setIsFull(prepared.looksEquirectangular);
  }, [prepared]);

  async function save() {
    if (!prepared) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'before') await setBeforePhoto(room, prepared, isFull);
      else await replaceRoomPhoto(room, prepared, isFull, keep);
      await onChanged();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={`${mode === 'before' ? 'Foto de antes' : 'Nova foto'}: ${room.name}`} onClose={onClose} busy={busy}>
      <div className="space-y-4">
        <PhotoPreview src={preview} failed={photoError !== ''} />
        <FullPhotoToggle checked={isFull} onChange={setIsFull} />
        {mode === 'before' ? (
          <p className="text-sm text-musgo">No tour, um botão alterna entre antes e agora, mantendo a direção do olhar. Funciona melhor se as duas fotos forem do mesmo ponto.</p>
        ) : (
          <>
            <label className="flex min-h-12 items-start gap-3">
              <input type="checkbox" className="mt-1 size-5 accent-noite" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
              <span>
                <span className="font-semibold">Guardar a foto atual como "antes"</span>
                <span className="block text-sm text-musgo">{room.before_url ? 'Substitui a foto de antes que já existe.' : 'Para comparar as duas no tour.'}</span>
              </span>
            </label>
            <p className="text-sm text-musgo">As portas e informações continuam no cômodo. Se a foto foi tirada de outro ponto, toque nelas no modo de edição e use "Mover de lugar".</p>
          </>
        )}
        <ErrorText>{error || photoError}</ErrorText>
        <button type="button" className="btn-luz w-full" onClick={save} disabled={!prepared || busy}>{busy ? 'Enviando a foto…' : 'Usar esta foto'}</button>
        <button type="button" className="btn-borda w-full" onClick={onRetake} disabled={busy}>Escolher outra</button>
      </div>
    </Sheet>
  );
}
