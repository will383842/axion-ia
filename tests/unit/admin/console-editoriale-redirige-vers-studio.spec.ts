/**
 * AX-2 — l'ancienne console éditoriale n'a plus d'interface : chaque page
 * redirige (308) vers le Studio. L'export des données `Ed*` reste.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = resolve(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/console-editoriale");

function pages(dir: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dir)) {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...pages(chemin));
    else if (nom === "page.tsx") sortie.push(chemin);
  }
  return sortie;
}

describe("console éditoriale → Studio (AX-2)", () => {
  const liste = pages(RACINE);

  it("examine bien les 14 pages (contre-témoin)", () => {
    expect(liste).toHaveLength(14);
  });

  it("chaque page ne fait qu'auth + redirect + permanentRedirect, sans JSX, vers le Studio", () => {
    for (const p of liste) {
      const src = readFileSync(p, "utf8");
      expect(src, p).toContain("permanentRedirect");
      expect(src, p).toContain("auth()");
      expect(src, p).toMatch(/redirect\(`\/fr\/\$\{adminPrefix\}\/login`\)/);
      expect(src, p).toMatch(/ADMIN_LIENS_STUDIO|https:\/\/studio\.axion-ia\.com/);
      expect(src, p).not.toMatch(/<\/|\/>|return\s*\(?\s*</);
      expect(src, p).not.toContain("@/server/editorial");
      expect(src, p).not.toContain("@/components/admin/ui");
    }
  });

  it("l'export des données reste en place", () => {
    expect(existsSync(join(RACINE, "export/route.ts"))).toBe(true);
  });

  // Remplace « aucun fichier prisma/** n'a changé dans la PR » : ce contrôle ne visait que #2919, rougissait
  // pour toute PR touchant un seed, et s'arrêtait sans rien vérifier en CI (pas d'`origin/main`).
  it("retirer l'interface n'a retiré aucune donnée : les 25 modèles `Ed*` et leurs semis restent", () => {
    const schema = readFileSync(resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
    expect((schema.match(/^model Ed[A-Z]\w* \{/gm) ?? []).length).toBeGreaterThanOrEqual(25);
    for (const f of ["index.ts", "import-linkedin.ts", "import-production.ts"])
      expect(existsSync(resolve(process.cwd(), "prisma/seeds/editorial", f)), f).toBe(true);
  });
});
