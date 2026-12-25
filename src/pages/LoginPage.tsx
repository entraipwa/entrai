import { useState, type FormEvent } from 'react';
import { ErrorText } from '../components/Feedback';
import { errorMessage } from '../lib/api';
import { appUrl, supabase } from '../lib/supabase';

type Mode = 'entrar' | 'criar' | 'recuperar';
const TEXT: Record<Mode, { title: string; button: string }> = {
  entrar: { title: 'Entre na sua conta', button: 'Entrar' },
  criar: { title: 'Crie sua conta', button: 'Criar conta' },
  recuperar: { title: 'Recupere sua senha', button: 'Enviar link' },
};

function translate(err: unknown): string {
  switch ((err as { code?: string }).code) {
    case 'invalid_credentials': return 'E-mail ou senha incorretos.';
    case 'email_not_confirmed': return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
    case 'user_already_exists':
    case 'email_exists': return 'Já existe uma conta com este e-mail.';
    case 'weak_password': return 'Escolha uma senha mais forte, com pelo menos 8 caracteres.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Muitas tentativas seguidas. Espere alguns minutos.';
    default: return errorMessage(err);
  }
}

export function LoginPage() {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const change = (next: Mode) => {
    setMode(next);
    setError('');
    setMessage('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } });
        if (error) throw error;
        if (!data.session) setMessage('Enviamos um link para o seu e-mail. Abra-o para confirmar a conta.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl('nova-senha') });
        if (error) throw error;
        setMessage('Se houver uma conta com este e-mail, o link para trocar a senha chega em instantes.');
      }
    } catch (err) {
      setError(translate(err));
    }
    setBusy(false);
  }

  return (
    <main className="grid min-h-dvh bg-noite lg:grid-cols-2">
      <section className="flex flex-col justify-end gap-4 p-6 pt-14 text-white lg:justify-center lg:p-16">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-16 rounded-2xl ring-1 ring-white/25" />
        <h1 className="text-4xl font-extrabold tracking-tight lg:text-6xl">EntraAí</h1>
        <p className="max-w-md text-lg text-white/85">Fotografe os cômodos, ligue as portas e deixe qualquer pessoa passear pelo imóvel.</p>
      </section>
      <section className="flex items-start rounded-t-3xl bg-cal p-6 lg:items-center lg:rounded-none lg:p-16">
        <form className="w-full max-w-md space-y-4" onSubmit={submit}>
          <h2 className="text-2xl font-bold">{TEXT[mode].title}</h2>
          <div>
            <label className="rotulo" htmlFor="email">E-mail</label>
            <input id="email" type="email" className="campo" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {mode !== 'recuperar' && (
            <div>
              <label className="rotulo" htmlFor="senha">Senha</label>
              <input
                id="senha" type="password" className="campo" required minLength={mode === 'criar' ? 8 : undefined}
                autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
                value={password} onChange={(e) => setPassword(e.target.value)}
              />
              {mode === 'criar' && <p className="mt-1.5 text-sm text-musgo">Pelo menos 8 caracteres.</p>}
            </div>
          )}
          <ErrorText>{error}</ErrorText>
          {message && <p role="status" className="rounded-xl bg-luz/30 px-4 py-3 text-sm font-medium">{message}</p>}
          <button type="submit" className="btn-luz w-full" disabled={busy}>{busy ? 'Aguarde…' : TEXT[mode].button}</button>
          <div className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold [&>button]:min-h-11 [&>button]:underline [&>button]:underline-offset-4">
            {mode === 'entrar' ? (
              <>
                <button type="button" onClick={() => change('criar')}>Criar uma conta</button>
                <button type="button" onClick={() => change('recuperar')}>Esqueci a senha</button>
              </>
            ) : (
              <button type="button" onClick={() => change('entrar')}>Já tenho conta</button>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
