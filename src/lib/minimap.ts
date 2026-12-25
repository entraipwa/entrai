import type { Hotspot, Room } from '../types';

export interface MapNode {
  id: string;
  x: number;
  y: number;
}

/**
 * Planta aproximada de um andar: parte do primeiro cômodo e coloca cada vizinho
 * na direção em que a passagem aponta. Cada foto tem o seu próprio "norte", por
 * isso o resultado serve para se orientar, não como planta fiel.
 */
export function layoutFloor(rooms: Pick<Room, 'id'>[], hotspots: Pick<Hotspot, 'from_room_id' | 'to_room_id' | 'yaw'>[]): MapNode[] {
  const pending = new Set(rooms.map((r) => r.id));
  const taken = new Set<string>();
  const nodes: MapNode[] = [];

  const place = (id: string, x: number, y: number) => {
    pending.delete(id);
    taken.add(`${x},${y}`);
    const node = { id, x, y };
    nodes.push(node);
    return node;
  };

  // Casa livre mais próxima do ponto ideal.
  const freeNear = (tx: number, ty: number): [number, number] => {
    const [cx, cy] = [Math.round(tx) + 0, Math.round(ty) + 0];
    for (let radius = 0; ; radius++) {
      let best: [number, number] | null = null;
      let bestDistance = Infinity;
      for (let x = cx - radius; x <= cx + radius; x++) {
        for (let y = cy - radius; y <= cy + radius; y++) {
          const distance = (x - tx) ** 2 + (y - ty) ** 2;
          if (!taken.has(`${x},${y}`) && distance < bestDistance) [best, bestDistance] = [[x, y], distance];
        }
      }
      if (best) return best;
    }
  };

  for (const { id } of rooms) {
    if (!pending.has(id)) continue;
    // Cada grupo sem ligação com os anteriores começa numa coluna à direita.
    const startX = nodes.length ? Math.max(...nodes.map((n) => n.x)) + 2 : 0;
    const queue = [place(id, startX, 0)];
    for (let node = queue.shift(); node; node = queue.shift()) {
      for (const h of hotspots) {
        const outgoing = h.from_room_id === node.id;
        const neighbor = outgoing ? h.to_room_id : h.to_room_id === node.id ? h.from_room_id : null;
        if (!neighbor || !pending.has(neighbor)) continue;
        const side = outgoing ? 1 : -1;
        queue.push(place(neighbor, ...freeNear(node.x + side * Math.sin(h.yaw), node.y - side * Math.cos(h.yaw))));
      }
    }
  }
  return nodes;
}
