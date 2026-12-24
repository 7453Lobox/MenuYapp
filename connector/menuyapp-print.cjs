/**
 * Conector de impresoras MenuyApp.
 * Runs on the till PC and lets the web panel print tickets (ESC/POS) on local printers:
 *  - printers installed in Windows (USB, shared), sent in RAW mode through the print spooler;
 *  - network printers (Ethernet / Wi-Fi) on IP:9100.
 * Listens only on 127.0.0.1 and only accepts requests from the restaurant's site.
 */
'use strict';
const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const VERSION = '1.0.0';
const PORT = Number(process.env.MENUYAPP_PRINT_PORT || 17777);
const MAX_BODY = 2 * 1024 * 1024;
const DEFAULT_ORIGINS = ['https://menuyapp.com', 'https://menuyapp.xatrix.co', 'http://localhost:3000', 'http://127.0.0.1:3000'];

const baseDir = process.pkg ? path.dirname(process.execPath) : __dirname;
function loadOrigins() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(baseDir, 'config.json'), 'utf8'));
    if (Array.isArray(cfg.origins) && cfg.origins.length) return cfg.origins.map(String);
  } catch { /* defaults */ }
  return DEFAULT_ORIGINS;
}
const ORIGINS = loadOrigins();
const isWindows = process.platform === 'win32';
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'menuyapp-'));

const RAW_PS1 = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class MyRawPrint {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public class DOCINFO {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName; [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile; [MarshalAs(UnmanagedType.LPWStr)] public string pDataType; }
  [DllImport("winspool.Drv", EntryPoint="OpenPrinterW", SetLastError=true, CharSet=CharSet.Unicode)] public static extern bool OpenPrinter(string src, out IntPtr h, IntPtr pd);
  [DllImport("winspool.Drv", SetLastError=true)] public static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.Drv", EntryPoint="StartDocPrinterW", SetLastError=true, CharSet=CharSet.Unicode)] public static extern int StartDocPrinter(IntPtr h, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFO di);
  [DllImport("winspool.Drv", SetLastError=true)] public static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.Drv", SetLastError=true)] public static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.Drv", SetLastError=true)] public static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.Drv", SetLastError=true)] public static extern bool WritePrinter(IntPtr h, byte[] buf, int count, out int written);
  public static string Send(string printer, byte[] bytes) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) return "No se pudo abrir la impresora " + printer;
    var di = new DOCINFO(); di.pDocName = "MenuyApp"; di.pDataType = "RAW";
    try {
      if (StartDocPrinter(h, 1, di) == 0) return "No se pudo iniciar la impresion";
      StartPagePrinter(h); int w; bool ok = WritePrinter(h, bytes, bytes.Length, out w); EndPagePrinter(h); EndDocPrinter(h);
      return ok ? "" : "No se pudo enviar a la impresora";
    } finally { ClosePrinter(h); }
  }
}
"@
$r = [MyRawPrint]::Send($env:MENUYAPP_PRINTER, [IO.File]::ReadAllBytes($env:MENUYAPP_FILE))
if ($r) { [Console]::Error.WriteLine($r); exit 1 }
`;
const rawScript = path.join(work, 'raw.ps1');
fs.writeFileSync(rawScript, RAW_PS1, 'utf8');

function run(cmd, args, env) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { env: { ...process.env, ...env }, windowsHide: true, timeout: 20000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message || 'Error').toString().trim().split('\n')[0]));
      else resolve(stdout.toString());
    });
  });
}

async function listPrinters() {
  if (isWindows) {
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      'Get-CimInstance Win32_Printer | Select-Object Name,Default | ConvertTo-Json -Compress']);
    const parsed = out.trim() ? JSON.parse(out) : [];
    return (Array.isArray(parsed) ? parsed : [parsed]).map((p) => ({ name: String(p.Name), default: !!p.Default }));
  }
  try {
    const out = await run('lpstat', ['-a']);
    return out.split('\n').map((l) => l.split(' ')[0]).filter(Boolean).map((name) => ({ name, default: false }));
  } catch { return []; }
}

function printNetwork(host, port, bytes) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port, timeout: 8000 }, () => sock.end(bytes));
    sock.on('timeout', () => { sock.destroy(); reject(new Error(`La impresora ${host}:${port} no responde`)); });
    sock.on('error', (e) => reject(new Error(`No se pudo conectar con ${host}:${port} (${e.code || e.message})`)));
    sock.on('close', (hadError) => { if (!hadError) resolve(); });
  });
}

async function printSystem(name, bytes) {
  const file = path.join(work, `job-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
  fs.writeFileSync(file, bytes);
  try {
    if (isWindows) await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', rawScript], { MENUYAPP_PRINTER: name, MENUYAPP_FILE: file });
    else await run('lp', ['-d', name, '-o', 'raw', file]);
  } finally { fs.rm(file, { force: true }, () => {}); }
}

const validHost = (h) => typeof h === 'string' && /^[a-zA-Z0-9.-]{1,253}$/.test(h);

function send(res, status, body, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (origin) { headers['Access-Control-Allow-Origin'] = origin; headers['Access-Control-Allow-Private-Network'] = 'true'; }
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && !ORIGINS.includes(origin)) return send(res, 403, { error: 'Sitio no autorizado' });
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': origin || '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600', Vary: 'Origin',
    });
    return res.end();
  }
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/status') return send(res, 200, { ok: true, version: VERSION, platform: process.platform }, origin);
  if (req.method === 'GET' && url.pathname === '/printers') {
    return listPrinters().then((printers) => send(res, 200, { printers }, origin)).catch((e) => send(res, 500, { error: e.message }, origin));
  }
  if (req.method === 'POST' && url.pathname === '/print') {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { req.destroy(); } else chunks.push(c); });
    req.on('end', async () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const bytes = Buffer.from(String(body.data || ''), 'base64');
        if (!bytes.length) throw new Error('Ticket vacío');
        const t = body.target || {};
        if (t.type === 'network') {
          const port = Number(t.port) || 9100;
          if (!validHost(t.host) || port < 1 || port > 65535) throw new Error('Dirección de impresora no válida');
          await printNetwork(t.host, port, bytes);
        } else if (t.type === 'system' && typeof t.name === 'string' && t.name.length < 256) {
          await printSystem(t.name, bytes);
        } else throw new Error('Impresora no válida');
        send(res, 200, { ok: true }, origin);
      } catch (e) { send(res, 400, { error: e.message || 'No se pudo imprimir' }, origin); }
    });
    return;
  }
  send(res, 404, { error: 'No encontrado' }, origin);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log(`El conector ya está funcionando en el puerto ${PORT}.`); process.exit(0); }
  console.error(e); process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Conector de impresoras MenuyApp ${VERSION} listo en http://127.0.0.1:${PORT}`);
  console.log(`Sitios autorizados: ${ORIGINS.join(', ')}`);
});
process.on('exit', () => { try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* ignore */ } });
