/**
 * Question « autre-source » reformulée par le modèle : la vraie question de la MÊME page lue dont
 * elle est proche (segment terminé par « ? », ou intertitre). Module PUR.
 *
 * Proche = au moins 2 mots significatifs communs, qui font au moins la moitié de ceux de la question
 * de la page et le tiers de ceux de la question du modèle. Sous ces seuils, le sujet n'est pas sûr.
 */
import { nombresDe } from "./nombres";
import { estAutonome } from "./question-autonome";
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

/** Question adressée au visiteur comme une publicité : elle ne valide rien. */
const PUBLICITE =
  /(?<![\p{L}])(?:Vous (?:cherchez|recherchez|souhaitez|voulez|avez besoin|avez un projet)|Besoin d|Envie d)/u;
/** Morceau de menu resté devant la question. */
const RESTE_DE_MENU =
  /^(?:Accueil|Menu|Blog|Contact|Services|FAQ)(?![\p{L}])|\s(?:Faut-il|Comment|Pourquoi|Combien|Quels?|Quelles?|Que|Qui|Où|Quand|Est-ce|Peut-on|Doit-on)(?![\p{L}])/u;
/** Verbes d'action (liste fermée), sur `normaliserTitre`. */
const ACTIONS: ReadonlyArray<RegExp> = [
  "choisi(?:r|s|t|ssez|ssons|ssent)?",
  "vend(?:re|s|ez|ons|ent)?",
  ...[
    "resili",
    "achet",
    "cre",
    "install",
    "remplac",
    "annul",
    "supprim",
    "chang",
    "migr",
    "financ",
    "configur",
    "recrut",
    "transfer",
    "sauvegard",
  ].map((r) => `${r}(?:er|e|es|ez|ons|ent)`),
].map((r) => new RegExp(`(?:^| )(?:${r})(?= |$)`));
const actions = (t: string) => {
  const n = normaliserTitre(t.replace(/-/g, " "));
  return ACTIONS.filter((a) => a.test(n));
};

/** Intertitres et phrases interrogatives d'une page lue (texte ou Markdown). */
function questionsDeLaPage(texte: string): string[] {
  return texte.split(/\n+/).flatMap((ligne) => {
    const titre = /^\s*#{1,6}\s+/.test(ligne);
    const nette = ligne
      .replace(/^[\s#>*•-]+/u, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_]{2}/g, "")
      .replace(/^\s*\d{1,2}\s*[.)°]\s+/u, "")
      .trim();
    if (titre) return [nette];
    return nette.split(/(?<=[.!?…])\s+/u).filter((s) => s.endsWith("?"));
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
  const gestes = actions(question);
  let meilleure: { page: string; score: number } | null = null;
  for (const page of questionsDeLaPage(texte)) {
    if (PUBLICITE.test(page)) continue;
    const autres = actions(page);
    // « choisir » contre « résilier » : autre intention, quels que soient les mots communs.
    if (gestes.length > 0 && autres.length > 0 && !autres.some((a) => gestes.includes(a))) continue;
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
  // Le texte de la page remplace : seulement une question, compréhensible seule.
  return page.endsWith("?") &&
    normaliserTitre(page).length >= 15 &&
    !RESTE_DE_MENU.test(page) &&
    estAutonome(page)
    ? { page, retenue: page }
    : null;
}
