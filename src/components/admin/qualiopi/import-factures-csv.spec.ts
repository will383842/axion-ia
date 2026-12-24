/** Analyse du CSV de reprise d'historique : colonne facultative `regime_tva`. */
import { describe, expect, it } from "vitest";

import { parseCsv } from "./import-factures-csv";

const ENTETE = "numero;date_emission;client_nom;montant_ht;montant_ttc;statut";
const ligne = (numero: string, ht: string, ttc: string, regime?: string): string =>
  `${numero};2025-03-01;Client Exemple;${ht};${ttc};payee${regime === undefined ? "" : `;${regime}`}`;
const csv = (entete: string, ...lignes: string[]): string => [entete, ...lignes].join("\n");

describe("parseCsv — regime_tva", () => {
  it("fichier à l'ancien format : factures inchangées", () => {
    expect(parseCsv(csv(ENTETE, ligne("H-001", "100", "120")))).toEqual({
      factures: [
        {
          numero: "H-001",
          dateEmission: "2025-03-01",
          clientNom: "Client Exemple",
          montantHtCents: 10000,
          montantTtcCents: 12000,
          statut: "payee",
        },
      ],
      erreurs: [],
    });
  });

  it.each([
    ["assujetti", "assujetti"],
    ["exoneration_261", "exoneration_261"],
    ["franchise_293b", "franchise_293b"],
    ["  Franchise_293B ", "franchise_293b"],
    ["EXONERATION", "exoneration_261"],
    ["franchise", "franchise_293b"],
  ])("accepte la valeur « %s »", (saisie, attendu) => {
    const r = parseCsv(csv(`${ENTETE};regime_tva`, ligne("H-001", "100", "100", saisie)));
    expect(r.erreurs).toEqual([]);
    expect(r.factures[0]?.regimeTva).toBe(attendu);
  });

  it.each(["Régime TVA", "Régime", "REGIME_TVA"])("reconnaît l'en-tête « %s »", (titre) => {
    const r = parseCsv(csv(`${ENTETE};${titre}`, ligne("H-001", "100", "100", "franchise")));
    expect(r.factures[0]?.regimeTva).toBe("franchise_293b");
  });

  it("une valeur vide vaut absente", () => {
    const r = parseCsv(csv(`${ENTETE};regime_tva`, ligne("H-001", "100", "100", "  ")));
    expect(r.erreurs).toEqual([]);
    expect(r.factures[0]).not.toHaveProperty("regimeTva");
  });

  it("une valeur inconnue met la ligne de côté, avec une erreur de ligne", () => {
    const r = parseCsv(
      csv(
        `${ENTETE};regime_tva`,
        ligne("H-001", "100", "100", "exempte"),
        ligne("H-002", "100", "100", "franchise"),
      ),
    );
    expect(r.factures.map((f) => f.numero)).toEqual(["H-002"]);
    expect(r.erreurs).toHaveLength(1);
    expect(r.erreurs[0]).toContain("Ligne 2");
    expect(r.erreurs[0]).toContain("« exempte »");
  });

  it.each([
    ["100", "120", "franchise"],
    ["100", "120", "exoneration"],
    ["-100", "-120", "franchise"],
  ])("régime sans TVA avec TVA (HT %s, TTC %s, %s) : ligne de côté", (ht, ttc, regime) => {
    const r = parseCsv(
      csv(
        `${ENTETE};regime_tva`,
        ligne("H-001", ht, ttc, regime),
        ligne("H-002", "100", "120", "assujetti"),
      ),
    );
    expect(r.factures.map((f) => f.numero)).toEqual(["H-002"]);
    expect(r.erreurs).toHaveLength(1);
    expect(r.erreurs[0]).toContain("H-001");
  });

  it("sans montant TTC, la TVA est nulle : régime sans TVA accepté", () => {
    const r = parseCsv(csv(`${ENTETE};regime_tva`, ligne("H-001", "100", "", "franchise")));
    expect(r.erreurs).toEqual([]);
    expect(r.factures[0]?.regimeTva).toBe("franchise_293b");
  });

  it("assujetti à TVA nulle reste accepté", () => {
    const r = parseCsv(csv(`${ENTETE};regime_tva`, ligne("H-001", "100", "100", "assujetti")));
    expect(r.erreurs).toEqual([]);
    expect(r.factures[0]?.regimeTva).toBe("assujetti");
  });
});
