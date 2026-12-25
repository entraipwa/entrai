// Versão nova do site: procura sempre que o app volta para a tela (no celular
// ele fica aberto por dias) e recarrega sozinho, sem interromper ninguém.
const CHECK_EVERY = 60_000;
/** Logo ao abrir ou voltar, recarregar passa despercebido. */
const JUST_ARRIVED = 10_000;

/** Foto, formulário ou escolha em andamento: recarregar perderia o trabalho. */
const isBusy = () => document.querySelector('dialog[open], [data-ocupado], input:focus, textarea:focus') !== null;

let registration: ServiceWorkerRegistration | null = null;
/** A pessoa pediu a atualização: recarrega mesmo no meio de uma tela. */
let asked = false;
let ready = false;
let reloadIfQuiet = () => {};

export async function checkForUpdate(): Promise<'latest' | 'found' | 'failed'> {
  if (!registration || !navigator.onLine) return 'failed';
  try {
    asked = true;
    await registration.update();
    if (ready) reloadIfQuiet();
    else if (!registration.installing && !registration.waiting) {
      asked = false;
      return 'latest';
    }
    return 'found';
  } catch {
    asked = false;
    return 'failed';
  }
}

export function keepUpdated() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  const { serviceWorker } = navigator;
  const base = import.meta.env.BASE_URL;
  let controlled = serviceWorker.controller !== null;
  let arrivedAt = Date.now();
  let checkedAt = Date.now();

  reloadIfQuiet = () => {
    if (!ready || isBusy()) return;
    const quiet = asked || document.visibilityState === 'hidden' || Date.now() - arrivedAt < JUST_ARRIVED || location.pathname === base;
    if (!quiet) return;
    ready = false;
    location.reload();
  };

  serviceWorker.addEventListener('controllerchange', () => {
    if (!controlled) {
      controlled = true; // primeira visita: nada a trocar
      return;
    }
    ready = true;
    reloadIfQuiet();
  });
  setInterval(() => reloadIfQuiet(), 3000);

  void serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' }).then((found) => {
    registration = found;
    const check = () => {
      if (!navigator.onLine || Date.now() - checkedAt < CHECK_EVERY) return;
      checkedAt = Date.now();
      found.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        arrivedAt = Date.now();
        check();
      }
      reloadIfQuiet();
    });
    setInterval(check, 10 * CHECK_EVERY);
  }).catch((err) => console.error('Atualização:', err));
}
