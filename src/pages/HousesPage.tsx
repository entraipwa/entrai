import { DoorOpen, LogOut, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ErrorText } from '../components/Feedback';
import { Sheet } from '../components/Sheet';
import { useAuth } from '../hooks/useAuth';
import { createHouse, errorMessage, listHouses } from '../lib/api';
import { forgetEverything, recall, remember } from '../lib/offline';
import { supabase } from '../lib/supabase';
import type { HouseSummary } from '../types';

export function HousesPage() {
  const { userId } = useAuth();
  const navigate = useNavigate();
  const [houses, setHouses] = useState<HouseSummary[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const key = `imoveis:${userId}`;
    listHouses(userId!)
      .then((list) => {
        if (cancelled) return;
        remember(key, list);
        setHouses(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setHouses(recall<HouseSummary[]>(key));
        setError(errorMessage(err));
      });
    return () => { cancelled = true; };
  }, [userId]);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setFormError('');
    try {
      navigate(`/imovel/${await createHouse(title)}`);
    } catch (err) {
      setFormError(errorMessage(err));
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut({ scope: 'local' });
    await forgetEverything();
  }

  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2.5 text-lg font-extrabold">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-9 rounded-lg" /> EntraAí
        </span>
        <button type="button" className="btn px-3 hover:bg-linha/60" onClick={signOut}><LogOut className="size-5" aria-hidden /> Sair</button>
      </header>
      <main>
        <h1 className="mt-6 mb-5 text-3xl font-extrabold tracking-tight">Meus imóveis</h1>
        <ErrorText>{error}</ErrorText>
        {!houses && !error && <p role="status" className="text-musgo">Carregando…</p>}
        {houses?.length === 0 && (
          <div className="rounded-3xl bg-noite p-8 text-white">
            <DoorOpen className="size-10 text-luz" aria-hidden />
            <h2 className="mt-4 text-xl font-bold">Comece pelo primeiro imóvel</h2>
            <p className="mt-2 max-w-md text-white/85">Dê um nome a ele, fotografe cada cômodo e ligue as portas. Depois é só enviar o link do tour.</p>
          </div>
        )}
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {houses?.map((h) => (
            <li key={h.id}>
              <Link to={`/imovel/${h.id}`} className="block overflow-hidden rounded-3xl border border-linha bg-white transition-shadow hover:shadow-lg">
                <span className="grid h-44 place-items-center bg-noite-2 text-luz">
                  {h.coverSrc ? <img src={h.coverSrc} alt="" crossOrigin="anonymous" className="h-44 w-full object-cover" /> : <DoorOpen className="size-10" aria-hidden />}
                </span>
                <span className="block p-4">
                  <span className="block truncate text-lg font-bold">{h.title}</span>
                  <span className="text-sm text-musgo">{h.roomCount === 0 ? 'Nenhum cômodo ainda' : h.roomCount === 1 ? '1 cômodo' : `${h.roomCount} cômodos`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <div className="fixed inset-x-0 bottom-0 bg-linear-to-t from-cal to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
        <button type="button" className="btn-luz w-full max-w-sm shadow-lg" onClick={() => setCreating(true)}><Plus className="size-5" aria-hidden /> Novo imóvel</button>
      </div>
      {creating && (
        <Sheet title="Novo imóvel" onClose={() => setCreating(false)} busy={busy}>
          <form className="space-y-4" onSubmit={create}>
            <div>
              <label className="rotulo" htmlFor="titulo">Nome do imóvel</label>
              <input id="titulo" className="campo" required maxLength={120} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Apartamento da Asa Norte" />
            </div>
            <ErrorText>{formError}</ErrorText>
            <button type="submit" className="btn-luz w-full" disabled={busy}>{busy ? 'Criando…' : 'Criar imóvel'}</button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
