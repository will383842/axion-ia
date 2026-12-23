import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXCLUSIONS_EXPORT_DOSSIER } from "../rgpd-dossier-client";

/**
 * Relecture du socle des avis (PR #2987) : une table qu'un code de src/ remplit ne peut pas rester dans
 * EXCLUSIONS_EXPORT_DOSSIER (« vide, aucun écran ne l'alimente ») — l'export art. 15 doit la couvrir.
 */
const TABLES = [
  { modele: "CollaboratorReview", ecriture: "collaboratorReview.create" },
  { modele: "ReviewInvitation", ecriture: "reviewInvitation.create" },
];

function fichiers(dir: string, out: string[] = []): string[] {
  for (const nom of readdirSync(dir)) {
    const p = join(dir, nom);
    if (statSync(p).isDirectory()) {
      if (nom !== "node_modules" && nom !== "__tests__") fichiers(p, out);
    } else if (/\.(ts|tsx)$/.test(nom) && !/\.spec\./.test(nom)) out.push(p);
  }
  return out;
}

describe("avis : aucune écriture tant que la table est exclue de l'export", () => {
  const sources = fichiers(join(process.cwd(), "src")).map((f) => ({
    f,
    t: readFileSync(f, "utf8"),
  }));
  const exclus = new Set(EXCLUSIONS_EXPORT_DOSSIER.map((e) => e.modele));
  for (const { modele, ecriture } of TABLES) {
    it(`${modele} : exclue de l'export ⇒ aucun fichier de src/ ne l'écrit`, () => {
      if (!exclus.has(modele)) return;
      const fautifs = sources.filter((s) => s.t.includes(ecriture)).map((s) => s.f);
      expect(fautifs, `${ecriture} dans un modèle exclu de l'export`).toEqual([]);
    });
  }
});
