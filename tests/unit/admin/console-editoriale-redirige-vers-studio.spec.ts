/**
 * AX-2 — l'ancienne console éditoriale n'a plus d'interface : chaque page
 * redirige (308) vers le Studio. L'export des données `Ed*` reste.
 */
import { execFileSync } from "node:child_process";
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

  it("aucun fichier prisma/** n'a changé dans la PR", () => {
    const base = "origin/main";
    try {
      execFileSync("git", ["rev-parse", "--verify", base], { stdio: "ignore" });
    } catch {
      return; // pas d'origine disponible (copie sans historique)
    }
    const noms = execFileSync("git", ["diff", "--name-only", `${base}...HEAD`, "--", "prisma"], {
      encoding: "utf8",
    }).trim();
    expect(noms).toBe("");
  });
});
