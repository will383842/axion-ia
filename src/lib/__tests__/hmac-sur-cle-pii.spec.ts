// PR P : tout HMAC calculé directement sur PII_ENCRYPTION_KEY casse à la rotation (le trousseau ne couvre que le chiffrement).
// Cette liste est la DETTE connue (runbook R30, phase B interdite tant qu'elle n'est pas vide). Un nouveau fichier la fait échouer.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CONNUS = [
  "features/tour-de-france/chiffrement.ts",
  "lib/security/email-hash.ts",
  "server/audit-terrain/reception.ts",
  "server/guides-reseau/origines.ts",
];
const SRC = join(process.cwd(), "src");

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory())
      return n === "__tests__" || n === "node_modules" ? [] : fichiers(p);
    return /\.tsx?$/.test(p) && !/\.(spec|test)\.tsx?$/.test(p) ? [p] : [];
  });
}

describe("HMAC sur PII_ENCRYPTION_KEY", () => {
  it("seuls les quatre fichiers connus (dette du runbook R30) le font", () => {
    const trouves = fichiers(SRC)
      .filter((f) => {
        const s = readFileSync(f, "utf8");
        return s.includes("createHmac") && /PII_ENCRYPTION_KEY(?!S)/.test(s);
      })
      .map((f) => f.slice(SRC.length + 1).replaceAll("\\", "/"))
      .filter((f) => f !== "lib/pii-crypto.ts")
      .sort();
    expect(trouves).toEqual([...CONNUS].sort());
  });
});
