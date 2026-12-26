/**
 * Articles du blog vers lesquels une page de cas peut renvoyer (`liens.article` du contenu enrichi). Table en dur,
 * titres repris de `src/content/articles-manuels/*.json` (champ `title`) : un test vérifie qu'ils concordent.
 */
const TITRES: ReadonlyMap<string, string> = new Map([
  ["accompagnement-ia-pme-dans-la-duree", "Se faire accompagner dans la durée pour l'IA en PME"],
  [
    "agence-ia-consultant-ou-cabinet-pme",
    "Agence IA, consultant ou cabinet : que choisir en PME ?",
  ],
  [
    "entreprises-accompagnement-ia-tpe-pme-gestion",
    "Quelles entreprises accompagnent les TPE et PME avec l'IA ?",
  ],
  ["former-equipes-ia-ou-faire-automatiser", "Former ses équipes à l'IA ou faire automatiser ?"],
  [
    "questions-prestataire-ia-avant-de-signer",
    "Quelles questions poser à un prestataire IA avant de signer ?",
  ],
  [
    "recruter-ou-se-faire-accompagner-ia-pme",
    "Recruter ou se faire accompagner pour l'IA en PME ?",
  ],
  [
    "risques-automatiser-ia-petite-entreprise",
    "Quels risques à automatiser avec l'IA en petite entreprise ?",
  ],
]);

export interface ArticleLie {
  href: string;
  titre: string;
}

/** `null` sans slug ou pour un slug absent de la table : la page n'affiche alors aucun lien. */
export function articleLie(slug: string | null | undefined): ArticleLie | null {
  const titre = slug ? TITRES.get(slug) : undefined;
  return titre ? { href: `/fr/blog/${slug}`, titre } : null;
}
