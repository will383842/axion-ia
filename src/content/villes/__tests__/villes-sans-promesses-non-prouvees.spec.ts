/**
 * Aucun texte FRANÇAIS de ville ou de prestation × ville ne sert une promesse non prouvée
 * (audit GEO V2, lots L11, L38, L43). On lit les textes tels que les pages les reçoivent
 * (`VILLES`, jetons de prix résolus et nettoyage appliqué), pas les fichiers sources.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { VILLES } from "..";
import { estResteEnFrancais, nettoyerCopieVille, nettoyerTexteVille } from "../nettoyage-promesses";

function textesFr(valeur: unknown, chemin: string, sortie: Array<[string, string]>): void {
  if (typeof valeur === "string") sortie.push([chemin, valeur]);
  else if (Array.isArray(valeur)) valeur.forEach((v, i) => textesFr(v, `${chemin}.${i}`, sortie));
  else if (valeur && typeof valeur === "object")
    for (const [cle, v] of Object.entries(valeur))
      if (cle !== "en" && !/En$/u.test(cle)) textesFr(v, `${chemin}.${cle}`, sortie);
}

const TEXTES: Array<[string, string]> = [];
for (const v of VILLES) if (v.copy) textesFr(v.copy, v.slug, TEXTES);

/** Les champs anglais (`en`, `…En`), et l'ensemble des textes servis. */
const ANGLAIS: Array<[string, string]> = [];
const TOUS: Array<[string, string]> = [];
function textes(valeur: unknown, chemin: string, anglais: boolean): void {
  if (typeof valeur === "string") {
    TOUS.push([chemin, valeur]);
    if (anglais) ANGLAIS.push([chemin, valeur]);
  } else if (valeur && typeof valeur === "object")
    for (const [cle, v] of Object.entries(valeur))
      textes(v, `${chemin}.${cle}`, anglais || cle === "en" || /En$/u.test(cle));
}
for (const v of VILLES) if (v.copy) textes(v.copy, v.slug, false);

const INTERDITES: ReadonlyArray<readonly [string, RegExp]> = [
  ["cabinet d'architectes seniors", /architectes seniors/iu],
  [
    "tarifs publics",
    /tarifs? publics?|prix publics?|tarifs? (?:affichés|transparents)|tarifs sont publics|grille tarifaire (?:publique|claire)|publie une grille|devis opaque/iu,
  ],
  ["audit Flash", /audits? flash/iu],
  ["12-24 mois", /12\s?(?:-|à)\s?24 mois/u],
  ["ROI chiffré contractuel", /chiffr[ée]s? contractuel/iu],
  ["garantie contractuellement", /garanti\p{L}* contractuellement/iu],
  ["compensation contractuelle", /compensation contractuelle/iu],
  [
    "conformité, RGPD, AI Act ou confidentialité « garantis »",
    /(?:conformité|RGPD|AI Act|confidentialité|protection|hébergement)[^.!?]{0,90}(?<!(?:des|les|quelles|de|nos) )\bgaranti(?:e|s|es)?(?![\p{L}])/iu,
  ],
  ["garanti dès", /\bgaranti\p{L}* dès/iu],
  ["24-48 h", /24\s?(?:-|–|à)\s?48\s?(?:h(?![\p{L}])|heures)/iu],
  ["délai « sous N jours »", /\bsous \d+[^.!?]{0,8}?(?:jours?|semaines?|heures?|h)(?![\p{L}])/iu],
  [
    "interlocuteur unique",
    /interlocuteur unique|seul interlocuteur|interlocuteur senior|même interlocuteur|interlocuteur, des décisions|référent unique/iu,
  ],
  ["« nous maîtrisons »", /nous maîtrisons|que nous maîtrisons/iu],
  ["« nos consultants connaissent »", /consultants connaissent/iu],
  ["experts seniors", /experts seniors|expert senior (?:se déplace|intervient)/iu],
  ["« en quelques semaines »", /en quelques semaines/iu],
  [
    "présence régulière ou activité passée",
    /(?:accompagnons|intervenons|travaillons|animons|déployons|interfaçons) régulièrement|(?:terrain|pôle)s? d['’]intervention|(?:majorité|part (?:importante|significative)) (?:de nos|des missions|de notre)|nous avons (?:déjà )?(?:accompagn|anim|des cas)|nos clients (?:à|sont|servent|majoritairement)|nous y déroulons|(?:sont|est) notre terrain|notre terrain ?:/iu,
  ],
  [
    "compte d'entreprises sans source",
    /\d{1,3}(?:[ \u00a0\u202f]\d{3})+\+?\s+(?:établissements|entreprises)|\d+\+?\s+(?:établissements|entreprises) acti(?:fs|ves)/iu,
  ],
  [
    "passé ou clients inventés",
    /(?:une grande (?:part|partie)|beaucoup) de nos (?:audits|missions|interventions|sessions)|nous avons (?:mené|réalisé)|(?:lesquels|lesquelles) nous travaillons|(?:cas|missions|profils clients) récent(?:s|es)(?![\p{L}])|particulièrement rodée?s|(?:cas|profils) les plus fréquents|profil le plus fréquent|nous travaillons avec|nos profils[^.]*surreprésentés|notre zone d['’]intervention|une grande part de (?:nos vitrines|notre activité)/iu,
  ],
  ["anciens praticiens (non prouvé)", /anciens praticiens/iu],
  ["gain chiffré « typique »", /gains typiques/iu],
  [
    "horizon de ROI",
    /\bROI(?: (?:identifié|chiffré|quantifié|estimé))? (?:à|sur|en) \d+ (?:mois|jours)/iu,
  ],
  ["marque « Axion IA » ou ancien domaine", /Axion IA(?![\p{L}])|axion-ia\.fr/u],
  [
    "délai d'intervention en jours",
    /(?:délai(?: standard| indicatif)?[^.!?]{0,60}?|dans les )\d+(?:\s?(?:à|-)\s?\d+)? jours ouvr/iu,
  ],
  [
    "délai en semaines",
    /(?:\d+(?:\s?(?:à|-)\s?\d+)?|deux|trois) semaines (?:après|selon|entre)|(?:sur|prend généralement|comptez) \d+\s?(?:à|-)\s?\d+ semaines|sous (?:deux|quelques) (?:semaines|jours)|moins d['’]une semaine|: \d+\s?(?:à|-)\s?\d+ semaines/iu,
  ],
  ["réponse « en 48 h »", /\b(?:en|dans les) (?:24|48|72) ?h(?![\p{L}])/iu],
  ["jours ouvrés annoncés pour l'audit", /: \d+ jours ouvrés/iu],
  ["ponctuation cassée par un retrait", /:\s*[.!?]/u],
  [
    "phrase réduite à son début",
    /(?:généralement(?: planifiée?| cadrée?)?\.|^De la TPE à la PME\.|(?:^|[.!?] )Premier rendez-vous\.)/u,
  ],
  [
    "accents oubliés",
    /(?<![\p{L}\p{N}\-/{_])(?:apres|sante|qualite|activites|commercants|liberales|proximite|adaptees|agglomeration|gerants)(?![\p{L}\p{N}\-/}_])/u,
  ],
  ["formules bannies", /aucun gain garanti|qualiopi/iu],
  ["« ROI chiffré » promis", /\bROI (?:\p{L}+ (?:et )?)?chiffrés?(?![\p{L}])/iu],
  [
    "ROI annoncé dès la première étape",
    /\bROI (?:est )?(?:chiffré|mesurable) dès|avec ROI chiffré dès/iu,
  ],
  [
    "accents oubliés (suite)",
    /(?<![\p{L}\p{N}\-/{_])(?:cerealiere|immobilieres|evenementiels?|reputee|referents|heberge|situee)(?![\p{L}\p{N}\-/}_])|(?:accompagnement|diagnostic) (?:personnalise|adapte)(?![\p{L}])|économique (?:domine|marque) par|économique compose de|[Dd]ynamisme porte par|(?<![\p{L}])(?:la|une|ancienne|Ancienne) cite(?![\p{L}])|(?:adapté|adaptée|adaptés|adaptées|lié|liée|liés|liées|services|intégrée) a (?:l['’]|la |une )|(?<![\p{L}])a l['’](?:est|ouest) |Ville a forte|grâce a |(?:[Ss]ituée?|[Ii]nscrite?) a (?:l['’]|la )|(?:formats|formations) adaptée?s [^.]{0,120}, a (?:la |l['’])/u,
  ],
];

describe("villes : aucune promesse non prouvée dans les textes français servis", () => {
  it("parcourt bien tous les textes (garde contre un test vide)", () => {
    expect(TEXTES.length).toBeGreaterThan(70_000);
  });

  for (const [nom, motif] of INTERDITES)
    it(`aucun texte servi : ${nom}`, () => {
      const fautifs = TEXTES.filter(([, t]) => motif.test(t));
      expect({
        nombre: fautifs.length,
        exemples: fautifs.slice(0, 15).map(([c, t]) => `${c} : ${t}`),
      }).toEqual({ nombre: 0, exemples: [] });
    });

  it("aucune question sur des références ne reçoit un passé inventé", () => {
    const parChemin = new Map(TEXTES);
    const fautifs = TEXTES.filter(
      ([c, t]) =>
        c.endsWith(".q") &&
        /cas clients|(?<![\p{L}])références(?![\p{L}])|avez-vous (?:l['’]|une |de l['’])expérience/iu.test(
          t,
        ) &&
        !/ne revendique pas/iu.test(t) &&
        !parChemin
          .get(`${c.slice(0, -1)}a`)
          ?.startsWith("Nous ne publions pas encore de cas client"),
    ).map(([c, t]) => `${c} : ${t}`);
    expect(fautifs).toEqual([]);
  });

  it("le nettoyage ne laisse ni champ vide ni phrase cassée", () => {
    const parentheses = (t: string): boolean =>
      (t.match(/\(/gu)?.length ?? 0) !== (t.match(/\)/gu)?.length ?? 0);
    const casse =
      /^\s*$|\s[,.](?!\p{N})|,\s*[,.]|\(\s*\)|\bde de\b|\bà à\b|[:—,]\s*$|^(?!e-)\p{Ll}|[.!?]\s+[,;]/u;
    const fautifs = TEXTES.filter(
      ([c, t]) => !c.endsWith(".seoHook") && (casse.test(t) || parentheses(t)),
    ).map(([c, t]) => `${c} : ${t}`);
    expect(fautifs).toEqual([]);
  });

  it("le nettoyage est stable : le repasser ne change rien", () => {
    const changes = TEXTES.filter(([, t]) => nettoyerTexteVille(t) !== t).map(([c]) => c);
    expect(changes).toEqual([]);
  });

  it("aucun texte servi, français ou anglais, n'annonce de délai ni de condition d'annulation", () => {
    const DELAI_SERVI =
      /24\s?(?:-|–|à|to)\s?48\s?(?:h(?![\p{L}])|heures|hours)|\bsous (?:\d+|deux|quelques)[^.!?]{0,8}?(?:jours?|semaines?|heures?)(?![\p{L}])|\b(?:in|within) a few (?:working )?(?:days|weeks)\b|\bwithin \d+(?:\s?(?:-|–|to)\s?\d+)? (?:working |business )?days\b|\b\d+ (?:à|to) \d+ (?:jours ouvrés|working days)/iu;
    const ANNULATION_SERVIE =
      /acompte[^.!?]*(?:reste acquis|restent dus)|(?:reste|restent) (?:acquis|dus)|rien n['’]est dû|deposit[^.!?]*(?:is kept|is due)|partial participation|participation partielle/iu;
    const fautifs = TOUS.filter(([, t]) => DELAI_SERVI.test(t) || ANNULATION_SERVIE.test(t)).map(
      ([c, t]) => `${c} : ${t}`,
    );
    expect({ nombre: fautifs.length, exemples: fautifs.slice(0, 15) }).toEqual({
      nombre: 0,
      exemples: [],
    });
  });

  it("aucun champ anglais ne contient « logiciel » (hors champs restés en français)", () => {
    const fautifs = ANGLAIS.filter(([, t]) => !estResteEnFrancais(t) && /logiciel/iu.test(t));
    expect(fautifs.slice(0, 15)).toEqual([]);
  });

  it("aucune phrase n'est dite deux fois de suite", () => {
    const fautifs = TOUS.filter(([, t]) => /(?:^|[.!?] )([^.!?]{12,}[.!?]) \1/u.test(t));
    expect(fautifs.slice(0, 15)).toEqual([]);
  });

  it("aucun accord cassé autour d'« outils à assembler » ni de « logiciels en ligne »", () => {
    const CASSE =
      /outils à assembler (?:propriétaire|imposé|étrangère|verrouillé|additionnel|opaque)(?![\p{L}])|logiciels en ligne (?:propriétaire|verrouillé)(?![\p{L}])|plateforme à assembler propriétaires|logiciels en ligne (?:tiers )?qui exfiltre(?![\p{L}])/iu;
    const fautifs = TOUS.filter(([, t]) => CASSE.test(t));
    expect(fautifs.slice(0, 15)).toEqual([]);
  });

  it("réécrit les délais anglais en phrases entières, et le repasser ne change rien", () => {
    const cas: ReadonlyArray<readonly [string, string]> = [
      ["Quote from 24 to 48 hours depending on complexity.", "Quote depending on complexity."],
      [
        "From 24-48 h depending on complexity.",
        "The timeline is stated in the quote and depends on the complexity of the project.",
      ],
      [
        "Adding an AI brick onto an existing site in a few weeks, no rebuild.",
        "Adding an AI brick onto an existing site, no rebuild.",
      ],
    ];
    for (const [avant, apres] of cas) {
      expect(nettoyerCopieVille({ en: avant }).en).toBe(apres);
      expect(nettoyerCopieVille({ en: apres }).en).toBe(apres);
    }
  });

  it("garde les lieux quand il retire « notre zone d'intervention »", () => {
    expect(
      nettoyerTexteVille("Le bassin entier est notre zone d'intervention : Ifs, Mondeville."),
    ).toBe("Le bassin entier entre dans notre champ d'intervention : Ifs, Mondeville.");
  });

  it("laisse intactes les phrases justes, dont « temps perdu »", () => {
    for (const juste of [
      "Nous intervenons partout en France, dans vos locaux.",
      "Nous regardons avec vous le temps perdu sur les devis et les relances.",
      "Itérations à distance avec des points réguliers et des démos.",
      "Toute la chaîne est hébergeable en UE et conforme RGPD et AI Act.",
      "Au-delà de l'acompte, rien n'est dû à plus de 15 jours ouvrés avant la date.",
      "Les implémentations sont jalonnées par sprints de 2 semaines avec un livrable à chaque jalon.",
      "Le format approfondi (2 jours) se déroule sur deux journées consécutives.",
    ])
      expect(nettoyerTexteVille(juste)).toBe(juste);
  });

  it("le bloc détaillé ne propose plus d'« audit Flash » ni de « garanties contractuelles »", () => {
    const source = readFileSync(
      join(process.cwd(), "src/components/sections/VilleServiceDetailSection.tsx"),
      "utf8",
    )
      .split("\n")
      .filter((l) => !/^\s*(?:\/\/|\/?\*|\{\/\*)/u.test(l))
      .join("\n");
    expect(source).not.toMatch(/un audit Flash|Flash audit|Garanties contractuelles/u);
  });
});
