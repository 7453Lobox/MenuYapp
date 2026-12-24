/** Networks of Cloudflare (https://www.cloudflare.com/ips-v4). Only when one of them called us is its header believed. */
const CF4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'];
const CF6 = ['2400:cb00:', '2606:4700:', '2803:f800:', '2405:b500:', '2405:8100:', '2a06:98c', '2c0f:f248:'];
const num = (ip: string) => ip.split('.').reduce((n, x) => n * 256 + Number(x), 0);
const V4 = CF4.map((c) => { const [ip, bits] = c.split('/') as [string, string]; const size = 2 ** (32 - Number(bits)); return [num(ip), num(ip) + size] as const; });
export const isCloudflare = (ip: string) => /^\d+(\.\d+){3}$/.test(ip) ? V4.some(([a, b]) => num(ip) >= a && num(ip) < b) : CF6.some((p) => ip.toLowerCase().startsWith(p));

/** Address of the visitor behind our nginx. nginx writes the address that really called; the rest of the headers can be invented. */
export function visitorIp(h: Headers): string {
  const caller = (h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',').at(-1) ?? '').trim();
  const cf = h.get('cf-connecting-ip')?.trim();
  return ((cf && isCloudflare(caller) ? cf : caller) || 'local').slice(0, 45);
}
