/** Last resort page: plain HTML, without scripts or styles from elsewhere. */
export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>No pudimos abrir la página · MenuyApp</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.55 system-ui,sans-serif;background:#fff;color:#0e0f0d;padding:24px;box-sizing:border-box}main{max-width:440px;text-align:center}h1{font-size:26px;margin:0 0 10px}p{color:#565c52;margin:0 0 24px}a{display:inline-block;padding:13px 24px;border-radius:99px;background:#ff5a1f;color:#0e0f0d;font-weight:800;text-decoration:none}</style></head>
<body><main><h1>No pudimos abrir la página</h1><p>Fue un problema nuestro, no tuyo. Espera un momento y vuelve a intentarlo.</p><a href="">Intentar de nuevo</a></main></body></html>`;
}
