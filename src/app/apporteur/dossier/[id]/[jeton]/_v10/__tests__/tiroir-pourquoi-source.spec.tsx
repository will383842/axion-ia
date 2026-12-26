// « Pourquoi ce montant ? » branché sur la source commune : jamais le prix du client, aucun délai promis
// sur une ligne bloquée, une prime jamais dite « de parrainage ». Montants inventés.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type CommissionVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { LigneCommission } from "../commissions/LigneCommission";
import { TiroirPourquoi } from "../commissions/TiroirPourquoi";
import { D_APP_05, ID, MAINTENANT } from "./commissions-jeux";

const PRIX_CLIENT = 7_654_321;

const ligne = (o: Partial<CommissionLue> = {}): CommissionLue => ({
  id: "c1",
  presentationId: "p1",
  presentationApporteurId: ID,
  parrainage: false,
  activite: "audit",
  palier: null,
  montantCents: 11_100,
  statut: "due",
  releveMois: null,
  autofactureNumero: "AXI-APP-2026-0099",
  autofactureEmiseAt: new Date("2026-11-18T09:00:00Z"),
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: null,
  majAt: new Date("2026-11-18T09:00:00Z"),
  regleAppliquee: "taux_ht",
  motifNul: null,
  paiementIntegralLe: new Date("2026-11-17T09:00:00Z"),
  // Une ligne lue de trop (le prix) ne doit jamais traverser l'assemblage.
  ...({ factureHtCents: PRIX_CLIENT, prixPublicHtCents: PRIX_CLIENT } as object),
  ...o,
});

function vue(l: CommissionLue, o: Partial<Parameters<typeof assemblerEspaceCommissions>[0]> = {}) {
  return assemblerEspaceCommissions({
    apporteurId: ID,
    regimeTva: "franchise_293b",
    maintenant: MAINTENANT,
    presentations: [
      {
        id: "p1",
        denomination: "ATELIER FICTIF",
        recueAt: new Date("2026-10-01T08:00:00Z"),
        statut: "confirmee",
        contactEnvoyeAt: new Date("2026-10-01T09:00:00Z"),
        protegeeJusquAt: null,
      },
    ],
    reservations: [],
    commissions: [l],
    tronque: false,
    ...o,
  });
}
const tiroir = (c: CommissionVue, avecEntreprise = true) =>
  renderToStaticMarkup(
    <TiroirPourquoi
      c={c}
      entreprise={
        avecEntreprise
          ? { denomination: "ATELIER FICTIF", presenteeLe: new Date("2026-10-01T08:00:00Z") }
          : null
      }
    />,
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
const rendre = (l: CommissionLue, o = {}) => tiroir(vue(l, o).entreprises[0]!.commissions[0]!);
const DELAI = /\d+ jours|Au plus tard|échéance/i;

describe("source commune", () => {
  it("le prix du client n'est ni dans la vue ni dans la page", () => {
    const v = vue(ligne());
    expect(JSON.stringify(v)).not.toContain(String(PRIX_CLIENT));
    expect(JSON.stringify(v)).not.toMatch(/prixHt|prixPublic|factureHt/i);
    expect(tiroir(v.entreprises[0]!.commissions[0]!)).not.toMatch(/76[\s\u202f]?543/);
  });

  it("dit la règle figée et la date du paiement du client", () => {
    const t = rendre(ligne());
    expect(t).toContain("30 % du prix HT");
    expect(t).toContain("L'entreprise a réglé sa facture en entier le 17 novembre 2026.");
  });

  it("ni « prorata » ni « palier » pour l'apporteur", () => {
    for (const regleAppliquee of ["prorata_remise", "forfait_palier", "forfait_sessions", null]) {
      expect(rendre(ligne({ activite: "formation", regleAppliquee }))).not.toMatch(
        /prorata|\bpalier\b|\breprise\b/i,
      );
    }
  });
});

describe("aucun délai promis sur une ligne bloquée", () => {
  it("témoin : une ligne libre garde son échéance", () => {
    expect(rendre(ligne())).toMatch(DELAI);
  });

  it("contestée", () => {
    const t = rendre(ligne({ litigeDepuis: new Date("2026-12-01T00:00:00Z") }));
    expect(t).not.toMatch(DELAI);
    expect(t).toContain("Cette commission est suspendue");
    expect(t).not.toContain("conteste");
    expect(t).toContain("Aucune date de versement pour le moment.");
  });

  it("en examen", () => {
    const t = rendre(ligne(), {
      examen: { enCours: new Set(["p1"]), termines: new Set<string>() },
      presentationsSuspendues: new Set(["p1"]),
    });
    expect(t).not.toMatch(DELAI);
    expect(t).toContain("Aucune date de versement pour le moment.");
  });

  it("appel non retenu (rien n'est dit) et examen illisible", () => {
    for (const o of [{ presentationsSuspendues: new Set(["p1"]) }, { examenIllisible: true }]) {
      const t = rendre(ligne(), o);
      expect(t).not.toMatch(DELAI);
      expect(t).toContain("Aucune date de versement pour le moment.");
    }
  });

  it("en attente des pièces", () => {
    const t = rendre(
      ligne({
        statut: "en_attente_vigilance",
        autofactureNumero: null,
        autofactureEmiseAt: null,
      }),
    );
    expect(t).not.toMatch(DELAI);
  });
});

describe("la ligne au-dessus du tiroir", () => {
  const carte = (c: CommissionVue, entreprise = true) =>
    renderToStaticMarkup(
      <LigneCommission
        c={c}
        entreprise={
          entreprise
            ? {
                denomination: "ATELIER FICTIF",
                presenteeLe: new Date("2026-10-01T08:00:00Z"),
                etat: "a_l_etude" as const,
                jusquAu: null,
                valideeLe: null,
              }
            : null
        }
        contexte={{ mode: "apporteur", id: ID, jeton: "j", base: "/b" }}
      />,
    )
      .split("<details")[0]!
      .replace(/<[^>]+>/g, " ");

  it("témoin : une ligne libre dit son échéance", () => {
    expect(carte(vue(ligne()).entreprises[0]!.commissions[0]!)).toMatch(DELAI);
  });

  it("en examen ou sans date : la ligne n'en promet aucune", () => {
    for (const o of [
      { examen: { enCours: new Set(["p1"]), termines: new Set<string>() } },
      { presentationsSuspendues: new Set(["p1"]) },
      { examenIllisible: true },
    ]) {
      const c = vue(ligne(), o).entreprises[0]!.commissions[0]!;
      expect(carte(c)).not.toMatch(/Au plus tard|échéance indiquée/i);
    }
  });

  it("une prime due n'est pas dite « Commission due »", () => {
    const c: CommissionVue = { ...D_APP_05.horsEntreprise[0]!, etat: "due", verseeLe: null };
    const t = carte(c, false);
    expect(t).toContain("Prime due");
    expect(t).not.toContain("Commission due");
  });
});

describe("parrainage, examen illisible", () => {
  const part = () =>
    ligne({ parrainage: true, presentationId: "filleul", presentationApporteurId: "autre" });

  it("la part due ne promet plus de date, sans en dire la raison", () => {
    const libre = vue(part()).horsEntreprise[0]!;
    expect(tiroir(libre, false)).toMatch(DELAI);
    const c = vue(part(), { examenIllisible: true }).horsEntreprise[0]!;
    const t = tiroir(c, false);
    expect(t).not.toMatch(DELAI);
    expect(t).toContain("Aucune date de versement pour le moment.");
    expect(t).not.toMatch(/examen|vérifi|appel/i);
  });
});

describe("une prime", () => {
  it("n'est dite ni « commission de parrainage » ni « prévue par votre contrat »", () => {
    const t = tiroir(D_APP_05.horsEntreprise[0]!, false);
    expect(t).toContain("Prime exceptionnelle");
    expect(t).toContain("300,00 € hors taxes");
    expect(t).not.toMatch(/parrainage|votre contrat|commission/i);
  });
});
