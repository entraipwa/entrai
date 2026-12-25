import { useCallback, useEffect, useRef, useState } from 'react';
import { canvasToJpeg } from '../lib/image';
import { widerBy } from '../lib/lens';
import { GRAY_HEIGHT, toGray, type Gray } from '../lib/sweep';

export type CameraStatus = 'starting' | 'ready' | 'error';
export type Facing = 'environment' | 'user';

function explain(err: unknown): string {
  switch ((err as DOMException)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'O navegador bloqueou a câmera. Libere o acesso nas permissões do site ou use a câmera do aparelho.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Nenhuma câmera foi encontrada neste aparelho.';
    case 'NotReadableError':
    case 'AbortError':
      return 'A câmera está em uso por outro aplicativo. Feche-o e tente de novo.';
    default:
      return 'Não foi possível abrir a câmera aqui.';
  }
}

type Open = (which: MediaTrackConstraints) => Promise<MediaStream>;
/** Lentes traseiras deste aparelho. `zoom`: a ampla é a mesma câmera com o zoom no mínimo. */
interface Lenses { normal?: string; wide?: string; zoom?: number }
const LENSES_KEY = 'entrai-lentes';

function savedLenses(): Lenses | null {
  try {
    return JSON.parse(localStorage.getItem(LENSES_KEY) ?? 'null') as Lenses | null;
  } catch {
    return null;
  }
}

/** Um quadro pequeno e cinza, depois que a imagem clareia. */
async function glance(stream: MediaStream): Promise<Gray | null> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
    await new Promise((r) => setTimeout(r, 450));
    const canvas = document.createElement('canvas');
    canvas.height = GRAY_HEIGHT;
    canvas.width = Math.round((GRAY_HEIGHT * video.videoWidth) / video.videoHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return toGray(ctx.getImageData(0, 0, canvas.width, canvas.height));
  } catch {
    return null;
  } finally {
    video.srcObject = null;
  }
}

const zoomTo = (track: MediaStreamTrack, zoom: number) => track.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] }).then(() => true, () => false);

/**
 * Abre as câmeras traseiras uma a uma e vê qual enxerga mais. Pára `stream`.
 * `sure` = false: a cena não ajudou (parede lisa) e a escolha foi pelo nome.
 */
async function findLenses(stream: MediaStream, open: Open, cancelled: () => boolean): Promise<{ lenses: Lenses; sure: boolean }> {
  const track = stream.getVideoTracks()[0];
  const main = track.getSettings().deviceId;
  const first = await glance(stream);
  const zoom = (track.getCapabilities?.() as { zoom?: { min: number } } | undefined)?.zoom;
  if (zoom && zoom.min < 0.9 && (await zoomTo(track, zoom.min))) {
    const second = await glance(stream);
    const ratio = first && second && widerBy(first, second);
    // Alguns navegadores aceitam o zoom e não mudam nada: só vale se a imagem abriu.
    if (!ratio || ratio > 1.15) {
      stream.getTracks().forEach((t) => t.stop());
      return { lenses: { normal: main, wide: main, zoom: zoom.min }, sure: Boolean(ratio) };
    }
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  stream.getTracks().forEach((t) => t.stop()); // o Android não abre duas câmeras ao mesmo tempo
  const others = devices.filter((d) => d.kind === 'videoinput' && d.deviceId !== main && !/front|frontal|user/i.test(d.label) && /ultra|back|rear|tras/i.test(d.label)).slice(0, 3);
  const found: { id: string; ratio: number | null }[] = [];
  for (const { deviceId: id } of others) {
    if (cancelled()) break;
    try {
      const other = await open({ deviceId: { exact: id } });
      const view = await glance(other);
      other.getTracks().forEach((t) => t.stop());
      found.push({ id, ratio: first && view ? widerBy(first, view) : null });
    } catch {
      // Câmera que o navegador lista mas não abre.
    }
  }
  const known = found.filter((f): f is { id: string; ratio: number } => f.ratio !== null).sort((a, b) => b.ratio - a.ratio);
  if (known[0]?.ratio > 1.2) return { lenses: { normal: main, wide: known[0].id }, sure: true };
  const narrower = known.find((f) => f.ratio < 0.83);
  if (known.length === found.length) return { lenses: narrower ? { normal: narrower.id, wide: main } : { normal: main }, sure: !cancelled() };
  const guess = others.find((d) => /ultra/i.test(d.label)) ?? others.find((d) => found.some((f) => f.id === d.deviceId && f.ratio === null));
  return { lenses: { normal: main, wide: guess?.deviceId }, sure: false };
}

/** Câmera ao vivo. Liga enquanto `active` for verdadeiro e desliga sozinha depois. */
export function useCameraCapture(active: boolean, wide: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [error, setError] = useState('');
  const [facing, setFacing] = useState<Facing>('environment');
  const [canSwitch, setCanSwitch] = useState(false);
  /** Este aparelho libera a lente ampla. */
  const [hasWide, setHasWide] = useState(false);
  /** A lente ampla está em uso agora. */
  const [isWide, setIsWide] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());

    const fail = (message: string) => {
      if (cancelled) return;
      setError(message);
      setStatus('error');
    };

    async function start() {
      setStatus('starting');
      setError('');
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        return fail('A câmera ao vivo só funciona em endereços https:// ou localhost.');
      }
      try {
        const open: Open = (which) =>
          navigator.mediaDevices.getUserMedia({ audio: false, video: { ...which, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        const main: MediaTrackConstraints = { facingMode: { ideal: facing } };
        const saved = facing === 'environment' ? savedLenses() : null;
        const savedId = saved && (wide ? (saved.wide ?? saved.normal) : saved.normal);
        let lenses = saved;
        stream = await (savedId ? open({ deviceId: { exact: savedId } }).catch(() => ((lenses = null), open(main))) : open(main));
        // O modal pode ter fechado enquanto a pessoa respondia à permissão.
        if (cancelled) return stop();

        // Os nomes das câmeras só aparecem depois da permissão.
        let wideReady = false;
        let wideOn = false;
        if (facing === 'environment') {
          if (!lenses && wide) {
            const search = await findLenses(stream, open, () => cancelled);
            if (cancelled) return;
            lenses = search.lenses;
            if (search.sure) {
              try {
                localStorage.setItem(LENSES_KEY, JSON.stringify(lenses));
              } catch {
                // Sem armazenamento: confere de novo na próxima vez.
              }
            }
            const id = lenses.wide ?? lenses.normal;
            stream = await (id ? open({ deviceId: { exact: id } }) : open(main)).catch(() => ((lenses = {}), open(main)));
            if (cancelled) return stop();
          }
          wideReady = Boolean(lenses?.wide);
          wideOn = wideReady && wide;
          if (wideOn && lenses?.zoom) wideOn = await zoomTo(stream.getVideoTracks()[0], lenses.zoom);
          if (cancelled) return stop();
        }
        setHasWide(wideReady);
        setIsWide(wideOn);

        stream.getVideoTracks()[0].addEventListener('ended', () => fail('A câmera foi interrompida.'));
        const video = videoRef.current;
        if (!video) return stop();
        video.srcObject = stream;
        await video.play();
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        setCanSwitch(devices.filter((d) => d.kind === 'videoinput').length > 1);
        setStatus('ready');
      } catch (err) {
        stop();
        fail(explain(err));
      }
    }
    void start();

    return () => {
      cancelled = true;
      stop();
    };
  }, [active, facing, wide, attempt]);

  // Ao voltar de outro app, alguns celulares deixam o vídeo parado ou sem câmera.
  useEffect(() => {
    if (!active) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const track = (videoRef.current?.srcObject as MediaStream | null)?.getVideoTracks()[0];
      if (track?.readyState === 'ended') setAttempt((n) => n + 1);
      else if (track) void videoRef.current?.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [active]);

  const capture = useCallback(async (): Promise<Blob> => {
    const video = videoRef.current;
    if (!video?.videoWidth) throw new Error('A câmera ainda não está pronta.');
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    // Qualidade alta aqui: a compressão final (0.82) acontece uma vez só, no preparo.
    return canvasToJpeg(canvas, 0.95);
  }, []);

  const switchCamera = useCallback(() => setFacing((f) => (f === 'environment' ? 'user' : 'environment')), []);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { videoRef, status, error, facing, hasWide, isWide, canSwitch, capture, switchCamera, retry };
}
