import { ArrowLeft, ArrowRight, Camera } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { deleteRoom, errorMessage, updateRoom } from '../lib/api';
import type { TourRoom } from '../types';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { parseTags, RoomFields, type RoomDraft } from './RoomFields';
import { Sheet } from './Sheet';

interface Props {
  room: TourRoom;
  /** Cômodos do mesmo andar, na ordem em que aparecem. */
  siblings: TourRoom[];
  onReplacePhoto: () => void;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function EditRoomSheet({ room, siblings, onReplacePhoto, onChanged, onClose }: Props) {
  const [draft, setDraft] = useState<RoomDraft>({ name: room.name, floor: room.floor, tags: room.tags.join(', '), isEquirectangular: room.is_equirectangular });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const index = siblings.findIndex((r) => r.id === room.id);

  async function run(action: () => Promise<unknown>, close = true) {
    setBusy(true);
    setError('');
    try {
      await action();
      await onChanged();
      if (close) return onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  function move(step: -1 | 1) {
    const order = [...siblings];
    [order[index], order[index + step]] = [order[index + step], order[index]];
    void run(() => Promise.all(order.map((r, i) => (r.sort_order === i ? null : updateRoom(r.id, { sort_order: i })))), false);
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    void run(() => updateRoom(room.id, { name: draft.name.trim(), floor: draft.floor, tags: parseTags(draft.tags), is_equirectangular: draft.isEquirectangular,
      // Em outro andar, a posição na planta antiga não vale mais.
      ...(draft.floor === room.floor ? {} : { plan_x: null, plan_y: null }),
    }));
  }

  return (
    <Sheet title="Editar cômodo" onClose={onClose} busy={busy}>
      <form className="space-y-4" onSubmit={save}>
        <button type="button" className="btn-borda w-full" onClick={onReplacePhoto} disabled={busy}><Camera className="size-5" aria-hidden /> Trocar a foto</button>
        <RoomFields draft={draft} onChange={setDraft} />
        {siblings.length > 1 && (
          <div>
            <p className="rotulo">Posição na barra: {index + 1} de {siblings.length}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-borda" onClick={() => move(-1)} disabled={busy || index <= 0}><ArrowLeft className="size-5" aria-hidden /> Antes</button>
              <button type="button" className="btn-borda" onClick={() => move(1)} disabled={busy || index >= siblings.length - 1}>Depois <ArrowRight className="size-5" aria-hidden /></button>
            </div>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn-luz w-full" disabled={busy}>Salvar</button>
        <ConfirmButton label="Apagar cômodo" question={`Apagar "${room.name}", a foto e as passagens ligadas a ele? Não dá para desfazer.`} onConfirm={() => void run(() => deleteRoom(room))} disabled={busy} />
      </form>
    </Sheet>
  );
}
