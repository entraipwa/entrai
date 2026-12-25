import { ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { BrandCard } from '../components/BrandCard';
import { ConfirmButton } from '../components/ConfirmButton';
import { ErrorText } from '../components/Feedback';
import { MenuPage } from '../components/Menu';
import { useAuth } from '../hooks/useAuth';
import { deleteBrand, errorMessage, loadBrand, saveBrand } from '../lib/api';
import { brandDisc } from '../lib/floorLogo';
import { recall } from '../lib/offline';
import type { Brand } from '../types';

/** Imagem escolhida agora: undefined = como estava; null = tirar. */
type Picked = { blob: Blob; src: string } | null | undefined;

function ImageField({ label, hint, src, onPick, disabled }: { label: string; hint: string; src: string | null; onPick: (picked: Picked) => void; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  function change(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onPick({ blob: file, src: URL.createObjectURL(file) });
  }
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-linha bg-white p-3">
      <span className="grid size-18 shrink-0 place-items-center overflow-hidden rounded-xl bg-cal text-musgo">
        {src ? <img src={src} alt="" className="size-full object-contain" /> : <ImagePlus className="size-7" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{label}</p>
        <p className="text-sm text-musgo">{hint}</p>
        <div className="-mb-1 flex gap-4 text-sm font-semibold [&>button]:min-h-11 [&>button]:underline [&>button]:underline-offset-4">
          <button type="button" disabled={disabled} aria-label={`${src ? 'Trocar' : 'Escolher'}: ${label}`} onClick={() => input.current?.click()}>{src ? 'Trocar' : 'Escolher'}</button>
          {src && <button type="button" disabled={disabled} aria-label={`Tirar: ${label}`} onClick={() => onPick(null)}>Tirar</button>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" hidden aria-label={label} onChange={change} />
    </div>
  );
}

/** Como a marca fica no chão da foto. */
function FloorPreview({ name, photoSrc, logoSrc }: { name: string; photoSrc: string | null; logoSrc: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    // Espera a pessoa parar de digitar.
    const timer = setTimeout(() => {
      void brandDisc({ name, photoSrc, logoSrc }).then((disc) => {
        const ctx = canvas.current?.getContext('2d');
        if (cancelled || !ctx) return;
        ctx.clearRect(0, 0, 400, 400);
        ctx.drawImage(disc, 0, 0, 400, 400);
      });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [name, photoSrc, logoSrc]);
  return <canvas ref={canvas} width={400} height={400} role="img" aria-label="Prévia da marca no chão" className="mx-auto size-44" />;
}

export function BrandPage() {
  const { userId, profile } = useAuth();
  const [saved, setSaved] = useState<Brand | null>(() => recall<Brand>('marca'));
  const [name, setName] = useState(saved?.name ?? profile?.name ?? '');
  const [tagline, setTagline] = useState(saved?.tagline ?? '');
  const [onFloor, setOnFloor] = useState(saved?.onFloor ?? true);
  const [photo, setPhoto] = useState<Picked>();
  const [logo, setLogo] = useState<Picked>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const touched = useRef(false);

  function show(brand: Brand | null) {
    setSaved(brand);
    setPhoto(undefined);
    setLogo(undefined);
    setName(brand?.name ?? profile?.name ?? '');
    setTagline(brand?.tagline ?? '');
    setOnFloor(brand?.onFloor ?? true);
  }

  useEffect(() => {
    let cancelled = false;
    // O que a pessoa já começou a mudar vale mais que a resposta do servidor.
    loadBrand(userId!).then((brand) => !cancelled && !touched.current && show(brand)).catch((err) => !cancelled && setError(errorMessage(err)));
    return () => { cancelled = true; };
  }, [userId]);

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    touched.current = true;
    setMessage('');
    set(value);
  };

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      show(await loadBrand(userId!));
      touched.current = false;
      setMessage(done);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  function save(e: FormEvent) {
    e.preventDefault();
    void run(() => saveBrand(userId!, { name, tagline, onFloor, photo: photo && photo.blob, logo: logo && logo.blob }), 'Sua marca já aparece em todos os seus links.');
  }

  const photoSrc = photo === undefined ? (saved?.photoSrc ?? null) : (photo?.src ?? null);
  const logoSrc = logo === undefined ? (saved?.logoSrc ?? null) : (logo?.src ?? null);
  const shownName = name.trim() || 'Seu nome';

  return (
    <MenuPage title="Sua marca">
      <form className="space-y-4" onSubmit={save}>
        <p>Aparece para quem abre o link de qualquer imóvel seu, inclusive os que você já enviou.</p>
        <div className="space-y-4 rounded-[1.75rem] bg-linear-135 from-noite-2 to-noite p-4 text-white">
          <p className="text-sm font-semibold text-white/85">Como o cliente vê</p>
          <BrandCard brand={{ name: shownName, tagline: tagline.trim(), photoSrc, logoSrc, onFloor }} />
          {onFloor && <FloorPreview name={shownName} photoSrc={photoSrc} logoSrc={logoSrc} />}
        </div>
        <div>
          <label className="rotulo" htmlFor="marca-nome">Nome</label>
          <input id="marca-nome" className="campo" required maxLength={80} placeholder="Seu nome ou o da imobiliária" value={name} onChange={(e) => edit(setName)(e.target.value)} />
        </div>
        <div>
          <label className="rotulo" htmlFor="marca-frase">Frase curta (opcional)</label>
          <input id="marca-frase" className="campo" maxLength={120} placeholder="Ex.: Corretora, CRECI 12345" value={tagline} onChange={(e) => edit(setTagline)(e.target.value)} />
        </div>
        <ImageField label="Sua foto" hint="Um retrato, com o rosto no meio." src={photoSrc} onPick={edit(setPhoto)} disabled={busy} />
        <ImageField label="Sua logo" hint="De preferência em PNG, sem fundo." src={logoSrc} onPick={edit(setLogo)} disabled={busy} />
        <label className="flex min-h-12 items-start gap-3">
          <input type="checkbox" className="mt-1 size-5 accent-noite" checked={onFloor} onChange={(e) => edit(setOnFloor)(e.target.checked)} />
          <span>
            <span className="font-semibold">Mostrar no chão das fotos 360°</span>
            <span className="block text-sm text-musgo">Vale também para as fotos que você já tirou. Usa a logo ou, sem ela, sua foto e nome.</span>
          </span>
        </label>
        <ErrorText>{error}</ErrorText>
        {message && <p role="status" className="rounded-xl bg-luz/30 px-4 py-3 text-sm font-medium">{message}</p>}
        <button type="submit" className="btn-luz w-full" disabled={busy || !name.trim()}>{busy ? 'Salvando…' : 'Salvar marca'}</button>
        {saved && <ConfirmButton label="Tirar minha marca" question="Seus links voltam a mostrar só o imóvel." confirmLabel="Tirar" disabled={busy} onConfirm={() => void run(() => deleteBrand(userId!), 'Marca retirada dos seus links.')} />}
      </form>
    </MenuPage>
  );
}
