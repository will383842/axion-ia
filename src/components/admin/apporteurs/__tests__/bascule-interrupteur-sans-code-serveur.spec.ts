import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");
const sources = (code: string) => [...code.matchAll(/\bfrom\s+"([^"]+)"/g)].map((m) => m[1]);

// Une constante prise dans le registre a embarqué le client Prisma dans le navigateur.
describe("BasculeInterrupteurEquipe : aucun code serveur dans le navigateur", () => {
  it("n'importe que React et le fichier sans dépendance", () => {
    const code = lire("src/components/admin/apporteurs/BasculeInterrupteurEquipe.tsx");
    expect(sources(code)).toEqual([
      "react",
      "@/features/apporteurs-reseau/console/interrupteurs-bascule",
    ]);
  });

  it("le fichier partagé n'importe rien", () => {
    const code = lire("src/features/apporteurs-reseau/console/interrupteurs-bascule.ts");
    expect(code).not.toMatch(/^\s*(import|export\s.*\sfrom)\b/m);
    expect(code).not.toMatch(/\bimport\(/);
  });
});
