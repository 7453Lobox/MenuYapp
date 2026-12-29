// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it.skipIf(process.getuid?.() !== 0)("las copias pasan a una carpeta que solo abre root, sin seguir accesos directos", () => {
  const t = mkdtempSync(join(tmpdir(), "copias-")), old = join(t, "app/copias"), to = join(t, "seguras");
  const run = () => execFileSync("bash", ["-c", `set -euo pipefail; . deploy/comun.sh; CARPETA=${t}/app; RESPALDOS=${to}; carpeta_copias; echo "$DIR"`], { encoding: "utf8" });
  try {
    mkdirSync(join(old, ".trabajo.x"), { recursive: true }); writeFileSync(join(t, "secreto"), "no tocar", { mode: 0o644 });
    for (const f of ["20261201-041500.sql.gz", "20261201-041500.env", ".ultima-nube"]) writeFileSync(join(old, f), f, { mode: 0o644 });
    symlinkSync(join(t, "secreto"), join(old, "20261202-041500.env"));
    expect(run()).toContain(to);
    expect(readdirSync(to).sort()).toEqual([".ultima-nube", "20261201-041500.env", "20261201-041500.sql.gz"]);
    expect(statSync(to).mode & 0o777).toBe(0o700); expect(statSync(join(to, "20261201-041500.env")).mode & 0o777).toBe(0o600);
    expect(lstatSync(join(old, "20261202-041500.env")).isSymbolicLink()).toBe(true); expect(statSync(join(t, "secreto")).mode & 0o777).toBe(0o644);
    rmSync(join(old, "20261202-041500.env")); run(); expect(existsSync(old)).toBe(false); run();
  } finally { rmSync(t, { recursive: true, force: true }); }
});
