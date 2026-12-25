// Instalar o app. O navegador oferece uma vez só, logo ao abrir: por isso este
// arquivo é carregado no começo, e não junto com a tela de Ajustes.
import { useSyncExternalStore } from 'react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let offer: InstallEvent | null = null;
let installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e as InstallEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  offer = null;
  installed = true;
  notify();
});

export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(navigator.userAgent);

/** Dá para instalar daqui, direto ou seguindo o passo a passo. */
export const useCanInstall = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => !installed && (offer !== null || isIOS || isAndroid));

/** Abre a instalação do navegador. false = mostre o passo a passo. */
export async function install(): Promise<boolean> {
  if (!offer) return false;
  const event = offer;
  offer = null; // a oferta serve para uma tentativa
  await event.prompt();
  if ((await event.userChoice).outcome === 'accepted') installed = true;
  notify();
  return true;
}
