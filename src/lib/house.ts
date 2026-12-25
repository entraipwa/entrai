import type { House } from '../types';

export const PURPOSES = { venda: 'Venda', aluguel: 'Aluguel', temporada: 'Temporada' } as const;

export function formatPrice(house: Pick<House, 'price' | 'purpose'>): string {
  if (house.price === null) return '';
  const value = house.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: house.price % 1 ? 2 : 0 });
  return house.purpose === 'aluguel' ? `${value} por mês` : house.purpose === 'temporada' ? `${value} por dia` : value;
}

/** Resumo em itens curtos: "92 m²", "3 quartos"... Só o que foi preenchido. */
export function houseFacts(house: House): string[] {
  const count = (n: number | null, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
  return [
    ...(house.area ? [`${house.area.toLocaleString('pt-BR')} m²`] : []),
    ...count(house.bedrooms, 'quarto', 'quartos'),
    ...count(house.bathrooms, 'banheiro', 'banheiros'),
    ...count(house.parking, 'vaga', 'vagas'),
  ];
}

export const hasSheet = (house: House) => Boolean(house.description || house.price !== null || house.neighborhood || houseFacts(house).length);

/** Só números, com o código do Brasil quando faltar. Vazio se não for um telefone. */
export function normalizePhone(text: string): string | null {
  const international = text.trim().startsWith('+');
  let digits = text.replace(/\D/g, '');
  if (!digits) return '';
  if (!international) {
    digits = digits.replace(/^0+/, '');
    if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  }
  return digits.length >= 10 && digits.length <= 15 && (international || digits.length >= 12) ? digits : null;
}

export function whatsappLink(phone: string, title: string, tourUrl: string): string {
  const text = `Olá! Fiz o tour virtual de "${title}" e quero saber mais.\n${tourUrl}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** "1.250,50", "450000" ou "92,5" para número. Vazio = null; inválido = NaN. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/[^\d.,-]/g, '');
  if (!clean) return null;
  // Ponto seguido de 3 dígitos é separador de milhar.
  return Number(clean.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
}
