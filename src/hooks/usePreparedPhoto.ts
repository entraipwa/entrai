import { useEffect, useState } from 'react';
import { errorMessage } from '../lib/api';
import { preparePhoto } from '../lib/image';
import type { PhotoQuality, PreparedPhoto } from '../types';

interface State {
  prepared: PreparedPhoto | null;
  quality: PhotoQuality | null;
  preview: string;
  error: string;
  /** O que está em `prepared`: qual foto, e se com a luz melhorada. */
  photo: Blob | null;
  better: boolean;
}

/** Prepara a foto escolhida e cria a prévia, liberando a memória depois. */
export function usePreparedPhoto(photo: Blob, better: boolean) {
  const [state, setState] = useState<State>({ prepared: null, quality: null, preview: '', error: '', photo: null, better });

  useEffect(() => {
    let cancelled = false;
    let url = '';
    preparePhoto(photo, better)
      .then(({ photo: prepared, quality }) => {
        if (cancelled) return;
        url = URL.createObjectURL(prepared.panorama);
        setState({ prepared, quality, preview: url, error: '', photo, better });
      })
      .catch((err) => !cancelled && setState({ prepared: null, quality: null, preview: '', error: errorMessage(err), photo, better }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo, better]);

  // Enquanto refaz, a prévia anterior continua na tela, mas não pode ser salva.
  return { ...state, working: state.photo !== photo || state.better !== better };
}
