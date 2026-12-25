import { useCallback, useEffect, useRef, useState } from 'react';
import { canvasToJpeg } from '../lib/image';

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

/** Acha a lente ultra-angular quando o navegador a mostra como outra câmera traseira. */
function findWide(devices: MediaDeviceInfo[], current: string | undefined): MediaDeviceInfo | undefined {
  const cameras = devices.filter((d) => d.kind === 'videoinput' && d.deviceId !== current);
  // iPhone: "Back Ultra Wide Camera". Android: "camera2 2, facing back".
  return (
    cameras.find((d) => /ultra/i.test(d.label) && !/front|frontal/i.test(d.label)) ??
    cameras.find((d) => /^camera2? \d+, facing back/i.test(d.label))
  );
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
        const open = (which: MediaTrackConstraints) =>
          navigator.mediaDevices.getUserMedia({ audio: false, video: { ...which, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        const main: MediaTrackConstraints = { facingMode: { ideal: facing } };
        stream = await open(main);
        // O modal pode ter fechado enquanto a pessoa respondia à permissão.
        if (cancelled) return stop();

        // Os nomes das câmeras só aparecem depois da permissão.
        let wideReady = false;
        let wideOn = false;
        if (facing === 'environment') {
          const track = stream.getVideoTracks()[0];
          const zoom = (track.getCapabilities?.() as { zoom?: { min: number } } | undefined)?.zoom;
          if (zoom && zoom.min < 0.9) {
            wideReady = true;
            if (wide) wideOn = await track.applyConstraints({ advanced: [{ zoom: zoom.min } as MediaTrackConstraintSet] }).then(() => true, () => false);
          } else {
            const other = findWide(await navigator.mediaDevices.enumerateDevices(), track.getSettings().deviceId);
            wideReady = Boolean(other);
            if (other && wide && !cancelled) {
              stop(); // o Android não abre duas câmeras ao mesmo tempo
              try {
                stream = await open({ deviceId: { exact: other.deviceId } });
                wideOn = true;
              } catch {
                wideReady = false;
                stream = await open(main);
              }
            }
          }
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
