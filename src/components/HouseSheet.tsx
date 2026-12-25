import { LoaderCircle, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { deleteHouse, errorMessage, suggestHouse, updateHouse } from '../lib/api';
import type { Tour } from '../types';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

interface Props {
  tour: Tour;
  onChanged: () => Promise<void>;
  onDeleted: () => void;
  onClose: () => void;
}

export function HouseSheet({ tour: { house, rooms }, onChanged, onDeleted, onClose }: Props) {
  const [title, setTitle] = useState(house.title);
  const [description, setDescription] = useState(house.description);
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
    void run('saving', async () => {
      await updateHouse(house.id, { title: title.trim(), description: description.trim() });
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
        <div>
          <label className="rotulo" htmlFor="imovel-descricao">Descrição</label>
          <textarea id="imovel-descricao" className="campo" rows={5} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <button type="button" className="btn-borda w-full" disabled={busy !== '' || !rooms.length} onClick={() => void run('ai', async () => setDescription((await suggestHouse(title, rooms)).description))}>
          {busy === 'ai' ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Sparkles className="size-5" aria-hidden />} Escrever descrição com IA
        </button>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn-luz w-full" disabled={busy !== ''}>Salvar</button>
        <ConfirmButton
          label="Apagar imóvel"
          question={`Apagar "${house.title}" com todos os cômodos e fotos? Não dá para desfazer.`}
          disabled={busy !== ''}
          onConfirm={() => void run('saving', async () => { await deleteHouse(house.id); onDeleted(); })}
        />
      </form>
    </Sheet>
  );
}
