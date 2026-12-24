/** Country, currency, time zone and phone rules. Language is a separate choice. */
export type Country = { code: string; name: string; currency: Currency; tz: string; dial: string; phone: RegExp; phoneHint: string; pay: string[] };
export type Currency = 'COP' | 'MXN' | 'EUR' | 'USD' | 'BRL';
export const CURRENCIES: Record<Currency, { decimals: 0 | 2; locale: string; symbol: string; step: number; round: number }> = {
  COP: { decimals: 0, locale: 'es-CO', symbol: '$', step: 500, round: 100 },
  MXN: { decimals: 2, locale: 'es-MX', symbol: '$', step: 1, round: 100 },
  EUR: { decimals: 2, locale: 'es-ES', symbol: '€', step: 0.5, round: 10 },
  USD: { decimals: 2, locale: 'en-US', symbol: 'US$', step: 0.5, round: 5 },
  BRL: { decimals: 2, locale: 'pt-BR', symbol: 'R$', step: 0.5, round: 10 },
};
const c = (code: string, name: string, currency: Currency, tz: string, dial: string, phone: RegExp, phoneHint: string, pay: string[]): Country => ({ code, name, currency, tz, dial, phone, phoneHint, pay });
export const COUNTRIES: Country[] = [
  c('CO', 'Colombia', 'COP', 'America/Bogota', '57', /^3\d{9}$/, '300 123 4567', ['Efectivo', 'Nequi', 'Bancolombia', 'Daviplata', 'Tarjeta']),
  c('MX', 'México', 'MXN', 'America/Mexico_City', '52', /^\d{10}$/, '55 1234 5678', ['Efectivo', 'Tarjeta', 'Transferencia']),
  c('ES', 'España', 'EUR', 'Europe/Madrid', '34', /^[6789]\d{8}$/, '612 345 678', ['Efectivo', 'Tarjeta', 'Bizum']),
  c('US', 'Estados Unidos', 'USD', 'America/New_York', '1', /^\d{10}$/, '305 123 4567', ['Efectivo', 'Tarjeta', 'Transferencia']),
  c('BR', 'Brasil', 'BRL', 'America/Sao_Paulo', '55', /^\d{10,11}$/, '11 91234 5678', ['Efectivo', 'Tarjeta', 'Pix']),
  c('EC', 'Ecuador', 'USD', 'America/Guayaquil', '593', /^0?9\d{8}$/, '99 123 4567', ['Efectivo', 'Tarjeta', 'Transferencia']),
  c('PA', 'Panamá', 'USD', 'America/Panama', '507', /^6\d{7}$/, '6123 4567', ['Efectivo', 'Tarjeta', 'Transferencia']),
  c('FR', 'Francia', 'EUR', 'Europe/Paris', '33', /^0?[67]\d{8}$/, '6 12 34 56 78', ['Efectivo', 'Tarjeta']),
  c('DE', 'Alemania', 'EUR', 'Europe/Berlin', '49', /^0?1\d{9,10}$/, '151 23456789', ['Efectivo', 'Tarjeta']),
  c('IT', 'Italia', 'EUR', 'Europe/Rome', '39', /^3\d{8,9}$/, '312 345 6789', ['Efectivo', 'Tarjeta']),
  c('PT', 'Portugal', 'EUR', 'Europe/Lisbon', '351', /^9\d{8}$/, '912 345 678', ['Efectivo', 'Tarjeta']),
];
export const country = (code: string | null | undefined): Country => COUNTRIES.find((x) => x.code === code) ?? COUNTRIES[0]!;
/** WhatsApp as digits with the country code: a local number gets the code of its country. */
export const fullPhone = (v: string, code: string | null | undefined) => {
  const d = v.replace(/\D/g, ''), k = country(code);
  return k.phone.test(d) ? `${k.dial}${d.replace(/^0/, '')}` : d;
};
