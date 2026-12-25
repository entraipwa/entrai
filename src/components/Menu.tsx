import { ArrowLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router';

/** Página simples com título fixo no alto e seta de voltar. */
export function MenuPage({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate();
  useEffect(() => {
    // Com chaves: no Chrome novo, scrollTo devolve algo, e o React o tomaria por limpeza.
    window.scrollTo(0, 0);
  }, []);
  // Aberta direto pelo endereço, não há para onde voltar: vai para o início.
  const back = () => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate('/', { replace: true }));
  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-cal/90 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md">
        <button type="button" className="grid size-11 place-items-center rounded-xl hover:bg-linha/60" onClick={back} aria-label="Voltar"><ArrowLeft className="size-5" aria-hidden /></button>
        <h1 className="text-xl font-extrabold tracking-tight">{title}</h1>
      </header>
      <main className="px-4">{children}</main>
    </div>
  );
}

/** Cartão colorido com círculos ao fundo. */
export function HeroCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`relative overflow-hidden rounded-[1.75rem] bg-linear-135 from-noite-2 via-noite to-noite p-5 text-white shadow-xl shadow-noite/25 ${className}`}>
      <span aria-hidden className="absolute -top-16 -right-12 size-44 rounded-full bg-ciano/20" />
      <span aria-hidden className="absolute right-5 -bottom-14 size-24 rounded-full bg-luz/15" />
      <div className="relative">{children}</div>
    </section>
  );
}

export function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mt-7 mb-2 px-2 text-sm font-bold text-musgo">{title}</h2>
      <div className="divide-y divide-linha/70 overflow-hidden rounded-3xl border border-linha/70 bg-white shadow-sm">{children}</div>
    </section>
  );
}

function RowBody({ icon: Icon, label, detail, danger }: { icon: LucideIcon; label: string; detail?: ReactNode; danger?: boolean }) {
  return (
    <>
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${danger ? 'bg-perigo/10 text-perigo' : 'bg-ciano/20 text-noite-2'}`}><Icon className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${danger ? 'text-perigo' : ''}`}>{label}</span>
        {detail && <span className="block text-sm text-musgo">{detail}</span>}
      </span>
    </>
  );
}

interface RowProps { icon: LucideIcon; label: string; detail?: ReactNode; danger?: boolean }

export function MenuRow({ value, onClick, disabled, ...body }: RowProps & { value?: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex min-h-16 w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-cal/60 active:bg-cal">
      <RowBody {...body} />
      {value !== undefined ? <span className="shrink-0 text-sm font-semibold text-musgo tabular-nums">{value}</span> : !body.danger && <ChevronRight className="size-5 shrink-0 text-musgo" aria-hidden />}
    </button>
  );
}

export function MenuSwitch({ checked, onChange, ...body }: RowProps & { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-16 cursor-pointer items-center gap-3.5 px-4 py-3">
      <RowBody {...body} />
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative h-7.5 w-13 shrink-0 rounded-full bg-linha transition-colors peer-checked:bg-noite-2 peer-focus-visible:outline-3 peer-focus-visible:outline-luz after:absolute after:top-0.75 after:left-0.75 after:size-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5.5" />
    </label>
  );
}

/** Foto da conta ou a inicial do nome. */
export function Avatar({ name, src, className = 'size-16 text-2xl' }: { name: string; src?: string; className?: string }) {
  return (
    <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-luz font-extrabold text-noite ${className}`}>
      {(name.trim()[0] ?? '?').toUpperCase()}
      {src && <img key={src} src={src} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" onError={(e) => (e.currentTarget.hidden = true)} />}
    </span>
  );
}
