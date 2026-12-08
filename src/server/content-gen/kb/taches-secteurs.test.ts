// @vitest-environment node
/** Champ `taches` de la matrice : au moins 8 par secteur, sans chiffre, sans motif interdit. */
import { describe, expect, it } from "vitest";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { SECTOR_PAIN_MATRIX } from "./sector-pain-matrix";
import { serialiserFicheSecteur, TACHES_PAR_SECTEUR } from "./taches-secteurs";

const SECTEURS = Object.keys(TACHES_PAR_SECTEUR) as (keyof typeof TACHES_PAR_SECTEUR)[];

describe("tâches par secteur", () => {
  it("couvre les 10 secteurs", () => {
    expect(SECTEURS).toHaveLength(10);
  });

  it.each(SECTEURS.map((s) => [s] as const))("%s : au moins 8 tâches, sans chiffre", (s) => {
    const taches = TACHES_PAR_SECTEUR[s];
    expect(taches.length).toBeGreaterThanOrEqual(8);
    expect(new Set(taches).size).toBe(taches.length);
    for (const t of taches) {
      expect(t).not.toMatch(/\d/);
      expect(t).toMatch(/^[^:]+ : \S/);
    }
    expect(
      detecterInterdits(taches.join("\n"), { actualite: false, financementPublicAutorise: false }),
    ).toEqual([]);
  });

  it("chaque entrée de la matrice porte les tâches de son secteur", () => {
    for (const e of SECTOR_PAIN_MATRIX) {
      expect(e.taches, `${e.secteur}/${e.verticale}`).toBe(TACHES_PAR_SECTEUR[e.secteur]);
    }
  });

  it("serialiserFicheSecteur rend une seule fiche", () => {
    const s = serialiserFicheSecteur("juridique");
    expect(s.match(/=== SECTEUR VISÉ/g)).toHaveLength(1);
    expect(s).toContain("- ");
  });

  it("le titre porte le libellé accentué du secteur, pas son slug", () => {
    expect(serialiserFicheSecteur("sante_medecine")).toContain(
      "=== SECTEUR VISÉ : Santé & médecine ===",
    );
    expect(serialiserFicheSecteur("sante_medecine")).not.toContain("sante medecine");
  });
});
