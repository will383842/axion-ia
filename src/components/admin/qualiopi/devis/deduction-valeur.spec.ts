import { describe, expect, it } from "vitest";
import { TYPE_LIGNE_DEDUCTION } from "@/server/qualiopi/devis/deduction-journee-ia/regle";
import type { VueDeduction } from "@/server/qualiopi/devis/deduction-journee-ia/vue";
import {
  eurosVersCentimes,
  TYPE_LIGNE_DEDUCTION_ECRAN,
  valeurDepuis,
  type EtatBloc,
} from "./deduction-valeur";

const vue = (
  extra: Partial<Extract<VueDeduction["proposition"], { applicable: true }>> = {},
): VueDeduction => ({
  actif: true,
  journees: [],
  proposition: {
    applicable: true,
    journeeDevisId: "j1",
    numero: "AXI-DEV-1",
    dateJournee: "2026-11-14",
    libelle: "Libellé",
    montantCents: 100_000,
    baseMiseEnPlaceCents: 600_000,
    dateLimite: "2027-01-13",
    conditionnelle: false,
    avertissements: [],
    ...extra,
  },
});
const etat = (e: Partial<EtatBloc> = {}): EtatBloc => ({
  coche: true,
  montantEur: "",
  motif: "",
  force: false,
  ...e,
});
const opts = { formules: false, existante: null };

describe("valeurDepuis", () => {
  it("la constante de l'écran égale celle de la règle", () => {
    expect(TYPE_LIGNE_DEDUCTION_ECRAN).toBe(TYPE_LIGNE_DEDUCTION);
  });
  it("case cochée, montant proposé : ligne négative typée, aucun motif", () => {
    const v = valeurDepuis(vue(), etat(), opts);
    expect(v.ligne).toMatchObject({
      quantite: 1,
      prixUnitaireHtCents: -100_000,
      journeeDevisId: "j1",
      designation: "Libellé",
    });
    expect(v.motifDeduction).toBeUndefined();
    expect(v.erreur).toBeNull();
  });
  it("montant modifié : motif obligatoire", () => {
    expect(valeurDepuis(vue(), etat({ montantEur: "900" }), opts).erreur).toMatch(/motif/);
    const v = valeurDepuis(
      vue(),
      etat({ montantEur: "900,50", motif: "Geste commercial validé" }),
      opts,
    );
    expect(v.ligne?.prixUnitaireHtCents).toBe(-90_050);
    expect(v.motifDeduction).toBe("Geste commercial validé");
  });
  it("montant au-dessus de la base, illisible ou nul : refusé", () => {
    expect(
      valeurDepuis(vue(), etat({ montantEur: "99999", motif: "Motif suffisant ici" }), opts).erreur,
    ).toMatch(/dépasser/);
    expect(valeurDepuis(vue(), etat({ montantEur: "abc" }), opts).erreur).toMatch(/illisible/);
    expect(
      valeurDepuis(vue(), etat({ montantEur: "0", motif: "Motif suffisant ici" }), opts).erreur,
    ).toMatch(/positif/);
  });
  it("case décochée à la création : aucune ligne, aucun motif exigé", () => {
    expect(valeurDepuis(vue(), etat({ coche: false }), opts)).toMatchObject({
      ligne: null,
      erreur: null,
    });
  });
  it("case décochée sur un devis qui en porte une : motif obligatoire, puis motif de retrait", () => {
    const existante = { journeeDevisId: "j1", montantCents: 100_000 };
    expect(
      valeurDepuis(vue(), etat({ coche: false }), { formules: false, existante }).erreur,
    ).toMatch(/motif/);
    const v = valeurDepuis(
      vue(),
      etat({ coche: false, motif: "Le client renonce" + ".".repeat(3) }),
      { formules: false, existante },
    );
    expect(v).toMatchObject({ ligne: null, motifDeduction: "Le client renonce..." });
    const f = valeurDepuis(vue(), etat({ coche: false, motif: "Le client renonce..." }), {
      formules: true,
      existante,
    });
    expect(f.demande).toEqual({ retirer: true, motif: "Le client renonce..." });
  });
  it("devis à formules : demande conditionnelle, jamais de ligne", () => {
    const v = valeurDepuis(vue(), etat(), { formules: true, existante: null });
    expect(v.ligne).toBeNull();
    expect(v.demande).toEqual({ journeeDevisId: "j1" });
    const m = valeurDepuis(vue(), etat({ montantEur: "500", motif: "Motif suffisant ici" }), {
      formules: true,
      existante: null,
    });
    expect(m.demande).toEqual({
      journeeDevisId: "j1",
      montantCents: 50_000,
      motif: "Motif suffisant ici",
    });
  });
  it("refusée mais forçable : rien sans « ajouter quand même », puis motif obligatoire", () => {
    const refusee: VueDeduction = {
      actif: true,
      journees: [],
      proposition: {
        applicable: false,
        raison: "sous_le_seuil",
        texte: "t",
        detail: "d",
        forcable: true,
        dateRequise: false,
        forcage: {
          journeeDevisId: "j1",
          numero: "N",
          dateJournee: "2026-11-14",
          libelle: "L",
          montantCents: 40_000,
          baseMiseEnPlaceCents: 450_000,
        },
      },
    };
    expect(valeurDepuis(refusee, etat(), opts).ligne).toBeNull();
    expect(valeurDepuis(refusee, etat({ force: true }), opts).erreur).toMatch(/motif/);
    const v = valeurDepuis(
      refusee,
      etat({ force: true, motif: "Projet recommandé dans le rapport" }),
      opts,
    );
    expect(v.ligne?.prixUnitaireHtCents).toBe(-40_000);
    expect(v.motifDeduction).toBe("Projet recommandé dans le rapport");
  });
  it("date inconnue : la date est exigée, jamais remplacée par celle du jour", () => {
    const sansDate: VueDeduction = {
      actif: true,
      journees: [],
      proposition: {
        applicable: false,
        raison: "date_inconnue",
        texte: "t",
        detail: "d",
        forcable: true,
        dateRequise: true,
        forcage: null,
      },
    };
    const forcee = etat({ force: true, motif: "Journée tenue le 14/11, date absente" });
    expect(valeurDepuis(sansDate, forcee, opts).erreur).toMatch(/date de la Journée IA/);
    // Date saisie : la vue relue porte le forçage, la valeur transmet la date au serveur.
    const avecDate: VueDeduction = {
      actif: true,
      journees: [],
      proposition: {
        ...(sansDate.proposition as object),
        forcage: {
          journeeDevisId: "j1",
          numero: "N",
          dateJournee: "2026-11-14",
          libelle: "L",
          montantCents: 100_000,
          baseMiseEnPlaceCents: 600_000,
        },
      } as never,
    };
    const v = valeurDepuis(avecDate, { ...forcee, dateSaisie: "2026-11-14" }, opts);
    expect(v.erreur).toBeNull();
    expect(v.dateJourneeDeduction).toBe("2026-11-14");
    const f = valeurDepuis(
      avecDate,
      { ...forcee, dateSaisie: "2026-11-14" },
      { ...opts, formules: true },
    );
    expect(f.demande).toMatchObject({ dateJourneeSaisie: "2026-11-14" });
  });
  it("interrupteur éteint : une ligne existante est conservée telle quelle, rien n'est ajouté", () => {
    const ligne = {
      designation: "L",
      quantite: 1 as const,
      prixUnitaireHtCents: -1000,
      type: "deduction_journee_ia" as const,
      journeeDevisId: "j1",
    };
    const v = valeurDepuis({ actif: false, journees: [], proposition: null }, etat(), {
      formules: false,
      existante: { journeeDevisId: "j1", montantCents: 1000, ligne },
    });
    expect(v.ligne).toBe(ligne);
    expect(valeurDepuis(null, etat(), opts).ligne).toBeNull();
  });
  it("eurosVersCentimes", () => {
    expect(eurosVersCentimes("1 490,5")).toBe(149_050);
    expect(eurosVersCentimes("-5")).toBeNull();
    expect(eurosVersCentimes("")).toBeNull();
  });
});
