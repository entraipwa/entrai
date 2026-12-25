import { floorName } from '../lib/floors';

export interface RoomDraft {
  name: string;
  floor: number;
  tags: string;
  isEquirectangular: boolean;
}

export const parseTags = (text: string) =>
  [...new Set(text.split(',').map((t) => t.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12);

const FLOORS = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function FullPhotoToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-start gap-3">
      <input type="checkbox" className="mt-1 size-5 accent-noite" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-semibold">Foto 360° completa</span>
        <span className="block text-sm text-musgo">Marque só se ela mostra tudo em volta, inclusive teto e chão.</span>
      </span>
    </label>
  );
}

/** Campos usados tanto ao criar quanto ao editar um cômodo. */
export function RoomFields({ draft, onChange }: { draft: RoomDraft; onChange: (d: RoomDraft) => void }) {
  const set = (patch: Partial<RoomDraft>) => onChange({ ...draft, ...patch });
  const floors = FLOORS.includes(draft.floor) ? FLOORS : [...FLOORS, draft.floor];
  return (
    <>
      <div>
        <label className="rotulo" htmlFor="comodo-nome">Nome do cômodo</label>
        <input id="comodo-nome" className="campo" value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} required placeholder="Ex.: Sala de estar" />
      </div>
      <div>
        <label className="rotulo" htmlFor="comodo-andar">Andar</label>
        <select id="comodo-andar" className="campo" value={draft.floor} onChange={(e) => set({ floor: Number(e.target.value) })}>
          {floors.map((f) => <option key={f} value={f}>{floorName(f)}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo" htmlFor="comodo-tags">Características (opcional)</label>
        <input id="comodo-tags" className="campo" value={draft.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="Separe com vírgula: varanda, armário" />
      </div>
      <FullPhotoToggle checked={draft.isEquirectangular} onChange={(isEquirectangular) => set({ isEquirectangular })} />
    </>
  );
}
