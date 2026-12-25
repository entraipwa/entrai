import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { FullScreenMessage } from '../components/Feedback';
import { acceptInvite, errorMessage } from '../lib/api';

/** Convite para a equipe. Só entra depois de confirmar. */
export function InvitePage() {
  const token = useParams().token!;
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function accept() {
    setBusy(true);
    setError('');
    try {
      navigate(`/imovel/${await acceptInvite(token)}`, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <FullScreenMessage
      title="Convite para editar um imóvel"
      action={
        <div className="flex flex-col gap-3">
          <button type="button" className="btn-luz" onClick={accept} disabled={busy}>{busy ? 'Entrando…' : 'Aceitar convite'}</button>
          <Link className="btn" to="/">Agora não</Link>
        </div>
      }
    >
      {error || 'Você vai poder editar cômodos, portas, dados e links junto com quem convidou. Essa pessoa verá o seu e-mail.'}
    </FullScreenMessage>
  );
}
