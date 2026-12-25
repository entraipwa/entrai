import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { FullScreenMessage, Loading } from '../components/Feedback';
import { TourScreen } from '../components/TourScreen';
import { useTour } from '../hooks/useTour';
import { loadSharedTour } from '../lib/api';

/** Link público: mesma tela do tour, sem nada de edição. */
export default function SharedTourPage() {
  const token = useParams().shareToken!;
  const { tour, error, offline, reload } = useTour(`publico:${token}`, () => loadSharedTour(token));
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const title = tour?.house.title;

  useEffect(() => {
    if (!title) return;
    document.title = `${title} | EntraAí`;
    return () => { document.title = 'EntraAí'; };
  }, [title]);

  if (error) {
    return (
      <FullScreenMessage title="Tour indisponível" action={<button type="button" className="btn-luz" onClick={() => void reload()}>Tentar de novo</button>}>
        {error} O link pode ter sido desligado por quem o criou.
      </FullScreenMessage>
    );
  }
  if (!tour) return <Loading label="Abrindo o tour" />;
  if (!tour.rooms.length) return <FullScreenMessage title={tour.house.title}>Este imóvel ainda não tem cômodos.</FullScreenMessage>;
  if (tour.house.description && !started) {
    return (
      <FullScreenMessage title={tour.house.title} action={<button type="button" className="btn-luz" onClick={() => setStarted(true)}>Entrar no imóvel</button>}>
        {tour.house.description}
      </FullScreenMessage>
    );
  }
  return <TourScreen tour={tour} currentId={currentId} onCurrentChange={setCurrentId} offline={offline} onRefresh={reload} />;
}
