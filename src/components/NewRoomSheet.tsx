import { LoaderCircle, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { usePreparedPhoto } from '../hooks/usePreparedPhoto';
import { createRoom, errorMessage, isNetworkError, suggestRoom } from '../lib/api';
import { toSmallBase64 } from '../lib/image';
import { readPano } from '../lib/gpano';
import { pathArrows } from '../lib/panorama';
import { enqueue } from '../lib/queue';
import { settings } from '../lib/settings';
import type { SpherePoint } from '../types';
import { ErrorText } from './Feedback';
import { PhotoCheck } from './PhotoCheck';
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
  /** Próximo ponto de um caminho, a partir de um lugar tocado na foto anterior. */
  path?: { from: string; fromPending: boolean; point: SpherePoint; name: string };
  /** `knowsWayBack`: falso quando falta marcar na foto o caminho de volta. */
  onSaved: (roomId: string, knowsWayBack: boolean) => Promise<void>;
  onRetake: () => void;
  onClose: () => void;
}

export function NewRoomSheet({ userId, houseId, housePending, photo, defaultFloor, sortOrder, path, onSaved, onRetake, onClose }: Props) {
  const [better, setBetter] = useState(settings().improve);
  const { prepared, preview, quality, working, error: photoError } = usePreparedPhoto(photo, better);
  const [draft, setDraft] = useState<RoomDraft>({ name: path?.name ?? '', floor: defaultFloor, tags: '', isEquirectangular: false });
  const [busy, setBusy] = useState<'' | 'ai' | 'saving'>('');
  const [error, setError] = useState('');

  const looksFull = prepared?.looksEquirectangular;
  useEffect(() => {
    if (looksFull !== undefined) setDraft((d) => ({ ...d, isEquirectangular: looksFull }));
  }, [looksFull]);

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
    if (!prepared || working || busy || !draft.name.trim()) return;
    setBusy('saving');
    setError('');
    try {
      const id = crypto.randomUUID();
      const createdAt = Date.now();
      const area = await readPano(prepared.panorama).catch(() => null);
      const wholeTurn = draft.isEquirectangular || (area !== null && area.croppedWidth === area.fullWidth);
      const room = {
        houseId, sortOrder, photo: prepared,
        name: draft.name, floor: draft.floor, tags: parseTags(draft.tags), isEquirectangular: draft.isEquirectangular,
        arrows: path && pathArrows(path.from, id, path.point, wholeTurn),
      };
      const saveForLater = () => enqueue({ kind: 'room', id, userId, createdAt, room });
      // As setas precisam do ponto anterior no servidor: se ele está na fila, este vai atrás.
      if (housePending || path?.fromPending) await saveForLater();
      else {
        try {
          await createRoom(id, room, createdAt);
        } catch (err) {
          if (!isNetworkError(err)) throw err;
          await saveForLater();
        }
      }
      await onSaved(id, wholeTurn);
    } catch (err) {
      setError(errorMessage(err));
      setBusy('');
    }
  }

  return (
    <Sheet title={path ? 'Próximo ponto do caminho' : 'Novo cômodo'} onClose={onClose} busy={busy === 'saving'}>
      <form className="space-y-4" onSubmit={save}>
        <PhotoPreview src={preview} failed={photoError !== ''} />
        <PhotoCheck quality={quality} better={better} onBetter={setBetter} onRetake={onRetake} working={working} disabled={busy !== ''} />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-borda px-2" onClick={onRetake} disabled={busy !== ''}>Trocar foto</button>
          <button type="button" className="btn-borda px-2" onClick={suggest} disabled={!prepared || busy !== ''}>
            {busy === 'ai' ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Sparkles className="size-5" aria-hidden />} Sugerir com IA
          </button>
        </div>
        <RoomFields draft={draft} onChange={setDraft} />
        <ErrorText>{error || photoError}</ErrorText>
        <button type="submit" className="btn-luz w-full" disabled={!prepared || working || busy !== ''}>
          {busy === 'saving' ? 'Enviando a foto…' : path ? 'Salvar e criar as setas' : 'Salvar cômodo'}
        </button>
      </form>
    </Sheet>
  );
}
