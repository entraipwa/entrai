import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { Splash } from './components/Splash';
import { AuthProvider } from './hooks/useAuth';
import './lib/install';
import { keepUpdated } from './lib/update';
import './index.css';

keepUpdated();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <App />
        <Splash />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
