import "./lib/error-capture";

import { randomBytes } from "node:crypto";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { hit } from "./lib/rate.server";
import { robotKey } from "./lib/robot.server";
import { visitorIp } from "./lib/client-ip";
import { findTenant, slugOf, withRequest } from "./lib/tenant.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

// Restart or shutdown: new visits stop at once, what is in progress has 3 seconds to finish and then the process
// ends. Without this, live connections and the database pool would keep the old process alive.
const stopping = globalThis as { __myStop?: boolean };
if (process.env["NODE_ENV"] === "production" && !stopping.__myStop) {
  stopping.__myStop = true;
  for (const sig of ["SIGTERM", "SIGINT"] as const) process.once(sig, () => { setTimeout(() => process.exit(0), 3000); });
}

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/** Address of the visitor. The forwarded headers are only believed when our own proxy (nginx) is in front. */
const ipOf = (request: Request) => (process.env["TRUST_PROXY"] === "1" ? visitorIp(request.headers) : "local");

const DEV = process.env["NODE_ENV"] !== "production";
function csp(nonce: string): string {
  const robot = robotKey() ? " https://challenges.cloudflare.com" : "";
  return [
    "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'self'", "form-action 'self' https://checkout.wompi.co https://appleid.apple.com",
    // model-viewer decodes 3D models with WebAssembly in a worker.
    `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'${robot}${DEV ? " 'unsafe-inline' 'unsafe-eval'" : ""}`,
    "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob: https:", "media-src 'self' blob:",
    // The till talks to the printer connector installed in the same computer.
    `connect-src 'self' data: blob: http://127.0.0.1:*${DEV ? " ws: wss:" : ""}`, `frame-src 'self' https://www.google.com${robot}`,
  ].join("; ");
}

/** Security headers, page status and cache rules in one place. */
function finish(request: Request, response: Response, nonce: string): Response {
  const headers = new Headers(response.headers), path = new URL(request.url).pathname;
  const html = (headers.get("content-type") ?? "").includes("text/html");
  let status = response.status;
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("permissions-policy", "camera=(self), microphone=(), geolocation=(), payment=(), xr-spatial-tracking=(self)");
  headers.set("cross-origin-opener-policy", "same-origin-allow-popups");
  if ((process.env["APP_ORIGIN"] ?? "").startsWith("https:")) headers.set("strict-transport-security", "max-age=31536000");
  // Test address: visible to people with the link, never in search engines.
  if (process.env["NOINDEX"] === "1") headers.set("x-robots-tag", "noindex, nofollow");
  if (html) {
    headers.set("content-security-policy", csp(nonce));
    // Chrome only says the phone model when the site asks for it; the log uses it.
    headers.set("accept-ch", "Sec-CH-UA-Model");
    if (!headers.has("cache-control")) headers.set("cache-control", "no-cache");
  }
  // Restaurant in maintenance or closed: 503, so search engines do not index it as the real page.
  if (headers.has("x-my-closed")) {
    headers.delete("x-my-closed");
    headers.set("cache-control", "no-store");
    if (html) { headers.set("retry-after", "3600"); if (status === 200) status = 503; }
  }
  // Panels and the API never belong in a search engine or an AI index.
  if (/^\/(r\/[^/]+\/admin|panel|mi-cuenta|superadmin|ingresar|reset-password|api)(\/|$)/.test(path)) headers.set("x-robots-tag", "noindex, nofollow, noarchive, noai, noimageai");
  return new Response(response.body, { status, statusText: response.statusText, headers });
}

void import("./lib/commission.server").then((m) => m.startCommissions());
void import("./lib/payment-review.server").then((m) => m.startProofCleaning());
const slow = () => new Response("Demasiadas solicitudes. Espera un momento.", { status: 429, headers: { "retry-after": "20", "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const nonce = randomBytes(16).toString("base64"), ip = ipOf(request);
    try {
      const url = new URL(request.url), slug = slugOf(request);
      const fn = url.pathname.startsWith("/_serverFn");
      // General limit per visitor. It is per restaurant too, because a dining room shares one address.
      const heavy = fn || request.method !== "GET";
      if (!hit(`${heavy ? "fn" : "get"}:${ip}:${slug ?? ""}`, heavy ? 1200 : 1500, 60_000)) return slow();
      const tenant = slug ? await findTenant(slug) : null;
      return await withRequest({ tenant, ip, nonce }, async () => {
        const handler = await getServerEntry();
        const response = await handler.fetch(request, env, ctx);
        return finish(request, await normalizeCatastrophicSsrResponse(response), nonce);
      });
    } catch (error) {
      console.error(error);
      return finish(request, new Response(renderErrorPage(), { status: 500, headers: { "content-type": "text/html; charset=utf-8" } }), nonce);
    }
  },
};
