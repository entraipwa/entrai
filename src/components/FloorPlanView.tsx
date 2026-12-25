import type { MouseEvent } from 'react';
import type { TourFloorPlan, TourRoom } from '../types';

interface Props {
  plan: TourFloorPlan;
  /** Cômodos do andar; só aparecem os que têm posição. */
  rooms: TourRoom[];
  currentId?: string;
  onSelect?: (roomId: string) => void;
  /** Toque livre na planta, em frações de 0 a 1. */
  onPlace?: (x: number, y: number) => void;
}

/** Planta com os cômodos marcados. Sem ações, é só uma figura (mapa pequeno). */
export function FloorPlanView({ plan, rooms, currentId, onSelect, onPlace }: Props) {
  const compact = !onSelect && !onPlace;
  function place(e: MouseEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    onPlace?.(clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height));
  }
  return (
    <div className={`relative mx-auto w-fit ${onPlace ? 'cursor-crosshair' : ''}`} onClick={onPlace ? place : undefined}>
      <img src={plan.imageSrc} alt="Planta baixa" crossOrigin="anonymous" className={`block max-w-full bg-white ${compact ? 'max-h-24 rounded-lg' : 'max-h-[55dvh] rounded-xl'}`} />
      {rooms.map((r) => {
        if (r.plan_x === null || r.plan_y === null) return null;
        const active = r.id === currentId;
        const style = { left: `${r.plan_x * 100}%`, top: `${r.plan_y * 100}%` };
        const color = active ? 'bg-luz text-noite' : 'bg-noite text-white';
        if (compact) return <span key={r.id} style={style} className={`absolute size-3 -translate-1/2 rounded-full border-2 border-white ${color}`} />;
        const label = `absolute max-w-28 -translate-1/2 truncate rounded-lg border-2 border-white px-2 text-xs font-semibold shadow ${color}`;
        return onSelect ? (
          <button key={r.id} type="button" style={style} className={`${label} min-h-9`} aria-current={active || undefined} onClick={() => onSelect(r.id)}>{r.name}</button>
        ) : (
          <span key={r.id} style={style} className={`${label} pointer-events-none py-1`}>{r.name}</span>
        );
      })}
    </div>
  );
}
