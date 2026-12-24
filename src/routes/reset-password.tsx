import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { brandFrom } from "@/lib/brand";
import { useBrand } from "@/lib/brand-context";
import { access } from "@/lib/access.functions";
import { PasswordField } from "@/components/admin/PasswordField";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: ({ matches }) => ({
    meta: [
      { title: `Nueva contraseña · Panel ${brandFrom(matches).name}` },
      { name: "description", content: `Crea una nueva contraseña para el panel de ${brandFrom(matches).name}.` },
      { property: "og:title", content: `Nueva contraseña · Panel ${brandFrom(matches).name}` },
      { property: "og:description", content: "Recuperación de acceso al panel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const { name, logoSrc } = useBrand();
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) { toast.error("Mínimo 8 caracteres"); return; }
    if (pw !== again) { toast.error("Las contraseñas no coinciden"); return; }
    setBusy(true);
    try { await access({data:{action:"reset",payload:{token:new URLSearchParams(window.location.search).get("token"),password:pw}}}); }
    catch(e) { toast.error(e instanceof Error?e.message:"El enlace venció");setBusy(false);return; }
    setBusy(false);
    toast.success("Contraseña actualizada");
    nav({ to: "/admin", replace: true });
  };
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border bg-card p-7 shadow-2xl space-y-4">
        <img src={logoSrc} alt={name} className="mx-auto h-24 w-24 object-contain" />
        <h1 className="text-center text-2xl text-primary">Nueva contraseña</h1>
        <PasswordField value={pw} onChange={setPw} placeholder="Nueva contraseña" />
        <PasswordField value={again} onChange={setAgain} placeholder="Repite la contraseña" />
        <button className="btn-fire w-full justify-center" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      </form>
    </main>
  );
}
