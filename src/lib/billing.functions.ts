import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { modulesMonthly, monthlyAmount, normalizeMode, PERIODS, planLabel } from './billing';
import { livePromos, paymentConcept, promoPrice } from './promos';
import { today } from './service';
import { cop } from './money';
const referenceSchema = z.object({reference:z.string().min(3).max(80)});

export const getBilling = createServerFn({method:'POST'}).handler(async () => {
  const {requireBillingActor} = await import('./billing-auth.server');
  const actor = await requireBillingActor();
  const {database,rows} = await import('./db.server');
  const {normalizeSub,normalizePayment,readPricing} = await import('./billing.server');
  const db=database();
  const pricing=await readPricing(db);
  const {normalizeLimits}=await import('./team-rules');
  const [lim]=await rows<{value:string|null}>(db,"SELECT value FROM site_settings WHERE tenant_id={T} AND `key`='role_limits'");
  let roleLimits=normalizeLimits(null);try{roleLimits=normalizeLimits(lim?.value?JSON.parse(lim.value):null);}catch{/* factory limits */}
  const [sub] = await rows<import('./billing.types').Subscription>(db,'SELECT plan,started_at,paid_until,cycle_end,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T}');
  const payments = await rows<import('./billing.types').Payment>(db,'SELECT id,reference,invoice_no,concept,months,amount,method,status,created_at,paid_at,period_start,period_end FROM payments WHERE tenant_id={T} ORDER BY created_at DESC LIMIT 1000');
  const [usage] = await rows<{cuentas:number}>(db,"SELECT COUNT(*) AS cuentas FROM user_roles WHERE tenant_id={T} ");
  const {getModules}=await import('./pos.server');
  const modules=await getModules(db).catch(()=>null);
  const {readProvider}=await import('./provider.server');
  const {readPromos,usedPromos}=await import('./promos.server');
  // Only what the restaurant may see and use by itself today.
  const promos=sub?livePromos(await readPromos(db),sub.plan,today(),await usedPromos(db,true)).filter(p=>p.visible):[];
  const {readService}=await import('./site.server');const service=await readService(db);
  const [arPaid]=await rows<{n:number}>(db,"SELECT COUNT(*) AS n FROM payments WHERE tenant_id={T} AND status='paid' AND JSON_EXTRACT(payload,'$.modules.ar')=true");
  const commission=await (await import('./commission.server')).mine().catch(()=>null);
  return {commission,service:{state:service.state,trialEnds:service.trialEnds},arPaid:Number(arPaid?.n??0)>0,promos,pricing,maxAccounts:Object.values(roleLimits).reduce((s,n)=>s+n,0),modules,sub:sub ? normalizeSub(sub) : null,payments:payments.map(normalizePayment),cuentas:Number(usage?.cuentas ?? 0),developer:actor.role==='superadmin',wompiReady:wompiReady(),provider:await readProvider(db)};
});

export const startPayment = createServerFn({method:'POST'})
  .inputValidator((d:unknown)=>z.object({kind:z.enum(['month','semester','year']),method:z.enum(['wompi','breb','nequi','bancolombia','daviplata']),amount:z.number().int().positive()}).parse(d))
  .handler(async ({data})=>{
    const {requireBillingActor} = await import('./billing-auth.server');
    const actor=await requireBillingActor();
    const {database,rows}=await import('./db.server');
    const {normalizeSub,readPricing}=await import('./billing.server');
    const db=database();
    const pricing=await readPricing(db);
    const [raw]=await rows<import('./billing.types').Subscription>(db,'SELECT plan,started_at,paid_until,cycle_end,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T}');
    if(!raw)throw new Error('No se encontró la suscripción');
    const s=normalizeSub(raw),months=PERIODS[data.kind].months;
    const {getModules}=await import('./pos.server');
    const monthly=monthlyAmount(s.plan,Number(s.extra_branches??0),modulesMonthly(await getModules(db),pricing),pricing);
    if(monthly<=0)throw new Error('Tu plan no tiene mensualidad');
    const {readProvider}=await import('./provider.server');
    const provider=await readProvider(db);
    if(data.method!=='wompi'&&!provider.accounts[data.method].on)return {ok:false as const,error:'Ese método de pago ya no está disponible. Elige otro.'};
    const reference=`MY-${Date.now()}-${crypto.randomUUID().slice(0,8)}`;
    const label=planLabel(s.plan,normalizeMode(s.plan,s.site_mode),pricing);
    const {readPromos,usedPromos}=await import('./promos.server');
    if(data.method==='wompi'&&!wompiReady())return {ok:false as const,error:'El pago con Wompi aún no está activado. Usa otro método o escríbenos.'};
    let amount=0,concept='';
    // The subscription row is the lock: two payments at once cannot take the same promotion.
    const conn=await db.getConnection();
    try{
      await conn.beginTransaction();
      await rows(conn,'SELECT plan FROM subscriptions WHERE tenant_id={T} FOR UPDATE');
      const live=livePromos(await readPromos(conn),s.plan,today(),await usedPromos(conn,true)).filter(p=>p.visible);
      const q=promoPrice(data.kind,monthly,pricing,live);
      if(q.amount!==data.amount){await conn.rollback();return {ok:false as const,error:'El valor cambió. Revisa el nuevo valor antes de pagar.',changed:true};}
      amount=q.amount;concept=paymentConcept(data.kind,label,q.percent,q.promo);
      await conn.execute("INSERT INTO payments(tenant_id,id,reference,concept,months,amount,method,status,created_by,notify_status,promo_id) VALUES ({T},?,?,?,?,?,?,'pending',?,'manual',?)",[crypto.randomUUID(),reference,concept,months,amount,data.method,actor.id,q.promo?.id??null]);
      await conn.commit();
    }catch(e){await conn.rollback();throw e;}finally{conn.release();}
    return finishPayment({method:data.method,amount,reference,concept});
  });

const wompiReady=()=>['WOMPI_PUBLIC_KEY','WOMPI_INTEGRITY_SECRET','WOMPI_EVENTS_SECRET','WOMPI_PRIVATE_KEY'].every(k=>!!process.env[k]);
/** Link to Wompi (PSE, Nequi, Bancolombia, cards) or the notice for a transfer, once the payment is registered. */
async function finishPayment(d:{method:string;amount:number;reference:string;concept:string}){
  await (await import('./session.server')).audit('payment.start',`${d.concept} · ${cop(d.amount)} · ${d.method==='breb'?'Bre-B':d.method}`,null,undefined,{ref:d.reference});
  const {tenant}=await import('./tenant.server');
  const {database}=await import('./db.server');
  const {sha256Hex}=await import('./billing.server');
  const origin=process.env['APP_ORIGIN']!,t=tenant();
  let url:string|null=null;
  if(d.method==='wompi'){
    const cents=d.amount*100,sig=await sha256Hex(`${d.reference}${cents}COP${process.env['WOMPI_INTEGRITY_SECRET']??''}`);
    url=`https://checkout.wompi.co/p/?${new URLSearchParams({'public-key':process.env['WOMPI_PUBLIC_KEY']??'',currency:'COP','amount-in-cents':String(cents),reference:d.reference,'signature:integrity':sig,'redirect-url':`${origin}/r/${t.slug}/admin?tab=suscripcion`})}`;
  }
  const {providerWa}=await import('./provider');
  const {readProvider}=await import('./provider.server');
  const message=`Nuevo pago por confirmar · ${t.name}\nConcepto: ${d.concept}\nMonto: ${cop(d.amount)} COP\nMétodo: ${d.method==='breb'?'Bre-B':d.method}\nReferencia: ${d.reference}\nConfirmar: ${origin}/superadmin?ref=${encodeURIComponent(d.reference)}`;
  return {ok:true as const,url,reference:d.reference,amount:d.amount,noticeUrl:providerWa(await readProvider(database()),message)};
}
const modulesIn=z.object({caja:z.boolean(),cocina:z.boolean(),mesero:z.boolean(),domicilios:z.boolean(),facturacion:z.boolean(),ar:z.boolean(),pagos:z.boolean().default(false)});
export type PayWith='wompi'|'breb'|'nequi'|'bancolombia'|'daviplata';
const payMethod=z.enum(['wompi','breb','nequi','bancolombia','daviplata']);
/**
 * «Arma tu plan»: buy a plan with its modules, or add modules to the one in use. The price is always calculated here,
 * and nothing is activated until the payment is confirmed.
 */
const buyInput=z.discriminatedUnion('kind',[
    z.object({kind:z.literal('plan'),plan:z.enum(['esencial','pro','multi']),mode:z.enum(['full','menu','landing']),extraBranches:z.number().int().min(0).max(200),modules:modulesIn,method:payMethod,amount:z.number().int().nonnegative()}),
    z.object({kind:z.literal('modules'),modules:modulesIn,method:payMethod,amount:z.number().int().nonnegative()}),
  ]);
export type BuyInput=z.infer<typeof buyInput>;
export const buy=createServerFn({method:'POST'})
  .inputValidator((d:unknown)=>buyInput.parse(d))
  .handler(async({data})=>{
    const {requireBillingActor}=await import('./billing-auth.server');const actor=await requireBillingActor();
    const {database,rows}=await import('./db.server');const {normalizeSub,readPricing}=await import('./billing.server');
    const {getModules}=await import('./pos.server');const {readProvider}=await import('./provider.server');const {readService}=await import('./site.server');
    const b=await import('./billing');
    const db=database(),pricing=await readPricing(db),provider=await readProvider(db);
    if(data.method==='wompi'?!wompiReady():!provider.accounts[data.method].on)return {ok:false as const,error:'Ese método de pago aún no está activo. Usa otro o escríbenos.'};
    const conn=await db.getConnection();
    const reference=`MY-${Date.now()}-${crypto.randomUUID().slice(0,8)}`;
    let amount=0,concept='';
    try{
      await conn.beginTransaction();
      const [raw]=await rows<import('./billing.types').Subscription>(conn,'SELECT plan,started_at,paid_until,cycle_end,site_mode,landing_bonus,extra_branches FROM subscriptions WHERE tenant_id={T} FOR UPDATE');
      if(!raw)throw new Error('No se encontró la suscripción');
      const sub=normalizeSub(raw),now=await getModules(conn);
      const [ar]=await rows<{n:number}>(conn,"SELECT COUNT(*) AS n FROM payments WHERE tenant_id={T} AND status='paid' AND JSON_EXTRACT(payload,'$.modules.ar')=true");
      let payload:import('./billing.server').Payload;
      if(data.kind==='plan'){
        const mode=b.normalizeMode(data.plan,data.mode),choice={plan:data.plan,mode,modules:data.modules,extraBranches:data.plan==='multi'?data.extraBranches:0};
        const quote=b.planQuote(choice,pricing);
        amount=quote.today-(Number(ar?.n??0)?quote.arSetup:0);
        concept=`Plan ${b.planLabel(data.plan,mode,pricing)} · anualidad y primer mes`;
        payload={plan:{plan:data.plan,mode,extraBranches:choice.extraBranches},modules:b.sellable(choice,pricing)};
      }else{
        const state=(await readService(conn)).state,days=b.daysLeft(sub.paid_until);
        if(state!=='active'||days<1){await conn.rollback();return {ok:false as const,error:'Primero elige tu plan o ponte al día con la mensualidad.'};}
        // Modules already paid stay; new ones must be on sale for this plan.
        const offer=b.sellable({plan:sub.plan as import('./billing').PlanId,mode:'full',modules:data.modules,extraBranches:0},pricing);
        const wanted=b.withNeeds(Object.fromEntries(b.MODULE_KEYS.map(k=>[k,now[k]||offer[k]])) as import('./billing').Modules);
        const added=b.MODULE_KEYS.filter(k=>wanted[k]&&!now[k]);
        if(!added.length){await conn.rollback();return {ok:false as const,error:'Elige al menos un módulo nuevo.'};}
        amount=b.upgradeAmount(now,wanted,days,pricing,Number(ar?.n??0)>0);
        concept=`Módulos: ${added.map(k=>b.MODULE_NAME[k]).join(', ')} · ${days} días`.slice(0,160);
        payload={modules:wanted};
      }
      if(amount!==data.amount){await conn.rollback();return {ok:false as const,error:'El valor cambió. Revisa el nuevo valor antes de pagar.',changed:true};}
      await conn.execute("INSERT INTO payments(tenant_id,id,reference,concept,months,amount,method,status,created_by,notify_status,payload) VALUES ({T},?,?,?,0,?,?,'pending',?,'manual',?)",[crypto.randomUUID(),reference,concept,amount,data.method,actor.id,JSON.stringify(payload)]);
      await conn.commit();
    }catch(e){await conn.rollback();throw e;}finally{conn.release();}
    return finishPayment({method:data.method,amount,reference,concept});
  });
/** Turning a module off is free and immediate; its data is kept in case it comes back. */
export const dropModule=createServerFn({method:'POST'}).inputValidator((d:unknown)=>z.object({module:z.enum(['caja','cocina','mesero','domicilios','facturacion','ar','pagos'])}).parse(d)).handler(async({data})=>{
  const {requireBillingActor}=await import('./billing-auth.server');const actor=await requireBillingActor();
  const {getModules,setModules}=await import('./pos.server');const {toggleModule}=await import('./billing');const {audit}=await import('./session.server');
  await setModules(toggleModule(await getModules(),data.module,false));await audit('modulo.retirar',data.module,actor.id);
  return {ok:true};
});
export const confirmPayment=createServerFn({method:'POST'}).inputValidator((d:unknown)=>referenceSchema.parse(d)).handler(async({data})=>{
  const {requireBillingActor}=await import('./billing-auth.server');await requireBillingActor(true);
  const {applyPayment}=await import('./billing.server');await applyPayment(data.reference);
  const {audit}=await import('./session.server');const {rows,database}=await import('./db.server');
  const [p]=await rows<{t:number;amount:number;concept:string}>(database(),'/*all-tenants*/ SELECT tenant_id AS t,amount,concept FROM payments WHERE reference=?',[data.reference]);
  await audit('payment.confirm',p?`${p.concept} · ${cop(Number(p.amount))}`:'',null,undefined,{ref:data.reference,...(p?{tenant:p.t}:{})});return {ok:true};
});
export const getPaymentForReview=createServerFn({method:'POST'}).inputValidator((d:unknown)=>referenceSchema.parse(d)).handler(async({data})=>{
  const {requireBillingActor}=await import('./billing-auth.server');await requireBillingActor(true);
  const {database,rows}=await import('./db.server');const {normalizePayment}=await import('./billing.server');
  const [p]=await rows<import('./billing.types').Payment&{restaurant:string}>(database(),'/*all-tenants*/ SELECT p.id,p.reference,p.invoice_no,p.concept,p.months,p.amount,p.method,p.status,p.created_at,p.paid_at,p.period_start,p.period_end,t.name AS restaurant FROM payments p JOIN tenants t ON t.id=p.tenant_id WHERE p.reference=?',[data.reference]);
  return {allowed:true as const,restaurant:p?.restaurant??'',payment:p?normalizePayment(p):null};
});
