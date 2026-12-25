import { useEffect, useState } from 'react';
import { errorMessage, loadStats } from '../lib/api';
import type { Stats } from '../types';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

const PERIODS = [7, 30, 90];

function Ranking({ title, items }: { title: string; items: { id: string; name: string; count: number }[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h3 className="rotulo">{title}</h3>
      <ol className="divide-y divide-linha rounded-2xl border border-linha bg-white">
        {items.map((item) => (
          <li key={item.id} className="flex justify-between gap-3 px-4 py-2.5">
            <span className="truncate">{item.name}</span>
            <span className="font-semibold tabular-nums">{item.count}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Visitas pelos links. São só contagens: nada sobre quem visitou. */
export function StatsSheet({ houseId, onClose }: { houseId: string; onClose: () => void }) {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setStats(null);
    setError('');
    loadStats(houseId, days)
      .then((s) => !cancelled && setStats(s))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => { cancelled = true; };
  }, [houseId, days]);

  return (
    <Sheet title="Visitas" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex gap-2" role="group" aria-label="Período">
          {PERIODS.map((n) => (
            <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)} className="min-h-11 flex-1 rounded-xl border-2 border-linha bg-white text-sm font-semibold aria-pressed:border-noite aria-pressed:bg-luz/25">{n} dias</button>
          ))}
        </div>
        <ErrorText>{error}</ErrorText>
        {!stats && !error && <p role="status" className="text-musgo">Carregando…</p>}
        {stats && (
          <>
            <p><strong className="text-4xl font-extrabold tabular-nums">{stats.visits}</strong> {stats.visits === 1 ? 'visita' : 'visitas'}</p>
            <Ranking title="Cômodos mais vistos" items={stats.byRoom.map((r) => ({ id: r.id, name: r.name, count: r.views }))} />
            <Ranking title="Visitas por link" items={stats.byLink.map((l) => ({ id: l.id, name: l.label, count: l.visits }))} />
            <p className="text-sm text-musgo">Conta uma visita cada vez que alguém abre um link. Não guarda nome, aparelho nem localização.</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
