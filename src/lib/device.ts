/** What kind of phone or computer is visiting, to know which ones to test on. Pure. */
export type Device = { form: 'celular' | 'tablet' | 'computador'; device: string; os: string; browser: string };
const clean = (s: string, n: number) => s.replace(/[^\p{L}\p{N} .,_+()/″"-]/gu, '').trim().slice(0, n);
const MAKER: [RegExp, string][] = [
  [/^(SM|GT|SC|SCV|SHV)-/i, 'Samsung'], [/^(moto|XT\d)/i, 'Motorola'], [/^Pixel/i, 'Google'], [/^(Redmi|POCO|Mi |M\d{4}|2\d{3,}[A-Z0-9]+)/i, 'Xiaomi'],
  [/^CPH|^OPPO/i, 'OPPO'], [/^RMX/i, 'realme'], [/^(V\d{4}|vivo)/i, 'vivo'], [/^(TECNO|Infinix|Nokia|ZTE|HONOR|LG)/i, ''], [/^(ANE|ELE|VOG|JNY|MAR|STK|YAL|LYA|CLT)-/i, 'Huawei'],
];
/** Apple never says the model, but each screen size belongs to a few of them. */
const IPHONE: Record<string, string> = {
  '320x568': '4″', '375x667': '4,7″', '414x736': '5,5″', '375x812': '5,4 a 5,8″', '414x896': '6,1 a 6,5″', '390x844': '6,1″', '393x852': '6,1″', '402x874': '6,3″', '420x912': '6,5″', '428x926': '6,7″', '430x932': '6,7″', '440x956': '6,9″',
};
export function parseDevice(ua: string, hint: { model?: string; screen?: string; touch?: boolean } = {}): Device {
  const m = (re: RegExp) => re.exec(ua)?.[1] ?? '';
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && !!hint.touch), iphone = /iPhone|iPod/.test(ua), android = /Android/.test(ua);
  const os = iphone || ipad ? `iOS ${m(/OS (\d+)[_\d]* like Mac/) || m(/Version\/(\d+)/)}`.trim() : android ? `Android ${m(/Android (\d+)/)}`.trim()
    : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV/.test(ua) ? 'Facebook' : /TikTok|musical_ly|BytedanceWebview/i.test(ua) ? 'TikTok' : /WhatsApp/.test(ua) ? 'WhatsApp'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /EdgA?\/|EdgiOS/.test(ua) ? 'Edge' : /OPR\/|OPiOS/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  const form = ipad || (android && !/Mobile/.test(ua)) ? 'tablet' : iphone || android ? 'celular' : 'computador';
  let device = '';
  if (iphone) { const inch = IPHONE[(hint.screen ?? '').split('@')[0]!]; device = inch ? `iPhone de ${inch}` : 'iPhone'; }
  else if (ipad) device = 'iPad';
  else if (android) {
    // Recent Android browsers write "K" instead of the model and send the real one apart.
    let model = clean(hint.model ?? '', 40) || clean(m(/Android [\d.]+; (?:[a-z]{2}[-_][a-zA-Z]{2}; )?([^;)]+?)(?: Build\/[^;)]*)?[;)]/), 40);
    if (/^(K|wv|Mobile|Tablet)$/i.test(model)) model = '';
    const maker = MAKER.find(([re]) => re.test(model))?.[1] ?? '';
    device = model ? (maker && !model.toLowerCase().startsWith(maker.toLowerCase()) ? `${maker} ${model}` : model) : 'Android';
  } else device = os === 'macOS' ? 'Mac' : os === 'Windows' ? 'PC' : 'Computador';
  return { form, device: device.slice(0, 60), os: os.slice(0, 30), browser };
}
export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|curl|wget|python|axios|headless|lighthouse|pingdom|uptime|monitor/i.test(ua);
