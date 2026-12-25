export function PhotoPreview({ src, failed }: { src: string; failed: boolean }) {
  return (
    <div className="grid h-40 place-items-center overflow-hidden rounded-2xl bg-noite text-white">
      {src ? <img src={src} alt="Foto do cômodo" className="size-full object-cover" /> : !failed && <span role="status">Preparando a foto…</span>}
    </div>
  );
}
