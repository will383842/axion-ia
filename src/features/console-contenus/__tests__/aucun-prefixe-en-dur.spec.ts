import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";

const RACINE = process.cwd();
const DOSSIERS = ["src/app/[locale]/(console-contenus)", "src/features/console-contenus"] as const;

function fichiers(dir: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dir)) {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiers(chemin));
    else if (/\.(tsx?|css)$/.test(nom)) sortie.push(chemin);
  }
  return sortie;
}

describe("console contenus : aucun préfixe d'administration écrit en dur", () => {
  const sauve = process.env["ADMIN_URL_PREFIX"];
  beforeEach(() => {
    delete process.env["ADMIN_URL_PREFIX"];
  });
  afterEach(() => {
    if (sauve === undefined) delete process.env["ADMIN_URL_PREFIX"];
    else process.env["ADMIN_URL_PREFIX"] = sauve;
  });

  it("aucun fichier de C/ ni de F/ ne contient la valeur de test du préfixe", () => {
    // Valeur de repli hors production, lue au même endroit que le site : elle n'est écrite nulle part ici.
    const valeurs = new Set<string>();
    const test = prefixeAdminAttendu();
    if (test) valeurs.add(test);
    if (sauve) valeurs.add(sauve);
    expect(valeurs.size).toBeGreaterThan(0);

    const tous = DOSSIERS.flatMap((d) => fichiers(join(RACINE, d)));
    expect(tous.length).toBeGreaterThan(10);
    for (const f of tous) {
      const src = readFileSync(f, "utf8");
      for (const v of valeurs) {
        expect(src.includes(v), `${f} contient le préfixe`).toBe(false);
      }
    }
  });

  it("aucune adresse /fr/<segment>/contenus construite à la main (tout passe par liens.ts)", () => {
    const tous = DOSSIERS.flatMap((d) => fichiers(join(RACINE, d))).filter(
      (f) => !/liens(\.spec)?\.tsx?$/.test(f) && !/__tests__/.test(f),
    );
    for (const f of tous) {
      const src = readFileSync(f, "utf8");
      expect(/["'`]\/fr\/[^"'`$]/.test(src), `${f} écrit une adresse /fr/ en dur`).toBe(false);
    }
  });
});
