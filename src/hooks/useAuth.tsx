import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { forgetEverything, recall, remember } from '../lib/offline';
import { supabase } from '../lib/supabase';

export interface Profile {
  name: string;
  email: string;
  avatar?: string;
}

interface AuthState {
  userId: string | null;
  profile: Profile | null;
  loading: boolean;
}

const AuthContext = createContext<AuthState>({ userId: null, profile: null, loading: true });

/**
 * Quem já entrou neste aparelho abre o app sem esperar a sessão ser conferida.
 * Só adianta a tela: cada consulta ainda usa a sessão de verdade.
 */
function remembered(): AuthState {
  try {
    const hasSession = Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));
    const userId = hasSession ? recall<string>('usuario') : null;
    return { userId, profile: userId ? recall<Profile>('perfil') : null, loading: !userId };
  } catch {
    return { userId: null, profile: null, loading: true };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(remembered);

  useEffect(() => {
    const apply = (session: Session | null) => {
      if (session) {
        const { user } = session;
        const meta = user.user_metadata as { full_name?: string; name?: string; avatar_url?: string };
        remember('usuario', user.id);
        remember('perfil', { name: meta.full_name ?? meta.name ?? '', email: user.email ?? '', avatar: meta.avatar_url } satisfies Profile);
      }
      // Sem internet a sessão vencida não se renova. Mantém a última pessoa só
      // para abrir o que já está no aparelho: o servidor continua exigindo login.
      const userId = session?.user.id ?? (navigator.onLine ? null : recall<string>('usuario'));
      setState({ userId, profile: userId ? recall<Profile>('perfil') : null, loading: false });
    };
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' && navigator.onLine) void forgetEverything();
      apply(session);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext value={state}>{children}</AuthContext>;
}

export const useAuth = () => use(AuthContext);
