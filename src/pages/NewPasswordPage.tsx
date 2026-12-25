import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ErrorText, FullScreenMessage, Loading } from '../components/Feedback';
import { useAuth } from '../hooks/useAuth';
import { errorMessage } from '../lib/api';
import { supabase } from '../lib/supabase';

/** Aberta pelo link do e-mail, que já entra na conta. */
export function NewPasswordPage() {
  const { userId, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) return <Loading />;
  if (!userId) {
    return (
      <FullScreenMessage title="Este link venceu" action={<Link to="/" className="btn-luz">Voltar</Link>}>
        Peça um novo link em "Esqueci a senha".
      </FullScreenMessage>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) return navigate('/', { replace: true });
    setError(error.code === 'same_password' ? 'A nova senha precisa ser diferente da atual.' : errorMessage(error));
    setBusy(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <form className="w-full max-w-md space-y-4" onSubmit={submit}>
        <h1 className="text-2xl font-bold">Escolha uma nova senha</h1>
        <div>
          <label className="rotulo" htmlFor="nova">Nova senha</label>
          <input id="nova" type="password" className="campo" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="mt-1.5 text-sm text-musgo">Pelo menos 8 caracteres.</p>
        </div>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn-luz w-full" disabled={busy}>Salvar senha</button>
        <Link to="/" className="btn w-full">Agora não</Link>
      </form>
    </main>
  );
}
