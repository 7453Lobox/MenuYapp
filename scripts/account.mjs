import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
if (!process.env.MYSQL_URL) throw new Error('Configura MYSQL_URL');
const rl=createInterface({input:process.stdin,output:process.stdout});
const email=(await rl.question('Correo de la cuenta: ')).trim().toLowerCase();
if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw new Error('Correo no válido');
// Hide the password from terminal output; never accept it as a command argument.
async function passwordPrompt(){
 if(!process.stdin.isTTY) throw new Error('Ejecuta este comando en una terminal interactiva');
 rl.close(); process.stdout.write('Nueva contraseña (oculta): ');process.stdin.setRawMode(true);process.stdin.resume();
 return new Promise((resolve,reject)=>{let value='';const onData=buf=>{const s=buf.toString();for(const c of s){if(c==='\u0003'){done();reject(new Error('Cancelado'));return;}if(c==='\r'||c==='\n'){done();resolve(value);return;}if(c==='\u007f'){value=value.slice(0,-1);}else if(c>=' ')value+=c;}};const done=()=>{process.stdin.off('data',onData);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');};process.stdin.on('data',onData);});
}
const password=await passwordPrompt();
if(password.length<8 || Buffer.byteLength(password)>72 || !/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/\d/.test(password)||!/[^a-zA-Z0-9]/.test(password))throw new Error('Usa al menos 8 caracteres con mayúsculas, minúsculas, números y símbolos; máximo 72 bytes');
const hash=await bcrypt.hash(password,12),conn=await mysql.createConnection(process.env.MYSQL_URL);
try{
 await conn.beginTransaction();
 const [existing]=await conn.execute('SELECT id FROM accounts WHERE email=?',[email]);
 let id=existing[0]?.id;
 if(!id){
  const [admins]=await conn.execute("SELECT id FROM accounts WHERE is_superadmin=1 FOR UPDATE");
  if(admins.length)throw new Error('El SuperAdmin ya existe. Crea los demás accesos desde el panel.');
  id=randomUUID();await conn.execute('INSERT INTO accounts(id,email,password_hash,is_superadmin) VALUES (?,?,?,1)',[id,email,hash]);
 }else await conn.execute('UPDATE accounts SET password_hash=?,blocked=0,totp=NULL,totp_next=NULL,totp_codes=NULL,session_version=session_version+1 WHERE id=?',[hash,id]);
 await conn.execute('DELETE FROM sessions WHERE user_id=?',[id]);await conn.execute('DELETE FROM password_resets WHERE user_id=?',[id]);await conn.commit();console.log('Contraseña establecida. Entra en /ingresar.');
}catch(e){await conn.rollback();throw e;}finally{await conn.end();}
