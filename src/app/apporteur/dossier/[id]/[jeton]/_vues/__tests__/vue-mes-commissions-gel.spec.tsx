// « Mes commissions » de l'espace actuel pendant un changement de compte : ni montant annoncé ni date.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  assemblerEspaceCommissions,
  type EspaceCommissionsVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { sansVirements } from "@/features/apporteurs-reseau/gel-affichage";

import { VueMesCommissions } from "../VueMesCommissions";

const PAYE = new Date("2026-12-03T10:00:00Z");
const ECHEANCE = new Date("2027-01-10T10:00:00Z");

const vue = (): EspaceCommissionsVue => {
  const base = assemblerEspaceCommissions({
    apporteurId: "a1",
    regimeTva: "franchise_293b",
    maintenant: new Date("2027-01-05T10:00:00Z"),
    presentations: [
      {
        id: "p1",
        denomination: "Entreprise une",
        recueAt: new Date("2026-10-01T10:00:00Z"),
        statut: "confirmee",
        contactEnvoyeAt: null,
        protegeeJusquAt: null,
      },
    ],
    reservations: [],
    commissions: [
      {
        id: "c1",
        presentationId: "p1",
        presentationApporteurId: "a1",
        parrainage: false,
        activite: "formation",
        palier: null,
        montantCents: 50_000,
        statut: "due",
        releveMois: null,
        autofactureNumero: "AXI-APP-2026-0001",
        autofactureEmiseAt: PAYE,
        avoirNumero: null,
        autofactureAttenteMotif: null,
        litigeDepuis: null,
        verseeAt: null,
        majAt: PAYE,
      },
    ],
    tronque: false,
    echeancesContrat: new Map([["AXI-APP-2026-0001", ECHEANCE]]),
    versementMensuel: { auDix: true, paiements: new Map([["AXI-APP-2026-0001", PAYE]]) },
  });
  const c = base.entreprises[0]!.commissions[0]!;
  return {
    ...base,
    horsEntreprise: [
      {
        ...c,
        cle: "prime",
        prime: true,
        etat: "facture_a_envoyer",
        numeroFacture: null,
        factureLe: null,
        echeanceLe: null,
        verification: { phase: "en_cours", avantLe: ECHEANCE },
      },
    ],
  };
};

const rendre = (v: EspaceCommissionsVue) =>
  renderToStaticMarkup(
    <VueMesCommissions
      dossier={{ id: "d1", prenom: "Camille" }}
      contexte={{ mode: "apporteur", base: "/x", id: "d1", jeton: "j1" } as never}
      vue={v}
      releves={[]}
      sousContrat={false}
    />,
  )
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const INDISPONIBLE = "Prochain virement : information indisponible pour le moment.";
const PHRASE = "Vos virements sont en attente pendant le changement de compte.";

describe("espace actuel, « Mes commissions » et virements gelés", () => {
  it("sans gel : le résumé, la date et les délais sont là", () => {
    const t = rendre(vue());
    expect(t).toContain("10 janvier");
    expect(t).toContain("le 10 du mois qui suit sa réception");
    expect(t).not.toContain(PHRASE);
  });

  it.each(["a_confirmer", "confirmee"] as const)(
    "gel « %s » : la phrase d'attente, aucune date, aucun virement annoncé",
    (virementsGeles) => {
      const t = rendre({ ...vue(), virementsGeles });
      expect(t).toContain(PHRASE);
      expect(t).not.toContain("10 janvier");
      expect(t).not.toContain("le 10 du mois qui suit sa réception");
      expect(t).not.toContain("Versement au plus tard");
      expect(t).not.toContain("Montant net, après déduction");
      // La commission reste, et sa facture reste téléchargeable.
      expect(t).toContain("Commission : 500,00 €");
      expect(t).toContain("Télécharger la facture AXI-APP-2026-0001");
    },
  );

  it("lecture en panne : le total du mois se tait avec les virements", () => {
    expect(vue().versementMensuel?.prochain?.htCents).toBe(50_000);
    expect(sansVirements(vue())).toMatchObject({
      virements: [],
      virementsIndisponibles: true,
      versementMensuel: { auDix: true, resume: [], prochain: null },
    });
  });

  it("gel illisible : « indisponible », et aucune date ni délai sur les lignes", () => {
    const t = rendre({ ...sansVirements(vue()), gelIllisible: true });
    expect(t).toContain(INDISPONIBLE);
    expect(t).not.toContain(PHRASE);
    expect(t).not.toContain("10 janvier");
    expect(t).not.toContain("le 10 du mois qui suit sa réception");
    expect(t).toContain("Commission : 500,00 €");
  });
});
