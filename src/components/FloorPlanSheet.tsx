import { ImageUp } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { deleteFloorPlan, errorMessage, saveFloorPlan, updateRoom } from '../lib/api';
import { floorName } from '../lib/floors';
import type { Tour, TourRoom } from '../types';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { FloorPlanView } from './FloorPlanView';
import { Sheet } from './Sheet';

interface Props {
  tour: Tour;
  room: TourRoom;
  onChanged: () => Promise<void>;
  onClose: () => void;
}

/** Envia a planta do andar e posiciona os cômodos tocando nela. */
export function FloorPlanSheet({ tour, room, onChanged, onClose }: Props) {
  const floor = room.floor;
  const plan = tour.floorPlans.find((p) => p.floor === floor);
  const rooms = tour.rooms.filter((r) => r.floor === floor);
  const [selected, setSelected] = useState(room.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const selectedRoom = rooms.find((r) => r.id === selected) ?? rooms[0];

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void run(() => saveFloorPlan(tour.house.id, floor, file, plan));
  }

  function place(x: number, y: number) {
    if (busy) return;
    // Passa sozinho para o próximo cômodo que ainda falta posicionar.
    const next = rooms.find((r) => r.id !== selectedRoom.id && r.plan_x === null);
    void run(async () => {
      await updateRoom(selectedRoom.id, { plan_x: x, plan_y: y });
      if (next) setSelected(next.id);
    });
  }

  return (
    <Sheet title={`Planta: ${floorName(floor)}`} onClose={onClose} busy={busy}>
      <div className="space-y-4">
        {plan ? (
          <>
            <p>Toque na planta onde fica: <strong>{selectedRoom.name}</strong></p>
            <div className="sem-barra flex gap-2 overflow-x-auto p-1" role="group" aria-label="Cômodo a posicionar">
              {rooms.map((r) => (
                <button key={r.id} type="button" aria-pressed={r.id === selectedRoom.id} onClick={() => setSelected(r.id)} className="min-h-11 shrink-0 rounded-xl border-2 border-linha bg-white px-3 text-sm font-semibold aria-pressed:border-noite aria-pressed:bg-luz/25">
                  {r.name}{r.plan_x === null && <span className="font-normal text-musgo"> (falta)</span>}
                </button>
              ))}
            </div>
            <FloorPlanView plan={plan} rooms={rooms} currentId={selectedRoom.id} onPlace={place} />
          </>
        ) : (
          <p>Envie uma imagem da planta deste andar: foto, print ou desenho. Ela substitui o mapa aproximado no tour.</p>
        )}
        <ErrorText>{error}</ErrorText>
        <button type="button" className={plan ? 'btn-borda w-full' : 'btn-luz w-full'} onClick={() => fileRef.current?.click()} disabled={busy}>
          <ImageUp className="size-5" aria-hidden /> {busy ? 'Salvando…' : plan ? 'Trocar a imagem' : 'Escolher imagem da planta'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
        {plan && <ConfirmButton label="Apagar planta" question="Apagar a planta deste andar? O tour volta a usar o mapa aproximado." onConfirm={() => void run(() => deleteFloorPlan(tour.house.id, plan))} disabled={busy} />}
      </div>
    </Sheet>
  );
}
