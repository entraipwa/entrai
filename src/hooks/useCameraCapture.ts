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

/** Câmera ao vivo. Liga enquanto `active` for verdadeiro e desliga sozinha depois. */
export function useCameraCapture(active: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [error, setError] = useState('');
  const [facing, setFacing] = useState<Facing>('environment');
  const [canSwitch, setCanSwitch] = useState(false);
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
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 3840 }, height: { ideal: 2160 } },
        });
        // O modal pode ter fechado enquanto a pessoa respondia à permissão.
        if (cancelled) return stop();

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
  }, [active, facing, attempt]);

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

  return { videoRef, status, error, facing, canSwitch, capture, switchCamera, retry };
}
