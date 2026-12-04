/**
 * SEO V0 — le faux ou l'interdit qu'on retire. Refuse le RETOUR de chaque phrase retirée
 * (aucun client livré : pas de « 50+ entreprises », pas de moyenne « observée », pas de gain
 * chiffré non sourcé ; mots interdits S4 §4.1 : « appel de cadrage », « en personne »,
 * « son équipe », « France métropolitaine » ; pas de déploiement chez des clients affirmé).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string => readFileSync(join(process.cwd(), chemin), "utf8");

const INTERDITES: ReadonlyArray<[string, ReadonlyArray<string>]> = [
  ["src/app/[locale]/methodologie/page.tsx", ["50+ entreprises", "50+ companies"]],
  [
    "src/app/[locale]/interventions/individuel/page.tsx",
    [
      "ou freelance",
      "or freelancer",
      "freelances. Format",
      "freelancers. Format",
      "Amorti en quelques jours",
      "amorti en quelques jours",
      "Pays for itself",
    ],
  ],
  [
    "src/content/interventions-taxonomy.ts",
    ["Amorti en quelques jours", "Pays for itself in days"],
  ],
  [
    "src/lib/seo/page-images.ts",
    ["amorti en quelques jours", "métropolitaine", "metropolitan France"],
  ],
  [
    "src/content/transversal.ts",
    [
      "5-15 h",
      "5 à 15 heures",
      "5 to 15 hours",
      "−70 %",
      "−70%",
      "5×",
      "Axion-IA observe en moyenne",
      "appel de cadrage",
      "obtenus en quelques jours",
      "moyenne observée",
    ],
  ],
  [
    "src/content/automatisations.ts",
    [
      "30 secondes",
      "30 seconds",
      "10x",
      "3x plus vite",
      "3x faster",
      "demi-journée par jour",
      "200 CV",
      "200 CVs",
    ],
  ],
  ["src/app/[locale]/demande-devis/page.tsx", ["appel de cadrage", "scoping call"]],
  ["src/app/[locale]/demande-devis/confirmation/page.tsx", ["appel de cadrage", "scoping call"]],
  ["src/lib/email/templates/quote-request-received.tsx", ["appel de cadrage", "scoping call"]],
  ["src/server/content-gen/lib/category-hub-content.ts", ["Un appel de cadrage gratuit"]],
  ["src/server/content-gen/kb/un-a-un.ts", ["appel de cadrage", "réservable en ligne"]],
  ["src/server/content-gen/kb/sites-web-augmentes.ts", ["appel de cadrage", "réservable en ligne"]],
  ["src/app/tour-france-ia/contenu.ts", ["membre de son équipe"]],
  ["src/app/[locale]/appel/confirme/page.tsx", ["en personne"]],
  ["src/content/careers/employer-brand.ts", ["ancrée en Isère", "rooted in Isère"]],
  [
    "src/content/stack-ia-details.ts",
    ["On le déploie chez nos clients", "We deploy it at clients"],
  ],
  ["src/components/sections/LocalCoverageSection.tsx", ["métropolitaine", "mainland France"]],
  [
    "src/components/sections/LocalGeoFaqSection.tsx",
    ["France métropolitaine", "all metropolitan France"],
  ],
  [
    "src/components/sections/VilleServicePageTemplate.tsx",
    ["France métropolitaine", "metropolitan France"],
  ],
  ["src/components/services/audit/AuditFaq.tsx", ["France métropolitaine"]],
  ["src/lib/seo.ts", ["Sur site client (France métropolitaine)"]],
  ["src/app/[locale]/layout.tsx", ["Cabinet IA opérationnel", "Operational AI consultancy"]],
];

describe("SEO V0 · les phrases fausses ou interdites ne reviennent pas", () => {
  for (const [fichier, phrases] of INTERDITES) {
    it(fichier, () => {
      const source = lire(fichier);
      for (const phrase of phrases) {
        expect(source.includes(phrase), `« ${phrase} » est revenue dans ${fichier}`).toBe(false);
      }
    });
  }

  it("/stack-ia/[tool] n'émet plus de nœud Product", () => {
    expect(lire("src/app/[locale]/stack-ia/[tool]/page.tsx")).not.toContain("buildProductJsonLd");
  });
});
