// Audit d'argent n° 5 et 6 : ce qui devient juste le jour du 2.13, sans rien changer tant qu'il est éteint.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { prochainVersement } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/commissions/prochain-versement";
import { TrameEchangeApporteur } from "@/features/admin-imprimes/TrameEchangeApporteur";

import { CONTRAT_V2_12_MARKDOWN } from "../contrat-v2-12";
import { CONTRAT_V2_13_MARKDOWN, LIGNE_FORMATION_LONGUE_2_13 } from "../contrat-v2-13";
import { calculerCommissionSelonGrilleAvecRegle } from "../regles";

afterEach(() => vi.unstubAllEnvs());

describe("n° 5 : la formation de 3 jours ou plus", () => {
  it("est écrite au contrat 2.13, et à lui seul", () => {
    expect(CONTRAT_V2_13_MARKDOWN).toContain(LIGNE_FORMATION_LONGUE_2_13);
    expect(CONTRAT_V2_12_MARKDOWN).not.toContain("3 jours ou plus |");
  });

  it("le calcul donne déjà ce montant : 1 000 €, au prorata en cas de remise", () => {
    const calculer = (factureHtCents: number) =>
      calculerCommissionSelonGrilleAvecRegle({
        grille: "v3",
        activite: "formation",
        palier: "formation-generale-3j-plus",
        factureHtCents,
        quantite: 3,
      }).calcul;
    expect(calculer(570_000)).toMatchObject({ statut: "calculee", montantCents: 100_000 });
    expect(calculer(513_000)).toMatchObject({ statut: "calculee", montantCents: 90_000 });
  });
});

describe("n° 6 : les « 30 jours »", () => {
  const trame = () => renderToStaticMarkup(<TrameEchangeApporteur prenom="Camille" />);
  it("trame du candidat : 2.13 éteint, le texte d'avant ; allumé, au 10", () => {
    vi.stubEnv("APPORTEURS_CONTRAT_2_13", "");
    expect(trame()).toContain("Virement sous 30 jours au plus tard.");
    expect(trame()).not.toContain("le 10 du mois");
    // Le 2.13 exige la 2.11 et le versement mensuel (`contrat2_13Actif`).
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "true");
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    vi.stubEnv("APPORTEURS_CONTRAT_2_13", "true");
    expect(trame()).toContain("Virement au plus tard le 10 du mois suivant.");
    expect(trame()).not.toContain("Virement sous"); // « sous 30 jours » reste pour le remboursement
  });

  // Une pièce sans date affichable : la phrase générale du versement.
  const quand = (auDix: boolean) =>
    prochainVersement(
      {
        virements: [
          { echeanceLe: new Date("2030-01-01"), factureLe: new Date("2027-01-01"), prime: false },
        ],
        versementMensuel: auDix ? { auDix, resume: [], prochain: null } : undefined,
      } as never,
      new Date("2027-01-02"),
    )!.quand;
  it("prochain versement : la version signée décide", () => {
    expect(quand(false)).toContain("30 jours");
    expect(quand(true)).toContain("le 10 du mois");
    expect(quand(true)).not.toContain("30 jours");
  });
});
