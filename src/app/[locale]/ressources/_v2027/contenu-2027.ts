import { CHIFFRES_CLES, EVOLUTION, SOURCES } from "@/content/barometre-2027/donnees";
import { ALL_GLOSSARY_TERMS_EXTENDED } from "@/content/glossary-extension";
import { FAQ_GLOBAL } from "@/content/transversal";
import type { NomPicto2027 } from "./icones-2027";

export const TITRE_RESSOURCES_2027 = "Ressources IA en libre accès pour dirigeants · Axion-IA.com";
export const DESCRIPTION_RESSOURCES_2027 =
  "Articles, FAQ, glossaire et guides pour comprendre ce que l’IA change dans votre entreprise, sans jargon. En libre accès. Pour agir : la Journée IA.";

export const BREF_RESSOURCES_2027 =
  "Décider vite et bien, sans dépendre de personne : les ressources d’Axion-IA.com réunissent glossaire, questions fréquentes, guides et baromètre, sans jargon. Tout se lit gratuitement ; pour passer à l’action, la Journée IA se passe dans vos locaux.";

/** Trois entrées : les comptes sont CALCULÉS depuis les sources (jamais tapés). */
export const ENTREES_2027 = [
  {
    href: "/fr/glossaire",
    titre: "Comprendre un mot",
    appui: "Le vocabulaire de l’IA, en clair",
    n: String(ALL_GLOSSARY_TERMS_EXTENDED.length),
    unite: "mots expliqués",
    teinte: "gr-tt-safran",
    picto: "abc",
  },
  {
    href: "/fr/faq",
    titre: "Trouver une réponse",
    appui: "Les questions que posent les dirigeants",
    n: String(FAQ_GLOBAL.length),
    unite: "réponses courtes",
    teinte: "gr-tt-brique",
    picto: "aide",
  },
  {
    href: "/fr/ressources/barometre-ia-tpe-pme-2027",
    titre: "Voir les chiffres",
    appui: "Le Baromètre de l’IA, avec ses sources",
    n: String(SOURCES.length),
    unite: "sources publiques",
    teinte: "gr-tt-mocha",
    picto: "courbe",
  },
] as const;

/** Les trois chiffres de la bande baromètre : lus dans `donnees.ts`. */
export function chiffresBande() {
  const [ensemble, pme, tpe] = EVOLUTION.lignes;
  const an0 = EVOLUTION.entetes[1] ?? "";
  const an1 = EVOLUTION.entetes[EVOLUTION.entetes.length - 1] ?? "";
  const derniere = (l: readonly string[] | undefined) => l?.[l.length - 1] ?? "";
  const nom = (l: readonly string[] | undefined) => {
    const m = /\(([^)]*)\)/.exec(l?.[0] ?? "");
    return m ? `de ${m[1]}` : "";
  };
  return [
    {
      valeur: CHIFFRES_CLES[0]?.valeur ?? "",
      legende: `des ${ensemble?.[0] ?? ""} françaises utilisent l’IA en ${an1}, contre ${ensemble?.[1] ?? ""} en ${an0}`,
    },
    { valeur: derniere(pme), legende: `des PME ${nom(pme)}` },
    { valeur: derniere(tpe), legende: `des TPE ${nom(tpe)}` },
  ];
}

/** Onze portes vers les autres ressources (toutes existent : vérifié par test), avec le picto de la maquette. */
export const TOUTES_2027: ReadonlyArray<{
  href: string;
  titre: string;
  teinte: string;
  picto: NomPicto2027;
  nb?: string;
}> = [
  { href: "/fr/guide-ia", titre: "Guide IA entreprise", teinte: "gr-tt-safran", picto: "livre" },
  { href: "/fr/roi", titre: "Simulateur de gains", teinte: "gr-tt-peche", picto: "calcul" },
  { href: "/fr/secteurs", titre: "L’IA par secteur", teinte: "gr-tt-sable", picto: "grille" },
  {
    href: "/fr/faq",
    titre: "Questions fréquentes",
    teinte: "gr-tt-brique",
    picto: "aide",
    nb: `${FAQ_GLOBAL.length} réponses`,
  },
  {
    href: "/fr/faq/ai-act-2026",
    titre: "AI Act : former vos équipes (article 4)",
    teinte: "gr-tt-mocha",
    picto: "balance",
  },
  { href: "/fr/blog", titre: "Blog", teinte: "gr-tt-peche", picto: "plume" },
  {
    href: "/fr/glossaire",
    titre: "Glossaire",
    teinte: "gr-tt-safran",
    picto: "abc",
    nb: `${ALL_GLOSSARY_TERMS_EXTENDED.length} mots`,
  },
  { href: "/fr/comparaisons", titre: "Comparatifs", teinte: "gr-tt-sable", picto: "courbe" },
  { href: "/fr/observatoire-ia", titre: "Observatoire IA", teinte: "gr-tt-encre", picto: "globe" },
  { href: "/fr/galerie", titre: "Banque d’images", teinte: "gr-tt-sable", picto: "grille" },
  { href: "/fr/presse", titre: "Presse", teinte: "gr-tt-prune", picto: "courrier" },
];
