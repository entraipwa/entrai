import { ArrowLeft, Compass, History, Map as MapIcon, MessageCircle, Pause, Play, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { floorName } from '../lib/floors';
import type { Hotspot, SpherePoint, Tour, TourInfoPoint } from '../types';
import { BrandCard } from './BrandCard';
import { ErrorText } from './Feedback';
import { FloorPlanView } from './FloorPlanView';
import { Avatar } from './Menu';
import { MiniMap } from './MiniMap';
import { RoomStrip } from './RoomStrip';
import { Sheet } from './Sheet';
import { TourViewer, type TourViewerHandle } from './TourViewer';

/** Escolha em andamento sobre a foto: marcar uma porta, mover um ponto, definir a vista. */
export interface TourTask {
  text: string;
  cancelLabel: string;
  onCancel: () => void;
  /** Ponto sendo movido, escondido enquanto isso. */
  hiddenId?: string;
  busy: boolean;
  error: string;
  /** 'tap': toque num ponto. 'view': gire e confirme a vista. */
  mode: 'tap' | 'view';
  onPoint: (point: SpherePoint) => void;
}

interface Props {
  tour: Tour;
  currentId: string | null;
  onCurrentChange: (roomId: string) => void;
  offline: boolean;
  onRefresh: () => Promise<void>;
  onExit?: () => void;
  /** Botão de WhatsApp do link público. */
  contactUrl?: string;
  /** Só para o dono. Sem isto a tela é somente leitura. */
  edit?: {
    editing: boolean;
    actions: ReactNode;
    onAdd: () => void;
    onPickPoint: (point: SpherePoint) => void;
    onPickHotspot: (hotspot: Hotspot) => void;
    onPickInfo: (info: TourInfoPoint) => void;
    task: TourTask | null;
    focus: SpherePoint | null;
  };
}

const noop = () => {};

/** Tour em tela cheia: usado pelo dono e pelo link público. */
export function TourScreen({ tour, currentId, onCurrentChange, offline, onRefresh, onExit, contactUrl, edit }: Props) {
  const { rooms, hotspots, infoPoints, floorPlans, house } = tour;
  const task = edit?.task ?? null;
  const viewer = useRef<TourViewerHandle>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [heading, setHeading] = useState(0);
  const [mapOpen, setMapOpen] = useState(true);
  const [gyro, setGyro] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [openInfo, setOpenInfo] = useState<TourInfoPoint | null>(null);
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [notice, setNotice] = useState('');
  /** Só o cliente vê quem anuncia. */
  const brand = edit ? null : tour.brand;
  const hasMotion = 'DeviceOrientationEvent' in window && window.matchMedia('(pointer: coarse)').matches;

  const room = rooms.find((r) => r.id === currentId) ?? rooms[0];
  const trail = history.filter((id) => rooms.some((r) => r.id === id));
  const previous = trail.at(-1);
  // Editando, sempre a foto atual: é nela que ficam as portas.
  const showBefore = beforeId === room.id && Boolean(room.beforeSrc) && !edit?.editing && !task;
  const shown = showBefore ? { ...room, panoramaSrc: room.beforeSrc!, is_equirectangular: room.before_is_equirectangular } : room;
  const plan = floorPlans.find((p) => p.floor === room.floor && p.imageSrc);
  const autoplay = playing && !edit?.editing && !task && !openInfo && !planOpen && !brandOpen;
  const visibleHotspots = task?.hiddenId ? hotspots.filter((h) => h.id !== task.hiddenId) : hotspots;
  const visibleInfos = task?.hiddenId ? infoPoints.filter((i) => i.id !== task.hiddenId) : infoPoints;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const go = useCallback((id: string) => {
    if (id === room.id) return;
    setHistory((h) => [...h, room.id].slice(-50));
    onCurrentChange(id);
  }, [room.id, onCurrentChange]);

  // Mantém a tela acesa durante o passeio automático, onde o aparelho permitir.
  useEffect(() => {
    if (!autoplay || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    navigator.wakeLock.request('screen').then((l) => (done ? void l.release() : (lock = l))).catch(() => {});
    return () => {
      done = true;
      void lock?.release().catch(() => {});
    };
  }, [autoplay]);

  function advance() {
    const next = rooms[(rooms.findIndex((r) => r.id === room.id) + 1) % rooms.length];
    if (next.id !== room.id) onCurrentChange(next.id); // fora do histórico do "Voltar"
  }

  function confirmView() {
    const view = viewer.current?.getView();
    if (view) task?.onPoint({ yaw: view.yaw, pitch: view.pitch });
  }

  function goBack() {
    if (!previous) return;
    setHistory(trail.slice(0, -1));
    onCurrentChange(previous);
  }

  async function toggleGyro() {
    try {
      const on = await viewer.current!.toggleGyroscope();
      setGyro(on);
      if (!on && !gyro) setNotice('O sensor de movimento não está disponível.');
    } catch {
      setNotice('O sensor de movimento não está disponível.');
    }
  }

  return (
    <main className="fixed inset-0 overflow-hidden bg-noite text-white">
      <TourViewer
        ref={viewer}
        room={shown}
        brand={tour.brand}
        bare={showBefore}
        rooms={rooms}
        hotspots={visibleHotspots}
        infoPoints={visibleInfos}
        editing={task ? task.mode === 'tap' : (edit?.editing ?? false)}
        focus={edit?.focus}
        markersLocked={task !== null}
        playing={autoplay}
        onAdvance={advance}
        onInterrupt={() => setPlaying(false)}
        onNavigate={go}
        onPickPoint={task ? (point) => !task.busy && task.onPoint(point) : (edit?.onPickPoint ?? noop)}
        onPickHotspot={edit?.onPickHotspot ?? noop}
        onPickInfo={edit?.editing ? edit.onPickInfo : setOpenInfo}
        onHeading={setHeading}
        onRefresh={onRefresh}
      />

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start gap-2 bg-linear-to-b from-noite/80 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-8 [&_button]:pointer-events-auto">
        {onExit && !task && (
          <button type="button" className="flutua" onClick={onExit} aria-label="Voltar aos imóveis"><ArrowLeft className="size-5" aria-hidden /></button>
        )}
        {brand && (
          <button type="button" className="rounded-full border-2 border-white/80" onClick={() => setBrandOpen(true)} aria-label={`Quem anuncia: ${brand.name}`}>
            <Avatar name={brand.name} src={brand.photoSrc ?? brand.logoSrc ?? undefined} className="size-11 text-lg" />
          </button>
        )}
        <div className="min-w-0 flex-1 px-1 text-shadow-md">
          <h1 className="truncate text-lg leading-tight font-bold">{room.name}</h1>
          <p className="truncate text-sm text-white/90">{house.title}, {floorName(room.floor)}{offline && ' (sem conexão)'}</p>
        </div>
        {!task && edit?.actions}
      </header>

      {!task && <div className="pointer-events-none absolute top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] right-3 z-20 flex flex-col items-end gap-2 [&>*]:pointer-events-auto">
        {(rooms.length > 1 || plan) && (
          <button type="button" className="flutua" aria-pressed={mapOpen} aria-label="Mostrar mapa" onClick={() => setMapOpen(!mapOpen)}><MapIcon className="size-5" aria-hidden /></button>
        )}
        {mapOpen && (rooms.length > 1 || plan) && <MiniMap plan={plan} onOpenPlan={() => setPlanOpen(true)} rooms={rooms} hotspots={hotspots} current={room} heading={heading} onSelect={go} />}
        {!edit?.editing && (
          <button type="button" className="flutua" aria-pressed={playing} aria-label={playing ? 'Parar passeio automático' : 'Passeio automático'} onClick={() => setPlaying(!playing)}>
            {playing ? <Pause className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
          </button>
        )}
        {hasMotion && (
          <button type="button" className="flutua" aria-pressed={gyro} aria-label="Olhar movendo o celular" onClick={toggleGyro}><Compass className="size-5" aria-hidden /></button>
        )}
      </div>}

      {task?.mode === 'view' && (
        <div aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center"><span className="size-14 rounded-full border-4 border-luz" /></div>
      )}

      {task && (
        <section data-ocupado aria-label="Escolha na foto" className="absolute inset-x-0 bottom-0 z-20 space-y-3 rounded-t-3xl bg-cal p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-noite">
          <p role="status" className="font-semibold">{task.busy ? 'Salvando…' : task.text}</p>
          <ErrorText>{task.error}</ErrorText>
          <div className="flex gap-2">
            <button type="button" className="btn-borda flex-1" onClick={task.onCancel} disabled={task.busy}>{task.cancelLabel}</button>
            {task.mode === 'view' && <button type="button" className="btn-luz flex-1" onClick={confirmView} disabled={task.busy}>Usar esta vista</button>}
          </div>
        </section>
      )}

      {!task && <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 [&_button]:pointer-events-auto [&_nav]:pointer-events-auto">
        <div className="flex items-end justify-between gap-3 px-3">
          {previous ? (
            <button type="button" className="flutua max-w-[70vw] text-sm" onClick={goBack}>
              <Undo2 className="size-5 shrink-0" aria-hidden /> <span className="truncate">Voltar: {rooms.find((r) => r.id === previous)?.name}</span>
            </button>
          ) : <span />}
          <div className="flex gap-2">
            {room.beforeSrc && !edit?.editing && (
              <button type="button" className="flutua text-sm" aria-pressed={showBefore} onClick={() => setBeforeId(showBefore ? null : room.id)}>
                <History className="size-5 shrink-0" aria-hidden /> {showBefore ? 'Ver agora' : 'Ver antes'}
              </button>
            )}
            {contactUrl && (
              <a className="flutua pointer-events-auto" href={contactUrl} target="_blank" rel="noopener noreferrer" aria-label="Falar no WhatsApp"><MessageCircle className="size-5" aria-hidden /></a>
            )}
          </div>
        </div>
        {(notice || edit?.editing) && (
          <p role="status" className="mx-3 mt-2 rounded-xl bg-luz px-4 py-2.5 text-center text-sm font-semibold text-noite">
            {notice || 'Toque na foto para seguir andando, criar uma passagem ou informação, ou num ponto para editar.'}
          </p>
        )}
        <RoomStrip rooms={rooms} currentId={room.id} onSelect={go} onAdd={edit?.onAdd} />
      </div>}

      {openInfo && (
        <Sheet title={openInfo.title} onClose={() => setOpenInfo(null)}>
          <div className="space-y-4">
            {openInfo.imageSrc && <img src={openInfo.imageSrc} alt="" crossOrigin="anonymous" className="max-h-[50dvh] w-full rounded-2xl bg-white object-contain" />}
            {openInfo.body && <p className="whitespace-pre-line">{openInfo.body}</p>}
          </div>
        </Sheet>
      )}
      {brandOpen && brand && (
        <Sheet title="Quem anuncia" onClose={() => setBrandOpen(false)}>
          <div className="rounded-3xl bg-noite p-2 text-white"><BrandCard brand={brand} /></div>
          {contactUrl && <a className="btn-luz mt-4 w-full" href={contactUrl} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-5" aria-hidden /> Falar no WhatsApp</a>}
        </Sheet>
      )}
      {planOpen && plan && (
        <Sheet title={`Planta: ${floorName(room.floor)}`} onClose={() => setPlanOpen(false)}>
          <FloorPlanView
            plan={plan}
            rooms={rooms.filter((r) => r.floor === room.floor)}
            currentId={room.id}
            onSelect={(id) => {
              setPlanOpen(false);
              go(id);
            }}
          />
        </Sheet>
      )}
    </main>
  );
}
