import { useEffect, useState, type FormEvent } from 'react';
import { ErrorText } from '../components/Feedback';
import { errorMessage } from '../lib/api';
import { APP_NAME, LOGO } from '../lib/brand';
import { appUrl, isGoogleEnabled, supabase } from '../lib/supabase';

type Mode = 'entrar' | 'criar' | 'recuperar';
const TEXT: Record<Mode, { title: string; button: string }> = {
  entrar: { title: 'Entre na sua conta', button: 'Entrar' },
  criar: { title: 'Crie sua conta', button: 'Criar conta' },
  recuperar: { title: 'Recupere sua senha', button: 'Enviar link' },
};

/** Volta para a página atual: quem abriu um convite não o perde ao entrar. */
const here = () => window.location.origin + window.location.pathname;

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
  const [google, setGoogle] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void isGoogleEnabled().then((on) => !cancelled && setGoogle(on));
    return () => { cancelled = true; };
  }, []);

  async function enterWithGoogle() {
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here(), queryParams: { prompt: 'select_account' } } });
    if (error) {
      setError(translate(error));
      setBusy(false);
    }
  }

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
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: here() } });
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
    // Cabe na tela sem rolar. Só com o teclado aberto ou o celular deitado ela rola, sem barra.
    <main className="sem-barra flex h-dvh flex-col overflow-y-auto bg-noite lg:grid lg:grid-cols-2">
      <section className="flex flex-1 items-center gap-4 px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white alta:flex-col alta:items-start alta:justify-center lg:flex-col lg:items-start lg:justify-center lg:p-16">
        <img src={LOGO} alt="" className="size-16 baixa:size-12 alta:size-24 lg:size-24" />
        <div>
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight baixa:text-2xl alta:text-4xl lg:text-6xl">{APP_NAME}</h1>
          <p className="max-w-md text-sm text-white/85 baixa:hidden alta:mt-2 alta:text-base lg:mt-4 lg:block lg:text-lg">Tours em 360° do seu imóvel, para qualquer pessoa visitar pelo celular.</p>
        </div>
      </section>
      <section className="flex items-start shrink-0 justify-center rounded-t-3xl bg-cal px-6 pt-5 pb-[max(0.5rem,env(safe-area-inset-bottom))] baixa:pt-3 lg:items-center lg:justify-start lg:rounded-none lg:p-16">
        <form className="w-full max-w-md space-y-3 baixa:space-y-2 lg:space-y-4" onSubmit={submit}>
          <h2 className="text-xl font-bold baixa:text-lg lg:text-2xl">{TEXT[mode].title}</h2>
          {google && mode !== 'recuperar' && (
            <>
              <button type="button" className="btn-borda w-full" onClick={enterWithGoogle} disabled={busy}>
                <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                Continuar com o Google
              </button>
              <p className="text-center text-sm leading-none text-musgo">ou use seu e-mail</p>
            </>
          )}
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
