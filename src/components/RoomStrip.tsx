import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { floorName } from '../lib/floors';
import type { TourRoom } from '../types';

interface Props {
  rooms: TourRoom[];
  currentId: string;
  onSelect: (roomId: string) => void;
  /** Ausente no link público. */
  onAdd?: () => void;
}

/** Barra inferior com as miniaturas, filtráveis por andar. */
export function RoomStrip({ rooms, currentId, onSelect, onAdd }: Props) {
  const [filter, setFilter] = useState<number | null>(null);
  const currentRef = useRef<HTMLButtonElement>(null);
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
  // O andar filtrado pode deixar de existir quando um cômodo é apagado.
  const active = filter !== null && floors.includes(filter) ? filter : null;
  const visible = active === null ? rooms : rooms.filter((r) => r.floor === active);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [currentId, active]);

  return (
    <nav aria-label="Cômodos" className="bg-linear-to-t from-noite via-noite/85 to-transparent pt-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white">
      {floors.length > 1 && (
        <div className="sem-barra flex gap-2 overflow-x-auto px-3 pt-1 pb-2" role="group" aria-label="Filtrar por andar">
          {[null, ...floors].map((f) => (
            <button key={f ?? 'todos'} type="button" className="flutua shrink-0 text-sm" aria-pressed={active === f} onClick={() => setFilter(f)}>
              {f === null ? 'Todos' : floorName(f)}
            </button>
          ))}
        </div>
      )}
      <div className="sem-barra flex gap-2 overflow-x-auto px-3 py-1">
        {visible.map((r) => (
          <button
            key={r.id}
            ref={r.id === currentId ? currentRef : undefined}
            type="button"
            onClick={() => onSelect(r.id)}
            aria-current={r.id === currentId || undefined}
            className="relative h-18 w-26 shrink-0 overflow-hidden rounded-xl border-2 border-white/40 bg-noite-2 text-left aria-[current]:border-luz"
          >
            {r.thumbnailSrc && <img src={r.thumbnailSrc} alt="" crossOrigin="anonymous" loading="lazy" className="size-full object-cover" />}
            {r.pending && <span className="absolute top-1 left-1 rounded-md bg-luz px-1.5 text-xs font-bold text-noite">A enviar</span>}
            <span className="absolute inset-x-0 bottom-0 truncate bg-noite/80 px-2 py-1 text-xs font-semibold">{r.name}</span>
          </button>
        ))}
        {onAdd && (
          <button type="button" onClick={onAdd} className="flex h-18 w-26 shrink-0 flex-col items-center justify-center gap-1 rounded-xl bg-luz text-center text-xs font-bold text-noite">
            <Plus className="size-5" aria-hidden />
            <span className="w-min leading-tight">Adicionar cômodo</span>
          </button>
        )}
      </div>
    </nav>
  );
}
