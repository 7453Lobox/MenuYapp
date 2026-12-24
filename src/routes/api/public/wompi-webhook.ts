import { createFileRoute } from '@tanstack/react-router';
import { eventSchema,signatureText } from '@/lib/wompi';
export const Route=createFileRoute('/api/public/wompi-webhook')({server:{handlers:{POST:async({request})=>{
  const secret=process.env['WOMPI_EVENTS_SECRET'];
  if(!secret)return new Response('not configured',{status:503});
  if(Number(request.headers.get('content-length')??0)>65536)return new Response('too large',{status:413});
  const text=await request.text();if(text.length>65536)return new Response('too large',{status:413});
  let raw:unknown;try{raw=JSON.parse(text);}catch{return new Response('invalid event',{status:400});}
  const parsed=eventSchema.safeParse(raw);if(!parsed.success)return new Response('invalid event',{status:400});
  const ev=parsed.data,value=signatureText(ev,secret);if(!value)return new Response('bad signature',{status:401});
  const {sha256Hex,applyPayment}=await import('@/lib/billing.server');
  const {timingSafeEqual}=await import('node:crypto');
  const expected=await sha256Hex(value);
  if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(ev.signature.checksum,'hex')))return new Response('bad signature',{status:401});
  const tx=ev.data.transaction;
  if(tx.status==='APPROVED'){
    // Reference/amount/currency are also checked against Wompi, not unsigned webhook fields.
    const key=process.env['WOMPI_PRIVATE_KEY'];if(!key)return new Response('not configured',{status:503});
    const base=key.startsWith('prv_test_')?'https://sandbox.wompi.co/v1':'https://production.wompi.co/v1';
    try{
      const r=await fetch(`${base}/transactions/${encodeURIComponent(tx.id)}`,{headers:{Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(10000)});
      if(!r.ok)return new Response('verification unavailable',{status:503});
      const body=await r.json() as {data?:unknown};
      const verified=eventSchema.shape.data.shape.transaction.safeParse(body.data);
      if(!verified.success)return new Response('verification unavailable',{status:503});
      const v=verified.data;
      if(v.id!==tx.id||v.status!=='APPROVED'||v.reference!==tx.reference||v.amount_in_cents!==tx.amount_in_cents||v.currency!=='COP')return new Response('transaction mismatch',{status:400});
      await applyPayment(v.reference,{amountInCents:v.amount_in_cents,currency:v.currency});
    }catch{ return new Response('verification unavailable',{status:503}); }
  }
  return new Response('ok');
}}}});
