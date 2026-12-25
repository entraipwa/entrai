import { CircleHelp, CloudUpload, DoorOpen, ImagePlus, Plus, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ErrorText } from '../components/Feedback';
import { Avatar, HeroCard } from '../components/Menu';
import { Sheet } from '../components/Sheet';
import { useAuth } from '../hooks/useAuth';
import { useOnSent, usePending } from '../hooks/useQueue';
import { createHouse, errorMessage, isNetworkError, listHouses, loadTour } from '../lib/api';
import { APP_NAME, LOGO } from '../lib/brand';
import { START } from '../lib/help';
import { recall, remember } from '../lib/offline';
import { discard, enqueue } from '../lib/queue';
import type { HouseSummary } from '../types';

export function HousesPage() {
  const { userId, profile } = useAuth();
  const navigate = useNavigate();
  const pending = usePending(userId);
  const [houses, setHouses] = useState<HouseSummary[] | null>(() => recall<HouseSummary[]>(`imoveis:${userId}`));
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(() => {
    const key = `imoveis:${userId}`;
    listHouses(userId!)
      .then((list) => {
        remember(key, list);
        setHouses(list);
        setError('');
      })
      .catch((err) => {
        setHouses((current) => current ?? recall<HouseSummary[]>(key));
        setError(errorMessage(err));
      });
  }, [userId]);
  useEffect(load, [load]);
  useOnSent(load);

  // Deixa os imóveis prontos no aparelho, para abrirem na hora.
  useEffect(() => {
    if (!houses || !navigator.onLine) return;
    let stopped = false;
    const timer = setTimeout(async () => {
      for (const { id } of houses.slice(0, 6)) {
        const key = `tour:${userId}:${id}`;
        if (stopped) return;
        if (recall(key)) continue;
        await loadTour(id, userId!).then((tour) => !stopped && remember(key, tour)).catch(() => {});
      }
    }, 600);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [houses, userId]);

  const waitingRooms = pending.filter((p) => p.kind === 'room');
  const refused = pending.filter((p) => p.error);
  const list: HouseSummary[] = [
    ...pending
      .flatMap((p) => (p.kind === 'house' && !houses?.some((h) => h.id === p.id) ? [{ id: p.id, title: p.title, shared: false, roomCount: 0, coverSrc: null }] : []))
      .reverse(),
    ...(houses ?? []),
  ].map((h) => ({ ...h, roomCount: h.roomCount + waitingRooms.filter((p) => p.room.houseId === h.id).length }));

  const roomTotal = list.reduce((sum, h) => sum + h.roomCount, 0);
  const shownName = profile?.name || profile?.email.split('@')[0] || 'boas-vindas';

  async function create(e: FormEvent) {
    e.preventDefault();
    const name = title.trim();
    if (!name || !userId) return;
    setBusy(true);
    setFormError('');
    const id = crypto.randomUUID();
    try {
      try {
        await createHouse(id, name);
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueue({ kind: 'house', id, userId, createdAt: Date.now(), title: name });
      }
      navigate(`/imovel/${id}`);
    } catch (err) {
      setFormError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2.5 text-lg font-extrabold">
          <img src={LOGO} alt="" className="size-10" /> {APP_NAME}
        </span>
        <div className="flex items-center gap-1">
          <Link to="/ajuda" className="grid size-12 place-items-center rounded-full hover:bg-linha/60" aria-label="Ajuda"><CircleHelp className="size-6" aria-hidden /></Link>
          <Link to="/ajustes" className="grid size-12 place-items-center rounded-full hover:bg-linha/60" aria-label="Ajustes"><Avatar name={shownName} src={profile?.avatar} className="size-10 text-base" /></Link>
        </div>
      </header>
      <main>
        <HeroCard className="mt-4 mb-5">
          <p className="font-semibold text-white/85">Olá, {shownName.split(' ')[0]}</p>
          <h1 className="text-3xl font-extrabold tracking-tight">Meus imóveis</h1>
          {list.length > 0 && <p className="mt-1.5 text-sm text-white/85">{list.length === 1 ? '1 imóvel' : `${list.length} imóveis`}, {roomTotal === 1 ? '1 cômodo' : `${roomTotal} cômodos`}</p>}
        </HeroCard>
        {pending.length > 0 && (
          <div role="status" className="mb-4 flex items-start gap-3 rounded-2xl bg-luz/30 p-4">
            <CloudUpload className="size-6 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">
                {waitingRooms.length === 0 ? 'Imóvel esperando para ser enviado' : waitingRooms.length === 1 ? '1 foto esperando para subir' : `${waitingRooms.length} fotos esperando para subir`}
              </p>
              <p className="text-sm">Está tudo guardado neste aparelho e sobe sozinho quando houver internet.</p>
              {refused.map((p) => (
                <p key={p.id} className="mt-2 text-sm text-perigo">
                  {p.kind === 'house' ? p.title : p.room.name}: {p.error}{' '}
                  <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => void discard(p.id)}>Descartar</button>
                </p>
              ))}
            </div>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        {!houses && !error && navigator.onLine && <p role="status" className="text-musgo">Carregando…</p>}
        {houses?.length === 0 && list.length === 0 && (
          <section className="rounded-3xl border border-linha/70 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-extrabold">Monte seu primeiro tour</h2>
            <ol className="mt-4 space-y-4">
              {START.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-center gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ciano/20 text-noite-2"><Icon className="size-5" aria-hidden /></span>
                  <span><span className="block font-bold">{title}</span><span className="block text-sm text-musgo">{text}</span></span>
                </li>
              ))}
            </ol>
          </section>
        )}
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((h) => (
            <li key={h.id}>
              <Link to={`/imovel/${h.id}`} className="group relative block h-56 overflow-hidden rounded-[1.75rem] bg-linear-135 from-noite-2 to-noite text-white shadow-lg shadow-noite/15 transition-transform active:scale-[0.98]">
                {h.coverSrc
                  ? <img src={h.coverSrc} alt="" crossOrigin="anonymous" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  : <span className="grid h-40 place-items-center text-luz">{h.roomCount === 0 ? <ImagePlus className="size-12" aria-hidden /> : <DoorOpen className="size-12" aria-hidden />}</span>}
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-noite via-noite/75 to-transparent px-5 pt-14 pb-4">
                  <span className="block truncate text-xl font-extrabold">{h.title}</span>
                  <span className="flex items-center gap-1.5 text-sm text-white/90">
                    {h.shared && <><Users className="size-4" aria-hidden /> Equipe, </>}
                    {h.roomCount === 0 ? 'toque para fotografar' : h.roomCount === 1 ? '1 cômodo' : `${h.roomCount} cômodos`}
                  </span>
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
