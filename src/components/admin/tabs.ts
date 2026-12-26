import { Armchair, Bike, ChefHat, CircleUserRound, CreditCard, HandCoins, LayoutDashboard, Paintbrush, QrCode, Settings2, Store, Users, UtensilsCrossed, Wallet, type LucideIcon } from "lucide-react";

export const TABS = ["dashboard", "caja", "mesas", "cocina", "entregas", "menu", "diseno", "qr", "ajustes", "cobros", "equipo", "sedes", "cuenta", "suscripcion", "pagos"] as const;
export type Tab = (typeof TABS)[number];
export const TAB_INFO: Record<Tab, { name: string; icon: LucideIcon; help: string }> = {
  dashboard: { name: "Inicio", icon: LayoutDashboard, help: "Ventas, pedidos y accesos rápidos." }, caja: { name: "Caja", icon: Wallet, help: "Pedidos, cobros y turno." }, mesas: { name: "Mesas", icon: Armchair, help: "Cuentas abiertas en el salón." },
  cocina: { name: "Cocina", icon: ChefHat, help: "Comandas en preparación." }, entregas: { name: "Mis entregas", icon: Bike, help: "Pedidos para llevar." }, menu: { name: "Carta", icon: UtensilsCrossed, help: "Platos, precios, fotos y agotados." },
  diseno: { name: "Diseño", icon: Paintbrush, help: "Plantilla, colores y letras." }, qr: { name: "Código QR", icon: QrCode, help: "Descarga e imprime el de tus mesas." },
  ajustes: { name: "Caja y entregas", icon: Settings2, help: "Impresora, pagos y domicilios." },
  cobros: { name: "Medios de pago", icon: HandCoins, help: "Dónde te pagan tus clientes." },
  equipo: { name: "Equipo", icon: Users, help: "Quién entra y qué puede hacer." }, sedes: { name: "Sedes", icon: Store, help: "Tus puntos de venta." },
  cuenta: { name: "Mi cuenta", icon: CircleUserRound, help: "Tus datos, sesiones y contraseña." }, suscripcion: { name: "Suscripción", icon: CreditCard, help: "Tu plan con MenuyApp." }, pagos: { name: "Pagos", icon: Wallet, help: "Pagar y ver tus comprobantes." },
};
/** Top menu. A group with one visible section is a plain link. */
export const NAV: { id: string; name: string; tabs: Tab[] }[] = [
  { id: "inicio", name: "Inicio", tabs: ["dashboard"] }, { id: "caja", name: "Caja", tabs: ["caja"] }, { id: "mesas", name: "Mesas", tabs: ["mesas"] }, { id: "cocina", name: "Cocina", tabs: ["cocina"] }, { id: "entregas", name: "Mis entregas", tabs: ["entregas"] },
  { id: "menu", name: "Mi menú", tabs: ["menu", "diseno", "qr"] }, { id: "config", name: "Configuración", tabs: ["ajustes", "cobros", "equipo", "sedes"] },
];
export const MINE: Tab[] = ["cuenta", "suscripcion", "pagos"];
