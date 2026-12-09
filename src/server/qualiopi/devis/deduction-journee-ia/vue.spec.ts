import { describe, expect, it } from "vitest";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import { SEUIL_DEVIS_DEDUCTION_EUR } from "@/content/journee-ia-commun";
import { construireVue, VUE_INACTIVE } from "./vue";
import type { JourneeCandidate } from "./regle";

const PRIX = Math.round((JOURNEE_IA_TIER.priceFlat ?? 0) * 100);
const SEUIL = SEUIL_DEVIS_DEDUCTION_EUR * 100;
const journee = (extra: Partial<JourneeCandidate> = {}): JourneeCandidate => ({
  journeeDevisId: "j1",
  numero: "AXI-DEV-2026-041",
  dateJournee: "2026-11-14",
  origineDate: "mission",
  realisee: true,
  prixHtCents: PRIX,
  remboursee: false,
  dejaDeduite: null,
  ...extra,
});
const entree = (extra: Record<string, unknown> = {}, prix = SEUIL + 1000) => ({
  devis: {
    journeeIa: false,
    activite: "implementation" as const,
    lignes: [{ designation: "Automatisation", quantite: 1, prixUnitaireHtCents: prix }],
    offre: null,
    replacesDevisId: null,
  },
  journees: [journee()],
  aujourdhuiParis: "2026-12-09",
  ...extra,
});

describe("construireVue", () => {
  it("interrupteur éteint : vue inactive, rien à afficher", () => {
    expect(construireVue(entree(), false)).toEqual(VUE_INACTIVE);
  });
  it("proposition : libellé, montant, date limite et base", () => {
    const v = construireVue(entree(), true);
    expect(v.proposition).toMatchObject({
      applicable: true,
      libelle: "Déduction Journée IA du 14/11/2026 (AXI-DEV-2026-041) — CGV art. 47.7",
      montantCents: PRIX,
      dateLimite: "2027-01-13",
      baseMiseEnPlaceCents: SEUIL + 1000,
    });
  });
  it("avertissements : demande en cours, avoir, activité non renseignée", () => {
    const v = construireVue(
      entree({
        journees: [journee({ garantieEnCours: true, decisionAvoir: true })],
        devis: { ...entree().devis, activite: null },
      }),
      true,
    );
    expect(v.proposition && v.proposition.applicable && v.proposition.avertissements).toHaveLength(
      3,
    );
  });
  it("sous le seuil : refusée mais forçable, avec le montant par défaut du forçage", () => {
    const v = construireVue(entree({}, SEUIL - 1), true);
    expect(v.proposition).toMatchObject({
      applicable: false,
      raison: "sous_le_seuil",
      forcable: true,
    });
    expect(v.proposition && !v.proposition.applicable && v.proposition.forcage?.montantCents).toBe(
      Math.min(PRIX, SEUIL - 1),
    );
  });
  it.each([
    ["remboursée", { remboursee: true }, "journee_remboursee"],
    ["non tenue", { realisee: false }, "journee_non_realisee"],
  ] as const)("journée %s : refusée, jamais forçable", (_n, extra, raison) => {
    const v = construireVue(entree({ journees: [journee(extra)] }), true);
    expect(v.proposition).toMatchObject({
      applicable: false,
      raison,
      forcable: false,
      forcage: null,
    });
  });
  it("choix d'une journée parmi plusieurs", () => {
    const v = construireVue(
      entree({
        journees: [
          journee({ journeeDevisId: "a", numero: "A", dateJournee: "2026-11-20" }),
          journee({ journeeDevisId: "b", numero: "B", dateJournee: "2026-11-10" }),
        ],
      }),
      true,
      "b",
    );
    expect(v.journees).toHaveLength(2);
    expect(v.proposition).toMatchObject({ applicable: true, journeeDevisId: "b" });
  });
});
