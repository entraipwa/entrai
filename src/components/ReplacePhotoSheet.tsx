import { useEffect, useState } from 'react';
import { usePreparedPhoto } from '../hooks/usePreparedPhoto';
import { errorMessage, replaceRoomPhoto } from '../lib/api';
import type { TourRoom } from '../types';
import { ErrorText } from './Feedback';
import { PhotoPreview } from './PhotoPreview';
import { FullPhotoToggle } from './RoomFields';
import { Sheet } from './Sheet';

interface Props {
  room: TourRoom;
  photo: Blob;
  onRetake: () => void;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function ReplacePhotoSheet({ room, photo, onRetake, onChanged, onClose }: Props) {
  const { prepared, preview, error: photoError } = usePreparedPhoto(photo);
  const [isFull, setIsFull] = useState(false);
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
      await replaceRoomPhoto(room, prepared, isFull);
      await onChanged();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={`Nova foto: ${room.name}`} onClose={onClose} busy={busy}>
      <div className="space-y-4">
        <PhotoPreview src={preview} failed={photoError !== ''} />
        <FullPhotoToggle checked={isFull} onChange={setIsFull} />
        <p className="text-sm text-musgo">As portas e informações continuam no cômodo. Se a foto foi tirada de outro ponto, toque nelas no modo de edição e use "Mover de lugar".</p>
        <ErrorText>{error || photoError}</ErrorText>
        <button type="button" className="btn-luz w-full" onClick={save} disabled={!prepared || busy}>{busy ? 'Enviando a foto…' : 'Usar esta foto'}</button>
        <button type="button" className="btn-borda w-full" onClick={onRetake} disabled={busy}>Escolher outra</button>
      </div>
    </Sheet>
  );
}
