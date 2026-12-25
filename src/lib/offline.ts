// Guarda a última versão de cada tour no aparelho. As fotos ficam no cache do
// Service Worker; aqui vai só a lista de cômodos e passagens.
const PREFIX = 'entraai:';

export function remember(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* armazenamento cheio ou bloqueado: segue sem modo offline */
  }
}

export function recall<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export function forget(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* nada a fazer */
  }
}

const PHOTOS = 'entraai-fotos';

/** Quanto ocupam as fotos guardadas, em bytes. */
export async function photosSize(): Promise<number> {
  try {
    if (!(await caches.has(PHOTOS))) return 0;
    const cache = await caches.open(PHOTOS);
    let total = 0;
    for (const request of await cache.keys()) total += (await (await cache.match(request))?.blob())?.size ?? 0;
    return total;
  } catch {
    return 0;
  }
}

export const forgetPhotos = async () => void (await caches.delete(PHOTOS).catch(() => false));

/** Ao sair da conta, não deixa fotos nem dados do imóvel no aparelho. */
export async function forgetEverything() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    if ('caches' in window) await caches.delete(PHOTOS);
  } catch {
    /* nada a fazer */
  }
}
