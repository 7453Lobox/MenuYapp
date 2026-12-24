import { LockKeyhole, MessageCircle } from "lucide-react";
import { useBrand } from "@/lib/brand-context";
import { DEFAULT_PROVIDER, providerWa } from "@/lib/provider";
import { dayLabel, type LockInfo } from "@/lib/service";

/** What the team sees instead of the panel while the service is suspended or closed. */
export function LockedScreen({ lock, onBack }: { lock: LockInfo; onBack: () => void }) {
  const { name, logoSrc } = useBrand();
  const provider = { ...DEFAULT_PROVIDER, ...lock.provider };
  const suspended = lock.state === "suspended";
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <section className="lock-card" role="alert">
        {logoSrc && <img src={logoSrc} alt={name} />}
        <h1><LockKeyhole size={22} aria-hidden /> {suspended ? "Servicios suspendidos" : "Servicio cancelado"}</h1>
        <p>{suspended ? `El panel de administración de ${name} está en pausa. Tu carta sigue publicada y tu información está guardada.` : `El servicio de ${name} fue cancelado y el panel ya no está disponible.`}</p>
        {suspended && (
          <dl>
            <div><dt>Motivo</dt><dd>{lock.reason}</dd></div>
            <div><dt>Qué hacer para reactivarlo</dt><dd>{lock.action}</dd></div>
            {lock.until && <div><dt>Reactivación prevista</dt><dd>{dayLabel(lock.until)}</dd></div>}
          </dl>
        )}
        <a className="btn-wa" target="_blank" rel="noopener noreferrer" href={providerWa(provider, suspended ? `Hola, quiero reactivar los servicios de ${name}. Motivo de la suspensión: ${lock.reason}` : `Hola, quiero información sobre el servicio de ${name}.`)}><MessageCircle size={17} /> Escribir a {provider.name}</a>
        <button type="button" className="lock-back" onClick={onBack}>Entrar con otra cuenta</button>
      </section>
    </main>
  );
}
