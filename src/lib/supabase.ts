import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Trava de segurança: uma chave secreta colocada aqui por engano iria para o
// navegador de todo mundo. Melhor o app nem abrir.
function isSecretKey(value: string): boolean {
  if (value.startsWith('sb_secret_')) return true;
  try {
    const payload = value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).role === 'service_role';
  } catch {
    return false;
  }
}
if (key && isSecretKey(key)) throw new Error('VITE_SUPABASE_ANON_KEY contém uma chave secreta. Use a chave anon/publishable.');

export const isConfigured = Boolean(url && key);
export const supabase = createClient(url || 'http://localhost:54321', key || 'nao-configurado');

/** Endereço completo de uma rota do app, respeitando a subpasta do GitHub Pages. */
export const appUrl = (path = '') => new URL(import.meta.env.BASE_URL + path, window.location.origin).href;
