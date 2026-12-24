import type { ReactNode } from "react";

/** MenuyApp wordmark: a serving dome whose steam is a check of "order received". */
export function Logo({ dark = false, size = 34 }: { dark?: boolean; size?: number }) {
  return (
    <span className="my-logo" style={{ fontSize: size * 0.62 }}>
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
        <rect width="48" height="48" rx="13" fill="#FF5A1F" />
        <path d="M9 34c1.2-9.3 7.4-15 15-15s13.8 5.7 15 15z" fill="#0E0F0D" />
        <rect x="7" y="36.5" width="34" height="3.6" rx="1.8" fill="#0E0F0D" />
        <path d="M17.5 12.2l4.7 4.6 8.3-9" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <b>Menuy<i style={{ color: dark ? "#FF8A4C" : undefined }}>App</i></b>
    </span>
  );
}
export function CenterPage({ children }: { children: ReactNode }) {
  return <main className="my-center"><div><a href="/" aria-label="MenuyApp, inicio"><Logo /></a>{children}</div></main>;
}
export function NotFoundPage({ title = "Esta página no existe", text = "Puede que el enlace esté mal escrito o que la página haya cambiado de lugar." }: { title?: string; text?: string }) {
  return <CenterPage><h1>{title}</h1><p>{text}</p><a className="btn-fire" href="/">Ir al inicio</a></CenterPage>;
}
