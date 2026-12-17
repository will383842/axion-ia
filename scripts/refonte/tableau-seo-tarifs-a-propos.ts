/**
 * Tableau SEO ancien / nouveau de `/fr/tarifs` et `/fr/a-propos` (PR 10, refonte 2027), produit par script :
 *   pnpm exec tsx scripts/refonte/tableau-seo-tarifs-a-propos.ts
 * Le NOUVEAU est lu dans les `contenu-2027.ts` (jamais retapé) ; l'ANCIEN est relevé dans les `page.tsx` actuels.
 */
import * as A from "../../src/app/[locale]/a-propos/_v2027/contenu-2027";
import * as T from "../../src/app/[locale]/tarifs/_v2027/contenu-2027";

const texte = (t: string | { avant?: string; accent: string; apres?: string }) =>
  typeof t === "string" ? t : `${t.avant ?? ""}${t.accent}${t.apres ?? ""}`;
const mots = (s: string) => s.split(/\s+/).filter(Boolean).length;
const l = (...cols: string[]) => `| ${cols.join(" | ")} |`;

const sortie: string[] = [];
sortie.push(
  "### /fr/tarifs",
  "",
  l("Champ", "Ancien", "Nouveau", "Justification"),
  l("---", "---", "---", "---"),
);
sortie.push(
  l(
    "title",
    "Tarifs Axion-IA.com · La Journée IA, le reste sur devis écrit",
    `${T.TITRE_META} · Axion-IA.com`,
    "FICHE-SEO 23 : toutes les prestations à égalité",
  ),
  l(
    "description",
    "La Journée IA : prix, rapport sous 10 jours ouvrés, remboursement écrit. Formations, audit approfondi et projets IA : sur devis écrit.",
    T.DESCRIPTION_META,
    "prix lu de pricing.ts",
  ),
  l("H1", "(hero) La Journée IA : {prix}", texte(T.H1), "mot-clé « tarifs IA entreprise »"),
  l(
    "H2",
    "La Journée IA ; Formations IA en entreprise ; Accompagnement individuel ; Audit IA approfondi ; Mise en place ; Plateforme web ; Tarifs · les vraies réponses",
    [texte(T.TITRE_PRESTATIONS), texte(T.TITRE_ETAPES), texte(T.FAQ_TITRE)].join(" ; "),
    "six prestations en cartes (H3), plus une section par prestation",
  ),
  l("H3", "—", T.PRESTATIONS.map((p) => p.nom).join(" ; "), "cartes à égalité"),
  l(
    "liens sortants",
    "journee-ia, formations, un-a-un, audit, implementation, sites-web-augmentes, contact",
    "journee-ia, formations, audit, un-a-un, implementation, sites-web-augmentes, conditions-generales, contact, appel",
    "même ensemble + CGV 47.10",
  ),
  l(
    "JSON-LD",
    "CollectionPage, ItemList (6), FAQPage, BreadcrumbList",
    "CollectionPage (mainEntity = ItemList, 6), FAQPage, BreadcrumbList",
    "aucun prix dans l'ItemList",
  ),
  l(
    "FAQ",
    "7 questions",
    `${T.FAQ.length} questions`,
    "une par prestation, TVA, règlement, règle de remboursement",
  ),
  l("mots (en bref)", "—", String(mots(T.EN_BREF)), "≤ 40 (N10)"),
);
sortie.push(
  "",
  "### /fr/a-propos",
  "",
  l("Champ", "Ancien", "Nouveau", "Justification"),
  l("---", "---", "---", "---"),
);
sortie.push(
  l("title", "Qui est Axion-IA.com ? Start-up française de l’IA", A.TITRE_META, "FICHE-SEO 23"),
  l(
    "description",
    "Axion-IA.com est une start-up française fondée par Williams Jullin…",
    A.DESCRIPTION_META,
    "—",
  ),
  l("H1", "Axion-IA.com, start-up française de l’IA en entreprise", texte(A.H1), "identique"),
  l(
    "H2",
    "(sections historique, équipe, valeurs)",
    [
      A.TITRE_EQUIPES,
      A.CARTE.titre,
      A.DIRIGE.titre,
      A.METHODE.titre,
      A.TITRE_OFFRES,
      A.REJOINDRE.titre,
      A.FAQ_TITRE,
    ]
      .map(texte)
      .join(" ; "),
    "FICHE-SEO 23",
  ),
  l(
    "liens sortants",
    "equipe, apporteurs, tarifs, contact, …",
    "equipe, equipe/williams, implantations, journee-ia, audit, formations, implementation, un-a-un, sites-web-augmentes, devenir-commercial-ia, carrieres, mentions-legales, politique-confidentialite, sous-processeurs, appel, contact",
    "FICHE-SEO 23",
  ),
  l(
    "JSON-LD",
    "AboutPage, Person, LocalBusiness (pays seul), FAQPage, BreadcrumbList",
    "AboutPage, Person, LocalBusiness (pays seul), FAQPage, BreadcrumbList",
    "identique : ces nœuds ne sont émis QUE sur cette page",
  ),
  l(
    "FAQ",
    "9 questions (+2 si le drapeau Qualiopi est levé)",
    `${A.FAQ.length} questions`,
    "plus de « fondée en 2026 », plus de Qualiopi, plus d'outre-mer",
  ),
  l("mots (en bref)", "—", String(mots(A.EN_BREF)), "≤ 40"),
);
console.log(sortie.join("\n"));
