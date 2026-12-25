import { ChevronsUp, DoorOpen, Eye, Move } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createHotspot, deleteHotspot, errorMessage, updateHotspot } from '../lib/api';
import { floorName } from '../lib/floors';
import type { Hotspot, SpherePoint, TourRoom } from '../types';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

interface Props {
  fromRoom: TourRoom;
  rooms: TourRoom[];
  /** Ponto tocado (nova passagem) ou passagem existente. */
  target: { point: SpherePoint } | { hotspot: Hotspot };
  /** Passagem recém-criada: segue para marcar a porta de volta. */
  onCreated: (toRoomId: string, kind: Hotspot['kind']) => void;
  onMove: (hotspot: Hotspot) => void;
  onSetArrival: (hotspot: Hotspot) => void;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

export function HotspotSheet({ fromRoom, rooms, target, onCreated, onMove, onSetArrival, onChanged, onClose }: Props) {
  const existing = 'hotspot' in target ? target.hotspot : null;
  const options = rooms.filter((r) => r.id !== fromRoom.id);
  const [toRoom, setToRoom] = useState(existing?.to_room_id ?? '');
  const [label, setLabel] = useState(existing?.label ?? '');
  const [kind, setKind] = useState<Hotspot['kind']>(existing?.kind ?? 'door');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>, after = onClose) {
    setBusy(true);
    setError('');
    try {
      await action();
      await onChanged();
      after();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!toRoom) return setError('Escolha para qual cômodo esta passagem leva.');
    const data = { to_room_id: toRoom, label: label.trim(), kind };
    if ('hotspot' in target) {
      // Mudou o destino: a vista de chegada era do cômodo antigo.
      const reset = toRoom === target.hotspot.to_room_id ? {} : { arrival_yaw: null, arrival_pitch: null };
      void run(() => updateHotspot(target.hotspot.id, { ...data, ...reset }));
    } else {
      void run(() => createHotspot({ ...data, ...target.point, from_room_id: fromRoom.id }), () => onCreated(toRoom, kind));
    }
  }

  return (
    <Sheet title={existing ? 'Editar passagem' : 'Nova passagem'} onClose={onClose} busy={busy}>
      {options.length === 0 ? (
        <p>Para criar uma passagem, adicione pelo menos mais um cômodo.</p>
      ) : (
        <form className="space-y-4" onSubmit={save}>
          <fieldset>
            <legend className="rotulo">Aparece como</legend>
            <div className="grid grid-cols-2 gap-2">
              {([['door', 'Porta', DoorOpen], ['walk', 'Seta no chão', ChevronsUp]] as const).map(([value, text, Icon]) => (
                <label key={value} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-linha bg-white px-3 font-semibold has-checked:border-noite has-checked:bg-luz/25 has-focus-visible:outline-3 has-focus-visible:outline-luz">
                  <input type="radio" name="tipo" className="sr-only" checked={kind === value} onChange={() => setKind(value)} />
                  <Icon className="size-5" aria-hidden /> {text}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="rotulo">Leva para</legend>
            <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto p-1">
              {options.map((r) => (
                <label key={r.id} className="cursor-pointer overflow-hidden rounded-xl border-2 border-linha bg-white has-checked:border-noite has-checked:bg-luz/25 has-focus-visible:outline-3 has-focus-visible:outline-luz">
                  <input type="radio" name="destino" className="sr-only" checked={toRoom === r.id} onChange={() => setToRoom(r.id)} />
                  <img src={r.thumbnailSrc} alt="" crossOrigin="anonymous" className="h-16 w-full object-cover" />
                  <span className="block truncate px-2.5 pt-1.5 text-sm font-semibold">{r.name}</span>
                  <span className="block px-2.5 pb-1.5 text-xs text-musgo">{floorName(r.floor)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="rotulo" htmlFor="passagem-texto">Texto na foto (opcional)</label>
            <input id="passagem-texto" className="campo" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Se vazio, aparece o nome do cômodo" />
          </div>
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn-luz w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar passagem'}</button>
          {existing && toRoom === existing.to_room_id && (
            <div>
              <p className="rotulo">Vista ao chegar: {existing.arrival_yaw === null ? 'automática' : 'escolhida por você'}</p>
              <div className="flex gap-2">
                <button type="button" className="btn-borda flex-1" onClick={() => onSetArrival(existing)} disabled={busy}><Eye className="size-5" aria-hidden /> Escolher vista</button>
                {existing.arrival_yaw !== null && (
                  <button type="button" className="btn-borda" onClick={() => void run(() => updateHotspot(existing.id, { arrival_yaw: null, arrival_pitch: null }))} disabled={busy}>Automática</button>
                )}
              </div>
            </div>
          )}
          {existing && <button type="button" className="btn-borda w-full" onClick={() => onMove(existing)} disabled={busy}><Move className="size-5" aria-hidden /> Mover de lugar</button>}
          {existing && <ConfirmButton label="Apagar passagem" question="Apagar esta passagem?" onConfirm={() => void run(() => deleteHotspot(existing.id))} disabled={busy} />}
        </form>
      )}
    </Sheet>
  );
}
