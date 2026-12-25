import { useMemo } from 'react';
import { floorName } from '../lib/floors';
import { layoutFloor } from '../lib/minimap';
import type { Hotspot, TourFloorPlan, TourRoom } from '../types';
import { FloorPlanView } from './FloorPlanView';

interface Props {
  rooms: TourRoom[];
  hotspots: Hotspot[];
  current: TourRoom;
  plan?: TourFloorPlan;
  onOpenPlan: () => void;
  /** Direção do olhar, em graus. */
  heading: number;
  onSelect: (roomId: string) => void;
}

const CELL = 34;
const SIZE = 22;

/** Planta do andar atual ou, sem ela, um mapa aproximado montado pelas passagens. */
export function MiniMap({ rooms, hotspots, current, plan, onOpenPlan, heading, onSelect }: Props) {
  const names = useMemo(() => new Map(rooms.map((r) => [r.id, r.name])), [rooms]);
  const nodes = useMemo(() => layoutFloor(rooms.filter((r) => r.floor === current.floor), hotspots), [rooms, hotspots, current.floor]);
  const at = new Map(nodes.map((n) => [n.id, n]));
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const width = (Math.max(...xs) - minX + 1) * CELL;
  const height = (Math.max(...ys) - minY + 1) * CELL;
  const center = (n: { x: number; y: number }) => ({ cx: (n.x - minX + 0.5) * CELL, cy: (n.y - minY + 0.5) * CELL });
  const here = at.get(current.id);

  if (plan) {
    return (
      <button type="button" onClick={onOpenPlan} aria-label={`Ampliar a planta, ${floorName(current.floor)}`} className="w-36 rounded-2xl bg-noite/80 p-2 text-white backdrop-blur-sm">
        <FloorPlanView plan={plan} rooms={rooms.filter((r) => r.floor === current.floor)} currentId={current.id} />
        <span className="block truncate pt-1 text-xs font-semibold">{floorName(current.floor)}</span>
      </button>
    );
  }

  return (
    <figure className="w-36 rounded-2xl bg-noite/80 p-2 text-white backdrop-blur-sm">
      <svg viewBox={`-8 -8 ${width + 16} ${height + 16}`} className="h-24 w-full" role="group" aria-label={`Mapa aproximado, ${floorName(current.floor)}`}>
        {hotspots.map((h) => {
          const [a, b] = [at.get(h.from_room_id), at.get(h.to_room_id)];
          if (!a || !b) return null;
          const [p, q] = [center(a), center(b)];
          return <line key={h.id} x1={p.cx} y1={p.cy} x2={q.cx} y2={q.cy} stroke="white" strokeOpacity={0.6} strokeWidth={3} />;
        })}
        {here && (
          <path
            d={`M0 0L-13 -24A27 27 0 0 1 13 -24Z`}
            fill="var(--color-luz)"
            opacity={0.55}
            transform={`translate(${center(here).cx} ${center(here).cy}) rotate(${heading})`}
          />
        )}
        {nodes.map((n) => {
          const { cx, cy } = center(n);
          const active = n.id === current.id;
          return (
            <g
              key={n.id}
              role="button"
              tabIndex={0}
              aria-label={names.get(n.id)}
              aria-current={active || undefined}
              onClick={() => onSelect(n.id)}
              onKeyDown={(e) => e.key === 'Enter' && onSelect(n.id)}
            >
              <title>{names.get(n.id)}</title>
              <rect x={cx - SIZE / 2} y={cy - SIZE / 2} width={SIZE} height={SIZE} rx={5} fill={active ? 'var(--color-luz)' : '#fff'} fillOpacity={active ? 1 : 0.85} />
            </g>
          );
        })}
      </svg>
      <figcaption className="truncate pt-1 text-center text-xs font-semibold">{floorName(current.floor)}</figcaption>
    </figure>
  );
}
