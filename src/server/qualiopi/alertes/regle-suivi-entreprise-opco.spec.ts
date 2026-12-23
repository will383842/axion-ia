/**
 * Lot OPCO A8 — alertes « à appeler » : le texte nomme l'entreprise et donne
 * le téléphone du contact (lien `tel:` en console seulement), la cible mène à
 * la session.
 */

import { describe, expect, it } from "vitest";
import type { ContexteSuivi } from "@/server/qualiopi/financements/suivi-entreprise/lecture";
import { NOM_OPCO_A_PRECISER } from "@/server/qualiopi/financements/opco-referentiel";
import { candidatsSuiviEntreprise } from "./regle-suivi-entreprise-opco";
import { segmentsAvecTelephone } from "./telephone-message";

const midi = (j: string) => new Date(`${j}T10:00:00.000Z`);

function contexte(tel: string | null, relances: number): ContexteSuivi {
  const messages = [
    { etape: "envoi" as const, rang: 0, jourParis: "2026-10-01" },
    ...Array.from({ length: relances }, (_, i) => ({
      etape: "relance_depot" as const,
      rang: i + 1,
      jourParis: `2026-10-0${i + 5}`,
    })),
  ].map((m) => ({
    ...m,
    question: "depot" as const,
    envoyeLe: midi(m.jourParis),
    reponse: null,
    reponduLe: null,
  }));
  return {
    brut: {} as ContexteSuivi["brut"],
    sessionId: "t1",
    numeroSession: "AXI-SESS-2026-042",
    intituleFormation: "IA",
    dateDebutSession: midi("2026-11-16"),
    entreprise: {
      id: "c1",
      raisonSociale: "ACME SAS",
      contactNom: "Claire Martin",
      contactCivilite: null,
      contactPrenom: null,
      contactNomFamille: null,
      contactEmail: "rh@acme.fr",
      contactTelephone: tel,
    },
    opco: "atlas",
    nomOpco: "Atlas",
    dateLimiteDepot: null,
    dossier: {
      statut: "a_monter",
      depotFaitLe: null,
      accordEcritLe: null,
      accordAt: null,
      envoyeAt: null,
      dateDebutSession: midi("2026-11-16"),
      dateLimiteDepot: null,
    },
    suivi: {
      id: "s1",
      envoyeLe: midi("2026-10-01"),
      relancesArreteesLe: null,
      refusDeclareLe: null,
      messages,
    },
  };
}

describe("alertes « à appeler »", () => {
  it("🔴 après trois relances : nom de l'entreprise, téléphone, cible session", () => {
    const [a] = candidatsSuiviEntreprise([contexte("06 12 34 56 78", 3)], midi("2026-10-14"));
    expect(a).toMatchObject({
      code: "entreprise_a_appeler_depot",
      cibleType: "TrainingSession",
      cibleId: "t1",
    });
    expect(a!.message).toContain("ACME SAS");
    expect(a!.message).toContain("06 12 34 56 78");
    expect(a!.message).toContain("page Financement");
    // Le nom de la personne n'est pas nécessaire : l'entreprise et le numéro suffisent.
    expect(a!.message).not.toContain("Claire Martin");
  });

  it("sans téléphone en base : le message le dit", () => {
    const [a] = candidatsSuiviEntreprise([contexte(null, 3)], midi("2026-10-14"));
    expect(a!.message).toContain("aucun téléphone sur la fiche client");
  });

  it("deux relances : pas encore d'alerte", () => {
    expect(candidatsSuiviEntreprise([contexte("06 12 34 56 78", 2)], midi("2026-10-14"))).toEqual(
      [],
    );
  });

  it("console : le numéro devient un lien tel:, seulement pour ces codes", () => {
    const s = segmentsAvecTelephone(
      "entreprise_a_appeler_depot",
      "Appelez le contact au 06 12 34 56 78, puis…",
    );
    expect(s.find((x) => x.tel)).toEqual({ texte: "06 12 34 56 78", tel: "0612345678" });
    expect(segmentsAvecTelephone("autre_code", "SIRET 01234567890123")).toEqual([
      { texte: "SIRET 01234567890123", tel: null },
    ]);
    expect(
      segmentsAvecTelephone("opco_refus_a_traiter", "SIRET 01234567890123").some((x) => x.tel),
    ).toBe(false);
  });
  it("le message de « réponse attendue » n'emploie pas le vocabulaire de financement tiers", () => {
    const mots = new RegExp("op" + "cos?\\b|pris(e|es)? en " + "charge|finan" + "ceurs?", "i");
    const base = contexte("06 12 34 56 78", 0);
    const deposeAvecRelances: ContexteSuivi = {
      ...base,
      dossier: { ...base.dossier, depotFaitLe: midi("2026-10-05") },
      suivi: {
        ...base.suivi,
        messages: [3, 4, 5].map((n) => ({
          etape: "relance_reponse" as const,
          rang: n,
          jourParis: `2026-10-0${n}`,
          question: "reponse" as const,
          envoyeLe: midi(`2026-10-0${n}`),
          reponse: null,
          reponduLe: null,
        })),
      },
    } as ContexteSuivi;
    const procheDuDebut: ContexteSuivi = {
      ...base,
      dossier: { ...base.dossier, depotFaitLe: midi("2026-10-05") },
    };
    for (const c of [deposeAvecRelances, procheDuDebut]) {
      const a = candidatsSuiviEntreprise([c], midi("2026-11-14")).find(
        (x) => x.code === "entreprise_a_appeler_reponse_opco",
      );
      expect(a).toBeDefined();
      expect(a!.message).not.toMatch(mots);
      expect(a!.message).toContain("organisme tiers");
    }
  });
});

describe("repli « à préciser » (L11-S2)", () => {
  it("🔴 le message ne montre ni le mot interne ni « à préciser »", () => {
    const base = contexte("06 12 34 56 78", 3);
    const alertes = candidatsSuiviEntreprise(
      [{ ...base, nomOpco: NOM_OPCO_A_PRECISER }],
      midi("2026-10-14"),
    );
    expect(alertes.length).toBeGreaterThan(0);
    for (const a of alertes) {
      expect(a.message).not.toMatch(/opco|à préciser/i);
      expect(a.message).toContain("l'organisme tiers (non renseigné sur la fiche client)");
    }
  });
});
