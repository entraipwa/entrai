// Preferências deste aparelho. Continuam ao sair da conta.
import { useSyncExternalStore } from 'react';

export interface Settings {
  /** Entrada animada com a logo ao abrir. */
  intro: boolean;
  /** Vibra ao tirar cada foto. */
  vibrate: boolean;
  /** Clareia e corrige a cor das fotos novas. */
  improve: boolean;
  /** Não baixa os outros cômodos antes da hora. */
  saveData: boolean;
  /** Segundos em cada cômodo no passeio automático. */
  stay: number;
}

const KEY = 'entrai-ajustes';
export const STAY_OPTIONS = [8, 12, 20, 30];
const DEFAULTS: Settings = { intro: true, vibrate: true, improve: true, saveData: false, stay: 12 };
const listeners = new Set<() => void>();

function read(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}
let current = read();

export const settings = () => current;

export function changeSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* vale só até fechar */
  }
  listeners.forEach((l) => l());
}

export const useSettings = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, settings);

export const vibrate = (pattern: number | number[]) => void (current.vibrate && navigator.vibrate?.(pattern));
