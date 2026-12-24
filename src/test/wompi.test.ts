import {describe,it,expect} from 'vitest';
import {eventSchema,signatureText} from '../lib/wompi';
const ev={event:'transaction.updated',timestamp:1600000000,data:{transaction:{id:'tx1',status:'APPROVED',amount_in_cents:5000000,reference:'CB-test',currency:'COP'}},signature:{properties:['transaction.id','transaction.status','transaction.amount_in_cents'],checksum:'a'.repeat(64)}};
describe('Wompi event validation',()=>{
  it('concatenates signed fields in provider order',()=>{expect(signatureText(eventSchema.parse(ev),'secret')).toBe('tx1APPROVED50000001600000000secret');});
  it('rejects an unsigned amount',()=>{expect(signatureText(eventSchema.parse({...ev,signature:{...ev.signature,properties:['transaction.id','transaction.status','transaction.currency']}}),'secret')).toBeNull();});
  it('rejects nested or missing signed fields',()=>{expect(signatureText(eventSchema.parse({...ev,signature:{...ev.signature,properties:[...ev.signature.properties,'transaction.missing']}}),'secret')).toBeNull();});
  it('rejects malformed checksums and negative amounts',()=>{expect(eventSchema.safeParse({...ev,signature:{...ev.signature,checksum:'x'}}).success).toBe(false);expect(eventSchema.safeParse({...ev,data:{transaction:{...ev.data.transaction,amount_in_cents:-1}}}).success).toBe(false);});
});
