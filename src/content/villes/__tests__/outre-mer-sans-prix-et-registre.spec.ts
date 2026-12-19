// Garde « visibilité maximale », préalables P1 et P2 (décisions du dirigeant du 17/12/2026 :
// D1 (a) aucun prix sur les pages d'outre-mer ; D4 (a) textes des régions corrigés avant toute
// nouvelle page).
//
//   - P1 : les cinq pages DROM ne montrent ni 1 490 € ni 1 690 € ni « prix unique » ; elles disent
//     « tarif adapté à votre territoire, sur demande ». Le 1 690 € HT n'existe que dans les CGV
//     (art. 47.5). Les régions métropolitaines gardent le prix lu dans `pricing.ts`.
//   - P2 : `regions.ts` ne porte plus de faux signal de clientèle ni de mots contraires au registre.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { DESCRIPTION_SERVICE_JOURNEE_IA, remplacerJetons } from "@/content/journee-ia-commun";
import { buildJourneeIaRegionJsonLd } from "@/lib/seo/ville-service-jsonld";
import { REGIONS } from "@/content/regions";
import {
  FORMULE_TARIF_OUTRE_MER,
  REGIONS_OUTRE_MER,
  descriptionRegion,
  estOutreMer,
  faqRegion,
  h1Region,
  paragrapheRegion,
  titreRegion,
} from "@/content/villes/journee-ia-locale";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

const PRIX = formatTierPrice(JOURNEE_IA_TIER, "fr");
const MONTANTS = /1[\s\u00a0\u202f]?490|1[\s\u00a0\u202f]?690|prix unique|outre-mer compris/i;

function textesRegion(r: { slug: string; nameFr: string }): string {
  return [
    titreRegion(r),
    descriptionRegion(r),
    h1Region(r),
    paragrapheRegion(r, { communes: 0, departements: 0, principales: [] }),
    ...faqRegion(r).flatMap((f) => [f.question, f.answer]),
  ].join(" ");
}

describe("P1 — aucun prix sur les pages d'outre-mer", () => {
  const drom = REGIONS.filter((r) => REGIONS_OUTRE_MER.has(r.slug));

  it("les cinq DROM existent dans les données", () => {
    expect(drom.map((r) => r.slug).sort()).toEqual(
      ["guadeloupe", "guyane", "la-reunion", "martinique", "mayotte"].sort(),
    );
  });

  it.each(drom.map((r) => [r.slug, r] as const))(
    "%s : ni 1 490 ni 1 690 ni « prix unique »",
    (_s, r) => {
      const tout = textesRegion(r);
      expect(tout).not.toMatch(MONTANTS);
      expect(tout).not.toContain(PRIX);
      expect(tout).not.toMatch(/\{\{/);
      expect(descriptionRegion(r)).toContain(FORMULE_TARIF_OUTRE_MER);
      expect(faqRegion(r).find((f) => f.id === "journee-ia-region-prix")!.answer).toContain(
        FORMULE_TARIF_OUTRE_MER,
      );
    },
  );

  it("les régions métropolitaines gardent le prix lu dans pricing.ts", () => {
    for (const r of REGIONS.filter((x) => !estOutreMer(x.slug))) {
      expect(textesRegion(r), r.slug).toContain(PRIX);
    }
  });

  it("DESCRIPTION_SERVICE_JOURNEE_IA : plus de « prix unique », plus d'heures", () => {
    const d = remplacerJetons(DESCRIPTION_SERVICE_JOURNEE_IA);
    expect(d).not.toMatch(/prix unique/i);
    expect(d).not.toMatch(/2 à 4|\b4[\s\u00a0]?h\b/);
    expect(d).toContain(PRIX);
  });

  it("le pack de textes locaux ne dit pas « 45 minutes » ni « 4 heures »", () => {
    const src = readFileSync("src/content/villes/journee-ia-locale.ts", "utf8");
    expect(src).not.toMatch(/45 minutes|formées 4 heures/);
  });

  it("journee-ia-commun.ts : ni « formées 4 heures », ni « and revenue », ni virgule fautive", () => {
    const commun = readFileSync("src/content/journee-ia-commun.ts", "utf8");
    expect(commun).not.toMatch(/formées 4 heures|and revenue|productivité, et de rentabilité/);
  });
});

describe("P1 — JSON-LD des pages DROM", () => {
  it("aucune Offer ni montant dans le Service des 5 régions d'outre-mer", () => {
    for (const r of REGIONS.filter((x) => estOutreMer(x.slug))) {
      const noeuds = buildJourneeIaRegionJsonLd({
        path: `/implantations/${r.slug}`,
        titre: titreRegion(r),
        description: descriptionRegion(r),
        region: r,
        filAriane: [{ name: "Accueil", href: "/" }],
        speakable: ["#x"],
        datePublished: "2026-05-08",
        dateModified: "2026-12-17",
      });
      const json = JSON.stringify(noeuds);
      expect(json, r.slug).not.toMatch(MONTANTS);
      expect(json, r.slug).not.toContain('"offers"');
      expect(json, r.slug).not.toContain(PRIX);
    }
  });
});

describe("P2 — regions.ts : aucun faux signal de clientèle ni mot contraire au registre", () => {
  const src = readFileSync("src/content/regions.ts", "utf8");
  // Les commentaires d'en-tête décrivent l'historique : on ne juge que le contenu servi.
  const contenu = src
    .split("\n")
    .filter(
      (l) => !l.trim().startsWith("//") && !l.trim().startsWith("*") && !l.trim().startsWith("/*"),
    )
    .join("\n");

  it("ni « Architectes IA seniors », ni « premium », ni « Senior AI experts »", () => {
    expect(contenu).not.toMatch(
      /architectes? ia seniors?|premium|senior ai experts|standard premium/i,
    );
  });

  it("ni cas concret inventé (gains mesurés), ni « accompagne ces dirigeants »", () => {
    expect(contenu).not.toContain("audienceCaseStudyFr:");
    expect(contenu).not.toMatch(/accompagne ces dirigeants|serves these/i);
  });

  it("aucune société nommée comme cliente (sièges, groupes, domaines)", () => {
    expect(contenu).not.toMatch(
      /Auchan|Decathlon|Bonduelle|Boulanger\b|Schneider|ST Microelectronics|Eurocopter|Dassault|Thales|Mulliez|Pasquier|Beneteau|Sodiaal|Triskalia|Shiseido|Damoiseau|Tereos|Saint-James/,
    );
  });

  it("aucune mention « outre-mer compris », « à distance » ni prix", () => {
    expect(contenu).not.toMatch(/outre-mer compris|à distance|1[\s\u00a0\u202f]?[46]90/i);
  });

  it("aucun effectif « N TPE-PME » non sourcé (FR et EN)", () => {
    expect(contenu).not.toMatch(
      /\d[\d\s\u00a0\u202f\u2009.,]*(?:million de )?(?:TPE-PME|SMBs|SMEs)|(?:over|plus de|près de) \d[\d,. ]* (?:SMBs|TPE)/i,
    );
  });
});

describe("P2 — villes/copy : motifs mécaniques purgés sur tout le dossier", () => {
  const dossier = "src/content/villes/copy";
  const fichiers = readdirSync(dossier).filter((f) => f.endsWith(".ts"));
  const sources = fichiers.map((f) => [f, readFileSync(`${dossier}/${f}`, "utf8")] as const);

  it("le dossier est bien lu en entier", () => {
    expect(sources.length).toBeGreaterThan(2000);
  });

  it.each([
    ["« consultant(s) senior(s) »", /consultants? seniors?|senior consultants?/i],
    [
      "« sur place ou à distance »",
      /sur place ou à distance|sur site ou à distance|on site or remotely/i,
    ],
    ["« partout en France, ou à distance »", /partout en France, ou à distance/],
    [
      "« intervient à X (NN) sur site »",
      /intervient à [^.,;—:()]{1,40} \([0-9]+\)[^.]{0,40} sur site/,
    ],
    [
      "doublon « dans vos locaux » dans la même réponse",
      /dans vos locaux[^.\n"]{0,60}dans vos locaux|partout en France, dans vos locaux\.[^"\n]*dans vos locaux/,
    ],
    [
      "EN « works anywhere in France, at your premises »",
      /works anywhere in France, at your premises/,
    ],
    [
      "sociétés nommées comme clientes",
      /(?:Nous accompagnons|We support)[^.]*(?:P&G|Valeo|Nestlé Purina|Ferrero France|ArcelorMittal|Bridgestone|Lactalis|Safran|TotalEnergies|STMicroelectronics|Crédit Mutuel|Dassault|Thales|Airbus|Alstom|Naval Group|Michelin|Sanofi|Servier|Pierre Fabre|Stellantis|Renault|Faurecia|Toyota|Mecaprotec|Arkéa)/,
    ],
  ])("aucune occurrence de %s", (_nom, motif) => {
    const fautifs = sources.filter(([, src]) => motif.test(src)).map(([f]) => f);
    expect(fautifs).toEqual([]);
  });
});
