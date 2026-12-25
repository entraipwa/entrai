import { LoaderCircle, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { usePreparedPhoto } from '../hooks/usePreparedPhoto';
import { createRoom, errorMessage, isNetworkError, suggestRoom } from '../lib/api';
import { toSmallBase64 } from '../lib/image';
import { enqueue } from '../lib/queue';
import { ErrorText } from './Feedback';
import { PhotoPreview } from './PhotoPreview';
import { parseTags, RoomFields, type RoomDraft } from './RoomFields';
import { Sheet } from './Sheet';

interface Props {
  userId: string;
  houseId: string;
  /** O imóvel também está na fila: a foto precisa esperar por ele. */
  housePending: boolean;
  photo: Blob;
  defaultFloor: number;
  sortOrder: number;
  onSaved: (roomId: string) => Promise<void>;
  onRetake: () => void;
  onClose: () => void;
}

export function NewRoomSheet({ userId, houseId, housePending, photo, defaultFloor, sortOrder, onSaved, onRetake, onClose }: Props) {
  const { prepared, preview, error: photoError } = usePreparedPhoto(photo);
  const [draft, setDraft] = useState<RoomDraft>({ name: '', floor: defaultFloor, tags: '', isEquirectangular: false });
  const [busy, setBusy] = useState<'' | 'ai' | 'saving'>('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (prepared) setDraft((d) => ({ ...d, isEquirectangular: prepared.looksEquirectangular }));
  }, [prepared]);

  async function suggest() {
    if (!prepared) return;
    setBusy('ai');
    setError('');
    try {
      const s = await suggestRoom(await toSmallBase64(prepared.panorama));
      setDraft((d) => ({ ...d, name: s.name, tags: s.tags.join(', ') }));
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!prepared || busy || !draft.name.trim()) return;
    setBusy('saving');
    setError('');
    try {
      const id = crypto.randomUUID();
      const createdAt = Date.now();
      const room = {
        houseId, sortOrder, photo: prepared,
        name: draft.name, floor: draft.floor, tags: parseTags(draft.tags), isEquirectangular: draft.isEquirectangular,
      };
      const saveForLater = () => enqueue({ kind: 'room', id, userId, createdAt, room });
      if (housePending) await saveForLater();
      else {
        try {
          await createRoom(id, room, createdAt);
        } catch (err) {
          if (!isNetworkError(err)) throw err;
          await saveForLater();
        }
      }
      await onSaved(id);
    } catch (err) {
      setError(errorMessage(err));
      setBusy('');
    }
  }

  return (
    <Sheet title="Novo cômodo" onClose={onClose} busy={busy === 'saving'}>
      <form className="space-y-4" onSubmit={save}>
        <PhotoPreview src={preview} failed={photoError !== ''} />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-borda px-2" onClick={onRetake} disabled={busy !== ''}>Trocar foto</button>
          <button type="button" className="btn-borda px-2" onClick={suggest} disabled={!prepared || busy !== ''}>
            {busy === 'ai' ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Sparkles className="size-5" aria-hidden />} Sugerir com IA
          </button>
        </div>
        <RoomFields draft={draft} onChange={setDraft} />
        <ErrorText>{error || photoError}</ErrorText>
        <button type="submit" className="btn-luz w-full" disabled={!prepared || busy !== ''}>
          {busy === 'saving' ? 'Enviando a foto…' : 'Salvar cômodo'}
        </button>
      </form>
    </Sheet>
  );
}
