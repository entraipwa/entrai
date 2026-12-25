import { MessageCircle } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { BrandCard } from '../components/BrandCard';
import { ErrorText, FullScreenMessage, Loading } from '../components/Feedback';
import { TourScreen } from '../components/TourScreen';
import { useTour } from '../hooks/useTour';
import { loadSharedTour, registerView } from '../lib/api';
import { APP_NAME } from '../lib/brand';
import { formatPrice, hasSheet, houseFacts, PURPOSES, whatsappLink } from '../lib/house';
import { shareUrl } from '../lib/supabase';

const session = {
  get: (key: string) => {
    try { return sessionStorage.getItem(key) ?? ''; } catch { return ''; }
  },
  set: (key: string, value: string) => {
    try { sessionStorage.setItem(key, value); } catch { /* segue sem guardar */ }
  },
};

/** Link público: ficha do imóvel e o tour, sem nada de edição. */
export default function SharedTourPage() {
  const token = useParams().shareToken!;
  const passwordKey = `entraai:senha:${token}`;
  const password = useRef(session.get(passwordKey));
  const { tour, error, offline, needsPassword, reload } = useTour(`publico:${token}`, () => loadSharedTour(token, password.current));
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const house = tour?.house;
  const title = house?.title;
  const inside = Boolean(house && (started || !(hasSheet(house) || tour?.brand)));
  const roomId = inside ? (tour!.rooms.find((r) => r.id === currentId) ?? tour!.rooms[0])?.id : undefined;

  useEffect(() => {
    if (!title) return;
    document.title = `${title} | ${APP_NAME}`;
    return () => { document.title = APP_NAME; };
  }, [title]);

  // Conta cada cômodo uma vez por visita.
  useEffect(() => {
    if (!roomId || !navigator.onLine) return;
    const key = `entraai:visita:${token}`;
    const seen = session.get(key).split(',').filter(Boolean);
    if (seen.includes(roomId)) return;
    session.set(key, [...seen, roomId].join(','));
    registerView(token, roomId, seen.length === 0);
  }, [token, roomId]);

  async function unlock(e: FormEvent) {
    e.preventDefault();
    password.current = typed;
    setBusy(true);
    await reload();
    session.set(passwordKey, typed);
    setTried(true);
    setBusy(false);
  }

  if (needsPassword) {
    return (
      <main className="grid min-h-dvh place-items-center bg-noite p-6 text-white">
        <form className="w-full max-w-sm space-y-4" onSubmit={unlock}>
          <h1 className="text-2xl font-bold">Este tour tem senha</h1>
          <div>
            <label className="rotulo" htmlFor="tour-senha">Senha</label>
            <input id="tour-senha" type="password" className="campo" required autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
          {tried && <div className="rounded-xl bg-white"><ErrorText>{error}</ErrorText></div>}
          <button type="submit" className="btn-luz w-full" disabled={busy}>{busy ? 'Abrindo…' : 'Entrar'}</button>
        </form>
      </main>
    );
  }
  if (error) {
    return (
      <FullScreenMessage title="Tour indisponível" action={<button type="button" className="btn-luz" onClick={() => void reload()}>Tentar de novo</button>}>
        {error} O link pode ter vencido ou sido desligado por quem o criou.
      </FullScreenMessage>
    );
  }
  if (!tour || !house) return <Loading label="Abrindo o tour" />;
  if (!tour.rooms.length) return <FullScreenMessage title={house.title}>Este imóvel ainda não tem cômodos.</FullScreenMessage>;

  const contactUrl = house.whatsapp ? whatsappLink(house.whatsapp, house.title, shareUrl(token)) : undefined;
  if (inside) return <TourScreen tour={tour} currentId={currentId} onCurrentChange={setCurrentId} offline={offline} onRefresh={reload} contactUrl={contactUrl} />;

  const facts = houseFacts(house);
  return (
    <main className="flex min-h-dvh flex-col bg-noite text-white">
      <div className="relative h-[42dvh] shrink-0">
        <img src={tour.rooms[0].thumbnailSrc} alt="" crossOrigin="anonymous" className="size-full object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-noite to-transparent" />
      </div>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div>
          {(house.purpose || house.neighborhood) && <p className="text-white/80">{[house.purpose && PURPOSES[house.purpose], house.neighborhood].filter(Boolean).join(', ')}</p>}
          <h1 className="text-3xl leading-tight font-extrabold">{house.title}</h1>
          {house.price !== null && <p className="mt-1 text-2xl font-bold text-luz">{formatPrice(house)}</p>}
        </div>
        {facts.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {facts.map((f) => <li key={f} className="rounded-xl bg-noite-2 px-3 py-2 font-semibold">{f}</li>)}
          </ul>
        )}
        {house.description && <p className="whitespace-pre-line text-white/90">{house.description}</p>}
        <div className="mt-auto grid gap-3 pt-4">
          {tour.brand && <BrandCard brand={tour.brand} />}
          <button type="button" className="btn-luz" onClick={() => setStarted(true)}>Entrar no imóvel</button>
          {contactUrl && <a className="btn border border-white/40" href={contactUrl} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-5" aria-hidden /> Falar no WhatsApp</a>}
        </div>
      </div>
    </main>
  );
}
