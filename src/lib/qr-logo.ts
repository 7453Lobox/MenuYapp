import { access } from "./access.functions";

export async function loadQrLogo(): Promise<string | null> {
  const r = (await access({ data: { action: "getQrLogo" } })) as { value?: string | null };
  return r.value ?? null;
}

export async function saveQrLogo(value: string | null): Promise<void> {
  await access({ data: { action: "setQrLogo", payload: { value } } });
}
