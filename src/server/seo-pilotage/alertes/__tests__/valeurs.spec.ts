import { describe, expect, it } from "vitest";
import {
  alertes404Hausse,
  alertesBaisseGabarit,
  alertesMotifExclusion,
  intervalleSha,
  MOTIF_404,
  type ClicsGabaritJour,
} from "../valeurs";
import { construireAujourdhui, NON_VERIFIE_VALEURS } from "../../ecran/aujourdhui";
import { construireFeuxSante } from "../../lecture-unique/feux-sante";

const MAINTENANT = new Date("2026-12-16T08:00:00Z");
const J = (n: number): Date => new Date(MAINTENANT.getTime() - n * 86_400_000);
const iso = (n: number): string => J(n).toISOString().slice(0, 10);

describe("intervalleSha", () => {
  it("rend les deux derniers SHA en 7 caractères", () => {
    expect(intervalleSha(["aaaaaaa1111", "bbbbbbb2222"])).toBe(" SHA aaaaaaa..bbbbbbb.");
  });
  it("journal vide : rien", () => {
    expect(intervalleSha([])).toBe("");
    expect(intervalleSha(null)).toBe("");
  });
});

describe("alertesMotifExclusion", () => {
  const ligne = (date: string, motif: string, nombre: number) => ({ date, motif, nombre });
  it("déclenche : +20 % ET +50 adresses, avec l'intervalle de SHA", () => {
    const a = alertesMotifExclusion(
      [ligne(iso(7), "soft_404", 200), ligne(iso(0), "soft_404", 260)],
      " SHA aaaaaaa..bbbbbbb.",
    );
    expect(a).toHaveLength(1);
    expect(a[0]!.cle).toBe("valeur-motif:soft_404");
    expect(a[0]!.quoi).toContain("SHA aaaaaaa..bbbbbbb");
  });
  it("ne déclenche pas : +20 % mais moins de 50 adresses", () => {
    expect(
      alertesMotifExclusion([ligne(iso(7), "soft_404", 100), ligne(iso(0), "soft_404", 130)]),
    ).toEqual([]);
  });
  it("ne déclenche pas : +50 adresses mais moins de 20 %", () => {
    expect(
      alertesMotifExclusion([ligne(iso(7), "soft_404", 1000), ligne(iso(0), "soft_404", 1100)]),
    ).toEqual([]);
  });
  it("ignore les totaux de l'aperçu et le motif 404 (jugé par son propre détecteur)", () => {
    for (const motif of ["indexe", "non_indexe", "introuvable_404"]) {
      expect(alertesMotifExclusion([ligne(iso(7), motif, 200), ligne(iso(0), motif, 400)])).toEqual(
        [],
      );
    }
  });
  it("source illisible ou sans point de comparaison : rien", () => {
    expect(alertesMotifExclusion(null)).toEqual([]);
    expect(alertesMotifExclusion([ligne(iso(0), "soft_404", 900)])).toEqual([]);
  });
});

describe("alertes404Hausse", () => {
  // Série datée du motif 404 (import « Pages ») : dernier jour relevé contre 7 jours avant.
  const entree = (
    precedent: number,
    courant: number,
    adresses: string[] = [],
    avisAffiches?: boolean,
  ) => ({
    serie: [
      { date: iso(7), nombre: precedent },
      { date: iso(0), nombre: courant },
    ],
    adresses,
    contexte: avisAffiches === undefined ? {} : { avisAffiches },
  });
  it("déclenche au-dessus de +30 % sur 7 jours, avec l'intervalle de SHA", () => {
    const a = alertes404Hausse(entree(14, 20), " SHA a..b.");
    expect(a).toHaveLength(1);
    expect(a[0]!.cle).toBe("valeur-404");
    expect(a[0]!.quoi).toContain("SHA a..b");
  });
  it("ne déclenche pas sous le seuil ni sous le plancher", () => {
    expect(alertes404Hausse(entree(14, 18))).toEqual([]);
    expect(alertes404Hausse(entree(3, 9))).toEqual([]);
  });
  it("une adresse revue en 404 chaque jour reste dans la semaine d'avant (série, pas dernier relevé)", () => {
    // Même stock de 404 aux deux dates : aucune hausse, quel que soit le jour du dernier relevé.
    expect(alertes404Hausse(entree(40, 40))).toEqual([]);
  });
  it("exclut les 404 voulues du registre (galerie refusée, avis masqués)", () => {
    const voulues = [
      ...Array.from(
        { length: 20 },
        (_, i) => `https://axion-ia.com/fr/galerie?module=inconnu-${i}`,
      ),
      ...Array.from({ length: 20 }, (_, i) => `https://axion-ia.com/fr/avis/avis-invente-${i}`),
    ];
    // Brut : 12 → 52 (+333 %). Hors 40 voulues au jour J : 12 → 12, aucune hausse.
    expect(alertes404Hausse(entree(12, 52, voulues, false))).toEqual([]);
    // Avis AFFICHÉS : les 404 d'avis ne sont plus voulues (seules les 20 de galerie sont retirées).
    expect(alertes404Hausse(entree(12, 52, voulues, true))).toHaveLength(1);
    // Sans le registre, la même série alerte.
    expect(alertes404Hausse(entree(12, 52))).toHaveLength(1);
  });
  it("une vague NOUVELLE de 404 voulues n'alerte pas (retirées du jour J seulement)", () => {
    // 100 vraies 404 stables ; 50 pages d'avis masquées cette semaine. Retirer les 50 aussi de J-7
    // (100 → 50) ferait une fausse hausse de +100 %.
    const avis = Array.from(
      { length: 50 },
      (_, i) => `https://axion-ia.com/fr/avis/avis-invente-${i}`,
    );
    expect(alertes404Hausse(entree(100, 150, avis, false))).toEqual([]);
  });
  it("source illisible ou sans point de comparaison : rien", () => {
    expect(alertes404Hausse(null)).toEqual([]);
    expect(
      alertes404Hausse({ serie: [{ date: iso(0), nombre: 500 }], adresses: [], contexte: {} }),
    ).toEqual([]);
  });
});

describe("alertesBaisseGabarit", () => {
  // Fenêtre : 7 jours finissant 3 jours avant « maintenant » ; référence : les 28 jours d'avant.
  // Fenêtre récente complète (jours 3 à 9) : un relevé par jour, le total sur le jour 5.
  const serie = (
    typePage: string,
    clicsRecents: number,
    clicsAvant: number,
  ): ClicsGabaritJour[] => [
    ...[3, 4, 6, 7, 8, 9].map((n) => ({ typePage, jour: iso(n), clics: 0 })),
    { typePage, jour: iso(5), clics: clicsRecents },
    { typePage, jour: iso(20), clics: clicsAvant },
  ];
  it("déclenche : −30 % contre la moyenne hebdomadaire de référence", () => {
    const a = alertesBaisseGabarit(serie("ville", 60, 400), MAINTENANT, " SHA a..b.");
    expect(a).toHaveLength(1);
    expect(a[0]!.cle).toBe("valeur-gabarit:ville");
    expect(a[0]!.quoi).toContain("SHA a..b");
  });
  it("ne déclenche pas sous le seuil ni sous le plancher de 30 clics", () => {
    expect(alertesBaisseGabarit(serie("ville", 90, 400), MAINTENANT)).toEqual([]);
    expect(alertesBaisseGabarit(serie("ville", 1, 80), MAINTENANT)).toEqual([]);
  });
  it("fenêtre récente incomplète (ingestion en retard) : on ne juge pas", () => {
    const trouee = serie("ville", 60, 400).filter((l) => l.jour !== iso(3));
    expect(alertesBaisseGabarit(trouee, MAINTENANT)).toEqual([]);
  });
  it("ignore les lignes sans gabarit et les sources illisibles", () => {
    expect(alertesBaisseGabarit(null, MAINTENANT)).toEqual([]);
    expect(alertesBaisseGabarit(serie("", 0, 400), MAINTENANT)).toEqual([]);
  });
});

describe("feu « Valeurs »", () => {
  const base = {
    maintenant: MAINTENANT.toISOString(),
    source: null,
    changements: [],
    propositions: 0,
    majArticles: "eteint" as const,
    taches: null,
    indexation: null,
    depenses: [],
  };
  const feu = (valeurs: Parameters<typeof construireAujourdhui>[0]["valeurs"]) => {
    const vue = construireAujourdhui({ ...base, ...(valeurs === undefined ? {} : { valeurs }) });
    return construireFeuxSante(vue, base.maintenant).find((f) => f.cle === "valeurs");
  };
  it("absent quand la fonction est éteinte", () => {
    expect(feu(undefined)).toBeUndefined();
  });
  it("rouge quand une alerte de valeur existe", () => {
    const f = feu([{ cle: "valeur-404", titre: "404 en hausse", quoi: "x" }]);
    expect(f?.etat).toBe("alerte");
  });
  it("vert quand lu et sans alerte ; indisponible quand illisible", () => {
    expect(feu([])?.etat).toBe("ok");
    const indispo = feu(null);
    expect(indispo?.etat).toBe("indisponible");
    expect(NON_VERIFIE_VALEURS).toBeTruthy();
  });
});

describe("collecterAlertesValeur (branchement des lectures)", () => {
  const d = (date: string) => new Date(`${date}T00:00:00.000Z`);
  const prisma = (avisActifs: boolean) => ({
    seoDeploiement: {
      findMany: async () => [
        { sha: "aaaaaaa0000", creeLe: J(3), prs: [] },
        { sha: "bbbbbbb0000", creeLe: J(1), prs: [] },
      ],
    },
    seoMotifJour: {
      findMany: async () => [
        { date: d(iso(7)), motif: "introuvable_404", nombre: 12 },
        { date: d(iso(0)), motif: "introuvable_404", nombre: 52 },
      ],
    },
    seoUrlConnue: {
      // Le dernier export porte 40 adresses d'avis ; un export plus ancien n'est pas classé.
      findMany: async () => [
        ...Array.from({ length: 40 }, (_, i) => ({
          adresse: `https://axion-ia.com/fr/avis/avis-invente-${i}`,
          csvLe: d(iso(0)),
        })),
        { adresse: "https://axion-ia.com/fr/avis/ancien", csvLe: d(iso(9)) },
      ],
    },
    siteSetting: { findUnique: async () => ({ value: { actif: avisActifs } }) },
    gscPageJour: { groupBy: async () => [] },
  });
  const collecter = async (avisActifs: boolean) => {
    const { collecterAlertesValeur } = await import("../tache");
    return collecterAlertesValeur(
      { prisma: prisma(avisActifs) } as unknown as Parameters<typeof collecterAlertesValeur>[0],
      MAINTENANT,
    );
  };
  it("avis masqués : les 404 d'avis du dernier export sont voulues, aucune alerte", async () => {
    // Lu en entier et sans alerte : une liste vide (feu vert), pas `null`.
    expect(await collecter(false)).toEqual([]);
  });
  it("avis affichés : la hausse des 404 alerte, avec « SHA a..b »", async () => {
    const a = (await collecter(true)) ?? [];
    expect(a.map((x) => x.cle)).toEqual(["valeur-404"]);
    expect(a[0]!.quoi).toContain("SHA aaaaaaa..bbbbbbb");
  });
});

describe("sources séparées (inspection quotidienne et export déposé à la main)", () => {
  const l = (n: number, motif: string, nombre: number, source: string) => ({
    date: iso(n),
    motif,
    nombre,
    source,
  });
  it("un export déposé le jour J ne fait grossir aucun motif", () => {
    const lignes = [
      l(7, "noindex", 200, "inspection"),
      l(0, "noindex", 205, "inspection"),
      l(0, "noindex", 300, "csv"),
    ];
    expect(alertesMotifExclusion(lignes)).toEqual([]);
  });
  it("un export déposé le jour J ne fait pas monter les 404", () => {
    const serie = [
      l(7, MOTIF_404, 100, "inspection"),
      l(0, MOTIF_404, 101, "inspection"),
      l(0, MOTIF_404, 400, "csv"),
    ];
    expect(alertes404Hausse({ serie, adresses: [], contexte: {} })).toEqual([]);
  });
  it("une vraie hausse dans les deux sources : une seule alerte par motif", () => {
    const lignes = [
      l(7, "noindex", 200, "inspection"),
      l(0, "noindex", 300, "inspection"),
      l(7, "noindex", 400, "csv"),
      l(0, "noindex", 900, "csv"),
    ];
    const a = alertesMotifExclusion(lignes);
    expect(a).toHaveLength(1);
    expect(a[0]!.quoi).toContain("900 adresses au lieu de 400");
  });
});
