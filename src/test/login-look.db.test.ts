import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, lookInput, normalizeLook } from '@/lib/login-look';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
describe('pantalla de ingreso', () => {
  it('lo dañado vuelve a la foto original', () => {
    expect(normalizeLook(null)).toEqual(DEFAULT_LOOK);
    expect(normalizeLook({ pc: { src: 'https://otro.sitio/x.png', x: 1, y: 1, zoom: 1 }, blur: 900 })).toEqual(DEFAULT_LOOK);
    expect(normalizeLook({ pc: { ...DEFAULT_LOOK.pc, x: 10 }, blur: 4 })).toEqual({ ...DEFAULT_LOOK, pc: { ...DEFAULT_LOOK.pc, x: 10 }, blur: 4 });
  });
  it('no acepta direcciones de fuera ni otros archivos', () => {
    for (const src of ['https://otro.sitio/x.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'javascript:alert(1)', '']) expect(lookInput.safeParse({ ...DEFAULT_LOOK, pc: { ...DEFAULT_LOOK.pc, src } }).success).toBe(false);
  });
});
const url = process.env['TEST_MYSQL_URL'];
describe.skipIf(!url)('pantalla de ingreso guardada', () => {
  const lib = async () => { process.env['MYSQL_URL'] = url!; return import('@/lib/login-look.server'); };
  const count = async () => { const { database, rows } = await import('@/lib/db.server'); return Number((await rows<{ n: number }>(database(), 'SELECT COUNT(*) AS n FROM platform_media'))[0]!.n); };
  afterAll(async () => { await (await lib()).saveLook(null); });
  it('guarda la foto, borra la que ya no se usa y restaura', async () => {
    const { readLook, saveLook } = await lib();
    await saveLook({ ...DEFAULT_LOOK, pc: { src: PNG, x: 20, y: 30, zoom: 2 }, blur: 5 });
    const { look, custom } = await readLook();
    expect(custom).toBe(true); expect(look.pc.src).toMatch(/^\/api\/photo\/[a-f0-9]{24}$/); expect(look.blur).toBe(5); expect(await count()).toBe(1);
    await saveLook({ ...look, pc: { ...look.pc, zoom: 1 } }); expect((await readLook()).look.pc.src).toBe(look.pc.src); expect(await count()).toBe(1);
    await saveLook({ ...look, pc: DEFAULT_LOOK.pc }); expect(await count()).toBe(0);
    await saveLook(null); expect(await readLook()).toEqual({ look: DEFAULT_LOOK, custom: false });
  });
  it('rechaza un archivo disfrazado de foto', async () => {
    const { saveLook } = await lib();
    await expect(saveLook({ ...DEFAULT_LOOK, phone: { ...DEFAULT_LOOK.phone, src: 'data:image/png;base64,PHNjcmlwdD4=' } })).rejects.toThrow('La foto no es válida');
  });
});
