/** Rules and words of voiding a payment or giving money back. Pure: panel, server and tests share them. */
import { cop } from "./money";
import { methodName } from "./payment-notice";

export type Reverse = { reference: string; note: string; /** What had been given back when the person looked at it. */ was: number; takeBack: boolean; tell: boolean } & ({ kind: "void" } | { kind: "refund"; amount: number; via: string; ref: string });
type P = { status: string; method: string; amount: number; refunded: number };
/** Why it cannot be done, or "". */
export const canVoid = (p: P) => (p.status !== "paid" ? "Solo se anula un pago confirmado." : p.refunded > 0 ? "Ya devolviste dinero de este pago, por eso no se puede anular." : p.method === "wompi" ? "Este dinero sí entró por Wompi. Usa «Devolver dinero»." : "");
export const canRefund = (p: P) => (p.status !== "paid" ? "Solo se devuelve un pago confirmado." : p.method === "promocion" || !p.amount ? "Fue una promoción: no hay dinero que devolver." : "");
/** What is left of a payment for the accounts. */
export const netOf = (p: { status: string; amount: number; refunded: number }) => (p.status === "paid" ? p.amount - p.refunded : 0);
export const REFUND_VIA = ["wompi", "breb", "nequi", "bancolombia", "daviplata", "transferencia", "efectivo"] as const;
export const WHY = {
  void: ["Lo registré dos veces.", "Me equivoqué de restaurante.", "Me equivoqué de valor o de plan.", "El dinero nunca llegó."],
  refund: ["Pagó dos veces.", "Canceló el servicio.", "Cobramos de más.", "Pidió su dinero de vuelta."],
};
export const reverseText = (d: { name: string; restaurant: string; reference: string; concept: string; note: string; amount: number; kind: "void" | "refund"; via: string }) => ({
  subject: d.kind === "void" ? "Anulamos un registro de pago" : "Te devolvimos dinero",
  text: `Hola, ${d.name || d.restaurant}:\n\n${d.kind === "void" ? `Anulamos un pago que estaba registrado en ${d.restaurant}.` : `Te devolvimos ${cop(d.amount)} COP por ${methodName(d.via)}.`}\nConcepto: ${d.concept}\nMotivo: ${d.note}\nReferencia: ${d.reference}\n\nLo ves en tu panel, en Suscripción. Si algo no cuadra, respóndenos y lo revisamos contigo.`,
});
