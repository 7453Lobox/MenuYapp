/** Outgoing email. Without SMTP_URL nothing is sent and the caller decides what to say. */
export const mailReady = () => !!process.env['SMTP_URL'] && !!process.env['SMTP_FROM'];
export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const url = process.env['SMTP_URL'], from = process.env['SMTP_FROM'];
  if (!url || !from) return false;
  const { default: nodemailer } = await import('nodemailer');
  try { await nodemailer.createTransport(url).sendMail({ from, to, subject, text }); return true; }
  catch { console.error('No se pudo enviar un correo'); return false; }
}
