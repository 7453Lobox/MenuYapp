/** Where a request comes from: address, country (told by Cloudflare) and equipment. */
import { getRequest } from '@tanstack/react-start/server';
import { parseDevice, type Device } from './device';
import { clientIp } from './tenant.server';

const safe = (v: string | null, n: number) => { try { return decodeURIComponent(v ?? '').replace(/["<>\\]/g, '').trim().slice(0, n); } catch { return ''; } };
export const countryOf = (h: Headers) => { const c = (h.get('cf-ipcountry') ?? '').toUpperCase(); return /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : ''; };
/** Only when «Add visitor location headers» is on in Cloudflare. */
export const cityOf = (h: Headers) => safe(h.get('cf-ipcity'), 60);
export const deviceOf = (h: Headers, hint: { model?: string; screen?: string; touch?: boolean } = {}): Device =>
  parseDevice((h.get('user-agent') ?? '').slice(0, 500), { ...hint, model: hint.model || safe(h.get('sec-ch-ua-model'), 40) });
export type Origin = Device & { ip: string; country: string };
export function origin(): Origin {
  try { const h = getRequest().headers; return { ip: clientIp(), country: countryOf(h), ...deviceOf(h) }; }
  catch { return { ip: '', country: '', form: 'computador', device: 'Servidor', os: '', browser: '' }; }
}
