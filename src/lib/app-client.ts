import { access } from './access.functions';
import type { AdminCategory, AdminItem } from './menu';
import type { LockInfo } from './service';
import type { MyRestaurant } from './session.server';
const notify=(event:string)=>window.dispatchEvent(new CustomEvent('my-auth',{detail:event}));
async function call(action: 'me'|'login'|'logout'|'idle'|'forgot'|'adminMenu'|'saveMenu'|'deleteMenu'|'saveCategory'|'deleteCategory'|'sortMenu'|'stock',payload?:unknown) {return access({data:{action,payload}});}
export const appClient = {
 auth: {
  async getUser() {const r=await call('me');const me='restaurants' in r&&'canPay' in r?r:null;return {data:{user:'user' in r?r.user:null,locked:('locked' in r?r.locked:null) as LockInfo|null,canPay:!!me?.canPay,superadmin:!!me?.superadmin,restaurants:me?.restaurants??[]}};},
  onAuthStateChange(cb:(event:string,session:unknown)=>void) {const listener=()=>{void call('me').then(r=>cb('user' in r && r.user?'SIGNED_IN':'SIGNED_OUT','user' in r?r.user:null));};window.addEventListener('my-auth',listener);return {data:{subscription:{unsubscribe:()=>window.removeEventListener('my-auth',listener)}}};},
  async signInWithPassword(p:{email:string;password:string;code?:string;robot?:string;next?:string;join?:string}):Promise<{error:Error|null;code?:boolean;temp?:boolean;join?:{renew:boolean};locked?:LockInfo;superadmin?:boolean;restaurants?:MyRestaurant[]}> {try {const r=await call('login',p);if('temp' in r&&r.temp)return {error:null,temp:true};if('join' in r&&r.join)return {error:null,join:{renew:r.renew}};if('code' in r&&r.code)return {error:null,code:true};if('locked' in r&&r.locked)return {error:null,locked:r.locked};notify('SIGNED_IN');return {error:null,superadmin:'superadmin' in r&&!!r.superadmin,restaurants:'restaurants' in r?r.restaurants??[]:[]};}catch(e){return {error:e instanceof Error?e:new Error('No se pudo ingresar')}}},
  async signOut(idle=false){await call(idle?'idle':'logout');notify('SIGNED_OUT');},
  async resetPasswordForEmail(email:string,robot?:string){try{await call('forgot',{email,robot});return {error:null};}catch(e){return {error:e instanceof Error?e:new Error('No se pudo completar')}}},
 },
};
export async function adminMenu() { const r = await call('adminMenu'); if (!('menu' in r) || !r.menu) throw new Error('No se pudo cargar la carta'); return r.menu; }
export const saveMenu = (i: AdminItem) => call('saveMenu', i);
export const deleteMenu = (id: string) => call('deleteMenu', { id });
export const saveCategory = (c: AdminCategory) => call('saveCategory', c);
export const deleteCategory = (id: string) => call('deleteCategory', { id });
export const sortMenu = (kind: 'categories' | 'menu_items', ids: string[]) => call('sortMenu', { kind, ids });
export const setStock = (item_id: string, sold_out: boolean) => call('stock', { item_id, sold_out });
