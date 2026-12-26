/**
 * Contrat d'apporteur d'affaires, VERSION 2.12 : le texte 2.11 (`CONTRAT_V2_11_MARKDOWN`, INCHANGÉ) avec UN seul
 * paragraphe remplacé, « Garantie », qui renvoie à l'article 47.10 des conditions générales de vente.
 *
 * Contrat : texte validé le 26/12/2026 ; toute modification exige une nouvelle version. Son empreinte est figée par
 * test (`__tests__/contrat-2-12-texte.spec.ts`). L'interrupteur `APPORTEURS_CONTRAT_2_12` reste éteint par défaut.
 */
import { CONTRAT_V2_11_MARKDOWN } from "./contrat-v2-11";

export const CONTRAT_VERSION_2_12 = "2.12";

export const PARAGRAPHE_GARANTIE_2_12 =
  "**Garantie.** La Société s'engage envers ses clients à leur rembourser la Journée IA dans les cas et aux conditions de l'article 47.10 de ses conditions générales de vente. Cet article fixe le montant de gains identifiés à atteindre, les conditions de la demande, les délais et les sommes remboursées. La version applicable est celle qui régit la commande du client ; la Société la communique à l'Apporteur sur simple demande. Une évolution de ces conditions ne change ni le montant des commissions ni les règles de l'article 4.5. Cette garantie est un engagement de la Société envers son client ; l'Apporteur ne la présente ni ne la commente (article 8.3). Le remboursement d'une Journée IA à ce titre donne lieu à la reprise de la commission correspondante (article 4.5).";

/** Début de la ligne remplacée : l'ancien texte n'est pas recopié. */
const DEBUT_PARAGRAPHE = "**Garantie.** La Société vend la Journée IA";

/** Remplace l'UNIQUE ligne « Garantie » de `base` ; lève une erreur si elle est absente ou en double. */
export function construireContrat2_12(base: string): string {
  const lignes = base.split("\n");
  const trouvees = lignes.filter((l) => l.startsWith(DEBUT_PARAGRAPHE)).length;
  if (trouvees !== 1) {
    throw new Error(`contrat 2.12 : paragraphe « Garantie » trouvé ${trouvees} fois (attendu : 1)`);
  }
  return lignes
    .map((l) => (l.startsWith(DEBUT_PARAGRAPHE) ? PARAGRAPHE_GARANTIE_2_12 : l))
    .join("\n");
}

export const CONTRAT_V2_12_MARKDOWN = construireContrat2_12(CONTRAT_V2_11_MARKDOWN);
