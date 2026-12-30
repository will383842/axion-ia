/**
 * La garantie de la Journée IA (seuil de gains identifiés) n'est pas un prix : B03, la porte de prix
 * et la note ne la refusent pas. Tout autre emploi du même montant reste refusé. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { GARANTIE_PHRASE, SEUIL_REMBOURSEMENT_EUR, seuilEcrit } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount } from "@/content/pricing";
import { evaluerB03 } from "../../porte-qualite/criteres/doctrine";
import type { ContenuPorte } from "../../porte-qualite/types";
import { controlerTexteHorsArticle, DRAPEAU_POINT_FINAL } from "../../porte-qualite/point-final";
import { checkDoctrine } from "../doctrine-check";
import { doctrinePasseePourLaNote } from "../note-doctrine";
import { findNonSsotPrices } from "../price-gate";
import { pointsNonForcables } from "../refus-non-forcables";
import { exigeRelectureHumaine } from "../relecture-journee-ia";

const SEUIL = seuilEcrit();
const PRIX = formatAmount(JOURNEE_IA_TIER.priceFlat!, "fr", { compact: true });
/** Le seuil écrit en chiffres nus, avec l'espace demandée entre les milliers. */
const milliers = (espace: string) =>
  String(SEUIL_REMBOURSEMENT_EUR).replace(/\B(?=(\d{3})+(?!\d))/g, espace);

const contenu = (corpsHtml: string): ContenuPorte =>
  ({
    contentType: "guide",
    titre: "Préparer la Journée IA",
    metaDescription: null,
    corpsHtml,
    directAnswer: null,
    keyTakeaway: null,
    champsSupplementaires: {},
    auteur: null,
    datePublished: null,
    dateModified: null,
  }) as ContenuPorte;

const FORMES: ReadonlyArray<readonly [string, (p: string) => string]> = [
  ["paragraphe", (p) => `<p>${p}</p>`],
  ["FAQ", (p) => `<h2>Questions fréquentes</h2><h3>Et si les gains sont faibles ?</h3><p>${p}</p>`],
  ["cellule de tableau", (p) => `<table><tr><th>Règle</th></tr><tr><td>${p}</td></tr></table>`],
  ["sous « Nos tarifs »", (p) => `<h2>Nos tarifs</h2><p>${p}</p>`],
];

const ACCEPTEES: Array<readonly [string, string]> = [
  ["phrase officielle", GARANTIE_PHRASE],
  ["au moins", `La Journée IA vise au moins ${SEUIL} HT de gains identifiés par an.`],
  [
    "n'atteignent pas",
    `Si les gains identifiés n'atteignent pas ${SEUIL} HT par an, la journée est remboursée.`,
  ],
  [
    "avec le prix de la journée",
    `La Journée IA à ${PRIX} HT est remboursée si les gains identifiés n'atteignent pas ${SEUIL} HT par an.`,
  ],
  [
    "le prix d'abord, avec « coûte »",
    `La Journée IA coûte ${PRIX} HT et elle est remboursée si les gains identifiés n'atteignent pas ${SEUIL} HT par an.`,
  ],
  [
    "espaces insécables",
    `Si les gains identifiés n'atteignent pas ${milliers("\u00a0")}\u00a0€\u00a0HT par an, la journée est remboursée.`,
  ],
  [
    "espaces fines insécables",
    `Si les gains identifiés n'atteignent pas ${milliers("\u202f")}\u202f€ HT par an, la journée est remboursée.`,
  ],
  [
    "sans séparateur",
    `Si les gains identifiés n'atteignent pas ${milliers("")} € HT par an, la journée est remboursée.`,
  ],
  [
    "euros en lettres",
    `Si les gains identifiés n'atteignent pas ${milliers(" ")} euros HT par an, la journée est remboursée.`,
  ],
  ["au moins, euros", `Au moins ${milliers(" ")} euros HT de gains identifiés par an.`],
  ["seuil de gains", `Pour la Journée IA, le seuil de gains identifiés est de ${SEUIL} HT par an.`],
  [
    "sont inférieurs à",
    `Nous vous remboursons la journée si les gains identifiés sont inférieurs à ${SEUIL} HT par an.`,
  ],
];

ACCEPTEES.push(
  [
    "remboursement de la journée",
    `La journée est remboursée si les gains n'atteignent pas ${SEUIL} HT.`,
  ],
  ["seuil de remboursement", `Le seuil de remboursement de la Journée IA est de ${SEUIL} HT.`],
);

const REFUSEES: ReadonlyArray<readonly [string, string]> = [
  ["TTC en lettres", `Au moins ${milliers(" ")} euros TTC de gains identifiés par an.`],
  [
    "par mois en lettres",
    `Au moins ${milliers(" ")} euros HT par mois de gains identifiés, Axion-IA.com.`,
  ],
  ["résultat de clients", `Nos clients ont au moins ${SEUIL} HT de gains identifiés par an.`],
  ["résultat annoncé", `Chez Axion-IA.com, les gains identifiés atteignent au moins ${SEUIL} HT.`],
  ["audit flash", `L'audit flash à ${SEUIL} HT est remboursé si les gains identifiés sont nuls.`],
  ["coûte", `La Journée IA coûte ${SEUIL} HT.`],
  ["audit à", `Notre audit à ${SEUIL} HT vous fait gagner du temps.`],
  ["nous facturons", `Nous facturons ${SEUIL} HT.`],
  [
    "autre montant de gains",
    `Notre garantie : ${formatAmount(12000, "fr", { compact: true })} HT de gains identifiés.`,
  ],
  [
    "autre seuil",
    `Si les gains identifiés n'atteignent pas ${formatAmount(12000, "fr", { compact: true })} HT, la journée est remboursée.`,
  ],
  ["prix facturé déguisé en gains", `Nous facturons au moins ${SEUIL} HT de gains identifiés.`],
  ["coûte au moins", `La Journée IA coûte au moins ${SEUIL} HT de gains identifiés.`],
  ["prix à", `La Journée IA à ${SEUIL} HT de gains identifiés.`],
  ["prix après les gains", `Pour des gains identifiés, la Journée IA coûte ${SEUIL} HT.`],
  ["remboursée sans gains", `La Journée IA à ${SEUIL} HT est remboursée.`],
  [
    "par mois",
    `Si les gains identifiés n'atteignent pas ${SEUIL} HT par mois, la journée est remboursée.`,
  ],
  ["TTC", `Si les gains identifiés n'atteignent pas ${SEUIL} TTC, la journée est remboursée.`],
  [
    "milliers de milliers",
    `Si les gains identifiés n'atteignent pas ${milliers(" ")} k€ HT, la journée est remboursée.`,
  ],
  [
    "autre offre",
    `Notre audit est remboursé si les gains identifiés n'atteignent pas ${SEUIL} HT par an.`,
  ],
  [
    "autre offre remboursée",
    `Le coaching est remboursé si les gains n'atteignent pas ${SEUIL} HT.`,
  ],
  [
    "gains sans journée ni remboursement",
    `Si les gains n'atteignent pas ${SEUIL} HT, comptez un an.`,
  ],
  [
    "montant répété comme prix",
    `Si les gains identifiés n'atteignent pas ${SEUIL} HT, nous facturons ${SEUIL} HT.`,
  ],
];

const env = { [DRAPEAU_POINT_FINAL]: "true" } as unknown as NodeJS.ProcessEnv;
const sortie = (corps: string) => ({
  title: "Préparer la Journée IA",
  bodyHtml: corps,
  bodyText: corps.replace(/<[^>]*>/g, " "),
});

describe("la garantie de la Journée IA n'est pas un prix", () => {
  describe.each(ACCEPTEES)("%s", (_nom, phrase) => {
    it("porte de prix", () => {
      expect(findNonSsotPrices(phrase)).toEqual([]);
    });

    it.each(FORMES)("B03 et refus sans forçage, en %s", (_forme, forme) => {
      const corps = forme(phrase);
      expect(evaluerB03(contenu(corps))).toMatchObject({ statut: "ok" });
      expect(pointsNonForcables("guide", sortie(corps)).filter((p) => p.nature === "prix")).toEqual(
        [],
      );
      expect(
        controlerTexteHorsArticle({ contentType: "guide", titre: "Guide", corpsHtml: corps }, env)
          .codes,
      ).not.toContain("B03");
    });

    it("doctrine et note", async () => {
      const doctrine = await checkDoctrine(phrase);
      const prix = doctrine.blockingViolations.filter((v) =>
        v.pattern.startsWith("prix-non-SSOT:"),
      );
      expect(prix).toEqual([]);
      expect(
        doctrinePasseePourLaNote("guide", sortie(`<p>${phrase}</p>`), {
          passed: false,
          blockingViolations: [
            { pattern: "prix-non-SSOT:test", severity: "block", reason: "", occurrences: 1 },
          ],
        }),
      ).toBe(true);
    });

    it("la relecture humaine reste exigée", () => {
      expect(exigeRelectureHumaine({ output: sortie(`<p>${phrase}</p>`) })).toBe(true);
    });
  });
});

describe("le même montant ailleurs reste refusé", () => {
  it.each(REFUSEES)("%s", (_nom, phrase) => {
    expect(findNonSsotPrices(phrase).length).toBeGreaterThan(0);
    expect(evaluerB03(contenu(`<p>${phrase}</p>`)).statut).toBe("echec");
  });

  it("le prix hors grille de la même phrase reste jugé, lui seul", () => {
    const faux = formatAmount(1900, "fr", { compact: true });
    const phrase = `La journée à ${faux} HT est remboursée si les gains identifiés n'atteignent pas ${SEUIL} HT.`;
    expect(findNonSsotPrices(phrase).map((v) => v.value)).toEqual([1900]);
    expect(evaluerB03(contenu(`<p>${phrase}</p>`)).preuves).toHaveLength(1);
  });

  it("l'exemple de la consigne : la journée à un prix hors grille", () => {
    const faux = formatAmount(1900, "fr", { compact: true });
    const phrase = `La journée à ${faux} HT est remboursée si les gains n'atteignent pas ${SEUIL} HT.`;
    expect(findNonSsotPrices(phrase).map((v) => v.value)).toEqual([1900]);
    expect(evaluerB03(contenu(`<p>${phrase}</p>`)).statut).toBe("echec");
  });
});
