import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { cameraDirection, composeSweep, FOCAL_GUESS, FOCAL_GUESS_WIDE, GRAY_HEIGHT, measureShift, pixelsPerRadian, sliceHeightFor, STEP, toGray, turn, type Direction, type Gray, type Step } from '../lib/sweep';

const DEG = 180 / Math.PI;
const MIN_DEGREES = 60;
const TOO_FAST = 40; // graus por segundo
const FULL = 362 / DEG; // um pouco além da volta, para emendar o fim no começo

interface Session {
  steps: Step[];
  slices: HTMLCanvasElement[];
  firstGray: Gray;
  lastGray: Gray;
  heading: number;
  raw: number;
  sign: number;
  focalGuess: number;
}
type SensorEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

/** Panorâmica guiada: começa com `start`, termina sozinha na volta completa ou com `finish`. */
export function useSweep(videoRef: RefObject<HTMLVideoElement | null>, onPhoto: (photo: Blob) => void, wide: boolean) {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'idle' | 'running' | 'composing'>('idle');
  const [degrees, setDegrees] = useState(0);
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const session = useRef<Session | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const aliveRef = useRef(true);
  const onPhotoRef = useRef(onPhoto);
  onPhotoRef.current = onPhoto;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopRef.current();
      session.current = null;
    };
  }, []);

  const cancel = useCallback(() => {
    stopRef.current();
    session.current = null;
    setState('idle');
    setDegrees(0);
  }, []);

  const finish = useCallback(async () => {
    const s = session.current;
    if (!s) return;
    stopRef.current();
    session.current = null;
    setState('composing');
    navigator.vibrate?.([30, 60, 30]);
    try {
      await new Promise((r) => setTimeout(r, 50)); // mostra "Montando" antes do trabalho pesado
      let closing: { dx: number } | null = null;
      const extra = Math.abs(s.heading) - 2 * Math.PI;
      if (extra > -0.1) {
        const perRadian = pixelsPerRadian(s.steps, s.focalGuess);
        closing = measureShift(s.firstGray, s.lastGray, perRadian, { dx: s.sign * extra * perRadian, dy: 0 }, { x: Math.ceil(perRadian * 0.13), y: 10 });
      }
      const photo = await composeSweep(s.slices, s.steps, closing, s.focalGuess);
      if (aliveRef.current) onPhotoRef.current(photo);
    } catch (err) {
      console.error('Panorâmica:', err);
      if (!aliveRef.current) return;
      setError('Não foi possível montar a panorâmica. Tente de novo.');
      setState('idle');
      setDegrees(0);
    }
  }, []);

  const start = useCallback(async () => {
    setError('');
    const video = videoRef.current;
    if (!video?.videoWidth) return setError('A câmera ainda não está pronta.');
    if (video.videoWidth > video.videoHeight) return setError('Segure o celular em pé para fazer a panorâmica.');
    const Sensor = window.DeviceOrientationEvent as SensorEvent | undefined;
    const noSensor = 'Este aparelho não informou o movimento. Use o modo Panorama da câmera do celular e escolha a foto em Galeria.';
    if (!Sensor) return setError(noSensor);
    try {
      // iPhone: só pode ser pedido logo depois do toque.
      if (Sensor.requestPermission && (await Sensor.requestPermission()) !== 'granted') {
        return setError('A panorâmica precisa do sensor de movimento. Libere-o nas permissões do site ou feche o app, abra de novo e toque em Permitir.');
      }
    } catch {
      return setError(noSensor);
    }

    let now: Direction | null = null;
    let running = true;
    const onMove = (e: DeviceOrientationEvent) => {
      if (e.alpha !== null && e.beta !== null && e.gamma !== null) now = cameraDirection(e.alpha, e.beta, e.gamma);
    };
    window.addEventListener('deviceorientation', onMove);
    const onHide = () => document.visibilityState === 'hidden' && cancel();
    document.addEventListener('visibilitychange', onHide);
    stopRef.current = () => {
      running = false;
      window.removeEventListener('deviceorientation', onMove);
      document.removeEventListener('visibilitychange', onHide);
    };
    for (let i = 0; i < 20 && !now && running; i++) await new Promise((r) => setTimeout(r, 100));
    if (!running) return;
    if (!now) {
      stopRef.current();
      return setError(noSensor);
    }

    const aspect = video.videoWidth / video.videoHeight;
    const small = document.createElement('canvas');
    small.height = GRAY_HEIGHT;
    small.width = Math.round(GRAY_HEIGHT * aspect);
    const smallCtx = small.getContext('2d', { willReadFrequently: true })!;
    const focalGuess = wide ? FOCAL_GUESS_WIDE : FOCAL_GUESS;
    const sliceHeight = sliceHeightFor(video.videoHeight, focalGuess);
    const preview = previewRef.current?.getContext('2d');
    if (preview) preview.clearRect(0, 0, preview.canvas.width, preview.canvas.height);

    const grab = (direction: Direction, heading: number) => {
      // Endireitado também aqui: tombado, girar para o lado pareceria subir ou descer.
      const tilt = Math.max(-0.2, Math.min(0.2, direction.roll));
      smallCtx.setTransform(1, 0, 0, 1, small.width / 2, small.height / 2);
      smallCtx.rotate(tilt);
      smallCtx.drawImage(video, -small.width / 2, -small.height / 2, small.width, small.height);
      const gray = toGray(smallCtx.getImageData(0, 0, small.width, small.height));
      const s = session.current;
      const last = s?.steps.at(-1);
      const change = last ? heading - last.heading : 0;
      // Fatia larga o bastante para emendar com a anterior, mesmo num giro rápido.
      const angle = 2 * Math.max(STEP + 0.8 / DEG, Math.abs(change) * 1.2 + 0.8 / DEG);
      const slice = document.createElement('canvas');
      // Enquanto a lente não foi medida, guarda uma fatia mais larga por segurança.
      const perRadian = pixelsPerRadian(s?.steps ?? [], focalGuess);
      const lens = Math.max((perRadian / GRAY_HEIGHT) * 1.15, (s?.steps.length ?? 0) < 8 ? 0.9 : 0);
      slice.height = sliceHeight;
      slice.width = Math.min(Math.round(sliceHeight * aspect), Math.round(angle * lens * sliceHeight));
      const zoom = sliceHeight / video.videoHeight;
      const ctx = slice.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      // Endireita a foto quando a mão tomba o celular para um lado.
      ctx.translate(slice.width / 2, sliceHeight / 2);
      ctx.rotate(tilt);
      ctx.drawImage(video, (-video.videoWidth * zoom) / 2, -sliceHeight / 2, video.videoWidth * zoom, sliceHeight);
      if (preview) {
        const { width: pw, height: ph } = preview.canvas;
        const pieceWidth = Math.ceil((pw * Math.max(Math.abs(change), STEP)) / (2 * Math.PI)) + 1;
        const x = (Math.abs(heading) / (2 * Math.PI)) * pw;
        preview.drawImage(slice, (s?.sign ?? 1) < 0 ? pw - x - pieceWidth : x, 0, pieceWidth, ph);
      }
      if (!s || !last) {
        session.current = { steps: [{ heading: 0, pitch: direction.pitch, shift: null }], slices: [slice], firstGray: gray, lastGray: gray, heading: 0, raw: direction.heading, sign: 0, focalGuess };
        return;
      }
      const guess = { dx: change * perRadian, dy: -(direction.pitch - last.pitch) * perRadian };
      const shift = Math.abs(change) > 12 / DEG ? null : measureShift(s.lastGray, gray, perRadian, guess, { x: 5 + Math.ceil(Math.abs(guess.dx) * 0.5), y: 4 });
      s.steps.push({ heading, pitch: direction.pitch, shift });
      s.slices.push(slice);
      s.lastGray = gray;
    };

    grab(now, 0);
    setDegrees(0);
    setHint('Gire devagar para a direita, no mesmo lugar.');
    setState('running');
    navigator.vibrate?.(30);

    let speed = 0;
    let previousTime = performance.now();
    let hintUntil = 0;
    const say = (text: string, time: number) => {
      if (time < hintUntil) return;
      hintUntil = time + 700; // não pisca entre avisos
      setHint(text);
    };
    const frame = () => {
      const s = session.current;
      if (!running || !s || !now) return;
      const time = performance.now();
      const change = turn(s.raw, now.heading);
      s.raw = now.heading;
      s.heading += change;
      const elapsed = Math.max(1, time - previousTime) / 1000;
      previousTime = time;
      speed = speed * 0.85 + ((Math.abs(change) * DEG) / elapsed) * 0.15;
      const last = s.steps.at(-1)!;
      if (!s.sign && Math.abs(s.heading) >= STEP) s.sign = Math.sign(s.heading);
      const ahead = (s.heading - last.heading) * s.sign;
      if (s.sign && ahead >= STEP) {
        grab(now, s.heading);
        setDegrees(Math.min(360, Math.round(Math.abs(s.heading) * DEG)));
      }
      const side = s.sign < 0 ? 'esquerda' : 'direita';
      if (speed > TOO_FAST) say('Mais devagar, para a foto não borrar.', time);
      else if (now.pitch * DEG > 10) say('Incline o celular um pouco para baixo.', time);
      else if (now.pitch * DEG < -10) say('Incline o celular um pouco para cima.', time);
      else if (ahead < -3 / DEG) say(`Você voltou. Continue para a ${side}.`, time);
      else say(`Gire devagar para a ${side}, no mesmo lugar.`, time);
      if (Math.abs(s.heading) >= FULL) return void finish();
      next();
    };
    const next = () => {
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(frame);
      else requestAnimationFrame(frame);
    };
    next();
  }, [videoRef, cancel, finish, wide]);

  return { state, degrees, hint, error, canFinish: degrees >= MIN_DEGREES, previewRef, start, finish, cancel };
}
