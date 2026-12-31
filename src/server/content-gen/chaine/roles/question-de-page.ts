/**
 * Question « autre-source » reformulée par le modèle : la vraie question de la MÊME page lue dont
 * elle est proche (segment terminé par « ? », ou intertitre). Module PUR.
 *
 * Proche = au moins 2 mots significatifs communs, qui font au moins la moitié de ceux de la question
 * de la page et le tiers de ceux de la question du modèle. Sous ces seuils, le sujet n'est pas sûr.
 */
import { nombresDe } from "./nombres";
import { motsSignificatifs, normaliserTitre } from "./structure-hn";

const COMMUNS_MIN = 2;
const PART_DE_LA_PAGE = 1 / 2;
const PART_DU_MODELE = 1 / 3;

/** Mots qui ne disent rien du sujet (après `motsSignificatifs` : sans accents, au singulier). */
const GENERIQUES: ReadonlySet<string> = new Set(
  "faut doit doivent votre notre avant apres bien mieux moin comme etre avoir une".split(" "),
);
// « faut-il » ne fait qu'un mot après `normaliserTitre` : le trait d'union sépare ici.
const sujet = (t: string) =>
  new Set(motsSignificatifs(t.replace(/-/g, " ")).filter((m) => !GENERIQUES.has(m)));

const OBLIGATION =
  /(?<![\p{L}])(?:doi\p{L}*|devez|devons|oblig\p{L}*|loi|légal\p{L}*|réglement\p{L}*|interdi\p{L}*|norme\p{L}*|sanction\p{L}*|amendes?|conform\p{L}*|impos\p{L}*)(?![\p{L}])/iu;

/** Intertitres et phrases interrogatives d'une page lue (texte ou Markdown). */
function questionsDeLaPage(texte: string): string[] {
  return texte.split(/\n+/).flatMap((ligne) => {
    const titre = /^\s*#{1,6}\s+/.test(ligne);
    const nette = ligne
      .replace(/^[\s#>*•-]+/u, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_]{2}/g, "")
      .trim();
    if (titre) return [nette];
    return nette.split(/(?<=[.!?…:])\s+/u).filter((s) => s.endsWith("?"));
  });
}

/** La version du modèle ajoute-t-elle un chiffre, un nom propre ou une obligation ? */
function ajoute(modele: string, page: string): boolean {
  const nombres = new Set(nombresDe(page).map((n) => n.cle));
  const chiffres = new Set(page.match(/\d+/g) ?? []);
  const mots = new Set(normaliserTitre(page).split(" "));
  return (
    nombresDe(modele).some((n) => !nombres.has(n.cle)) ||
    (modele.match(/\d+/g) ?? []).some((c) => !chiffres.has(c)) ||
    // Majuscule ailleurs qu'en tête : un nom propre ou un sigle.
    (
      modele
        .trim()
        .slice(1)
        .match(/(?<![\p{L}])\p{Lu}[\p{L}\p{N}-]*/gu) ?? []
    ).some((m) =>
      normaliserTitre(m)
        .split(" ")
        .some((p) => !mots.has(p)),
    ) ||
    (OBLIGATION.test(modele) && !OBLIGATION.test(page))
  );
}

/**
 * `page` : la question de la page (pour l'avertissement) ; `retenue` : la formulation à garder.
 * `null` : aucune question assez proche, ou rien de sûr à retenir.
 */
export function questionDeLaPage(
  question: string,
  texte: string,
): { page: string; retenue: string } | null {
  const modele = sujet(question);
  let meilleure: { page: string; score: number } | null = null;
  for (const page of questionsDeLaPage(texte)) {
    const siens = sujet(page);
    const communs = [...siens].filter((m) => modele.has(m)).length;
    if (
      communs < COMMUNS_MIN ||
      communs < siens.size * PART_DE_LA_PAGE ||
      communs < modele.size * PART_DU_MODELE
    )
      continue;
    const score = communs / siens.size + communs / modele.size;
    if (meilleure === null || score > meilleure.score) meilleure = { page, score };
  }
  if (meilleure === null) return null;
  const { page } = meilleure;
  if (!ajoute(question, page)) return { page, retenue: question };
  // Le texte de la page remplace : seulement s'il est lui-même une question.
  return page.endsWith("?") && normaliserTitre(page).length >= 15 ? { page, retenue: page } : null;
}
