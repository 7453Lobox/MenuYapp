/** A cell that starts like a formula would run when the file is opened in Excel. */
const cell = (v: unknown) => { if (typeof v === 'number') return `"${String(v).replace('.', ',')}"`; let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
export const csv = (list: unknown[][]) => `\uFEFF${list.map((l) => l.map(cell).join(';')).join('\r\n')}`;
/** Browser only. */
export function download(name: string, list: unknown[][]) { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([csv(list)], { type: 'text/csv;charset=utf-8' })); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
