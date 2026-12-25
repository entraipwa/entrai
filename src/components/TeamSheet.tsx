import { Copy, Share2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { createInvite, errorMessage, listMembers, removeMember } from '../lib/api';
import { appUrl } from '../lib/supabase';
import type { House, Member } from '../types';
import { ConfirmButton } from './ConfirmButton';
import { ErrorText } from './Feedback';
import { Sheet } from './Sheet';

interface Props {
  house: House;
  userId: string;
  isOwner: boolean;
  onLeft: () => void;
  onClose: () => void;
}

export function TeamSheet({ house, userId, isOwner, onLeft, onClose }: Props) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invite, setInvite] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => setMembers(await listMembers(house.id)), [house.id]);
  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
  }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  return (
    <Sheet title="Equipe" onClose={onClose} busy={busy}>
      <div className="space-y-4">
        <p>Quem participa edita cômodos, portas, dados e links deste imóvel. Só quem criou o imóvel pode apagá-lo ou convidar pessoas.</p>
        {members && members.length > 0 && (
          <ul className="space-y-3">
            {members.map((m) => (
              <li key={m.user_id} className="space-y-2 rounded-2xl border border-linha bg-white p-3">
                <p className="truncate font-semibold">{m.email || 'Pessoa sem e-mail'}{m.user_id === userId && ' (você)'}</p>
                {isOwner && <ConfirmButton label="Tirar da equipe" question="Esta pessoa deixa de ver e editar o imóvel." confirmLabel="Tirar" disabled={busy} onConfirm={() => void run(async () => { await removeMember(house.id, m.user_id); await load(); })} />}
              </li>
            ))}
          </ul>
        )}
        {members?.length === 0 && <p className="text-musgo">Ninguém na equipe ainda.</p>}
        <ErrorText>{error}</ErrorText>
        {isOwner && !invite && (
          <button type="button" className="btn-luz w-full" disabled={busy} onClick={() => void run(async () => setInvite(appUrl(`convite/${await createInvite(house.id)}`)))}><UserPlus className="size-5" aria-hidden /> Convidar alguém</button>
        )}
        {invite && (
          <div className="space-y-2">
            <label className="rotulo" htmlFor="convite">Link do convite</label>
            <input id="convite" className="campo" readOnly value={invite} onFocus={(e) => e.target.select()} />
            <div className="flex gap-2">
              <button type="button" className="btn-luz flex-1" onClick={() => void navigator.clipboard.writeText(invite).then(() => setCopied(true), () => setError('Não foi possível copiar. Selecione o link e copie.'))}><Copy className="size-5" aria-hidden /> {copied ? 'Copiado' : 'Copiar'}</button>
              {'share' in navigator && <button type="button" className="btn-borda flex-1" onClick={() => void navigator.share({ title: `Equipe: ${house.title}`, url: invite }).catch(() => {})}><Share2 className="size-5" aria-hidden /> Enviar</button>}
            </div>
            <p className="text-sm text-musgo">Vale para uma pessoa, por 7 dias. Mande só para quem deve editar o imóvel.</p>
          </div>
        )}
        {!isOwner && <ConfirmButton label="Sair deste imóvel" question="Você deixa de ver e editar este imóvel." confirmLabel="Sair" disabled={busy} onConfirm={() => void run(async () => { await removeMember(house.id, userId); onLeft(); })} />}
      </div>
    </Sheet>
  );
}
