/**
 * Contrat d'apporteur d'affaires, VERSION 2.9 (lot 39, décision de Will du 02/12/2026).
 *
 * 2.9 = le texte 2.8 (`CONTRAT_V2_MARKDOWN`, INCHANGÉ : son empreinte est lue par les avenants 2.8 et la bascule)
 * + UN article « 22 ter — Ma page dans l'équipe du site », qui porte la clause `CLAUSE_PAGE_EQUIPE`.
 *
 * - Les NOUVEAUX contrats (signature de l'apporteur) sont établis et signés en 2.9.
 * - Un contrat 2.8 déjà signé reste 2.8 : son texte et son empreinte sont archivés dans sa signature, rien n'est
 *   réécrit et aucun avenant n'est envoyé. Il accepte la clause par la case de l'écran « Ma page ».
 */
import { ARTICLE_22_TER_V2, CLAUSE_PAGE_EQUIPE } from "./page-equipe-regles";
import { CONTRAT_V2_MARKDOWN } from "./contrat-v2";

export const CONTRAT_VERSION_2_8 = "2.8";
export const CONTRAT_VERSION_2_9 = "2.9";
/** 2.10 = texte 2.8 + article 22 ter v2 (même annexe 1). Pas encore en service : la bascule est une décision à part. */
export const CONTRAT_VERSION_2_10 = "2.10";
export const CONTRAT_VERSION_EN_SERVICE = "2.9";

/** Titre de l'article ajouté en 2.9. */
export const TITRE_ARTICLE_PAGE_EQUIPE = "Article 22 ter — Ma page dans l'équipe du site";

const ARTICLE_PAGE_EQUIPE = `${"### " + TITRE_ARTICLE_PAGE_EQUIPE}

**22 ter.1** ${CLAUSE_PAGE_EQUIPE.texte}

---

`;

const ANCRE = "### Article 23 — Déclarations de l'Apporteur";

function inserer(base: string, article: string): string {
  const i = base.indexOf(ANCRE);
  if (i < 0 || base.indexOf(ANCRE, i + 1) >= 0) {
    throw new Error("contrat 2.9 : ancre de l'article 23 introuvable ou ambiguë");
  }
  return base.slice(0, i) + article + base.slice(i);
}

export const CONTRAT_V2_9_MARKDOWN = inserer(CONTRAT_V2_MARKDOWN, ARTICLE_PAGE_EQUIPE);

/** L'article 22 ter v2 en markdown : titre, puis « **22 ter.N** » et l'alinéa. */
export const ARTICLE_22_TER_V2_MARKDOWN = `${"### " + ARTICLE_22_TER_V2.titre}

${ARTICLE_22_TER_V2.alineas.map((a, i) => `**22 ter.${i + 1}** ${a}`).join("\n\n")}

---

`;

/** Contrat 2.10 : le texte 2.8 + l'article 22 ter v2, avant l'article 23. */
export const CONTRAT_V2_10_MARKDOWN = inserer(CONTRAT_V2_MARKDOWN, ARTICLE_22_TER_V2_MARKDOWN);

/** Le gabarit (avec ses {{…}}) d'une version de contrat : « 2.10 » → 2.10, « 2.9 » → 2.9, toute autre → 2.8. */
export function gabaritDuContrat(version: string | undefined): string {
  if (version === CONTRAT_VERSION_2_10) return CONTRAT_V2_10_MARKDOWN;
  if (version === CONTRAT_VERSION_2_9) return CONTRAT_V2_9_MARKDOWN;
  return CONTRAT_V2_MARKDOWN;
}
