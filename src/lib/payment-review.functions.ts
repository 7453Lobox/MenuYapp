import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { PROOF_MAX, PROOF_OK } from './payment-notice';
import { REFUND_VIA } from './payment-reverse';
import { safeErrors } from './access.functions';

const reference = z.string().min(3).max(80);
export const proofImage = z.string().max(Math.ceil(PROOF_MAX * 4 / 3) + 100, 'La captura pesa demasiado').regex(PROOF_OK, 'La captura no es válida. Usa una imagen JPG, PNG o WEBP.');
/** The restaurant: see its screenshot, change it, or cancel the notice to pay again. */
export const myPayment = createServerFn({ method: 'POST' }).middleware([safeErrors]).inputValidator((d: unknown) => z.discriminatedUnion('action', [
  z.object({ action: z.literal('image'), reference }), z.object({ action: z.literal('attach'), reference, image: proofImage }), z.object({ action: z.literal('cancel'), reference }),
]).parse(d)).handler(async ({ data }) => {
  await (await import('./billing-auth.server')).requireBillingActor();
  const m = await import('./payment-review.server');
  if (data.action === 'image') return { image: await m.myProof(data.reference) };
  const { must } = await import('./rate.server'), { tenantId } = await import('./tenant.server');
  must(`proof:${tenantId()}`, 20, 60 * 60_000);
  await m.changeMine(data.reference, data.action === 'attach' ? data.image : null);
  return { image: null };
});
const note = z.string().trim().min(4, 'Escribe el motivo').max(300);
/** SuperAdmin only: «Pagos por confirmar». */
export const paymentDesk = createServerFn({ method: 'POST' }).middleware([safeErrors]).inputValidator((d: unknown) => z.discriminatedUnion('action', [
  z.object({ action: z.literal('proof'), reference }), z.object({ action: z.literal('confirm'), reference }), z.object({ action: z.literal('resend'), reference, note }), z.object({ action: z.literal('reject'), reference, note }),
  z.object({ action: z.literal('reversePreview'), reference }), z.object({ action: z.literal('reverse'), d: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('void'), reference, note, was: z.number().int().min(0), takeBack: z.boolean(), tell: z.boolean() }),
    z.object({ kind: z.literal('refund'), reference, note, was: z.number().int().min(0), takeBack: z.boolean(), tell: z.boolean(), amount: z.number().int().min(1, 'Escribe cuánto devolviste').max(1_000_000_000), via: z.enum(REFUND_VIA), ref: z.string().trim().max(80) }),
  ]) }),
  z.object({ action: z.literal('thanks') }), z.object({ action: z.literal('saveThanks'), thanks: z.object({ subject: z.string().trim().min(3, 'Escribe el asunto').max(120), body: z.string().trim().min(10, 'Escribe el mensaje').max(2000), tips: z.array(z.string().max(300)).max(20), offer: z.boolean() }) }),
]).parse(d)).handler(async ({ data }) => {
  const actor = await (await import('./session.server')).requireSuperadmin();
  const m = await import('./payment-review.server'), none = { image: null, sent: null, thanks: null, preview: null };
  switch (data.action) {
    case 'proof': return { ...none, image: await m.superProof(data.reference) };
    case 'confirm': return { ...none, sent: await m.confirmHere(data.reference) };
    case 'resend': case 'reject': return { ...none, sent: await m.answer(data.reference, data.action === 'reject', data.note) };
    case 'reversePreview': return { ...none, preview: await (await import('./payment-reverse.server')).preview(data.reference) };
    case 'reverse': return { ...none, sent: await (await import('./payment-reverse.server')).reverse(actor.id, data.d) };
    case 'saveThanks': await m.saveThanks(data.thanks); break;
  }
  return { ...none, thanks: await m.readThanks() };
});
