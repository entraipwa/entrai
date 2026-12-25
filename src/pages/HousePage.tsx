import { Camera, ChevronsUp, DoorOpen, Ellipsis, Info, Pencil, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { EditRoomSheet } from '../components/EditRoomSheet';
import { FullScreenMessage, Loading } from '../components/Feedback';
import { FloorPlanSheet } from '../components/FloorPlanSheet';
import { HotspotSheet } from '../components/HotspotSheet';
import { HouseSheet } from '../components/HouseSheet';
import { InfoEditSheet } from '../components/InfoEditSheet';
import { NewRoomSheet } from '../components/NewRoomSheet';
import { PendingRoomSheet } from '../components/PendingRoomSheet';
import { ReplacePhotoSheet } from '../components/ReplacePhotoSheet';
import { RoomCameraModal } from '../components/RoomCameraModal';
import { ShareSheet } from '../components/ShareSheet';
import { StatsSheet } from '../components/StatsSheet';
import { TeamSheet } from '../components/TeamSheet';
import { Sheet } from '../components/Sheet';
import { TourScreen, type TourTask } from '../components/TourScreen';
import { useAuth } from '../hooks/useAuth';
import { useOnSent, usePending } from '../hooks/useQueue';
import { useTour } from '../hooks/useTour';
import { createHotspot, errorMessage, loadTour, moveInfoPoint, updateHotspot } from '../lib/api';
import { forget } from '../lib/offline';
import { nextName } from '../lib/panorama';
import { listPending, type PendingRoom } from '../lib/queue';
import type { Hotspot, SpherePoint, Tour, TourInfoPoint, TourRoom } from '../types';

/** Caminho em construção: de onde se vem e o lugar tocado, onde fica a próxima foto. */
interface Path { from: string; point: SpherePoint }

type Panel =
  | { kind: 'menu' | 'share' | 'house' | 'room' | 'plan' | 'pending' | 'team' | 'stats' | 'path-next' }
  /** replaceId: a foto substitui a de um cômodo que já existe. */
  | { kind: 'camera'; replaceId?: string; mode?: 'photo' | 'before'; path?: Path }
  | { kind: 'photo'; photo: Blob; replaceId?: string; mode?: 'photo' | 'before'; path?: Path }
  | { kind: 'point'; point: SpherePoint }
  | { kind: 'info'; target: { point: SpherePoint } | { info: TourInfoPoint } }
  | { kind: 'hotspot'; target: { point: SpherePoint } | { hotspot: Hotspot } };

type Task =
  | { kind: 'return-door'; roomId: string; toRoomId: string; as: Hotspot['kind']; continues?: boolean }
  | { kind: 'path' }
  | { kind: 'arrival' | 'move-hotspot'; hotspot: Hotspot }
  | { kind: 'move-info'; info: TourInfoPoint };

/** Imóvel criado sem internet: existe só no aparelho até a fila subir. */
async function loadTourOrPending(houseId: string, userId: string): Promise<Tour> {
  const queue = await listPending(userId).catch(() => []);
  const local = queue.find((p) => p.kind === 'house' && p.id === houseId);
  if (local?.kind !== 'house') return loadTour(houseId, userId);
  return {
    house: { id: houseId, title: local.title, description: '', purpose: null, price: null, area: null, bedrooms: null, bathrooms: null, parking: null, neighborhood: '', whatsapp: '' },
    rooms: [], hotspots: [], infoPoints: [], floorPlans: [], canEdit: true, isOwner: true,
  };
}

/** Cômodos da fila com links locais para as fotos. */
function usePendingRooms(items: PendingRoom[]): TourRoom[] {
  const key = items.map((i) => i.id).join();
  const [urls, setUrls] = useState<{ id: string; panorama: string; thumbnail: string }[]>([]);
  // Depende só dos ids: as fotos de um item nunca mudam.
  useEffect(() => {
    const created = items.map((i) => ({ id: i.id, panorama: URL.createObjectURL(i.room.photo.panorama), thumbnail: URL.createObjectURL(i.room.photo.thumbnail) }));
    setUrls(created);
    return () => {
      // Espera a tela trocar para a foto do servidor antes de soltar a local.
      setTimeout(() => created.forEach((u) => [u.panorama, u.thumbnail].forEach((url) => URL.revokeObjectURL(url))), 10_000);
    };
  }, [key]);
  return items.flatMap(({ id, room }) => {
    const url = urls.find((u) => u.id === id);
    return url ? [{
      id, house_id: room.houseId, name: room.name, floor: room.floor, tags: room.tags, sort_order: room.sortOrder,
      is_equirectangular: room.isEquirectangular, panorama_url: '', thumbnail_url: '', plan_x: null, plan_y: null,
      before_url: null, before_is_equirectangular: false, beforeSrc: null,
      panoramaSrc: url.panorama, thumbnailSrc: url.thumbnail, pending: true,
    }] : [];
  });
}

export default function HousePage() {
  const houseId = useParams().houseId!;
  const { userId } = useAuth();
  const navigate = useNavigate();
  const cacheKey = `tour:${userId}:${houseId}`;
  const { tour: sent, error, offline, reload } = useTour(cacheKey, () => loadTourOrPending(houseId, userId!), true);
  const queue = usePending(userId);
  const waiting = queue.filter((p): p is PendingRoom => p.kind === 'room' && p.room.houseId === houseId);
  const pendingRooms = usePendingRooms(waiting);
  useOnSent(reload);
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
  if (!sent) return <Loading />;
  // Setas de fotos ainda na fila: já dá para andar por elas neste aparelho.
  const waitingArrows = waiting.flatMap((p) => p.room.arrows ?? []).map((h): Hotspot => ({ ...h, arrival_yaw: null, arrival_pitch: null }));
  const tour: Tour = {
    ...sent,
    rooms: [...sent.rooms, ...pendingRooms.filter((p) => !sent.rooms.some((r) => r.id === p.id))].sort((a, b) => a.floor - b.floor || a.sort_order - b.sort_order),
    hotspots: [...sent.hotspots, ...waitingArrows.filter((w) => !sent.hotspots.some((h) => h.id === w.id))],
  };

  const { rooms, house, canEdit } = tour;
  const current = rooms.find((r) => r.id === currentId) ?? rooms[0];

  const currentPending = waiting.find((p) => p.id === current?.id);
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
    if (task.kind === 'path') {
      setTask(null);
      return setPanel({ kind: 'camera', path: { from: current.id, point } });
    }
    setTaskState({ busy: true, error: '' });
    try {
      if (task.kind === 'return-door') await createHotspot({ ...point, from_room_id: task.roomId, to_room_id: task.toRoomId, label: '', kind: task.as });
      else if (task.kind === 'arrival') await updateHotspot(task.hotspot.id, { arrival_yaw: point.yaw, arrival_pitch: point.pitch });
      else if (task.kind === 'move-info') await moveInfoPoint(task.info.id, point);
      else await updateHotspot(task.hotspot.id, point);
      await reload();
      endTask();
      if (task.kind === 'return-door' && task.continues) setPanel({ kind: 'path-next' });
    } catch (err) {
      setTaskState({ busy: false, error: errorMessage(err) });
    }
  }

  function describeTask(): TourTask | null {
    if (!task) return null;
    const common = { ...taskState, onCancel: endTask, onPoint: (p: SpherePoint) => void finishTask(p), cancelLabel: 'Cancelar', mode: 'tap' as const };
    switch (task.kind) {
      case 'return-door':
        return { ...common, text: task.as === 'walk' ? `Agora toque no chão, no caminho de volta para: ${nameOf(task.toRoomId)}` : `Agora toque na porta que volta para: ${nameOf(task.toRoomId)}`, cancelLabel: 'Pular' };
      case 'path':
        return { ...common, text: 'Toque no chão, no lugar onde você vai ficar para a próxima foto.' };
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
            onPickHotspot: (hotspot) => setPanel(waitingArrows.some((h) => h.id === hotspot.id) ? { kind: 'pending' } : { kind: 'hotspot', target: { hotspot } }),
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
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: current.pending ? 'pending' : 'room' })}>Editar este cômodo</button>
            <button type="button" className="btn-borda justify-start" onClick={() => startTask({ kind: 'path' })}>Continuar o caminho (setas)</button>
            {!current.pending && <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'plan' })}>Planta deste andar</button>}
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'house' })}>Dados do imóvel</button>
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'stats' })}>Visitas</button>
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'team' })}>Equipe</button>
            <button type="button" className="btn-borda justify-start" onClick={() => navigate('/ajuda')}>Ajuda</button>
          </div>
        </Sheet>
      )}
      {panel?.kind === 'camera' && <RoomCameraModal
          onClose={close}
          onPhoto={(photo) => setPanel({ ...panel, kind: 'photo', photo })}
          tip={panel.path && 'Ande até o lugar que você tocou. Comece a foto olhando para a frente, no sentido em que está andando.'}
        />}
      {panel?.kind === 'photo' && panel.replaceId && current && (
        <ReplacePhotoSheet
          room={rooms.find((r) => r.id === panel.replaceId) ?? current}
          photo={panel.photo}
          mode={panel.mode ?? 'photo'}
          onRetake={() => setPanel({ kind: 'camera', replaceId: panel.replaceId, mode: panel.mode })}
          onChanged={reload}
          onClose={close}
        />
      )}
      {panel?.kind === 'point' && (
        <Sheet title="O que há neste ponto?" onClose={close}>
          <div className="grid gap-2">
            <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'camera', path: { from: current.id, point: panel.point } })}><ChevronsUp className="size-5" aria-hidden /> Andar até aqui (tirar a próxima foto)</button>
            {!current.pending && <>
              <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'hotspot', target: { point: panel.point } })}><DoorOpen className="size-5" aria-hidden /> Passagem para outro cômodo</button>
              <button type="button" className="btn-borda justify-start" onClick={() => setPanel({ kind: 'info', target: { point: panel.point } })}><Info className="size-5" aria-hidden /> Informação</button>
            </>}
          </div>
        </Sheet>
      )}
      {panel?.kind === 'info' && current && <InfoEditSheet room={current} target={panel.target} onMove={(info) => startTask({ kind: 'move-info', info })} onChanged={reload} onClose={close} />}
      {panel?.kind === 'plan' && current && <FloorPlanSheet tour={sent} room={current} onChanged={reload} onClose={close} />}
      {panel?.kind === 'photo' && !panel.replaceId && (
        <NewRoomSheet
          userId={userId!}
          houseId={house.id}
          housePending={queue.some((p) => p.id === houseId)}
          photo={panel.photo}
          defaultFloor={current?.floor ?? 1}
          sortOrder={Math.max(-1, ...rooms.map((r) => r.sort_order)) + 1}
          path={panel.path && {
            ...panel.path,
            fromPending: rooms.find((r) => r.id === panel.path!.from)?.pending ?? false,
            name: nextName(nameOf(panel.path.from), rooms.map((r) => r.name)),
          }}
          onRetake={() => setPanel({ kind: 'camera', path: panel.path })}
          onClose={close}
          onSaved={async (id, knowsWayBack) => {
            await reload();
            setCurrentId(id);
            if (!panel.path) return close();
            const saved = !(await listPending(userId!).catch(() => [])).some((p) => p.id === id);
            if (knowsWayBack || !saved) setPanel({ kind: 'path-next' });
            else startTask({ kind: 'return-door', roomId: id, toRoomId: panel.path.from, as: 'walk', continues: true });
          }}
        />
      )}
      {panel?.kind === 'path-next' && current && (
        <Sheet title={`${current.name} salvo`} onClose={close}>
          <p>{current.pending ? 'A foto e as setas estão guardadas no aparelho e sobem quando houver internet.' : 'As setas já ligam este ponto ao anterior.'} Quer seguir andando?</p>
          <div className="mt-4 grid gap-2">
            <button type="button" className="btn-luz" onClick={() => startTask({ kind: 'path' })}><ChevronsUp className="size-5" aria-hidden /> Continuar o caminho</button>
            <button type="button" className="btn-borda" onClick={close}>Terminar aqui</button>
          </div>
        </Sheet>
      )}
      {panel?.kind === 'hotspot' && current && (
        <HotspotSheet
          fromRoom={current}
          rooms={rooms.filter((r) => !r.pending)}
          target={panel.target}
          onCreated={(toRoomId, as) => {
            const hasReturn = tour.hotspots.some((h) => h.from_room_id === toRoomId && h.to_room_id === current.id);
            if (hasReturn) close();
            else startTask({ kind: 'return-door', roomId: toRoomId, toRoomId: current.id, as });
          }}
          onMove={(hotspot) => startTask({ kind: 'move-hotspot', hotspot })}
          onSetArrival={(hotspot) => startTask({ kind: 'arrival', hotspot })}
          onChanged={reload}
          onClose={close}
        />
      )}
      {panel?.kind === 'room' && current && <EditRoomSheet key={current.id} room={current} siblings={rooms.filter((r) => r.floor === current.floor && !r.pending)} onReplacePhoto={(mode) => setPanel({ kind: 'camera', replaceId: current.id, mode })} onChanged={reload} onClose={close} />}
      {panel?.kind === 'pending' && currentPending && <PendingRoomSheet item={currentPending} onClose={close} />}
      {panel?.kind === 'stats' && <StatsSheet houseId={house.id} onClose={close} />}
      {panel?.kind === 'team' && (
        <TeamSheet
          house={house}
          userId={userId!}
          isOwner={tour.isOwner}
          onClose={close}
          onLeft={() => {
            forget(cacheKey);
            navigate('/', { replace: true });
          }}
        />
      )}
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
