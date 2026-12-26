/** What the Super Admin's reports look like. Shared by the server, the panel and the file for Excel. */
export const REPORTS = {
  ingresos: ['Ingresos', 'Qué entró, de quién y por qué medio.', true], cartera: ['Vencimientos y cobros', 'Quién debe, quién vence pronto y qué pruebas terminan.', false],
  restaurantes: ['Rendimiento por restaurante', 'Pedidos, ventas, visitas y cuántas visitas terminan en pedido.', true], riesgo: ['Clientes en riesgo', 'A quién llamar esta semana y por qué.', false],
  altas: ['Altas y ventas', 'De la visita a la web hasta el restaurante que paga.', true], platos: ['Platos y 3D', 'Lo más pedido en toda la plataforma y cuánto pesan los platos en 3D.', true],
} as const satisfies Record<string, readonly [string, string, boolean]>;
export type ReportId = keyof typeof REPORTS;
/** money: [amount in the currency's smallest unit, currency]. */
export type Cell = string | number | [number, string] | null;
export type Col = { label: string; type: 'text' | 'num' | 'date' | 'pct' | 'money' };
export type Report = { cards: { value: Cell; type: Col['type']; label: string; note?: string; bad?: boolean }[]; bars: { title: string; unit: string; money?: boolean; list: { label: string; n: number }[] } | null; cols: Col[]; rows: Cell[][]; note?: string };
