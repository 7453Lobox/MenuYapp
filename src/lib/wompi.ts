import { z } from 'zod';
const Tx=z.object({id:z.string().min(1).max(100),reference:z.string().min(3).max(80),status:z.string().max(40),amount_in_cents:z.number().int().positive(),currency:z.string().length(3)}).passthrough();
export const eventSchema=z.object({event:z.literal('transaction.updated'),timestamp:z.number().int().nonnegative(),data:z.object({transaction:Tx}),signature:z.object({properties:z.array(z.string()).min(3).max(10),checksum:z.string().regex(/^[a-fA-F0-9]{64}$/)})});
/** Require signed identity, amount and status; accept only scalar transaction fields. */
export function signatureText(event:z.infer<typeof eventSchema>,secret:string):string|null {
  const props=event.signature.properties;
  if(!['transaction.id','transaction.status','transaction.amount_in_cents'].every(p=>props.includes(p)))return null;
  const values=[];
  for(const path of props){
    if(!/^transaction\.[a-z_]+$/.test(path))return null;
    const v=event.data.transaction[path.slice('transaction.'.length)];
    if(typeof v!=='string'&&typeof v!=='number')return null;
    values.push(v);
  }
  return values.join('')+event.timestamp+secret;
}
