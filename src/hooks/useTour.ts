import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage, NotFoundError, PasswordError } from '../lib/api';
import { forget, recall, remember } from '../lib/offline';
import type { Tour } from '../types';

/**
 * Carrega um tour e, sem internet, usa a última cópia guardada no aparelho.
 * `instant`: mostra a cópia já, enquanto busca a versão nova. Não serve para o
 * link público, que pode ter sido desligado ou ganhado senha.
 */
export function useTour(cacheKey: string, load: () => Promise<Tour>, instant = false) {
  const [tour, setTour] = useState<Tour | null>(() => (instant ? recall<Tour>(cacheKey) : null));
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [needsPassword, setNeedsPassword] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const fresh = await loadRef.current();
      if (request !== latest.current) return;
      remember(cacheKey, fresh);
      setTour(fresh);
      setError('');
      setOffline(false);
      setNeedsPassword(false);
    } catch (err) {
      if (request !== latest.current) return;
      setNeedsPassword(err instanceof PasswordError);
      if (err instanceof NotFoundError || err instanceof PasswordError) {
        // Link desligado ou imóvel apagado: não mostra a cópia antiga.
        forget(cacheKey);
        setTour(null);
        setError(err.message);
        return;
      }
      let saved = recall<Tour>(cacheKey);
      if (saved?.expiresAt && Date.parse(saved.expiresAt) <= Date.now()) {
        forget(cacheKey);
        saved = null;
      }
      setTour((current) => current ?? saved);
      setOffline(Boolean(saved));
      setError(saved ? '' : errorMessage(err));
    }
  }, [cacheKey]);

  useEffect(() => {
    setTour(instant ? recall<Tour>(cacheKey) : null);
    setError('');
    void reload();
    const again = () => void reload();
    window.addEventListener('online', again);
    return () => {
      latest.current++;
      window.removeEventListener('online', again);
    };
  }, [reload, cacheKey, instant]);

  return { tour, error, offline, needsPassword, reload };
}
