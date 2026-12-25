import { LoaderCircle, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { deleteHouse, errorMessage, suggestHouse, updateHouse } from '../lib/api';
import { normalizePhone, parseNumber, PURPOSES } from '../lib/house';
import type { House, Tour } from '../types';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

interface Props {
  tour: Tour;
  onChanged: () => Promise<void>;
  onDeleted: () => void;
  onClose: () => void;
}

export function HouseSheet({ tour: { house, rooms, isOwner }, onChanged, onDeleted, onClose }: Props) {
  const [title, setTitle] = useState(house.title);
  const [description, setDescription] = useState(house.description);
  const text = (n: number | null) => (n === null ? '' : n.toLocaleString('pt-BR', { useGrouping: false }));
  const [sheet, setSheet] = useState({
    purpose: house.purpose ?? '',
    price: text(house.price),
    area: text(house.area),
    bedrooms: text(house.bedrooms),
    bathrooms: text(house.bathrooms),
    parking: text(house.parking),
    neighborhood: house.neighborhood,
    whatsapp: house.whatsapp ? `+${house.whatsapp}` : '',
  });
  const [busy, setBusy] = useState<'' | 'ai' | 'saving'>('');
  const [error, setError] = useState('');

  async function run(kind: 'ai' | 'saving', action: () => Promise<void>) {
    setBusy(kind);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy('');
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const numbers = { price: parseNumber(sheet.price), area: parseNumber(sheet.area), bedrooms: parseNumber(sheet.bedrooms), bathrooms: parseNumber(sheet.bathrooms), parking: parseNumber(sheet.parking) };
    const whole = [numbers.bedrooms, numbers.bathrooms, numbers.parking];
    if (Object.values(numbers).some((n) => n !== null && !(n >= 0)) || whole.some((n) => n !== null && (!Number.isInteger(n) || n > 99))) {
      return setError('Confira os números: preço, área, quartos, banheiros e vagas.');
    }
    const whatsapp = normalizePhone(sheet.whatsapp);
    if (whatsapp === null) return setError('Confira o WhatsApp: escreva com DDD, como (61) 99999-8888.');
    void run('saving', async () => {
      await updateHouse(house.id, {
        title: title.trim(),
        description: description.trim(),
        ...numbers,
        area: numbers.area || null,
        purpose: (sheet.purpose || null) as House['purpose'],
        neighborhood: sheet.neighborhood.trim(),
        whatsapp,
      });
      await onChanged();
      onClose();
    });
  }

  return (
    <Sheet title="Dados do imóvel" onClose={onClose} busy={busy === 'saving'}>
      <form className="space-y-4" onSubmit={save}>
        <div>
          <label className="rotulo" htmlFor="imovel-nome">Nome</label>
          <input id="imovel-nome" className="campo" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="rotulo" htmlFor="imovel-tipo">Finalidade</label>
            <select id="imovel-tipo" className="campo" value={sheet.purpose} onChange={(e) => setSheet({ ...sheet, purpose: e.target.value as typeof sheet.purpose })}>
              <option value="">Não informar</option>
              {Object.entries(PURPOSES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </div>
          {([['price', 'Preço (R$)'], ['area', 'Área (m²)'], ['bedrooms', 'Quartos'], ['bathrooms', 'Banheiros'], ['parking', 'Vagas']] as const).map(([key, label]) => (
            <div key={key}>
              <label className="rotulo" htmlFor={`imovel-${key}`}>{label}</label>
              <input id={`imovel-${key}`} className="campo" inputMode={key === 'price' || key === 'area' ? 'decimal' : 'numeric'} maxLength={14} value={sheet[key]} onChange={(e) => setSheet({ ...sheet, [key]: e.target.value })} />
            </div>
          ))}
        </div>
        <div>
          <label className="rotulo" htmlFor="imovel-bairro">Bairro</label>
          <input id="imovel-bairro" className="campo" maxLength={120} value={sheet.neighborhood} onChange={(e) => setSheet({ ...sheet, neighborhood: e.target.value })} />
        </div>
        <div>
          <label className="rotulo" htmlFor="imovel-whatsapp">WhatsApp para contato</label>
          <input id="imovel-whatsapp" type="tel" className="campo" maxLength={24} value={sheet.whatsapp} onChange={(e) => setSheet({ ...sheet, whatsapp: e.target.value })} placeholder="(61) 99999-8888" />
          <p className="mt-1 text-sm text-musgo">Quem abrir o link do tour vê este número.</p>
        </div>
        <div>
          <label className="rotulo" htmlFor="imovel-descricao">Descrição</label>
          <textarea id="imovel-descricao" className="campo" rows={5} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <button type="button" className="btn-borda w-full" disabled={busy !== '' || !rooms.length} onClick={() => void run('ai', async () => setDescription((await suggestHouse(title, rooms)).description))}>
          {busy === 'ai' ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Sparkles className="size-5" aria-hidden />} Escrever descrição com IA
        </button>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn-luz w-full" disabled={busy !== ''}>Salvar</button>
        {isOwner && <ConfirmButton
          label="Apagar imóvel"
          question={`Apagar "${house.title}" com todos os cômodos e fotos? Não dá para desfazer.`}
          disabled={busy !== ''}
          onConfirm={() => void run('saving', async () => { await deleteHouse(house.id); onDeleted(); })}
        />}
      </form>
    </Sheet>
  );
}
