import { Camera, DoorOpen, Ellipsis, Info, Pencil, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { EditRoomSheet } from '../components/EditRoomSheet';
import { FullScreenMessage, Loading } from '../components/Feedback';
import { FloorPlanSheet } from '../components/FloorPlanSheet';
import { HotspotSheet } from '../components/HotspotSheet';
import { HouseSheet } from '../components/HouseSheet';
import { InfoEditSheet } from '../components/InfoEditSheet';
import { NewRoomSheet } from '../components/NewRoomSheet';
import { ReplacePhotoSheet } from '../components/ReplacePhotoSheet';
import { RoomCameraModal } from '../components/RoomCameraModal';
import { ShareSheet } from '../components/ShareSheet';
import { Sheet } from '../components/Sheet';
import { TourScreen, type TourTask } from '../components/TourScreen';
import { useAuth } from '../hooks/useAuth';
import { useTour } from '../hooks/useTour';
import { createHotspot, errorMessage, loadTour, moveInfoPoint, updateHotspot } from '../lib/api';
import { forget } from '../lib/offline';
import type { Hotspot, SpherePoint, TourInfoPoint } from '../types';

type Panel =
  | { kind: 'menu' | 'share' | 'house' | 'room' | 'plan' }
  /** replaceId: a foto substitui a de um cômodo que já existe. */
  | { kind: 'camera'; replaceId?: string }
  | { kind: 'photo'; photo: Blob; replaceId?: string }
  | { kind: 'point'; point: SpherePoint }
  | { kind: 'info'; target: { point: SpherePoint } | { info: TourInfoPoint } }
  | { kind: 'hotspot'; target: { point: SpherePoint } | { hotspot: Hotspot } };

type Task =
  | { kind: 'return-door'; roomId: string; toRoomId: string }
  | { kind: 'arrival' | 'move-hotspot'; hotspot: Hotspot }
  | { kind: 'move-info'; info: TourInfoPoint };

export default function HousePage() {
  const houseId = useParams().houseId!;
  const { userId } = useAuth();
  const navigate = useNavigate();
  const cacheKey = `tour:${userId}:${houseId}`;
  const { tour, error, offline, reload } = useTour(cacheKey, () => loadTour(houseId, userId!));
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [taskState, setTaskState] = useState({ busy: false, error: '' });
  const [focus, setFocus] = useState<SpherePoint | null>(null);
  const close = () => setPanel(null);

  if (error) {
    return <FullScreenMessage title="Não deu para abrir o imóvel" action={<Link className="btn-luz" to="/">Voltar aos imóveis</Link>}>{error}</FullScreenMessage>;
  }
  if (!tour) return <Loading />;

  const { rooms, house, canEdit } = tour;
  const current = rooms.find((r) => r.id === currentId) ?? rooms[0];

  const nameOf = (id: string) => rooms.find((r) => r.id === id)?.name ?? '';

  function startTask(next: Task) {
    setPanel(null);
    setTaskState({ busy: false, error: '' });
    setTask(next);
    setFocus(null);
    if (next.kind === 'return-door') setCurrentId(next.roomId);
    if (next.kind === 'arrival') setCurrentId(next.hotspot.to_room_id);
  }

  function endTask() {
    // A vista de chegada é escolhida no outro cômodo: volta olhando para a porta.
    if (task?.kind === 'arrival') {
      setFocus({ yaw: task.hotspot.yaw, pitch: task.hotspot.pitch });
      setCurrentId(task.hotspot.from_room_id);
    }
    setTask(null);
  }

  async function finishTask(point: SpherePoint) {
    if (!task) return;
    setTaskState({ busy: true, error: '' });
    try {
      if (task.kind === 'return-door') await createHotspot({ ...point, from_room_id: task.roomId, to_room_id: task.toRoomId, label: '' });
      else if (task.kind === 'arrival') await updateHotspot(task.hotspot.id, { arrival_yaw: point.yaw, arrival_pitch: point.pitch });
      else if (task.kind === 'move-info') await moveInfoPoint(task.info.id, point);
      else await updateHotspot(task.hotspot.id, point);
      await reload();
      endTask();
    } catch (err) {
      setTaskState({ busy: false, error: errorMessage(err) });
    }
  }

  function describeTask(): TourTask | null {
    if (!task) return null;
    const common = { ...taskState, onCancel: endTask, onPoint: (p: SpherePoint) => void finishTask(p), cancelLabel: 'Cancelar', mode: 'tap' as const };
    switch (task.kind) {
      case 'return-door':
        return { ...common, text: `Agora toque na porta que volta para: ${nameOf(task.toRoomId)}`, cancelLabel: 'Pular' };
      case 'arrival':
        return { ...common, mode: 'view', text: 'Gire a foto até a vista que a pessoa deve ter ao chegar aqui.' };
      case 'move-hotspot':
        return { ...common, hiddenId: task.hotspot.id, text: 'Toque no novo lugar da passagem.' };
      case 'move-info':
        return { ...common, hiddenId: task.info.id, text: `Toque no novo lugar de: ${task.info.title}` };
    }
  }

  return (
    <>
      {current ? (
        <TourScreen
          tour={tour}
          currentId={current.id}
          onCurrentChange={(id) => {
            setFocus(null);
            setCurrentId(id);
          }}
          offline={offline}
          onRefresh={reload}
          onExit={() => navigate('/')}
          edit={canEdit ? {
            editing,
            onAdd: () => setPanel({ kind: 'camera' }),
            task: describeTask(),
            focus,
            onPickPoint: (point) => setPanel({ kind: 'point', point }),
            onPickInfo: (info) => setPanel({ kind: 'info', target: { info } }),
            onPickHotspot: (hotspot) => setPanel({ kind: 'hotspot', target: { hotspot } }),
            actions: (
              <>
                <button type="button" className="flutua" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                  <Pencil className="size-5" aria-hidden /> {editing ? 'Pronto' : <span className="max-sm:sr-only">Editar</span>}
                </button>
                {!editing && <button type="button" className="flutua" onClick={() => setPanel({ kind: 'share' })} aria-label="Compartilhar"><Share2 className="size-5" aria-hidden /></button>}
                <button type="button" className="flutua" onClick={() => setPanel({ kind: 'menu' })} aria-label="Mais opções"><Ellipsis className="size-5" aria-hidden /></button>
              </>
            ),
          } : undefined}
        />
      ) : (
        <FullScreenMessage
          title={house.title}
          action={
            <div className="flex flex-col gap-3">
              {canEdit && <button type="button" className="btn-luz" onClick={() => setPanel({ kind: 'camera' })}><Camera className="size-5" aria-hidden /> Adicionar cômodo</button>}
              {canEdit && <button type="button" className="btn border border-white/40" onClick={() => setPanel({ kind: 'house' })}>Dados do imóvel</button>}
              <Link className="btn" to="/">Voltar aos imóveis</Link>
            </div>
          }
        >
          {canEdit ? 'Adicione a foto do primeiro cômodo para começar o tour.' : 'Este imóvel ainda não tem cômodos.'}
        </FullScreenMessage>
      )}

      {panel?.kind === 'menu' && current && (
        <Sheet title="Opções" onClose={close}>
          <div className="grid gap-2">
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'room' })}>Editar este cômodo</button>
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'plan' })}>Planta deste andar</button>
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'house' })}>Dados do imóvel</button>
          </div>
        </Sheet>
      )}
      {panel?.kind === 'camera' && <RoomCameraModal onClose={close} onPhoto={(photo) => setPanel({ kind: 'photo', photo, replaceId: panel.replaceId })} />}
      {panel?.kind === 'photo' && panel.replaceId && current && (
        <ReplacePhotoSheet
          room={rooms.find((r) => r.id === panel.replaceId) ?? current}
          photo={panel.photo}
          onRetake={() => setPanel({ kind: 'camera', replaceId: panel.replaceId })}
          onChanged={reload}
          onClose={close}
        />
      )}
      {panel?.kind === 'point' && (
        <Sheet title="O que há neste ponto?" onClose={close}>
          <div className="grid gap-2">
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'hotspot', target: { point: panel.point } })}><DoorOpen className="size-5" aria-hidden /> Passagem para outro cômodo</button>
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'info', target: { point: panel.point } })}><Info className="size-5" aria-hidden /> Informação</button>
          </div>
        </Sheet>
      )}
      {panel?.kind === 'info' && current && <InfoEditSheet room={current} target={panel.target} onMove={(info) => startTask({ kind: 'move-info', info })} onChanged={reload} onClose={close} />}
      {panel?.kind === 'plan' && current && <FloorPlanSheet tour={tour} room={current} onChanged={reload} onClose={close} />}
      {panel?.kind === 'photo' && !panel.replaceId && (
        <NewRoomSheet
          houseId={house.id}
          photo={panel.photo}
          defaultFloor={current?.floor ?? 1}
          sortOrder={Math.max(-1, ...rooms.map((r) => r.sort_order)) + 1}
          onRetake={() => setPanel({ kind: 'camera' })}
          onClose={close}
          onSaved={async (id) => {
            await reload();
            setCurrentId(id);
            close();
          }}
        />
      )}
      {panel?.kind === 'hotspot' && current && (
        <HotspotSheet
          fromRoom={current}
          rooms={rooms}
          target={panel.target}
          onCreated={(toRoomId) => {
            const hasReturn = tour.hotspots.some((h) => h.from_room_id === toRoomId && h.to_room_id === current.id);
            if (hasReturn) close();
            else startTask({ kind: 'return-door', roomId: toRoomId, toRoomId: current.id });
          }}
          onMove={(hotspot) => startTask({ kind: 'move-hotspot', hotspot })}
          onSetArrival={(hotspot) => startTask({ kind: 'arrival', hotspot })}
          onChanged={reload}
          onClose={close}
        />
      )}
      {panel?.kind === 'room' && current && <EditRoomSheet key={current.id} room={current} siblings={rooms.filter((r) => r.floor === current.floor)} onReplacePhoto={() => setPanel({ kind: 'camera', replaceId: current.id })} onChanged={reload} onClose={close} />}
      {panel?.kind === 'share' && <ShareSheet houseId={house.id} title={house.title} onClose={close} />}
      {panel?.kind === 'house' && (
        <HouseSheet
          tour={tour}
          onChanged={reload}
          onClose={close}
          onDeleted={() => {
            forget(cacheKey);
            navigate('/', { replace: true });
          }}
        />
      )}
    </>
  );
}
