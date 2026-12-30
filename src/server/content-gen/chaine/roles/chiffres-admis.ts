/**
 * Chiffres ADMIS hors du dossier de preuves, dans des limites étroites (module pur). Partagé par le
 * contrat de faits du rédacteur, la réparation mécanique et le vérificateur : une seule règle.
 *  - un nombre de l'intertitre du PLAN, dans cet intertitre ;
 *  - un nombre posé ou calculé dans le bloc d'exemple étiqueté d'une section, dans le reste de LA MÊME
 *    section.
 * Jamais pour un prix de la maison, un texte qui invoque une source, ni une année.
 */

import { motifsAutorite } from "../../fact-check/autorites-sans-source";
import { porteUnPrixMaison } from "./natures-sensibles";
import { marquerBlocsHypotheses, nombresDe, type NombreTrouve } from "./nombres";

const SOURCE_INVOQUEE =
  /(?<![\p{L}])(?:selon|d['’]après|études?|enquêtes?|sondages?|baromètres?|rapports? (?:de|du|des|d['’])|publié\p{L}* par|observ\p{L}*|observatoires?|instituts?|cabinets?|chercheu(?:rs?|ses?)|expert(?:e|es|s)?|sources?|estim\p{L}*|révèl\p{L}*|indiqu\p{L}*|soulign\p{L}*|constat\p{L}*|recommand\p{L}*|affirm\p{L}*|montrent|en moyenne|\d\s*% des)(?![\p{L}])/iu;
/** Sigle d'organisme (INSEE, CNIL, OCDE…), hors sigles courants des comptes. */
const SIGLE = /(?<![\p{L}\p{N}-])(?!TPE|PME|ETI|FAQ|RGPD|TTC|TVA)\p{Lu}{3,}(?![\p{L}\p{N}-])/u;

const texteDe = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Le bloc (HTML ou texte) interdit-il toute admission : source invoquée, lien externe, prix maison. */
export function refuseLAdmission(
  bloc: string,
  editeurs: ReadonlyArray<string | null | undefined> = [],
): boolean {
  const texte = texteDe(bloc);
  const bas = texte.toLowerCase();
  return (
    /href=["']?https?:/i.test(bloc) ||
    porteUnPrixMaison(texte) ||
    SOURCE_INVOQUEE.test(texte) ||
    SIGLE.test(texte) ||
    motifsAutorite(texte).length > 0 ||
    editeurs.some((e) => e && bas.includes(e.toLowerCase()))
  );
}

/** Valeur et unité : « 65,00 € » et « 65 € » sont le même nombre, « 50 » et « 50 % » non. */
export const cleAdmise = (n: NombreTrouve): string =>
  n.cle.startsWith("txt:") ? n.cle : `${n.valeur}|${n.cle.replace(/^[\d.]+/, "")}`;

const cles = (texte: string) =>
  nombresDe(texte)
    .filter((n) => !n.annee)
    .map(cleAdmise);

export const chiffresDeLIntertitre = (intitule: string): Set<string> => new Set(cles(intitule));

/** `segments` : ceux d'UNE section (coupés avant p, li, td, h2, h3). */
export function chiffresPosesDansLExemple(
  segments: ReadonlyArray<string>,
  editeurs: ReadonlyArray<string | null | undefined> = [],
): Set<string> {
  const hypotheses = marquerBlocsHypotheses(segments);
  return new Set(
    segments
      .filter((seg, k) => hypotheses[k] && !refuseLAdmission(seg, editeurs))
      .flatMap((seg) => cles(texteDe(seg))),
  );
}
