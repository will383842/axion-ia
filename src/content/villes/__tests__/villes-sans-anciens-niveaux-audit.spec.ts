/**
 * L'audit est UN audit IA, établi sur devis : aucun texte affiché d'une ville ne doit citer un ancien nom de niveau.
 * Champs parcourus = ceux que rendent les pages prestation × ville (`VilleServicePageTemplate`,
 * `VilleServiceDetailSection`, `prestation-ville-2027/donnees.ts`). Les champs jamais rendus (`servicesContext`,
 * `faqGeolocalisee`, lignes de tarif écartées par `filtrerTarifsParTailleAffichee`) ne sont pas contrôlés ici.
 */
import { describe, expect, it } from "vitest";

import { VILLES, type Ville } from "..";
import type { VilleServiceCopyLocale } from "../copy/types";
import { filtrerTarifsParTailleAffichee } from "../filtre-tailles-affichees";

const ANCIENS_NIVEAUX: ReadonlyArray<RegExp> = [
  /strat[ée]gique\s(?:TPE|PME|ETI)/i,
  /audits?\s(?:cibl[ée]s?\sou\s)?strat[ée]giques?\b/i,
  /\baudits?\sciblé\sou\b/i,
  /(?:SME|mid-cap)\sstrategic/i,
  /strategic\saudit|targeted\sor\s|\bsur\splace\saudit/i,
  /\b(?:4|quatre|four)\s(?:niveaux|levels|tiers)\b/i,
  /(?:du|from)\ssur\splace\b/i,
  /\bun\saudit\ssur\splace\s(?:se\sdéroule|tient|couvre)/i,
  /durée varie selon le niveau|varies by tier/i,
];

/** Libellé de tarif qui n'est qu'un ancien nom de niveau. */
const LIBELLE_NIVEAU = /^audit\ssur\splace$/i;

const citeUnAncienNiveau = (texte: string): boolean => ANCIENS_NIVEAUX.some((m) => m.test(texte));

function textesDuService(c: VilleServiceCopyLocale): string[] {
  return [
    c.hero,
    ...c.whyHere,
    ...c.methodology.flatMap((m) => [m.step, m.detail]),
    ...filtrerTarifsParTailleAffichee(c.pricing).flatMap((p) => [p.sizeLabel, p.price, p.detail]),
    ...c.faq.flatMap((f) => [f.q, f.a]),
    c.guarantees,
  ];
}

function textesAffiches(ville: Ville): string[] {
  const copy = ville.copy;
  if (!copy) return [];
  const blocs = Object.values(copy.services ?? {}) as ReadonlyArray<
    { fr: VilleServiceCopyLocale; en: VilleServiceCopyLocale } | undefined
  >;
  return [
    ...(copy.directAnswerFr ? [copy.directAnswerFr] : []),
    ...(copy.ecosystemFr ? [copy.ecosystemFr] : []),
    ...(copy.topSectorsNaf ?? []),
    ...blocs.flatMap((b) => (b ? [...textesDuService(b.fr), ...textesDuService(b.en)] : [])),
  ];
}

describe("villes : aucun ancien niveau d'audit dans les textes affichés", () => {
  it("parcourt bien des villes qui ont une copie d'audit", () => {
    expect(VILLES.filter((v) => v.copy?.services?.audit).length).toBeGreaterThanOrEqual(40);
  });

  it("aucun texte affiché, français ou anglais, ne cite un ancien niveau", () => {
    const fautifs = VILLES.flatMap((v) =>
      textesAffiches(v)
        .filter(citeUnAncienNiveau)
        .map((t) => `${v.slug} : ${t.slice(0, 160)}`),
    );
    expect(fautifs).toEqual([]);
  });

  it("aucun libellé de tarif d'audit n'est un ancien nom de niveau", () => {
    const fautifs = VILLES.flatMap((v) => {
      const audit = v.copy?.services?.audit;
      if (!audit) return [];
      return [audit.fr, audit.en]
        .flatMap((c) => filtrerTarifsParTailleAffichee(c.pricing))
        .filter((p) => LIBELLE_NIVEAU.test(p.price) || citeUnAncienNiveau(p.price))
        .map((p) => `${v.slug} : ${p.price}`);
    });
    expect(fautifs).toEqual([]);
  });

  it.each([
    "La durée varie selon le niveau retenu : un Audit sur place se déroule sur une journée.",
    "un Audit Stratégique ETI s'étale sur plusieurs semaines",
    "Sur les audits Stratégique PME, le ROI identifié à 12 mois",
    "Quatre niveaux du Sur place au Stratégique ETI couvrent toutes les tailles",
    "Quatre niveaux couvrent toutes les tailles",
    "Audit Ciblé ou Stratégique PME",
    "Four tiers from Sur place to Mid-cap Strategic cover every size",
    "Duration varies by tier: a Sur place audit runs over a day",
    "Targeted or SME Strategic audit",
  ])("le motif refuse l'ancien texte : %s", (ancien) => {
    expect(citeUnAncienNiveau(ancien)).toBe(true);
  });

  it.each([
    "Kick-off sur site, puis démonstrations sur place, dans vos locaux.",
    "Nantes est un pôle stratégique pour Axion-IA.com.",
    "Un viaduc ferroviaire à deux niveaux.",
    "L'audit IA est établi sur devis, après un premier échange gratuit.",
  ])("le motif laisse passer un texte juste : %s", (juste) => {
    expect(citeUnAncienNiveau(juste)).toBe(false);
  });
});
