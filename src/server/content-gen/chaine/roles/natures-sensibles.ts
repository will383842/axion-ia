/**
 * Ce qu'une phrase NON EXAMINÉE par le vérificateur porte de sensible : chacune de ces natures en fait
 * un DOUTE pour la personne qui relit (module pur). Motifs volontairement serrés : un mot courant
 * (« les résultats de votre équipe ») ne suffit pas.
 */

import { nombresDe } from "./nombres";

/** Note sur une phrase vérifiable que le modèle n'a pas examinée : jamais bloquante, toujours relue. */
export const CODE_NON_EXAMINEE = "phrase_non_examinee";

/** Avis « à nuancer » sur une phrase qui n'est pas anodine : un doute, pas une simple note. */
export const MOTIF_NUANCE_SENSIBLE = "a_nuancer_sensible";

export type NatureSensible =
  "chiffre" | "date" | "loi" | "organisme" | "financement" | "resultat" | "promesse" | "sante";

export const LIBELLE_NATURE: Readonly<Record<NatureSensible, string>> = {
  chiffre: "un chiffre",
  date: "une date",
  loi: "une loi",
  organisme: "un organisme",
  financement: "un financement",
  resultat: "un résultat",
  promesse: "une promesse",
  sante: "un sujet de santé",
};

const mot = (alternatives: string) =>
  new RegExp(`(?<![\\p{L}])(?:${alternatives})(?![\\p{L}])`, "iu");

const DATE = mot(
  "(?:19|20)\\d{2}|janvier|février|mars 20\\d{2}|avril|juin|juillet|août|septembre|octobre|novembre|décembre",
);
const LOI = mot(
  "lois?|décrets?|règlements? (?:européen|\\(ue\\))|directives?|ordonnances?|ai act|rgpd|code du travail",
);
const ORGANISME = mot(
  "insee|cnil|anssi|ocde|dares|france travail|bpifrance|urssaf|dreets|commission européenne|ministères?|observatoires?|instituts?",
);
const FINANCEMENT = mot(
  "opco|cpf|qualiopi|financée?s?|financements?|subventions?|aides? (?:publiques?|financières?)|prise en charge|pris(?:e)? en charge|rembours\\p{L}*",
);
const RESULTAT = mot(
  "gains? de (?:productivité|temps)|économies? de (?:temps|coûts?)|retour sur investissement|chiffre d['’]affaires|rentabilité|nos résultats|résultats? (?:obtenus?|mesurés?|constatés?)|divis\\p{L}+ par|multipli\\p{L}+ par",
);
const PROMESSE = mot(
  "garanti\\p{L}*|promettons|à coup sûr|vous (?:gagnerez|économiserez|doublerez|réduirez|augmenterez)",
);
const SANTE = mot(
  "santé|médica\\p{L}*|médecins?|patients?|maladies?|soignants?|thérap\\p{L}*|arrêts? de travail",
);

const MOTIFS: ReadonlyArray<readonly [NatureSensible, RegExp]> = [
  ["date", DATE],
  ["loi", LOI],
  ["organisme", ORGANISME],
  ["financement", FINANCEMENT],
  ["resultat", RESULTAT],
  ["promesse", PROMESSE],
  ["sante", SANTE],
];

export function naturesSensibles(phrase: string): NatureSensible[] {
  const trouvees = MOTIFS.filter(([, m]) => m.test(phrase)).map(([n]) => n);
  if (nombresDe(phrase).some((n) => n.notable)) trouvees.unshift("chiffre");
  return trouvees;
}

/** Un prix de la maison : jamais exempté, même dans un bloc d'exemple (la grille de prix fait foi). */
export function porteUnPrixMaison(texte: string): boolean {
  return (
    /(?<![\p{L}])(?:axion|journée ia|nos (?:tarifs|prix|formations)|notre (?:offre|audit|tarif|prix))/iu.test(
      texte,
    ) && /\d[\d\s\u00a0\u202f]*(?:€|euros?)|\{\{price:/iu.test(texte)
  );
}
