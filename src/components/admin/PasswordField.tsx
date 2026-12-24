import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({ value, onChange, placeholder, autoComplete = "new-password" }: { value: string; onChange: (v: string) => void; placeholder: string; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="adm-field !pr-10" type={show ? "text" : "password"} placeholder={placeholder} aria-label={placeholder} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
    </div>
  );
}
