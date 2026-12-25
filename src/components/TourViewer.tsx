import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import { Viewer, type PanoData, type PanoramaOptions } from '@photo-sphere-viewer/core';
import { AutorotatePlugin } from '@photo-sphere-viewer/autorotate-plugin';
import { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';
import { MarkersPlugin, type MarkerConfig } from '@photo-sphere-viewer/markers-plugin';
import { VisibleRangePlugin } from '@photo-sphere-viewer/visible-range-plugin';
import { CanvasTexture, CircleGeometry, Mesh, MeshBasicMaterial } from 'three';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { validArea, type PanoArea } from '../lib/gpano';
import { brandDisc, LOGO_DEGREES } from '../lib/floorLogo';
import { arrivalView, buildPanoData, maxFovFor, MIN_FOV, startFov } from '../lib/panorama';
import { settings } from '../lib/settings';
import { SoftEdgesAdapter } from '../lib/softEdges';
import type { Brand, Hotspot, SpherePoint, TourInfoPoint, TourRoom } from '../types';

export interface TourViewerHandle {
  /** Liga ou desliga o giroscópio. Devolve se ficou ligado. */
  toggleGyroscope: () => Promise<boolean>;
  /** Direção para onde a pessoa está olhando. */
  getView: () => SpherePoint | null;
}

interface Props {
  ref?: Ref<TourViewerHandle>;
  room: TourRoom;
  rooms: TourRoom[];
  hotspots: Hotspot[];
  infoPoints: TourInfoPoint[];
  /** Marca no chão das fotos que mostram o chão inteiro. */
  brand?: Brand | null;
  /** Ao abrir o cômodo, olha para cá em vez da vista de chegada. */
  focus?: SpherePoint | null;
  /** Sem portas nem informações (foto de "antes"). */
  bare: boolean;
  editing: boolean;
  /** Escolhendo um ponto ou uma vista: os marcadores não respondem ao toque. */
  markersLocked: boolean;
  /** Passeio automático ligado. */
  playing: boolean;
  /** Passeio automático: hora de ir para o próximo cômodo. */
  onAdvance: () => void;
  /** A pessoa tocou na foto durante o passeio automático. */
  onInterrupt: () => void;
  onNavigate: (roomId: string) => void;
  /** Modo edição: ponto tocado na foto. */
  onPickPoint: (point: SpherePoint) => void;
  /** Modo edição: passagem existente tocada. */
  onPickHotspot: (hotspot: Hotspot) => void;
  onPickInfo: (info: TourInfoPoint) => void;
  onHeading?: (degrees: number) => void;
  /** Pede links novos: os das fotos vencem depois de algumas horas. */
  onRefresh: () => Promise<void>;
}

const DOOR =
  '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01M13 4.56v16.16a1 1 0 0 1-1.24.97L5 20V5.56a2 2 0 0 1 1.52-1.94l4-1A2 2 0 0 1 13 4.56Z"/></svg>';

/** Seta deitada no chão, apontando para longe de quem olha. */
const ARROW =
  '<svg width="84" height="84" viewBox="0 0 84 84" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 46 42 18l28 28M14 70l28-28 28 28" stroke="#111c3a" stroke-opacity=".55" stroke-width="17"/><path d="M14 46 42 18l28 28M14 70l28-28 28 28" stroke="currentColor" stroke-width="10"/></svg>';

const INFO =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 11v6M12 7v.01"/></svg>';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const withoutSignature = (url: string) => url.split('?')[0];

/** Marcador sobre a foto. Usa textContent: o texto vem do usuário e nunca vira HTML. */
function markerElement(icon: string, className: string, name: string, description: string, onKeyboard: () => void): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `passagem ${className}`;
  button.setAttribute('aria-label', description);
  const circle = document.createElement('span');
  circle.className = 'passagem-porta';
  circle.innerHTML = icon;
  const text = document.createElement('span');
  text.className = 'passagem-nome';
  text.textContent = name;
  button.append(circle, text);
  // Toques chegam pelo viewer; aqui só o teclado (detail 0), para não disparar duas vezes.
  button.addEventListener('click', (e) => e.detail === 0 && onKeyboard());
  return button;
}

const pick = ({ fullWidth, fullHeight, croppedWidth, croppedHeight, croppedX, croppedY }: PanoArea): PanoArea => ({ fullWidth, fullHeight, croppedWidth, croppedHeight, croppedX, croppedY });

/** Ajusta a abertura máxima à foto e ao formato da tela. */
function limitFov(viewer: Viewer, pano: PanoData | null) {
  const { width, height } = viewer.getSize();
  if (!pano || !height) return;
  // Com o zoom já no mínimo, o viewer não aplicaria o novo limite.
  if (viewer.getZoomLevel() < 1) viewer.zoom(1);
  viewer.setOption('maxFov', maxFovFor(pano, width / height));
}

export function TourViewer(props: Props) {
  const { ref, brand, room, rooms, hotspots, infoPoints, bare, editing, markersLocked, playing, onRefresh } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const loadedRef = useRef<string | null>(null);
  const leavingRef = useRef(false);
  /** Cômodo que está ou estava na tela, para manter a direção ao trocar só a foto. */
  const shownRef = useRef<string | null>(null);
  /** Área da foto na tela: ao girar o aparelho, a abertura máxima muda. */
  const panoRef = useRef<PanoData | null>(null);
  /** Porta usada na última troca de cômodo. */
  const usedDoorRef = useRef<string | null>(null);
  /** Abertura antes do avanço da seta, para chegar com a mesma. */
  const fovRef = useRef<number | null>(null);
  const floorRef = useRef<Mesh | null>(null);
  /** A foto na tela mostra o chão até embaixo dos pés. */
  const hasFloorRef = useRef(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  /** Até a primeira foto abrir, mostra a miniatura no lugar da tela vazia. */
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Os eventos do viewer são registrados uma vez só e leem sempre o estado atual.
  const live = useRef(props);
  live.current = props;

  function activate(markerId: string) {
    const { hotspots, infoPoints, markersLocked, onPickInfo, editing, onPickHotspot, room } = live.current;
    if (markersLocked) return;
    const info = infoPoints.find((i) => i.id === markerId);
    if (info) return onPickInfo(info);
    const hotspot = hotspots.find((h) => h.id === markerId);
    const viewer = viewerRef.current;
    if (!hotspot || !viewer || leavingRef.current) return;
    if (editing) return onPickHotspot(hotspot);
    const leave = () => {
      usedDoorRef.current = hotspot.id;
      live.current.onNavigate(hotspot.to_room_id);
    };
    if (reducedMotion()) return leave();
    // Aproxima da porta e só então troca de cômodo. Pela seta, anda sem virar o olhar.
    leavingRef.current = true;
    const go = () => {
      leavingRef.current = false;
      if (viewerRef.current === viewer && live.current.room.id === room.id) leave();
    };
    const walking = hotspot.kind === 'walk';
    if (walking) fovRef.current = viewer.state.vFov;
    viewer.animate({ ...(walking ? viewer.getPosition() : { yaw: hotspot.yaw, pitch: hotspot.pitch }), zoom: Math.min(100, viewer.getZoomLevel() + 25), speed: 220 }).then(go);
  }
  const activateRef = useRef(activate);
  activateRef.current = activate;

  // Cria o viewer uma vez.
  useEffect(() => {
    const viewer = new Viewer({
      container: containerRef.current!,
      adapter: [SoftEdgesAdapter, { useXmpData: true }], // withConfig devolveria a classe original
      navbar: false,
      defaultZoomLvl: 20,
      minFov: MIN_FOV,
      maxFov: 90,
      moveInertia: true,
      canvasBackground: '#111c3a',
      loadingTxt: '',
      lang: { loadError: ' ' },
      plugins: [MarkersPlugin, GyroscopePlugin.withConfig({ touchmove: true }), VisibleRangePlugin, AutorotatePlugin.withConfig({ autostartOnIdle: false, autostartDelay: null as never, autorotateSpeed: '1.5rpm' })],
    });
    viewerRef.current = viewer;
    loadedRef.current = null;
    shownRef.current = null;
    leavingRef.current = false;

    viewer.addEventListener('click', ({ data }) => {
      const { editing, room, onPickPoint } = live.current;
      if (!editing || data.rightclick || loadedRef.current !== room.id) return;
      if (!live.current.markersLocked && data.target?.closest('.psv-marker')) return; // tratado em select-marker
      onPickPoint({ yaw: data.yaw, pitch: data.pitch });
    });
    viewer.getPlugin<MarkersPlugin>(MarkersPlugin).addEventListener('select-marker', ({ marker }) => activateRef.current(marker.id));

    viewer.addEventListener('size-updated', () => limitFov(viewer, panoRef.current));

    let heading = NaN;
    viewer.addEventListener('position-updated', ({ position }) => {
      const next = Math.round((position.yaw * 180) / Math.PI / 5) * 5;
      if (next !== heading) live.current.onHeading?.((heading = next));
    });

    return () => {
      viewerRef.current = null;
      viewer.destroy();
    };
  }, []);

  // Marca no chão: um disco dentro da esfera, por cima da foto. Continua ao trocar de cômodo.
  const mark = brand?.onFloor ? brand : null;
  const markKey = mark && [mark.name, mark.photoSrc, mark.logoSrc].map((v) => withoutSignature(v ?? '')).join('|');
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !mark) return;
    let mesh: Mesh<CircleGeometry, MeshBasicMaterial> | null = null;
    let cancelled = false;
    void brandDisc(mark).then((canvas) => {
      if (cancelled) return;
      const texture = new CanvasTexture(canvas);
      // Sem colorSpace: o viewer mostra as cores como estão no arquivo, e converter escureceria a logo.
      texture.anisotropy = 4;
      // Um pouco maior que o disco gravado na foto, para cobri-lo por inteiro.
      const below = 5;
      mesh = new Mesh(new CircleGeometry(below * Math.tan(((LOGO_DEGREES + 1) * Math.PI) / 180), 64), new MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
      mesh.position.y = -below;
      // Deitado, virado para cima, com o texto em pé para quem olha para o começo da foto.
      mesh.rotation.set(-Math.PI / 2, 0, Math.PI);
      mesh.renderOrder = 100;
      mesh.visible = hasFloorRef.current;
      floorRef.current = mesh;
      viewer.renderer.addObject(mesh);
      viewer.needsUpdate();
    });
    return () => {
      cancelled = true;
      if (!mesh) return;
      floorRef.current = null;
      if (viewerRef.current === viewer) {
        viewer.renderer.removeObject(mesh);
        viewer.needsUpdate();
      }
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.geometry.dispose();
    };
  }, [markKey]);

  // Troca de cômodo com um esmaecer curto.
  const photoKey = withoutSignature(room.panoramaSrc);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    let cancelled = false;
    const { room, hotspots } = live.current;
    const previous = loadedRef.current;
    const samePlace = shownRef.current === room.id;
    const view = samePlace ? viewer.getPosition() : (live.current.focus ?? arrivalView(room, previous, usedDoorRef.current, hotspots, previous ? viewer.getPosition() : null));
    const fov = samePlace ? viewer.state.vFov : fovRef.current;
    fovRef.current = null;
    usedDoorRef.current = null;

    viewer.getPlugin<MarkersPlugin>(MarkersPlugin).clearMarkers();
    setLoadedId(null);
    setFailed(false);
    loadedRef.current = null;

    const load = async () => {
      if (!room.panoramaSrc) throw new Error('Foto sem link');
      let shownPano: PanoData | null = null;
      const range = viewer.getPlugin<VisibleRangePlugin>(VisibleRangePlugin);
      const options: PanoramaOptions = {
        panoData: (image, xmp) => {
          shownPano = validArea(xmp, image.width, image.height) ? { isEquirectangular: true, ...pick(xmp) } : buildPanoData(image.width, image.height, room.is_equirectangular);
          hasFloorRef.current = shownPano.croppedWidth === shownPano.fullWidth && shownPano.croppedY! + shownPano.croppedHeight! >= shownPano.fullHeight! * 0.98;
          if (floorRef.current) floorRef.current.visible = hasFloorRef.current;
          // O zoom é relativo à abertura máxima, que depende desta foto.
          if (viewer.state.ready) limitFov(viewer, shownPano);
          const box = containerRef.current!;
          options.zoom = viewer.dataHelper.fovToZoomLevel(fov ?? startFov(shownPano, box.clientWidth / box.clientHeight));
          // Sem usePanoData: na troca com esmaecer, o plugin leria os limites da foto anterior.
          range.setHorizontalRange(null as never);
          range.setVerticalRange(null as never);
          return shownPano;
        },
        position: view,
        transition: previous && !reducedMotion() ? { effect: 'fade', rotation: false, speed: 220 } : false,
        showLoader: true,
      };
      const shown = await viewer.setPanorama(room.panoramaSrc, options);
      if (cancelled || shown === false) return;
      panoRef.current = shownPano ?? panoRef.current;
      limitFov(viewer, panoRef.current);
      range.setRangesFromPanoData();
      loadedRef.current = room.id;
      shownRef.current = room.id;
      setLoadedId(room.id);
      setOpened(true);
    };
    load().catch((err) => {
      if (cancelled) return;
      console.error('Falha ao abrir a foto do cômodo:', err);
      viewer.hideError();
      setFailed(true);
    });
    return () => { cancelled = true; };
  }, [room.id, photoKey, room.is_equirectangular, attempt]);

  // A cópia do aparelho pode ter um link vencido: tenta de novo quando chega o novo.
  useEffect(() => {
    if (failed) setAttempt((n) => n + 1);
  }, [room.panoramaSrc]);

  // Desenha as passagens do cômodo que já está na tela.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || loadedId !== room.id) return;
    if (bare) return viewer.getPlugin<MarkersPlugin>(MarkersPlugin).clearMarkers();
    const names = new Map(rooms.map((r) => [r.id, r.name]));
    const markers = hotspots
      .filter((h) => h.from_room_id === room.id && names.has(h.to_room_id))
      .map((h): MarkerConfig => ({
        id: h.id,
        position: { yaw: h.yaw, pitch: h.pitch },
        element: markerElement(
          h.kind === 'walk' ? ARROW : DOOR,
          `${h.kind === 'walk' ? 'passagem-seta' : ''} ${editing ? 'passagem-editavel' : ''}`,
          h.label || names.get(h.to_room_id)!,
          `${editing ? (h.kind === 'walk' ? 'Editar seta para' : 'Editar passagem para') : h.kind === 'walk' ? 'Seguir para' : 'Ir para'} ${h.label || names.get(h.to_room_id)}`,
          () => activateRef.current(h.id),
        ),
        anchor: 'center center',
      }));
    viewer.getPlugin<MarkersPlugin>(MarkersPlugin).setMarkers([
      ...markers,
      ...infoPoints
        .filter((i) => i.room_id === room.id)
        .map((i): MarkerConfig => ({
          id: i.id,
          position: { yaw: i.yaw, pitch: i.pitch },
          element: markerElement(INFO, 'passagem-info', i.title, `${editing ? 'Editar informação' : 'Informação'}: ${i.title}`, () => activateRef.current(i.id)),
          anchor: 'center center',
        })),
    ]);
  }, [loadedId, room.id, rooms, hotspots, infoPoints, bare, editing]);

  // Passeio automático: gira devagar e avisa a hora de trocar de cômodo.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !playing || loadedId !== room.id) return;
    const autorotate = viewer.getPlugin<AutorotatePlugin>(AutorotatePlugin);
    if (!reducedMotion()) autorotate.start();
    const timer = setTimeout(() => live.current.onAdvance(), settings().stay * 1000);
    const container = containerRef.current!;
    const interrupt = () => live.current.onInterrupt();
    container.addEventListener('pointerdown', interrupt);
    container.addEventListener('wheel', interrupt, { passive: true });
    return () => {
      clearTimeout(timer);
      container.removeEventListener('pointerdown', interrupt);
      container.removeEventListener('wheel', interrupt);
      if (viewerRef.current === viewer) autorotate.stop();
    };
  }, [playing, loadedId, room.id]);

  // Deixa os cômodos vizinhos prontos (o Service Worker guarda as fotos).
  useEffect(() => {
    const connection = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (loadedId !== room.id || connection?.saveData || settings().saveData) return;
    const abort = new AbortController();
    const neighbors = new Set(hotspots.filter((h) => h.from_room_id === room.id).map((h) => h.to_room_id));
    void (async () => {
      const nearFirst = [...rooms.filter((r) => neighbors.has(r.id)), ...rooms.filter((r) => !neighbors.has(r.id) && r.id !== room.id)].slice(0, 8);
      for (const r of nearFirst) {
        if (!r.panoramaSrc) continue;
        await fetch(r.panoramaSrc, { signal: abort.signal }).then((res) => res.blob()).catch(() => {});
        if (abort.signal.aborted) return;
      }
    })();
    return () => abort.abort();
  }, [loadedId, room.id, rooms, hotspots]);

  useImperativeHandle(ref, () => ({
    async toggleGyroscope() {
      const plugin = viewerRef.current?.getPlugin<GyroscopePlugin>(GyroscopePlugin);
      if (!plugin) return false;
      if (plugin.isEnabled()) {
        plugin.stop();
        return false;
      }
      await plugin.start(); // no iPhone, pede a permissão de movimento
      return plugin.isEnabled();
    },
    getView: () => (loadedRef.current ? (viewerRef.current?.getPosition() ?? null) : null),
  }), []);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className={`size-full ${editing ? 'cursor-crosshair' : ''} ${markersLocked ? 'marcadores-presos' : ''}`} />
      {!opened && !failed && room.thumbnailSrc && <img src={room.thumbnailSrc} alt="" aria-hidden crossOrigin="anonymous" className="pointer-events-none absolute inset-0 size-full scale-105 object-cover blur-[3px]" />}
      {failed && (
        <div role="alert" className="absolute inset-0 z-10 grid place-items-center bg-noite/90 p-6 text-center text-white">
          <div>
            <p className="font-semibold">A foto deste cômodo não carregou.</p>
            <button type="button" className="btn-luz mt-4" onClick={() => void onRefresh().then(() => setAttempt((n) => n + 1))}>Tentar de novo</button>
          </div>
        </div>
      )}
    </div>
  );
}
