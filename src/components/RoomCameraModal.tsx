import { Camera, ImageUp, Smartphone, SwitchCamera, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useCameraCapture } from '../hooks/useCameraCapture';

interface Props {
  onPhoto: (photo: Blob) => void;
  onClose: () => void;
}

/** Tela de captura: câmera ao vivo com grade 3x3, câmera do aparelho ou galeria. */
export function RoomCameraModal({ onPhoto, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const { videoRef, status, error, facing, canSwitch, capture, switchCamera, retry } = useCameraCapture(true);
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
      navigator.vibrate?.(30);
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
          {status === 'ready' && (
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
          <button type="button" className="flutua absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3" onClick={onClose} aria-label="Fechar câmera">
            <X className="size-5" aria-hidden />
          </button>
          {captureError && <p role="alert" className="absolute inset-x-4 bottom-4 rounded-xl bg-perigo p-3 text-center text-sm">{captureError}</p>}
        </div>

        <div className="shrink-0 bg-noite px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto grid max-w-sm grid-cols-3 items-center">
            <span />
            <button
              type="button"
              onClick={shoot}
              disabled={status !== 'ready' || capturing}
              aria-label="Tirar foto"
              className="mx-auto grid size-18 place-items-center rounded-full border-4 border-white bg-luz text-noite"
            >
              <Camera className="size-7" aria-hidden />
            </button>
            {canSwitch && (
              <button type="button" className="mx-auto grid size-12 place-items-center rounded-full bg-white/15" onClick={switchCamera} aria-label="Trocar câmera">
                <SwitchCamera className="size-6" aria-hidden />
              </button>
            )}
          </div>
          <div className="mx-auto mt-4 grid max-w-sm grid-cols-2 gap-2">
            <button type="button" className="btn bg-white/12 px-2 text-sm" onClick={() => nativeRef.current?.click()}>
              <Smartphone className="size-5" aria-hidden /> Câmera do celular
            </button>
            <button type="button" className="btn bg-white/12 px-2 text-sm" onClick={() => galleryRef.current?.click()}>
              <ImageUp className="size-5" aria-hidden /> Galeria
            </button>
          </div>
          <p className="mx-auto mt-3 max-w-sm text-center text-sm text-white/75">
            Para ver o cômodo inteiro, faça a foto no modo Panorama ou num app 360° e escolha em Galeria.
          </p>
          <input ref={nativeRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
          <input ref={galleryRef} type="file" accept="image/*" hidden onChange={pick} />
        </div>
      </div>
    </dialog>
  );
}
