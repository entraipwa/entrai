import { useEffect, useState } from 'react';
import { errorMessage } from '../lib/api';
import { preparePhoto } from '../lib/image';
import type { PreparedPhoto } from '../types';

/** Comprime a foto escolhida e cria a prévia, liberando a memória depois. */
export function usePreparedPhoto(photo: Blob) {
  const [state, setState] = useState<{ prepared: PreparedPhoto | null; preview: string; error: string }>({ prepared: null, preview: '', error: '' });

  useEffect(() => {
    let cancelled = false;
    let url = '';
    preparePhoto(photo)
      .then((prepared) => {
        if (cancelled) return;
        url = URL.createObjectURL(prepared.panorama);
        setState({ prepared, preview: url, error: '' });
      })
      .catch((err) => !cancelled && setState({ prepared: null, preview: '', error: errorMessage(err) }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo]);

  return state;
}
