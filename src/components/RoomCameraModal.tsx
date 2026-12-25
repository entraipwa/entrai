import { Camera, Check, ImageUp, Rotate3d, Smartphone, SwitchCamera, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useCameraCapture } from '../hooks/useCameraCapture';
import { useSweep } from '../hooks/useSweep';
import { vibrate } from '../lib/settings';

interface Props {
  onPhoto: (photo: Blob) => void;
  onClose: () => void;
  /** Recado antes de começar a foto. */
  tip?: string;
}

type Mode = 'sweep' | 'full' | 'photo';
/** Girar para fotografar só faz sentido num celular ou tablet. */
const startMode = (): Mode => (window.matchMedia('(pointer: coarse)').matches ? 'sweep' : 'photo');

/** Tela de captura: panorâmica girando o celular, foto comum com grade 3x3, câmera do aparelho ou galeria. */
export function RoomCameraModal({ onPhoto, onClose, tip }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>(startMode);
  const [wantsWide, setWantsWide] = useState(true);
  const { videoRef, status, error, facing, hasWide, isWide, canSwitch, capture, switchCamera, retry } = useCameraCapture(true, mode === 'full' || (wantsWide && mode === 'sweep'));
  const sweep = useSweep(videoRef, onPhoto, isWide, mode === 'full');
  const turning = mode !== 'photo';
  const modes: [Mode, string][] = [['sweep', 'Panorâmica'], ...(hasWide ? [['full', '360°'] as [Mode, string]] : []), ['photo', 'Foto comum']];
  const sweeping = sweep.state !== 'idle';
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState('');
  const [frame, setFrame] = useState({ width: 3, height: 4 });

  useEffect(() => {
    const dialog = dialogRef.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  async function shoot() {
    setCapturing(true);
    setCaptureError('');
    try {
      const photo = await capture();
      vibrate(30);
      onPhoto(photo);
    } catch (err) {
      setCaptureError((err as Error).message);
      setCapturing(false);
    }
  }

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (file) onPhoto(file);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Fotografar cômodo"
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white"
      onCancel={(e) => {
        if (e.target !== dialogRef.current) return;
        e.preventDefault();
        onClose();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            // Também dispara quando o celular gira.
            onResize={(e) => setFrame({ width: e.currentTarget.videoWidth || 3, height: e.currentTarget.videoHeight || 4 })}
            className={`size-full object-contain ${facing === 'user' ? '-scale-x-100' : ''} ${status === 'ready' ? '' : 'invisible'}`}
          />
          {status === 'ready' && mode === 'photo' && (
            // Mesmo encaixe do vídeo (object-contain): a grade fica sobre a foto, não sobre a tela.
            <svg aria-hidden viewBox={`0 0 ${frame.width} ${frame.height}`} className="pointer-events-none absolute inset-0 size-full" stroke="white" strokeOpacity={0.5}>
              {[1 / 3, 2 / 3].map((t) => (
                <g key={t}>
                  <line x1={frame.width * t} x2={frame.width * t} y1={0} y2={frame.height} vectorEffect="non-scaling-stroke" />
                  <line y1={frame.height * t} y2={frame.height * t} x1={0} x2={frame.width} vectorEffect="non-scaling-stroke" />
                </g>
              ))}
            </svg>
          )}
          {status !== 'ready' && (
            <div className="absolute inset-0 grid place-items-center p-8 text-center">
              {status === 'starting' ? (
                <p role="status">Abrindo a câmera…</p>
              ) : (
                <div className="max-w-xs">
                  <p role="alert">{error}</p>
                  <button type="button" className="mt-4 min-h-11 font-semibold text-luz underline underline-offset-4" onClick={retry}>Tentar de novo</button>
                </div>
              )}
            </div>
          )}
          {turning && status === 'ready' && (
            <>
              {sweep.state === 'running' && (
                <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" stroke="white" strokeOpacity={0.7} strokeDasharray="6 6">
                  <line x1={0} x2={100} y1={50} y2={50} vectorEffect="non-scaling-stroke" />
                </svg>
              )}
              {sweep.state === 'aiming' && sweep.target && (
                // Mesmo encaixe do vídeo. Unidade: alturas do vídeo, a partir do centro.
                <svg aria-hidden viewBox={`${-frame.width / frame.height / 2} -0.5 ${frame.width / frame.height} 1`} className="pointer-events-none absolute inset-0 size-full">
                  <circle r={0.06} fill="none" stroke="white" strokeWidth={0.006} />
                  {sweep.target.visible && <circle cx={sweep.target.x} cy={sweep.target.y} r={0.042} className={sweep.target.near ? 'fill-ciano' : 'fill-luz'} fillOpacity={0.9} />}
                </svg>
              )}
              <div className={`absolute inset-x-3 bottom-3 rounded-2xl bg-noite/85 p-3 ${sweeping ? '' : 'hidden'}`}>
                <p role="status" className="text-center font-semibold">{sweep.state === 'composing' ? 'Montando a foto…' : sweep.hint}</p>
                <canvas ref={sweep.previewRef} width={720} height={96} className={`mt-2 h-12 w-full rounded-lg bg-white/10 ${sweep.state === 'aiming' ? 'hidden' : ''}`} aria-hidden />
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full rounded-full bg-luz" style={{ width: `${(sweep.state === 'aiming' && sweep.target ? sweep.target.index / sweep.target.total : sweep.degrees / 360) * 100}%` }} />
                </div>
                <p className="mt-1 text-center text-sm text-white/80 tabular-nums">{sweep.state === 'aiming' ? (sweep.target ? `${sweep.target.up ? 'Teto' : 'Chão'}: foto ${sweep.target.index + 1} de ${sweep.target.total}` : 'Agora o teto e o chão') : `${sweep.degrees}° de 360°`}</p>
              </div>
            </>
          )}
          <button type="button" className="flutua absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3" onClick={onClose} aria-label="Fechar câmera">
            <X className="size-5" aria-hidden />
          </button>
          {tip && !sweeping && status === 'ready' && !captureError && !sweep.error && <p role="status" className="absolute inset-x-4 bottom-4 rounded-xl bg-luz p-3 text-center text-sm font-semibold text-noite">{tip}</p>}
          {!sweeping && (captureError || sweep.error) && <p role="alert" className="absolute inset-x-4 bottom-4 rounded-xl bg-perigo p-3 text-center text-sm">{captureError || sweep.error}</p>}
        </div>

        <div className="shrink-0 bg-noite px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div role="group" aria-label="Tipo de foto" className="mx-auto mb-4 grid max-w-sm auto-cols-fr grid-flow-col gap-1 rounded-xl bg-white/12 p-1">
            {modes.map(([key, label]) => (
              <button
                key={key} type="button" aria-pressed={mode === key} disabled={sweeping}
                className="min-h-11 rounded-lg text-sm font-semibold aria-pressed:bg-white aria-pressed:text-noite"
                onClick={() => {
                  setMode(key);
                  setCaptureError('');
                  if (key !== 'photo' && facing === 'user') switchCamera();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mx-auto grid max-w-sm grid-cols-3 items-center">
            {sweep.state === 'running' || sweep.state === 'aiming' ? <button type="button" className="min-h-11 text-sm font-semibold underline underline-offset-4" onClick={sweep.cancel}>Recomeçar</button> : <span />}
            {turning && (
              <button
                type="button"
                onClick={sweeping ? sweep.finish : sweep.start}
                disabled={status !== 'ready' || sweep.state === 'composing' || (sweep.state === 'running' && !sweep.canFinish)}
                aria-label={sweep.state === 'aiming' ? 'Salvar só a volta' : sweeping ? 'Concluir panorâmica' : mode === 'full' ? 'Começar 360°' : 'Começar panorâmica'}
                className="mx-auto grid size-18 place-items-center rounded-full border-4 border-white bg-luz text-noite disabled:opacity-50"
              >
                {sweeping ? <Check className="size-8" aria-hidden /> : <Rotate3d className="size-8" aria-hidden />}
              </button>
            )}
            {mode === 'photo' &&
            <button
              type="button"
              onClick={shoot}
              disabled={status !== 'ready' || capturing}
              aria-label="Tirar foto"
              className="mx-auto grid size-18 place-items-center rounded-full border-4 border-white bg-luz text-noite"
            >
              <Camera className="size-7" aria-hidden />
            </button>}
            {mode === 'sweep' && hasWide && !sweeping && (
              <div role="group" aria-label="Lente" className="mx-auto flex rounded-full bg-white/12 p-1">
                {([[true, '0,5x'], [false, '1x']] as const).map(([wide, label]) => (
                  <button key={label} type="button" aria-pressed={wantsWide === wide} onClick={() => setWantsWide(wide)} className="min-h-11 min-w-11 rounded-full text-sm font-semibold aria-pressed:bg-white aria-pressed:text-noite">{label}</button>
                ))}
              </div>
            )}
            {canSwitch && mode === 'photo' && (
              <button type="button" className="mx-auto grid size-12 place-items-center rounded-full bg-white/15" onClick={switchCamera} aria-label="Trocar câmera">
                <SwitchCamera className="size-6" aria-hidden />
              </button>
            )}
          </div>
          <div className={`mx-auto mt-4 grid max-w-sm grid-cols-2 gap-2 ${sweeping ? 'invisible' : ''}`}>
            <button type="button" className="btn bg-white/12 px-2 text-sm" onClick={() => nativeRef.current?.click()}>
              <Smartphone className="size-5" aria-hidden /> Câmera do celular
            </button>
            <button type="button" className="btn bg-white/12 px-2 text-sm" onClick={() => galleryRef.current?.click()}>
              <ImageUp className="size-5" aria-hidden /> Galeria
            </button>
          </div>
          <p className="mx-auto mt-3 max-w-sm text-center text-sm text-white/75">
            {mode === 'photo'
              ? 'Mostra só a parte do cômodo à sua frente.'
              : sweep.state === 'aiming'
                ? 'Mantenha o celular no mesmo lugar e só mude a inclinação. O botão ✓ salva só a volta, sem teto e chão.'
              : sweep.state === 'running'
                ? mode === 'full' ? 'Primeiro a volta completa. Depois, o teto e o chão.' : 'Ao completar a volta, a foto fica pronta sozinha. Dá para parar antes, a partir de 60°.'
              : mode === 'full'
                ? 'Uma volta com o celular em pé e depois as fotos do teto e do chão, seguindo as bolinhas.'
                : `Fique no meio do cômodo com o celular em pé, toque no botão e gire o corpo devagar.${hasWide ? ' A lente 0,5x mostra mais chão e teto.' : ''}`}
          </p>
          <input ref={nativeRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
          <input ref={galleryRef} type="file" accept="image/*" hidden onChange={pick} />
        </div>
      </div>
    </dialog>
  );
}
