/** Règle pure de déduction de la Journée IA (CGV art. 47.7) : un test nommé par cas du plan § 3.5. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import {
  DELAI_DEDUCTION_JOURS,
  SEUIL_DEVIS_DEDUCTION_EUR,
  libelleLigneDeductionJourneeIa,
  mentionDeductionJourneeIa,
} from "@/content/journee-ia-commun";
import { htLignesRecurrentesCents } from "@/features/apporteurs-reseau/regles";
import {
  ajouterJours,
  baseMiseEnPlaceCents,
  baseMiseEnPlaceFormuleCents,
  proposerDeduction,
  TYPE_LIGNE_DEDUCTION,
  type EntreeDeduction,
  type JourneeCandidate,
  type LigneRegle,
} from "./regle";
import type { OffreDevisV1 } from "@/server/qualiopi/devis/offre-devis";

const SEUIL = SEUIL_DEVIS_DEDUCTION_EUR * 100;
const PRIX_JOURNEE = Math.round((JOURNEE_IA_TIER.priceFlat ?? 0) * 100);

const ligne = (designation: string, prixUnitaireHtCents: number, extra: Partial<LigneRegle> = {}) =>
  ({ designation, quantite: 1, prixUnitaireHtCents, ...extra }) satisfies LigneRegle;

const journee = (extra: Partial<JourneeCandidate> = {}): JourneeCandidate => ({
  journeeDevisId: "j1",
  numero: "AXI-DEV-2026-041",
  dateJournee: "2026-11-14",
  origineDate: "mission",
  realisee: true,
  prixHtCents: PRIX_JOURNEE,
  remboursee: false,
  dejaDeduite: null,
  ...extra,
});

function entree(
  extra: Partial<EntreeDeduction> = {},
  devis: Partial<EntreeDeduction["devis"]> = {},
) {
  return {
    devis: {
      journeeIa: false,
      activite: "implementation",
      lignes: [ligne("Automatisation des devis", SEUIL + 100_000)],
      offre: null,
      replacesDevisId: null,
      ...devis,
    },
    journees: [journee()],
    aujourdhuiParis: "2026-12-09",
    seuilCents: SEUIL,
    delaiJours: DELAI_DEDUCTION_JOURS,
    ...extra,
  } satisfies EntreeDeduction;
}

const refuse = (e: EntreeDeduction) => {
  const p = proposerDeduction(e);
  if (p.applicable) throw new Error("Une déduction était attendue refusée.");
  return p.raison;
};

describe("proposerDeduction : cas nominal", () => {
  it("propose le prix facturé de la journée, la date limite à J + 60 et la base", () => {
    const p = proposerDeduction(entree());
    expect(p).toMatchObject({
      applicable: true,
      montantCents: PRIX_JOURNEE,
      dateLimite: ajouterJours("2026-11-14", DELAI_DEDUCTION_JOURS),
      baseMiseEnPlaceCents: SEUIL + 100_000,
      conditionnelle: false,
    });
  });

  it("le montant par défaut est le prix FACTURÉ sur le devis de la journée, pas celui du catalogue", () => {
    const p = proposerDeduction(entree({ journees: [journee({ prixHtCents: 123_400 })] }));
    expect(p).toMatchObject({ applicable: true, montantCents: 123_400 });
  });

  it("repli sur le prix du catalogue quand le prix facturé est illisible", () => {
    const p = proposerDeduction(entree({ journees: [journee({ prixHtCents: null })] }));
    expect(p).toMatchObject({ applicable: true, montantCents: PRIX_JOURNEE });
  });

  it("la déduction n'excède jamais la base de mise en place", () => {
    const p = proposerDeduction(
      entree(
        { seuilCents: 0, journees: [journee({ prixHtCents: 900_000 })] },
        { lignes: [ligne("Intégration", 50_000)] },
      ),
    );
    expect(p).toMatchObject({ applicable: true, montantCents: 50_000 });
  });

  it("activité non renseignée : proposée, avec le signalement", () => {
    expect(proposerDeduction(entree({}, { activite: null }))).toMatchObject({
      applicable: true,
      activiteNonRenseignee: true,
    });
  });
});

describe("proposerDeduction : exclusions d'objet", () => {
  it("devis Journée IA : jamais", () => {
    expect(refuse(entree({}, { journeeIa: true }))).toBe("devis_journee_ia");
  });
  it.each(["formation", "un_a_un"] as const)("activité %s : jamais", (activite) => {
    expect(refuse(entree({}, { activite }))).toBe("formation");
  });
  it("session de formation liée : jamais", () => {
    expect(refuse(entree({}, { sessionFormationLiee: true }))).toBe("formation");
  });
  it("ligne du catalogue formation : jamais", () => {
    expect(
      refuse(
        entree({}, { lignes: [ligne("Atelier", SEUIL * 2, { offreTierId: "intervention-4h" })] }),
      ),
    ).toBe("formation");
  });
  it("aucune journée", () => {
    expect(refuse(entree({ journees: [] }))).toBe("aucune_journee");
  });
});

describe("proposerDeduction : la journée", () => {
  it("journée non tenue : refusée", () => {
    expect(refuse(entree({ journees: [journee({ realisee: false })] }))).toBe(
      "journee_non_realisee",
    );
  });
  it("journée remboursée au titre de la garantie : refusée", () => {
    expect(refuse(entree({ journees: [journee({ remboursee: true })] }))).toBe(
      "journee_remboursee",
    );
  });
  it("journée déjà déduite sur un autre devis : refusée", () => {
    expect(
      refuse(
        entree({
          journees: [journee({ dejaDeduite: { devisId: "p9", numero: "AXI-DEV-2026-050" } })],
        }),
      ),
    ).toBe("deja_deduite");
  });
  it("révision : la déduction du devis remplacé n'est pas comptée comme un second usage", () => {
    const e = entree(
      { journees: [journee({ dejaDeduite: { devisId: "ancien", numero: "AXI-DEV-2026-050" } })] },
      { replacesDevisId: "ancien" },
    );
    expect(proposerDeduction(e).applicable).toBe(true);
  });
  it("date inconnue : rien d'automatique", () => {
    expect(refuse(entree({ journees: [journee({ dateJournee: null, origineDate: null })] }))).toBe(
      "date_inconnue",
    );
  });
  it("deux journées : la plus récente non déduite et non remboursée", () => {
    const p = proposerDeduction(
      entree({
        journees: [
          journee({ journeeDevisId: "a", numero: "A", dateJournee: "2026-10-20" }),
          journee({ journeeDevisId: "b", numero: "B", dateJournee: "2026-11-20" }),
          journee({
            journeeDevisId: "c",
            numero: "C",
            dateJournee: "2026-11-25",
            remboursee: true,
          }),
        ],
      }),
    );
    expect(p).toMatchObject({ applicable: true, journee: { journeeDevisId: "b" } });
  });
  it("deux journées dont la récente est utilisée : retombe sur l'autre encore valable", () => {
    const p = proposerDeduction(
      entree({
        journees: [
          journee({ journeeDevisId: "a", numero: "A", dateJournee: "2026-11-01" }),
          journee({
            journeeDevisId: "b",
            numero: "B",
            dateJournee: "2026-11-20",
            dejaDeduite: { devisId: "p9", numero: "P9" },
          }),
        ],
      }),
    );
    expect(p).toMatchObject({ applicable: true, journee: { journeeDevisId: "a" } });
  });
});

describe("proposerDeduction : journée à venir", () => {
  it("date postérieure au jour de Paris : journee_non_realisee, même si la source la dit réalisée", () => {
    expect(
      refuse(entree({ journees: [journee({ dateJournee: "2026-12-20", realisee: true })] })),
    ).toBe("journee_non_realisee");
  });
  it("le jour même : acceptée", () => {
    expect(
      proposerDeduction(entree({ journees: [journee({ dateJournee: "2026-12-09" })] })).applicable,
    ).toBe(true);
  });
});

describe("proposerDeduction : jamais sur l'abonnement", () => {
  it("2 000 € de mise en service + 12 × 300 € « Utilisation mensuelle » : base 2 000 €, refusé", () => {
    const e = entree(
      {},
      {
        lignes: [
          ligne("Mise en service", 200_000),
          { ...ligne("Utilisation mensuelle de l'outil", 30_000), quantite: 12 },
        ],
      },
    );
    expect(refuse(e)).toBe("sous_le_seuil");
  });
  it("1 000 € de mise en service + 5 000 € d'abonnement mal libellé : la déduction ne dépasse pas 1 000 €", () => {
    const p = proposerDeduction(
      entree(
        { seuilCents: 0 },
        { lignes: [ligne("Mise en service", 100_000), ligne("Accès plateforme", 500_000)] },
      ),
    );
    expect(p).toMatchObject({
      applicable: true,
      montantCents: 100_000,
      baseMiseEnPlaceCents: 100_000,
    });
  });
});

describe("proposerDeduction : délai à jour 60 / 61, heure de Paris", () => {
  // Journée le 30/10/2026, veille du passage à l'heure d'hiver : J + 60 = 29/12/2026.
  const j = [journee({ dateJournee: "2026-10-30" })];
  it("J + 60 : dernier jour, accepté (23 h 59 à Paris, 22 h 59 UTC)", () => {
    expect(ajouterJours("2026-10-30", 60)).toBe("2026-12-29");
    expect(
      proposerDeduction(entree({ journees: j, aujourdhuiParis: "2026-12-29" })).applicable,
    ).toBe(true);
  });
  it("J + 61 : refusé (00 h 01 à Paris le 30/12, 29/12 23 h 01 UTC : le jour est celui de Paris)", () => {
    expect(refuse(entree({ journees: j, aujourdhuiParis: "2026-12-30" }))).toBe("delai_depasse");
  });
  it("journée le 29/02 d'une année bissextile", () => {
    expect(ajouterJours("2028-02-29", 60)).toBe("2028-04-29");
  });
  it("journée le 31/12 : la limite tombe l'année suivante", () => {
    expect(ajouterJours("2026-12-31", 60)).toBe("2027-03-01");
  });
  it("date civile illisible : erreur franche", () => {
    expect(() => ajouterJours("14/11/2026", 60)).toThrow(RangeError);
  });
});

describe("proposerDeduction : seuil exact", () => {
  it("5 000,00 € HT : accepté", () => {
    expect(
      proposerDeduction(entree({}, { lignes: [ligne("Intégration", SEUIL)] })).applicable,
    ).toBe(true);
  });
  it("4 999,99 € HT : refusé", () => {
    expect(refuse(entree({}, { lignes: [ligne("Intégration", SEUIL - 1)] }))).toBe("sous_le_seuil");
  });
  it("le seuil s'apprécie AVANT déduction : la ligne négative n'abaisse pas la base", () => {
    const lignes = [
      ligne("Intégration", SEUIL),
      ligne("Déduction", -PRIX_JOURNEE, { type: TYPE_LIGNE_DEDUCTION }),
    ];
    expect(baseMiseEnPlaceCents(lignes)).toBe(SEUIL);
    expect(proposerDeduction(entree({}, { lignes })).applicable).toBe(true);
  });
});

describe("baseMiseEnPlaceCents : libellés d'abonnement ou de forfait IA", () => {
  it.each([
    "Utilisation mensuelle de l'outil",
    "Forfait IA moyen (jetons) — 12 mois",
    "Accès plateforme 300 €/mois",
    "Redevance mensuelle",
    "Location du logiciel (12 mois)",
    "Mensualité outil",
    "Abonnement SaaS",
    "Consommation d'API",
    "Forfait jetons",
    "Licence annuelle",
    "Outil — 49 € par mois",
  ])("« %s » n'entre jamais dans la base", (libelle) => {
    expect(baseMiseEnPlaceCents([ligne("Mise en service", 100_000), ligne(libelle, 300_000)])).toBe(
      100_000,
    );
  });
  it.each([
    "Mise en service de l'automatisation",
    "Paramétrage et recette",
    "Formation de l'équipe à l'outil",
  ])("« %s » reste de la mise en place", (libelle) => {
    expect(baseMiseEnPlaceCents([ligne(libelle, 100_000)])).toBe(100_000);
  });
});

describe("baseMiseEnPlaceCents", () => {
  it("exclut maintenance, abonnement, hébergement, déplacements et débours", () => {
    const lignes = [
      ligne("Mise en place de l'automatisation", 600_000),
      ligne("Maintenance mensuelle", 50_000),
      ligne("Hébergement", 20_000),
      ligne("Abonnement", 10_000),
      ligne("Frais de déplacement", 30_000),
      ligne("Débours : hôtel", 15_000),
      ligne("Péage", 1_000),
    ];
    expect(baseMiseEnPlaceCents(lignes)).toBe(600_000);
  });
  it("multiplie par la quantité et ignore les lignes à prix nul ou négatif non typées", () => {
    expect(
      baseMiseEnPlaceCents([
        { designation: "Module", quantite: 3, prixUnitaireHtCents: 100_000 },
        ligne("Remise", -5_000),
      ]),
    ).toBe(300_000);
  });
  it("le libellé imprimé de la déduction n'est pas lu comme une ligne récurrente", () => {
    const l = libelleLigneDeductionJourneeIa("2026-11-14", "AXI-DEV-2026-041");
    expect(l).toBe("Déduction Journée IA du 14/11/2026 (AXI-DEV-2026-041) — CGV art. 47.7");
    expect(
      htLignesRecurrentesCents([{ designation: l, quantite: 1, prixUnitaireHtCents: -149_000 }]),
    ).toBe(0);
  });
});

describe("devis à formules", () => {
  const ligneOffre = (prixHtCents: number) => ({ quantite: 1, prixHtCents });
  const offre = {
    formulesProposees: ["achat", "abonnement"],
    automatisations: [
      { code: "A1", prixHtCents: 200_000 },
      { code: "A2", prixHtCents: 100_000 },
    ],
    achat: { lignes: [ligneOffre(400_000)], maintenance: { mensuelHtCents: 90_000 } },
    abonnement: { miseEnServiceLignes: [ligneOffre(150_000)], mensuelCatalogueHtCents: 80_000 },
  } as unknown as OffreDevisV1;

  it("achat : lignes d'achat + automatisations retenues, jamais la maintenance", () => {
    expect(baseMiseEnPlaceFormuleCents(offre, "achat", ["A1"])).toBe(600_000);
  });
  it("abonnement : mise en service + automatisations retenues, jamais la mensualité", () => {
    expect(baseMiseEnPlaceFormuleCents(offre, "abonnement", [])).toBe(150_000);
    expect(baseMiseEnPlaceFormuleCents(offre, "abonnement", ["A1", "A2"])).toBe(450_000);
  });
  it("proposition conditionnelle : base de la formule la plus haute", () => {
    expect(proposerDeduction(entree({}, { offre, lignes: [] }))).toMatchObject({
      applicable: true,
      conditionnelle: true,
      baseMiseEnPlaceCents: 700_000,
    });
  });
  it("formules sous le seuil : refusé", () => {
    const petite = {
      ...offre,
      automatisations: [],
      achat: { ...offre.achat, lignes: [ligneOffre(100_000)] },
      abonnement: { ...offre.abonnement, miseEnServiceLignes: [ligneOffre(100_000)] },
    } as unknown as OffreDevisV1;
    expect(refuse(entree({}, { offre: petite, lignes: [] }))).toBe("sous_le_seuil");
  });
});

describe("garde de cohérence : aucun montant en dur", () => {
  it("le dossier de la règle n'écrit ni le prix de la journée ni le seuil ni le délai", () => {
    const dossier = __dirname;
    const prixEur = String(JOURNEE_IA_TIER.priceFlat);
    const interdits = [
      prixEur,
      String(PRIX_JOURNEE),
      String(SEUIL_DEVIS_DEDUCTION_EUR),
      String(SEUIL),
    ];
    for (const f of readdirSync(dossier).filter(
      (n) => n.endsWith(".ts") && !n.endsWith(".spec.ts"),
    )) {
      const code = readFileSync(path.join(dossier, f), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      for (const m of interdits)
        expect(code, `${f} : ${m}`).not.toMatch(new RegExp(`(?<![\\d.])${m}(?![\\d])`));
      expect(code, `${f} : délai`).not.toMatch(/\b60\b/);
    }
  });
});

describe("mentions imprimées", () => {
  it("la mention porte le seuil lu depuis la donnée et la date limite", () => {
    const m = mentionDeductionJourneeIa("2027-01-13");
    expect(m).toContain("13/01/2027");
    expect(m).toContain("CGV art. 47.7");
  });
});
