import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { CenterPage, Logo } from "@/components/app/Pages";
import { AccountPanel } from "@/components/admin/AccountPanel";
import { LoginForm } from "@/components/admin/LoginForm";
import { appClient } from "@/lib/app-client";
import css from "@/panel.css?url";

export const Route = createFileRoute("/mi-cuenta")({
  ssr: false, head: () => ({ meta: [{ title: "Mi cuenta · MenuyApp" }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }] }), component: Page,
});
function Page() {
  const [s, setS] = useState<"loading" | "in" | "out">("loading");
  useEffect(() => { appClient.auth.getUser().then(({ data }) => setS(data.user ? "in" : "out")).catch(() => setS("out")); }, []);
  if (s === "loading") return <CenterPage><p>Cargando…</p></CenterPage>;
  if (s === "out") return <LoginForm next="/mi-cuenta" onIn={() => setS("in")} />;
  return <main className="adm ac-page"><header><a href="/ingresar" aria-label="MenuyApp, mis restaurantes"><Logo /></a><button type="button" className="btn-ghost sm" onClick={() => { void appClient.auth.signOut().then(() => window.location.replace("/ingresar")); }}><LogOut size={16} /> Cerrar sesión</button></header><h1>Mi cuenta</h1><AccountPanel onClosed={() => window.location.replace("/")} /></main>;
}
