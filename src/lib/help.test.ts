import { expect, it } from 'vitest';
import { HELP, searchHelp } from './help';

it('busca sem ligar para acentos e maiúsculas', () => {
  const found = searchHelp('CAMERA abre').flatMap((s) => s.topics.map((t) => t.id));
  expect(found).toContain('camera');
  expect(searchHelp('')).toBe(HELP);
  expect(searchHelp('xyzw')).toEqual([]);
});
it('cada assunto tem um endereço só seu', () => {
  const ids = HELP.flatMap((s) => s.topics.map((t) => t.id));
  expect(new Set(ids).size).toBe(ids.length);
});
