import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PALIERS_FORMATION, TAUX_BPS, CONFERENCE_SANS_COMMISSION_DEPUIS } from "../../regles";
import { PREFIXE_AUTOFACTURE } from "../../commissions";
import { ECHEANCE_JOURS } from "../../autofacture-donnees";
import {
  APPROCHE_VIGILANCE_CENTS,
  SEUIL_VIGILANCE_CENTS,
  etatSeuilVigilance,
} from "@/lib/vigilance";
import {
  DELAI_VERSEMENT_JOURS,
  GRILLE_AFFICHEE,
  LIBELLE_COMMISSION_DUE,
  LIBELLE_VERSEMENT,
  PIECES_DEMANDEES_CENTS,
  PIECES_DEMANDEES_LIBELLE,
  PREFIXE_AUTOFACTURE_AFFICHE,
  VERSEMENT_BLOQUE_CENTS,
  VERSEMENT_BLOQUE_LIBELLE,
  dateLimiteVersement,
  libelleRegimeTva,
  libelleTauxBps,
} from "../regles-affichees";

const SOURCE = readFileSync(join(__dirname, "..", "regles-affichees.ts"), "utf8");
const JOUR = 24 * 3600 * 1000;

describe("règles affichées : chaque valeur égale sa source", () => {
  it("taux de la grille", () => {
    const ligne = (a: string) => GRILLE_AFFICHEE.find((l) => l.activite === a)!;
    expect(ligne("audit")).toMatchObject({ tauxBps: TAUX_BPS.audit, texte: "30 %" });
    expect(ligne("implementation")).toMatchObject({
      tauxBps: TAUX_BPS.implementation,
      texte: "15 %",
    });
    expect(ligne("site_web")).toMatchObject({ tauxBps: TAUX_BPS.site_web, texte: "15 %" });
    expect(libelleTauxBps(1500)).toBe("15 %");
  });
  it("formation : les paliers sont ceux de regles.ts", () => {
    const f = GRILLE_AFFICHEE.find((l) => l.activite === "formation");
    expect(f && "paliers" in f && f.paliers).toBe(PALIERS_FORMATION);
  });
  it("conférence et coaching : sans commission (conférence : date d'effet présente dans regles.ts)", () => {
    for (const a of ["conference", "coaching"]) {
      expect(GRILLE_AFFICHEE.find((l) => l.activite === a)).toMatchObject({
        tauxBps: 0,
        texte: "sans commission",
      });
    }
    expect(Number.isFinite(CONFERENCE_SANS_COMMISSION_DEPUIS.getTime())).toBe(true);
  });
  it("vigilance : 4 000 € / 5 000 € lus dans vigilance.ts", () => {
    expect(PIECES_DEMANDEES_CENTS).toBe(APPROCHE_VIGILANCE_CENTS);
    expect(VERSEMENT_BLOQUE_CENTS).toBe(SEUIL_VIGILANCE_CENTS);
    expect(PIECES_DEMANDEES_LIBELLE.replace(/\s/g, " ")).toMatch(/^4 000 €$/);
    expect(VERSEMENT_BLOQUE_LIBELLE.replace(/\s/g, " ")).toMatch(/^5 000 €$/);
    // Le comportement de la source colle aux libellés.
    const s = (n: number) =>
      etatSeuilVigilance({ cumulCents: 0, nouvelleCents: n, piecesValides: false });
    expect(s(PIECES_DEMANDEES_CENTS)).toEqual({ demander: true, attendre: false });
    expect(s(VERSEMENT_BLOQUE_CENTS)).toEqual({ demander: true, attendre: true });
  });
  it("autofacture : préfixe et délai égaux à ceux du serveur", () => {
    expect(PREFIXE_AUTOFACTURE_AFFICHE).toBe(PREFIXE_AUTOFACTURE);
    expect(DELAI_VERSEMENT_JOURS).toBe(ECHEANCE_JOURS);
  });
});

describe("TVA", () => {
  it("franchise : art. 293 B, jamais « non assujetti »", () => {
    expect(libelleRegimeTva("franchise_293b")).toBe("franchise en base, art. 293 B du CGI");
    for (const r of ["assujetti", "franchise_293b", null, undefined] as const)
      expect(libelleRegimeTva(r).toLowerCase()).not.toContain("non assujetti");
  });
});

describe("versement", () => {
  it("libellé neutre et commission due à 100 %", () => {
    expect(LIBELLE_VERSEMENT).toBe(
      "par virement groupé, au plus tard 30 jours après l'encaissement",
    );
    expect(LIBELLE_COMMISSION_DUE).toContain("100 %");
  });
  it("aucune date rendue ne dépasse l'encaissement + 30 jours", () => {
    for (const iso of ["2026-12-16T10:00:00Z", "2026-03-28T23:30:00Z", "2027-01-31T00:00:00Z"]) {
      const e = new Date(iso);
      const limite = dateLimiteVersement(e);
      expect(limite.getTime()).toBeLessThanOrEqual(e.getTime() + 30 * JOUR);
      expect(limite.getTime()).toBeGreaterThan(e.getTime());
    }
    expect(Number.isNaN(dateLimiteVersement(new Date("n'importe quoi")).getTime())).toBe(true);
  });
});

describe("textes interdits dans le module", () => {
  it.each(["le 5 du mois", "non assujetti", "Montants fictifs"])(
    "grep négatif : « %s »",
    (motif) => {
      // Le test lui-même ne contient pas la source : on lit le fichier du module.
      const lignes = SOURCE.split("\n").filter(
        (l) => !l.trim().startsWith("*") && !l.trim().startsWith("//") && !l.includes("Jamais"),
      );
      expect(lignes.join("\n").toLowerCase()).not.toContain(motif.toLowerCase());
    },
  );
  it("aucune date fixe écrite dans le module (hors commentaires)", () => {
    const code = SOURCE.split("\n")
      .filter((l) => !l.trim().startsWith("*") && !l.trim().startsWith("//"))
      .join("\n");
    expect(code).not.toMatch(/\d{4}-\d{2}-\d{2}|new Date\(\s*["'`]/);
  });
});
