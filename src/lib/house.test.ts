import { describe, expect, it } from 'vitest';
import type { House } from '../types';
import { formatPrice, hasSheet, houseFacts, normalizePhone, parseNumber, whatsappLink } from './house';

const empty: House = { id: '1', title: 'Casa', description: '', purpose: null, price: null, area: null, bedrooms: null, bathrooms: null, parking: null, neighborhood: '', whatsapp: '' };

describe('ficha', () => {
  it('mostra só o que foi preenchido', () => {
    expect(hasSheet(empty)).toBe(false);
    expect(houseFacts({ ...empty, area: 92.5, bedrooms: 1, bathrooms: 2, parking: 0 })).toEqual(['92,5 m²', '1 quarto', '2 banheiros']);
  });
  it('preço', () => {
    expect(formatPrice({ price: 450000, purpose: 'venda' }).replace(/\s/g, ' ')).toBe('R$ 450.000');
    expect(formatPrice({ price: 1250.5, purpose: 'aluguel' }).replace(/\s/g, ' ')).toBe('R$ 1.250,50 por mês');
    expect(formatPrice({ price: null, purpose: 'venda' })).toBe('');
  });
  it.each([['1.250,50', 1250.5], ['450000', 450000], ['R$ 450.000', 450000], ['92,5', 92.5], ['92.5', 92.5], ['1.200.000,00', 1200000], ['', null]])('lê o número %s', (text, n) => {
    expect(parseNumber(text)).toBe(n);
  });
});

describe('whatsapp', () => {
  it.each([['(61) 99999-8888', '5561999998888'], ['061 99999-8888', '5561999998888'], ['+55 61 99999-8888', '5561999998888'], ['+1 415 555 0100', '14155550100'], ['', ''], ['99999-8888', null], ['abc', '']])('%s', (text, out) => {
    expect(normalizePhone(text)).toBe(out);
  });
  it('escapa a mensagem', () => {
    expect(whatsappLink('5561999998888', 'Casa & "Sol"', 'https://x/t')).toMatch(/^https:\/\/wa\.me\/5561999998888\?text=[^&"]+$/);
  });
});
