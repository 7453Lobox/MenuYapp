import { createFileRoute } from '@tanstack/react-router';
/** Summary for AI assistants: what MenuyApp is, what it costs and where to read more. */
export const Route = createFileRoute('/llms.txt')({ server: { handlers: { GET: async () => {
  const { origin } = await import('@/lib/seo');
  const { es } = await import('@/i18n/sales/es');
  const { readPricing } = await import('@/lib/billing.server');
  const { annualPrice, normalizeMode, MODULE_KEYS, MODULE_NAME } = await import('@/lib/billing');
  const { cop } = await import('@/lib/money');
  const b = origin(), p = await readPricing();
  const text = `# MenuyApp\n\n> ${es.seo['home']![1]}\n\nServicio de Xatrix Design para restaurantes de Colombia, México y España. Idiomas: español, inglés, portugués, francés, alemán e italiano. Dos formas de empezar: ${es.ways.diy.name} (${es.ways.diy.time.toLowerCase()}) y ${es.ways.done.name} (${es.ways.done.time.toLowerCase()}). Prueba de 14 días sin tarjeta.\n\n## Funciones\n${Object.entries(es.features).map(([k, f]) => `- [${f.name}](${b}/caracteristicas/${k}): ${f.lead}`).join('\n')}\n- [${es.nav.ar}](${b}/menu-3d): ${es.seo['ar']![1]}\n\n## Precios en pesos colombianos\n${p.plans.map((x) => `- ${x.name}: ${cop(annualPrice(x.id, normalizeMode(x.id, 'full'), false, p))} al año${x.monthly ? ` + ${cop(x.monthly)} al mes` : ''}`).join('\n')}\n${MODULE_KEYS.map((k) => `- Módulo ${MODULE_NAME[k]}: ${p.modules[k].soon ? 'próximamente' : `${cop(p.modules[k].price)} al mes`}`).join('\n')}\n\nDetalle: [Precios](${b}/precios)\n\n## Preguntas frecuentes\n${es.faq.items.map(([q, a]) => `### ${q}\n${a}`).join('\n\n')}\n\n## Contacto\n- hola@menuyapp.com\n- [${es.ways.done.name}](${b}/llave-en-mano)\n`;
  return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
} } } });
