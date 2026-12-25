import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Link, Route, Routes } from 'react-router';
import { FullScreenMessage, Loading } from './components/Feedback';
import { useAuth } from './hooks/useAuth';
import { isConfigured } from './lib/supabase';
import { useQueueSync } from './hooks/useQueue';
import { BrandPage } from './pages/BrandPage';
import { HelpPage } from './pages/HelpPage';
import { HousesPage } from './pages/HousesPage';
import { InvitePage } from './pages/InvitePage';
import { LoginPage } from './pages/LoginPage';
import { NewPasswordPage } from './pages/NewPasswordPage';
import { SettingsPage } from './pages/SettingsPage';

// O viewer 360° é pesado: não atrasa a primeira tela.
const loadHousePage = () => import('./pages/HousePage');
const HousePage = lazy(loadHousePage);
const SharedTourPage = lazy(() => import('./pages/SharedTourPage'));

function Private({ children }: { children: ReactNode }) {
  const { userId, loading } = useAuth();
  if (loading) return <Loading />;
  return userId ? children : <LoginPage />;
}

export default function App() {
  const { userId } = useAuth();
  useQueueSync(userId);
  // Baixa o tour logo depois da primeira tela, para o imóvel abrir sem espera.
  useEffect(() => {
    if (userId) void loadHousePage().catch(() => {});
  }, [userId]);
  if (!isConfigured) {
    return (
      <FullScreenMessage title="Falta ligar o Supabase">
        Copie <code>.env.example</code> para <code>.env.local</code>, preencha as duas variáveis e reinicie o app.
      </FullScreenMessage>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Private><HousesPage /></Private>} />
        <Route path="/imovel/:houseId" element={<Private><HousePage /></Private>} />
        <Route path="/tour/:shareToken" element={<SharedTourPage />} />
        <Route path="/convite/:token" element={<Private><InvitePage /></Private>} />
        <Route path="/ajustes" element={<Private><SettingsPage /></Private>} />
        <Route path="/marca" element={<Private><BrandPage /></Private>} />
        <Route path="/ajuda" element={<HelpPage />} />
        <Route path="/nova-senha" element={<NewPasswordPage />} />
        <Route
          path="*"
          element={
            <FullScreenMessage title="Esta página não existe" action={<Link className="btn-luz" to="/">Ir para o início</Link>}>
              Confira se o endereço está completo.
            </FullScreenMessage>
          }
        />
      </Routes>
    </Suspense>
  );
}
